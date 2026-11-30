/**
 * API integration tests.
 *
 * These run against a REAL PostgreSQL database, but only when one is supplied
 * explicitly:
 *
 *   TEST_DATABASE_URL=postgres://user:pass@host:5432/helpdesk_test npm test
 *
 * Without that variable the whole suite is skipped and no connection is made.
 * The suite creates its own rows (tagged with a unique run id) and removes
 * them again in `after()`; it never truncates or modifies existing data.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { integrationEnabled } = require('./helpers/testEnv');

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');

const RUN_ID = crypto.randomUUID().slice(0, 8);
const email = (label) => `it-${label}-${RUN_ID}@example.test`;

const opts = { skip: integrationEnabled ? false : 'set TEST_DATABASE_URL to run integration tests' };

let app;
let pool;
let baseUrl;
let server;

const ids = { users: [], categories: [], tickets: [] };

function tokenFor(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, email: user.email, name: user.full_name },
    process.env.JWT_SECRET,
    { expiresIn: '10m' }
  );
}

/** A still-unexpired JWT whose issue time is deliberately old. */
function agedToken(user, ageSeconds) {
  return jwt.sign(
    {
      sub: user.id, role: user.role, email: user.email, name: user.full_name,
      iat: Math.floor(Date.now() / 1000) - ageSeconds,
    },
    process.env.JWT_SECRET,
    { expiresIn: '2h' }
  );
}

async function api(method, path, { token, body, headers } = {}) {
  const res = await fetch(baseUrl + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(headers || {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { /* no body */ }
  return { status: res.status, body: json };
}

async function apiForm(method, path, { token, form } = {}) {
  const res = await fetch(baseUrl + path, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  let json = null;
  try { json = await res.json(); } catch { /* no body */ }
  return { status: res.status, body: json };
}

describe('API integration', opts, () => {
  let admin, agentX, agentY, customerA, customerB, profileAdmin;
  let category;
  let ticketMine, ticketOther, ticketAssignedToY, ticketUnassigned;

  before(async () => {
    if (!integrationEnabled) return;

    // Loaded only now, so unit tests never touch a database.
    ({ pool } = require('../src/config/db'));
    app = require('../src/app');

    server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    const hash = await bcrypt.hash('Integration123!', 10);
    const insertUser = async (label, role) => {
      const { rows } = await pool.query(
        `INSERT INTO users(email,password_hash,full_name,role)
         VALUES ($1,$2,$3,$4) RETURNING id,email,full_name,role`,
        [email(label), hash, `IT ${label} ${RUN_ID}`, role]
      );
      ids.users.push(rows[0].id);
      return rows[0];
    };

    admin = await insertUser('admin', 'admin');
    agentX = await insertUser('agentx', 'agent');
    agentY = await insertUser('agenty', 'agent');
    customerA = await insertUser('custa', 'customer');
    customerB = await insertUser('custb', 'customer');
    profileAdmin = await insertUser('profile', 'admin');
    profileToken = tokenFor(profileAdmin);

    const cat = (await pool.query(
      `INSERT INTO categories(name,description) VALUES ($1,$2) RETURNING id,name`,
      [`IT Category ${RUN_ID}`, 'integration fixture']
    )).rows[0];
    ids.categories.push(cat.id);
    category = cat;

    const insertTicket = async (label, fields) => {
      const { rows } = await pool.query(
        `INSERT INTO tickets(subject,description,category_id,priority,status,created_by,assigned_to)
         VALUES ($1,$2,$3,'medium',$4,$5,$6) RETURNING id`,
        [label, 'integration fixture ticket', cat.id, fields.status || 'open',
         fields.createdBy, fields.assignedTo || null]
      );
      ids.tickets.push(rows[0].id);
      return rows[0];
    };

    ticketMine = await insertTicket('IT mine', { createdBy: customerA.id });
    ticketOther = await insertTicket('IT other', { createdBy: customerB.id });
    ticketAssignedToY = await insertTicket('IT assigned-to-y', {
      createdBy: customerA.id, assignedTo: agentY.id, status: 'in_progress',
    });
    ticketUnassigned = await insertTicket('IT unassigned', { createdBy: customerA.id });
  });

  after(async () => {
    if (!integrationEnabled || !pool) return;
    try {
      await pool.query('DELETE FROM audit_log WHERE ticket_id = ANY($1::uuid[])', [ids.tickets]);
      await pool.query('DELETE FROM notes WHERE ticket_id = ANY($1::uuid[])', [ids.tickets]);
      await pool.query('DELETE FROM messages WHERE ticket_id = ANY($1::uuid[])', [ids.tickets]);
      await pool.query('DELETE FROM ticket_surveys WHERE ticket_id = ANY($1::uuid[])', [ids.tickets]);
      await pool.query('DELETE FROM attachments WHERE ticket_id = ANY($1::uuid[])', [ids.tickets]);
      await pool.query('DELETE FROM webhook_events WHERE ticket_id = ANY($1::uuid[])', [ids.tickets]);
      await pool.query('DELETE FROM tickets WHERE id = ANY($1::uuid[])', [ids.tickets]);
      await pool.query('DELETE FROM agent_categories WHERE agent_id = ANY($1::uuid[])', [ids.users]);
      await pool.query('DELETE FROM categories WHERE id = ANY($1::uuid[])', [ids.categories]);
      await pool.query('DELETE FROM audit_log WHERE actor_id = ANY($1::uuid[])', [ids.users]);
      await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [ids.users]);
    } finally {
      if (server) await new Promise((r) => server.close(r));
      await pool.end();
    }
  });

  // ── health ──────────────────────────────────────────────────────
  it('GET /api/health reports database connectivity', async () => {
    const r = await api('GET', '/api/health');
    assert.equal(r.status, 200);
    assert.equal(r.body.status, 'ok');
    assert.equal(r.body.db, 'up');
    // must not leak connection details
    assert.ok(!JSON.stringify(r.body).includes('postgres'));
    assert.ok(!JSON.stringify(r.body).includes('DATABASE_URL'));
  });

  // ── authentication ──────────────────────────────────────────────
  it('rejects a request with no token', async () => {
    const r = await api('GET', '/api/tickets');
    assert.equal(r.status, 401);
  });

  it('rejects a garbage token', async () => {
    const r = await api('GET', '/api/tickets', { token: 'not-a-jwt' });
    assert.equal(r.status, 401);
  });

  it('rejects a token signed with the wrong secret', async () => {
    const forged = jwt.sign({ sub: admin.id, role: 'admin' }, 'wrong-secret');
    const r = await api('GET', '/api/admin/metrics', { token: forged });
    assert.equal(r.status, 401);
  });

  it('rejects a token for a non-existent user', async () => {
    const orphan = jwt.sign(
      { sub: crypto.randomUUID(), role: 'admin' },
      process.env.JWT_SECRET
    );
    const r = await api('GET', '/api/admin/metrics', { token: orphan });
    assert.equal(r.status, 401);
  });

  // ── role restrictions ───────────────────────────────────────────
  it('forbids an agent from calling admin-only endpoints', async () => {
    const r = await api('GET', '/api/admin/metrics', { token: tokenFor(agentX) });
    assert.equal(r.status, 403);
  });

  it('forbids a customer from calling admin-only endpoints', async () => {
    const r = await api('GET', '/api/admin/agents', { token: tokenFor(customerA) });
    assert.equal(r.status, 403);
  });

  it('forbids a customer from listing agent notes', async () => {
    const r = await api('GET', `/api/notes/${ticketMine.id}`, { token: tokenFor(customerA) });
    assert.equal(r.status, 403);
  });

  it('forbids a customer from changing ticket status', async () => {
    const r = await api('PATCH', `/api/tickets/${ticketMine.id}/status`,
      { token: tokenFor(customerA), body: { status: 'closed' } });
    assert.equal(r.status, 403);
  });

  it('forbids a customer from self-assigning a ticket', async () => {
    const r = await api('POST', `/api/tickets/${ticketMine.id}/assign-self`,
      { token: tokenFor(customerA) });
    assert.equal(r.status, 403);
  });

  it('forbids an agent from listing admin audit entries', async () => {
    const r = await api('GET', '/api/audit', { token: tokenFor(agentX) });
    assert.equal(r.status, 403);
  });

  // ── cross-user access ───────────────────────────────────────────
  it('scopes a customer ticket list to their own tickets', async () => {
    const r = await api('GET', '/api/tickets', { token: tokenFor(customerA) });
    assert.equal(r.status, 200);
    const idsSeen = r.body.data.map((t) => t.id);
    assert.ok(idsSeen.includes(ticketMine.id));
    assert.ok(!idsSeen.includes(ticketOther.id), 'leaked another customer\'s ticket');
  });

  it('blocks a customer from reading another customer\'s ticket', async () => {
    const r = await api('GET', `/api/tickets/${ticketOther.id}`, { token: tokenFor(customerA) });
    assert.equal(r.status, 403);
  });

  it('blocks a customer from reading another customer\'s messages', async () => {
    const r = await api('GET', `/api/messages/${ticketOther.id}`, { token: tokenFor(customerA) });
    assert.equal(r.status, 403);
  });

  it('blocks a customer from posting to another customer\'s ticket', async () => {
    const r = await api('POST', `/api/messages/${ticketOther.id}`,
      { token: tokenFor(customerA), body: { body: 'hello' } });
    assert.equal(r.status, 403);
  });

  it('lets a customer read their own ticket and messages', async () => {
    assert.equal((await api('GET', `/api/tickets/${ticketMine.id}`, { token: tokenFor(customerA) })).status, 200);
    assert.equal((await api('GET', `/api/messages/${ticketMine.id}`, { token: tokenFor(customerA) })).status, 200);
  });

  // ── agent vs. other agents' tickets ─────────────────────────────
  it('blocks an agent from changing the status of another agent\'s ticket', async () => {
    const r = await api('PATCH', `/api/tickets/${ticketAssignedToY.id}/status`,
      { token: tokenFor(agentX), body: { status: 'resolved' } });
    assert.equal(r.status, 403);
  });

  it('blocks an agent from taking over another agent\'s ticket', async () => {
    const r = await api('POST', `/api/tickets/${ticketAssignedToY.id}/assign-self`,
      { token: tokenFor(agentX) });
    assert.equal(r.status, 403);
  });

  it('lets an agent take over an unassigned ticket', async () => {
    const r = await api('POST', `/api/tickets/${ticketUnassigned.id}/assign-self`,
      { token: tokenFor(agentX) });
    assert.equal(r.status, 200);
    assert.equal(r.body.assigned_to, agentX.id);
  });

  it('lets an admin change the status of another agent\'s ticket', async () => {
    const r = await api('PATCH', `/api/tickets/${ticketAssignedToY.id}/status`,
      { token: tokenFor(admin), body: { status: 'resolved' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.status, 'resolved');
  });

  it('lets an agent act on their own ticket', async () => {
    const r = await api('PATCH', `/api/tickets/${ticketUnassigned.id}/status`,
      { token: tokenFor(agentX), body: { status: 'in_progress' } });
    assert.equal(r.status, 200);
  });

  // ── validation / invalid input ──────────────────────────────────
  it('rejects an illegal status transition', async () => {
    const r = await api('PATCH', `/api/tickets/${ticketUnassigned.id}/status`,
      { token: tokenFor(agentX), body: { status: 'closed' } });
    assert.equal(r.status, 400);
  });

  it('rejects an unknown status value', async () => {
    const r = await api('PATCH', `/api/tickets/${ticketUnassigned.id}/status`,
      { token: tokenFor(admin), body: { status: 'on_fire' } });
    assert.equal(r.status, 400);
  });

  it('rejects a ticket with missing fields', async () => {
    const r = await api('POST', '/api/tickets', { token: tokenFor(customerA), body: { subject: 'x' } });
    assert.equal(r.status, 400);
  });

  it('rejects a signup with a too-short password', async () => {
    const r = await api('POST', '/api/auth/signup', {
      body: { email: `it-short-${RUN_ID}@example.test`, password: 'abc', full_name: 'IT' },
    });
    assert.equal(r.status, 400);
  });

  it('rejects a malformed JSON body', async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not json',
    });
    assert.equal(res.status, 400);
  });

  it('returns 404 for an unknown route', async () => {
    const r = await api('GET', '/api/definitely-not-a-route', { token: tokenFor(admin) });
    assert.equal(r.status, 404);
  });

  // ── pagination / search validation ──────────────────────────────
  it('rejects a negative page number', async () => {
    const r = await api('GET', '/api/tickets?page=-1', { token: tokenFor(admin) });
    assert.equal(r.status, 400);
  });

  it('rejects a non-numeric limit', async () => {
    const r = await api('GET', '/api/tickets?limit=abc', { token: tokenFor(admin) });
    assert.equal(r.status, 400);
  });

  it('rejects an oversized search term', async () => {
    const r = await api('GET', `/api/tickets?search=${'x'.repeat(500)}`, { token: tokenFor(admin) });
    assert.equal(r.status, 400);
  });

  it('clamps an oversized limit instead of failing', async () => {
    const r = await api('GET', '/api/tickets?limit=99999', { token: tokenFor(admin) });
    assert.equal(r.status, 200);
    assert.ok(r.body.limit <= 100);
  });

  it('accepts a search containing LIKE wildcards', async () => {
    const r = await api('GET', '/api/tickets?search=%25%25%25', { token: tokenFor(admin) });
    assert.equal(r.status, 200);
  });

  // ── notes ───────────────────────────────────────────────────────
  it('returns 404 for notes on a non-existent ticket', async () => {
    const r = await api('GET', `/api/notes/${crypto.randomUUID()}`, { token: tokenFor(admin) });
    assert.equal(r.status, 404);
  });

  it('returns 404 when creating a note on a non-existent ticket', async () => {
    const r = await api('POST', `/api/notes/${crypto.randomUUID()}`,
      { token: tokenFor(admin), body: { body: 'note' } });
    assert.equal(r.status, 404);
  });

  // ── agent-category management ───────────────────────────────────
  it('forbids an agent from reading agent-category assignments', async () => {
    const r = await api('GET', '/api/admin/agent-categories', { token: tokenFor(agentX) });
    assert.equal(r.status, 403);
  });

  it('lists agent-category assignments for an admin', async () => {
    const r = await api('GET', '/api/admin/agent-categories', { token: tokenFor(admin) });
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.body));
  });

  it('rejects an assignment with a missing id', async () => {
    const r = await api('POST', '/api/admin/agent-categories',
      { token: tokenFor(admin), body: { agent_id: agentX.id } });
    assert.equal(r.status, 400);
  });

  it('404s when the agent does not exist', async () => {
    const r = await api('POST', '/api/admin/agent-categories', {
      token: tokenFor(admin),
      body: { agent_id: crypto.randomUUID(), category_id: category.id },
    });
    assert.equal(r.status, 404);
  });

  it('404s when the category does not exist', async () => {
    const r = await api('POST', '/api/admin/agent-categories', {
      token: tokenFor(admin),
      body: { agent_id: agentX.id, category_id: crypto.randomUUID() },
    });
    assert.equal(r.status, 404);
  });

  it('404s when assigning a customer (wrong role) to a category', async () => {
    const r = await api('POST', '/api/admin/agent-categories', {
      token: tokenFor(admin),
      body: { agent_id: customerA.id, category_id: category.id },
    });
    assert.equal(r.status, 404);
  });

  it('creates an assignment and rejects the duplicate', async () => {
    const created = await api('POST', '/api/admin/agent-categories', {
      token: tokenFor(admin),
      body: { agent_id: agentX.id, category_id: category.id },
    });
    assert.equal(created.status, 201);

    const dup = await api('POST', '/api/admin/agent-categories', {
      token: tokenFor(admin),
      body: { agent_id: agentX.id, category_id: category.id },
    });
    assert.equal(dup.status, 409);
  });

  it('filters assignments by agent_id', async () => {
    const r = await api('GET', `/api/admin/agent-categories?agent_id=${agentX.id}`,
      { token: tokenFor(admin) });
    assert.equal(r.status, 200);
    assert.ok(r.body.every((a) => a.agent_id === agentX.id));
    assert.ok(r.body.some((a) => a.category_id === category.id));
  });

  it('removes an assignment, then 404s on a second removal', async () => {
    const first = await api('DELETE',
      `/api/admin/agent-categories/${agentX.id}/${category.id}`, { token: tokenFor(admin) });
    assert.equal(first.status, 200);

    const second = await api('DELETE',
      `/api/admin/agent-categories/${agentX.id}/${category.id}`, { token: tokenFor(admin) });
    assert.equal(second.status, 404);
  });

  // ── database error handling ─────────────────────────────────────
  it('returns 404 (not 500) for a syntactically invalid UUID filter', async () => {
    const r = await api('GET', '/api/tickets?category_id=not-a-uuid', { token: tokenFor(admin) });
    assert.ok(r.status === 404 || r.status === 400, `unexpected status ${r.status}`);
  });

  it('does not leak SQL or connection strings on a server error', async () => {
    const r = await api('GET', '/api/tickets?page=1&category_id=not-a-uuid', { token: tokenFor(admin) });
    const text = JSON.stringify(r.body || {});
    assert.ok(!text.includes('SELECT'), 'leaked SQL');
    assert.ok(!text.includes('postgres://'), 'leaked connection string');
    assert.ok(!text.includes('pg_'), 'leaked driver internals');
  });

  // ── self-service profile & account settings ────────────────────
  let profileToken;
  const profilePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

  it('requires authentication for profile endpoints', async () => {
    assert.equal((await api('GET', '/api/profile')).status, 401);
    assert.equal((await api('GET', '/api/profile/photo')).status, 401);
  });

  it('returns the caller profile without secrets or storage paths', async () => {
    const r = await api('GET', '/api/profile', { token: profileToken });
    assert.equal(r.status, 200);
    assert.equal(r.body.id, profileAdmin.id);
    assert.equal(r.body.role, 'admin');
    assert.equal(r.body.password_hash, undefined);
    assert.equal(r.body.avatar_path, undefined);
    assert.equal(r.body.preferences.email_notifications, true);
  });

  it('updates only the caller even when another user id is supplied', async () => {
    const r = await api('PATCH', '/api/profile', {
      token: profileToken,
      body: {
        user_id: admin.id,
        role: 'customer',
        full_name: `IT Profile ${RUN_ID}`,
        email: email('profile-new'),
        username: `itprofile${RUN_ID}`,
        phone: '+61 2 1234 5678',
        job_title: 'Support lead',
        bio: 'Profile integration fixture',
      },
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.user.full_name, `IT Profile ${RUN_ID}`);
    assert.equal(r.body.user.username, `itprofile${RUN_ID}`);
    assert.equal(r.body.user.role, 'admin', 'caller must not be able to change their role');
    assert.ok(r.body.token, 'fresh token must be returned for updated claims');

    const untouched = await api('GET', '/api/auth/me', { token: tokenFor(admin) });
    assert.equal(untouched.body.full_name, `IT admin ${RUN_ID}`);
  });

  it('rejects invalid profile changes with a 400', async () => {
    const r = await api('PATCH', '/api/profile', {
      token: profileToken, body: { full_name: 'x', email: 'not-an-email' },
    });
    assert.equal(r.status, 400);
  });

  it('updates preferences and reflects them in /auth/me', async () => {
    const r = await api('PATCH', '/api/profile/preferences', {
      token: profileToken,
      body: {
        email_notifications: false,
        notify_sla_breach: false,
        timezone: 'Australia/Sydney',
        locale: 'en-AU',
        session_timeout_minutes: 60,
      },
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.preferences.email_notifications, false);
    assert.equal(r.body.timezone, 'Australia/Sydney');

    const me = await api('GET', '/api/auth/me', { token: profileToken });
    assert.equal(me.body.preferences.session_timeout_minutes, 60);
    assert.equal(me.body.timezone, 'Australia/Sydney');
  });

  it('enforces the per-account session timeout on older tokens', async () => {
    const stale = agedToken(profileAdmin, 61 * 60);
    const r = await api('GET', '/api/profile', { token: stale });
    assert.equal(r.status, 401);
  });

  it('rejects a wrong current password and a weak replacement', async () => {
    const wrong = await api('PATCH', '/api/profile/password', {
      token: profileToken,
      body: { current_password: 'WrongPassword123!', new_password: 'NewPassword123!', confirm_password: 'NewPassword123!' },
    });
    assert.equal(wrong.status, 401);

    const weak = await api('PATCH', '/api/profile/password', {
      token: profileToken,
      body: { current_password: 'Integration123!', new_password: 'short', confirm_password: 'short' },
    });
    assert.equal(weak.status, 400);
  });

  it('changes the password, keeps this device signed in and invalidates older tokens', async () => {
    const oldToken = tokenFor(profileAdmin);
    const r = await api('PATCH', '/api/profile/password', {
      token: oldToken,
      body: {
        current_password: 'Integration123!',
        new_password: 'ChangedProfile123!',
        confirm_password: 'ChangedProfile123!',
      },
    });
    assert.equal(r.status, 200);
    assert.ok(r.body.token, 'current device receives a new token');

    assert.equal((await api('GET', '/api/profile', { token: oldToken })).status, 401);
    assert.equal((await api('GET', '/api/profile', { token: r.body.token })).status, 200);
    profileToken = r.body.token;
  });

  it('uploads, serves and removes a profile photo', async () => {
    const form = new FormData();
    form.append('photo', new Blob([profilePng], { type: 'image/png' }), 'me.png');
    const uploaded = await apiForm('PUT', '/api/profile/photo', { token: profileToken, form });
    assert.equal(uploaded.status, 200);
    assert.equal(uploaded.body.has_avatar, true);

    const image = await fetch(`${baseUrl}/api/profile/photo`, {
      headers: { Authorization: `Bearer ${profileToken}` },
    });
    assert.equal(image.status, 200);
    assert.match(image.headers.get('content-type'), /image\/png/);
    assert.match(image.headers.get('cache-control'), /no-store/);
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), profilePng);

    const fake = new FormData();
    fake.append('photo', new Blob(['not an image'], { type: 'image/png' }), 'fake.png');
    assert.equal((await apiForm('PUT', '/api/profile/photo', { token: profileToken, form: fake })).status, 400);

    const removed = await api('DELETE', '/api/profile/photo', { token: profileToken });
    assert.equal(removed.status, 200);
    assert.equal(removed.body.has_avatar, false);
    assert.equal((await api('GET', '/api/profile/photo', { token: profileToken })).status, 404);
  });

  it('revokes older sessions and keeps the current one alive with a new token', async () => {
    const oldToken = profileToken;
    const r = await api('POST', '/api/profile/sessions/revoke-others', { token: oldToken });
    assert.equal(r.status, 200);
    assert.ok(r.body.token);
    assert.equal((await api('GET', '/api/profile', { token: oldToken })).status, 401);
    assert.equal((await api('GET', '/api/profile', { token: r.body.token })).status, 200);
  });

  // ── CSAT surveys ─────────────────────────────────────────────────
  // These tests use their own tickets so they cannot be affected by the
  // status changes performed in the ticket tests above.
  const createSurveyTicket = async (label) => {
    const { rows } = await pool.query(
      `INSERT INTO tickets(subject,description,category_id,priority,status,created_by)
       VALUES ($1,'csat integration fixture',$2,'medium','in_progress',$3)
       RETURNING id,ticket_number`,
      [`CSAT ${label} ${RUN_ID}`, category.id, customerA.id]
    );
    ids.tickets.push(rows[0].id);
    return rows[0];
  };

  const resolve = (t) => api('PATCH', `/api/tickets/${t.id}/status`,
    { token: tokenFor(admin), body: { status: 'resolved' } });

  it('creates exactly one survey with a secure token when a ticket is resolved', async () => {
    const t = await createSurveyTicket('create');
    assert.equal((await resolve(t)).status, 200);
    assert.equal((await resolve(t)).status, 200); // repeated/no-op transition

    const { rows } = await pool.query('SELECT * FROM ticket_surveys WHERE ticket_id=$1', [t.id]);
    assert.equal(rows.length, 1, 'one survey per ticket even after re-resolution');
    assert.match(rows[0].token, /^[0-9a-f]{64}$/);
    assert.equal(rows[0].customer_id, customerA.id);
    assert.equal(rows[0].rating, null);
    assert.equal(rows[0].submitted_at, null);
    assert.ok(rows[0].expires_at instanceof Date);
    assert.equal(rows[0].created_at instanceof Date, true);
    assert.equal(rows[0].updated_at instanceof Date, true);
  });

  it('queues one ticket.status_changed event with the customer and survey URL', async () => {
    const env = require('../src/config/env');
    const t = await createSurveyTicket('webhook');
    const originalStatusUrl = env.webhookUrls['ticket.status_changed'];
    const originalSurveyUrl = env.webhookUrls['ticket.survey_requested'];
    env.webhookUrls['ticket.status_changed'] = 'https://8.8.8.8/hook/status';
    env.webhookUrls['ticket.survey_requested'] = 'https://8.8.8.8/hook/survey';
    try {
      assert.equal((await resolve(t)).status, 200);
      const { rows } = await pool.query(
        `SELECT event_type,payload FROM webhook_events
          WHERE ticket_id=$1 AND event_type='ticket.status_changed'`, [t.id]
      );
      assert.equal(rows.length, 1);
      const { rows: stored } = await pool.query('SELECT token FROM ticket_surveys WHERE ticket_id=$1', [t.id]);
      const payload = rows[0].payload;
      assert.equal(payload.event, 'ticket.status_changed');
      assert.equal(payload.ticket.ticket_number, t.ticket_number);
      assert.equal(payload.ticket.status, 'resolved');
      assert.equal(payload.from, 'in_progress');
      assert.equal(payload.to, 'resolved');
      assert.equal(payload.survey_url, `${env.surveyBaseUrl}/survey?token=${stored[0].token}`);
      assert.equal(Object.hasOwn(payload, 'survey_token'), false);
      assert.equal(payload.customer.id, customerA.id);
      assert.equal(payload.customer.name, customerA.full_name);
      assert.equal(payload.customer.email, customerA.email);

      const { rows: legacy } = await pool.query(
        `SELECT id FROM webhook_events
          WHERE ticket_id=$1 AND event_type='ticket.survey_requested'`, [t.id]
      );
      assert.equal(legacy.length, 0, 'no separate survey email event');
    } finally {
      env.webhookUrls['ticket.status_changed'] = originalStatusUrl;
      env.webhookUrls['ticket.survey_requested'] = originalSurveyUrl;
    }
  });

  it('serves safe public survey details and rejects invalid or missing tokens', async () => {
    const t = await createSurveyTicket('details');
    await resolve(t);
    const { rows } = await pool.query('SELECT token FROM ticket_surveys WHERE ticket_id=$1', [t.id]);
    const token = rows[0].token;

    const ok = await api('GET', `/api/surveys/${token}`);
    assert.equal(ok.status, 200);
    assert.equal(ok.body.survey.ticket_number, t.ticket_number);
    assert.equal(ok.body.survey.status, 'pending');
    assert.equal(ok.body.survey.question, 'How satisfied were you with the support you received?');
    assert.ok(!JSON.stringify(ok.body).includes(token));
    assert.ok(!JSON.stringify(ok.body).includes(customerA.email));

    assert.equal((await api('GET', '/api/surveys/nope')).status, 404);
    assert.equal((await api('GET', `/api/surveys/${'x'.repeat(64)}`)).status, 404);
  });

  it('accepts one submission and rejects duplicates, bad ratings and expired links', async () => {
    const t = await createSurveyTicket('submit');
    await resolve(t);
    const { rows } = await pool.query('SELECT * FROM ticket_surveys WHERE ticket_id=$1', [t.id]);
    const token = rows[0].token;

    const bad = await api('POST', `/api/surveys/${token}/submit`, { body: { rating: 9 } });
    assert.equal(bad.status, 400);

    const submitted = await api('POST', `/api/surveys/${token}/submit`,
      { body: { rating: 4, feedback: '  Fast and friendly.  ' } });
    assert.equal(submitted.status, 200);
    assert.equal(submitted.body.survey.status, 'submitted');

    const duplicate = await api('POST', `/api/surveys/${token}/submit`,
      { body: { rating: 1, feedback: 'overwrite attempt' } });
    assert.equal(duplicate.status, 200);
    assert.equal(duplicate.body.already_submitted, true);
    assert.equal(duplicate.body.survey.rating, 4);

    const { rows: after } = await pool.query('SELECT rating,feedback FROM ticket_surveys WHERE ticket_id=$1', [t.id]);
    assert.equal(after[0].rating, 4);
    assert.equal(after[0].feedback, 'Fast and friendly.');

    // Expiry is enforced at request time, so no waiting is needed.
    await pool.query('UPDATE ticket_surveys SET submitted_at=NULL,rating=NULL WHERE ticket_id=$1', [t.id]);
    await pool.query('UPDATE ticket_surveys SET expires_at=NOW() - INTERVAL \'1 minute\' WHERE ticket_id=$1', [t.id]);
    assert.equal((await api('GET', `/api/surveys/${token}`)).status, 410);
    assert.equal((await api('POST', `/api/surveys/${token}/submit`, { body: { rating: 5 } })).status, 410);
  });

  it('protects admin CSAT analytics and list endpoints', async () => {
    assert.equal((await api('GET', '/api/admin/surveys/analytics')).status, 401);
    assert.equal((await api('GET', '/api/admin/surveys/analytics', { token: tokenFor(agentX) })).status, 403);
    assert.equal((await api('GET', '/api/admin/surveys', { token: tokenFor(customerA) })).status, 403);

    const analytics = await api('GET', '/api/admin/surveys/analytics', { token: tokenFor(admin) });
    assert.equal(analytics.status, 200);
    assert.ok(analytics.body.total_submitted >= 1);
    assert.ok(analytics.body.average_rating >= 1 && analytics.body.average_rating <= 5);
    assert.ok(analytics.body.csat_percentage >= 0 && analytics.body.csat_percentage <= 100);
    assert.equal(analytics.body.distribution.length, 5);
    assert.ok(Array.isArray(analytics.body.recent_feedback));
    assert.ok(!JSON.stringify(analytics.body).includes('token'));

    const list = await api('GET', '/api/admin/surveys?status=submitted&rating=4', { token: tokenFor(admin) });
    assert.equal(list.status, 200);
    assert.ok(Array.isArray(list.body.data));
    assert.ok(list.body.total >= 1);
    for (const row of list.body.data) {
      assert.equal(row.status, 'submitted');
      assert.equal(row.rating, 4);
      assert.ok(!('token' in row));
    }

    assert.equal((await api('GET', '/api/admin/surveys?status=bogus', { token: tokenFor(admin) })).status, 400);
    assert.equal((await api('GET', `/api/admin/surveys/${crypto.randomUUID()}`, { token: tokenFor(admin) })).status, 404);
  });
});
