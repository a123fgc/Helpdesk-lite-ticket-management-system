const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
require('./helpers/testEnv');

const db = require('../src/config/db');
const env = require('../src/config/env');
const logger = require('../src/utils/logger');
const tickets = require('../src/modules/tickets/tickets.service');
const surveys = require('../src/modules/surveys/surveys.service');

const TOKEN = 'b'.repeat(64);
const HOOK_URL = 'https://8.8.8.8/hook/make';
const originalQuery = db.query;
const originalWarn = logger.warn;
const originalUrls = { ...env.webhookUrls };

const oldTicket = {
  id: 't-1', ticket_number: 42, subject: 'Printer broken', description: 'It jams',
  category_id: 'c-1', priority: 'high', status: 'in_progress',
  created_by: 'u-1', assigned_to: 'a-1', created_at: new Date(), updated_at: new Date(),
};
const surveyRow = { id: 's-1', ticket_id: 't-1', customer_id: 'u-1', token: TOKEN, created_at: new Date() };
const customer = { id: 'u-1', full_name: 'Jane Customer', email: 'jane@example.com' };
const user = { sub: 'a-1', role: 'agent', name: 'Alex Agent' };

beforeEach(() => {
  env.webhookUrls['ticket.status_changed'] = HOOK_URL;
  env.webhookUrls['ticket.resolved'] = HOOK_URL;
  env.webhookUrls['ticket.survey_requested'] = HOOK_URL;
  logger.warn = () => {};
});

afterEach(() => {
  db.query = originalQuery;
  logger.warn = originalWarn;
  Object.assign(env.webhookUrls, originalUrls);
});

/**
 * Minimal SQL-level fake. The services only need these shapes; no real
 * database is touched, so the suite runs everywhere.
 */
function stubDb({ status = 'in_progress', failSurvey = false, failWebhook = false, existingSurvey = null, counter = null } = {}) {
  const calls = [];
  const state = { status };
  db.query = async (text, params) => {
    calls.push({ text, params });
    if (/SELECT \* FROM tickets WHERE id/.test(text)) return { rows: [{ ...oldTicket, status: state.status }] };
    if (/UPDATE tickets/.test(text)) {
      state.status = params[0];
      return { rows: [{ ...oldTicket, status: params[0], ...(params[0] === 'resolved' ? { resolved_at: new Date() } : {}) }] };
    }
    if (/INSERT INTO audit_log/.test(text)) return { rows: [] };
    if (/INSERT INTO ticket_surveys/.test(text)) {
      if (counter) counter.inserts += 1;
      if (failSurvey) throw new Error('survey db unavailable');
      // A real database suppresses this insert via the unique ticket_id key.
      return { rows: existingSurvey ? [] : [{ ...surveyRow }] };
    }
    if (/SELECT \* FROM ticket_surveys/.test(text)) return { rows: existingSurvey ? [existingSurvey] : [] };
    if (/SELECT id,full_name,email FROM users/.test(text)) return { rows: [customer] };
    if (/LEFT JOIN users c ON/.test(text)) return { rows: [{
      created_by_name: customer.full_name,
      created_by_email: customer.email,
      assigned_to_name: user.name,
      category_name: 'Hardware',
    }] };
    if (/INSERT INTO webhook_events/.test(text)) {
      if (failWebhook) throw new Error('webhook db unavailable');
      return { rows: [{ id: `ev-${calls.length}` }] };
    }
    return { rows: [], rowCount: 0 };
  };
  return calls;
}

function queued(calls) {
  return calls.filter((c) => /INSERT INTO webhook_events/.test(c.text))
    .map((c) => ({ type: c.params[0], payload: c.params[2] }));
}

describe('resolution -> single resolution + CSAT email event', () => {
  it('creates one survey and puts the URL and customer in ticket.status_changed', async () => {
    const calls = stubDb();
    const result = await tickets.changeStatus({ user, id: 't-1', newStatus: 'resolved' });

    assert.equal(result.status, 'resolved');
    assert.equal(calls.filter((c) => /INSERT INTO ticket_surveys/.test(c.text)).length, 1);
    assert.match(calls.find((c) => /INSERT INTO ticket_surveys/.test(c.text)).text,
      /ON CONFLICT \(ticket_id\) DO NOTHING/);

    const events = queued(calls);
    // One resolution email comes from status_changed; ticket.resolved stays for
    // legacy integrations. No separate survey invitation event is emitted.
    assert.deepEqual(events.map((e) => e.type), ['ticket.status_changed', 'ticket.resolved']);

    const status = events.find((e) => e.type === 'ticket.status_changed').payload;
    assert.equal(status.event, 'ticket.status_changed');
    assert.equal(status.ticket.ticket_number, 42);
    assert.equal(status.ticket.subject, 'Printer broken');
    assert.equal(status.ticket.status, 'resolved');
    assert.equal(status.from, 'in_progress');
    assert.equal(status.to, 'resolved');
    assert.equal(status.actor, 'a-1');
    assert.equal(status.actor_name, 'Alex Agent');
    assert.deepEqual(status.customer, { id: 'u-1', name: 'Jane Customer', email: 'jane@example.com' });
    assert.equal(status.survey_id, 's-1');
    assert.equal(status.survey_url, `http://localhost:5173/survey?token=${TOKEN}`);
    assert.equal(Object.hasOwn(status, 'survey_token'), false, 'raw token must not be a separate field');

    const parsed = new URL(status.survey_url);
    assert.equal(parsed.pathname, '/survey');
    assert.equal(surveys.isValidToken(parsed.searchParams.get('token')), true);

    const resolved = events.find((e) => e.type === 'ticket.resolved').payload;
    assert.equal(resolved.survey_token, TOKEN, 'legacy integration still gets the stored token');
  });

  it('keeps the original payload shape for non-resolved status changes', async () => {
    const calls = stubDb({ status: 'waiting_on_customer' });
    await tickets.changeStatus({ user, id: 't-1', newStatus: 'in_progress' });

    const events = queued(calls);
    assert.deepEqual(events.map((e) => e.type), ['ticket.status_changed']);
    const status = events[0].payload;
    assert.equal(status.to, 'in_progress');
    assert.equal(status.customer, undefined);
    assert.equal(status.survey_url, undefined);
    assert.equal(status.survey_id, undefined);
    assert.equal(calls.filter((c) => /ticket_surveys/.test(c.text)).length, 0);
  });

  it('does not emit a duplicate event for a no-op status update', async () => {
    const calls = stubDb({ status: 'resolved' });
    await tickets.changeStatus({ user, id: 't-1', newStatus: 'resolved' });
    assert.equal(queued(calls).length, 0);
    assert.equal(calls.filter((c) => /INSERT INTO ticket_surveys/.test(c.text)).length, 0);
  });

  it('reuses the original survey record and URL after a reopen + re-resolve', async () => {
    const counter = { inserts: 0 };
    let calls = stubDb({ counter });
    await tickets.changeStatus({ user, id: 't-1', newStatus: 'resolved' });

    calls = stubDb({ status: 'resolved', counter });
    await tickets.changeStatus({ user, id: 't-1', newStatus: 'in_progress' });

    calls = stubDb({ counter, existingSurvey: { ...surveyRow, created: false } });
    await tickets.changeStatus({ user, id: 't-1', newStatus: 'resolved' });

    assert.equal(counter.inserts, 2, 'one attempted insert per resolution, suppressed by the unique key');
    assert.ok(calls.some((c) => /SELECT \* FROM ticket_surveys/.test(c.text)), 'existing row must be read');
    const status = queued(calls).find((e) => e.type === 'ticket.status_changed').payload;
    assert.equal(status.survey_url, `http://localhost:5173/survey?token=${TOKEN}`);
    assert.equal(status.survey_id, 's-1');
  });

  it('never blocks resolution when survey creation fails', async () => {
    const calls = stubDb({ failSurvey: true });
    const result = await tickets.changeStatus({ user, id: 't-1', newStatus: 'resolved' });
    assert.equal(result.status, 'resolved');
    const events = queued(calls);
    assert.deepEqual(events.map((e) => e.type), ['ticket.status_changed', 'ticket.resolved']);
    const status = events.find((e) => e.type === 'ticket.status_changed').payload;
    assert.equal(status.survey_url, undefined);
    assert.equal(events.find((e) => e.type === 'ticket.resolved').payload.survey_token, undefined);
  });

  it('never blocks resolution when the webhook queue fails', async () => {
    const calls = stubDb({ failWebhook: true });
    const result = await tickets.changeStatus({ user, id: 't-1', newStatus: 'resolved' });
    assert.equal(result.status, 'resolved');
    assert.equal(calls.filter((c) => /UPDATE tickets/.test(c.text)).length, 1);
  });
});
