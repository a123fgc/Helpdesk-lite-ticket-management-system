const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
require('./helpers/testEnv');

const axios = require('axios');
const db = require('../src/config/db');
const env = require('../src/config/env');
const sender = require('../src/services/webhookSender');

const originalQuery = db.query;
const originalPost = axios.post;
const originalApiKey = env.makeApiKey;
const originalStatusUrl = env.webhookUrls['ticket.status_changed'];

let calls;

beforeEach(() => {
  calls = [];
  db.query = async (text, params) => {
    calls.push({ text, params });
    return { rows: [], rowCount: 0 };
  };
});

afterEach(() => {
  db.query = originalQuery;
  axios.post = originalPost;
  env.makeApiKey = originalApiKey;
  env.webhookUrls['ticket.status_changed'] = originalStatusUrl;
});

function event(overrides = {}) {
  return {
    id: 'ev-1',
    event_type: 'ticket.status_changed',
    attempts: 0,
    idempotency_key: 'status-key-1',
    target_url: 'https://8.8.8.8/hook/stale-token',
    payload: { event: 'ticket.status_changed', ticket: { id: 't-1' } },
    ...overrides,
  };
}

function failureUpdate() {
  const call = calls.find((c) => /SET attempts=/.test(c.text));
  assert.ok(call, 'expected a failure UPDATE');
  return call;
}

function httpError(status) {
  const err = new Error('request failed');
  err.response = { status };
  return err;
}

describe('attemptDelivery — external response handling', () => {
  it('sends x-make-apikey and the current env URL, then marks the event delivered', async () => {
    const currentUrl = 'https://8.8.8.8/hook/fresh-token';
    env.webhookUrls['ticket.status_changed'] = currentUrl;
    env.makeApiKey = 'test-make-key';

    let posted;
    axios.post = async (url, body, config) => {
      posted = { url, body, config };
      return { status: 200 };
    };
    db.query = async (text, params) => {
      calls.push({ text, params });
      if (/SET target_url=/.test(text)) return { rows: [{ ...event(), target_url: params[0] }] };
      if (/status='delivered'/.test(text)) return { rowCount: 1 };
      return { rows: [] };
    };

    assert.equal(await sender.attemptDelivery(event()), true);
    assert.equal(posted.url, currentUrl, 'stored URL must be replaced by the env URL');
    assert.equal(posted.config.headers['x-make-apikey'], 'test-make-key');
    assert.equal(posted.config.headers['X-Signature'], sender.sign(posted.body));
    assert.ok(calls.some((c) => /SET target_url=/.test(c.text)), 'URL refresh must be persisted');
    assert.ok(calls.some((c) => /status='delivered'/.test(c.text)), 'status must reflect HTTP 200');
  });

  it('does not send x-make-apikey when no key is configured', async () => {
    env.makeApiKey = undefined;
    env.webhookUrls['ticket.status_changed'] = event().target_url;
    let headers;
    axios.post = async (_url, _body, config) => { headers = config.headers; return { status: 204 }; };
    db.query = async (text, params) => { calls.push({ text, params }); return { rowCount: 1 }; };

    assert.equal(await sender.attemptDelivery(event()), true);
    assert.equal(Object.prototype.hasOwnProperty.call(headers, 'x-make-apikey'), false);
  });

  it('records email_sent_at when a resolved status_changed email is delivered without creating surveys', async () => {
    env.webhookUrls['ticket.status_changed'] = 'https://8.8.8.8/hook/status';
    env.makeApiKey = undefined;
    let posted;
    axios.post = async (url, body, config) => { posted = { url, body, config }; return { status: 200 }; };
    db.query = async (text, params) => {
      calls.push({ text, params });
      if (/status='delivered'/.test(text)) return { rowCount: 1 };
      return { rows: [] };
    };

    const resolved = event({
      payload: {
        event: 'ticket.status_changed',
        survey_id: 's-1',
        survey_url: 'https://site.example/survey?token=abc',
        customer: { id: 'u-1', name: 'Jane', email: 'jane@example.com' },
        ticket: { id: 't-1' },
      },
    });
    assert.equal(await sender.attemptDelivery(resolved), true);

    const sent = calls.find((c) => /UPDATE ticket_surveys/.test(c.text));
    assert.ok(sent, 'the delivered email must be recorded against the survey');
    assert.match(sent.text, /email_sent_at=COALESCE\(email_sent_at,NOW\(\)\)/);
    assert.equal(sent.params[0], 's-1');
    assert.equal(calls.some((c) => /INSERT INTO ticket_surveys/.test(c.text)), false,
      'delivery/retry must never create a new survey row');
    const body = JSON.parse(posted.body);
    assert.equal(body.survey_url, 'https://site.example/survey?token=abc');
    assert.deepEqual(body.customer, { id: 'u-1', name: 'Jane', email: 'jane@example.com' });
  });

  for (const status of [400, 401, 403, 404, 410]) {
    it(`does not retry permanent HTTP ${status}`, async () => {
      env.webhookUrls['ticket.status_changed'] = event().target_url;
      axios.post = async () => { throw httpError(status); };
      db.query = async (text, params) => { calls.push({ text, params }); return { rowCount: 1 }; };

      assert.equal(await sender.attemptDelivery(event()), false);
      const update = failureUpdate().params;
      assert.equal(update[1], 'failed');
      assert.equal(update[2], `HTTP ${status}`);
      assert.equal(update[3], null, 'no next retry may be scheduled');
      assert.equal(update[4], 'permanent');
    });
  }

  for (const error of [httpError(429), httpError(500), httpError(503), Object.assign(new Error('socket'), { code: 'ECONNRESET' })]) {
    it(`retries transient error ${error.response ? error.response.status : error.code} with backoff`, async () => {
      env.webhookUrls['ticket.status_changed'] = event().target_url;
      axios.post = async () => { throw error; };
      db.query = async (text, params) => { calls.push({ text, params }); return { rowCount: 1 }; };

      assert.equal(await sender.attemptDelivery(event()), false);
      const update = failureUpdate().params;
      assert.equal(update[1], 'pending');
      assert.ok(update[3] instanceof Date, 'a future retry must be scheduled');
      assert.ok(update[3].getTime() > Date.now());
      assert.equal(update[4], 'transient');
    });
  }
});

describe('idempotency and duplicate protection', () => {
  const ticket = { id: 't-1', ticket_number: 7 };
  const meta = { from: 'open', to: 'in_progress', actor: 'u-1' };

  it('derives a stable key per logical event, not a random one', () => {
    const now = 1_700_000_000_000;
    const a = sender.stableIdempotencyKey('ticket.status_changed', ticket, meta, now);
    assert.equal(a, sender.stableIdempotencyKey('ticket.status_changed', ticket, meta, now));
    assert.notEqual(a, sender.stableIdempotencyKey('ticket.status_changed', ticket, { ...meta, to: 'resolved' }, now));
    assert.equal(a, sender.stableIdempotencyKey('ticket.status_changed', ticket, { ...meta, idempotencyKey: a }, now));
  });

  it('queues the same event once using ON CONFLICT DO NOTHING', async () => {
    env.webhookUrls['ticket.status_changed'] = 'https://8.8.8.8/hook/current';
    let insertCount = 0;
    db.query = async (text, params) => {
      calls.push({ text, params });
      if (/INSERT INTO webhook_events/.test(text)) {
        insertCount++;
        return insertCount === 1 ? { rows: [{ id: 'ev-1' }] } : { rows: [] };
      }
      return { rows: [] };
    };

    const first = await sender.queueWebhook('ticket.status_changed', ticket, meta);
    const second = await sender.queueWebhook('ticket.status_changed', ticket, meta);
    assert.ok(first);
    assert.equal(second, null, 'duplicate must not create a second row');
    assert.equal(insertCount, 2, 'second insert is attempted but suppressed by the DB');
    for (const call of calls.filter((c) => /INSERT INTO/.test(c.text))) {
      assert.match(call.text, /ON CONFLICT \(idempotency_key\) DO NOTHING/);
      assert.equal(call.params[4], first.idempotency_key || sender.stableIdempotencyKey('ticket.status_changed', ticket, meta));
    }
  });
});

describe('worker claims', () => {
  it('claims due rows atomically with a lease and SKIP LOCKED', async () => {
    db.query = async (text, params) => { calls.push({ text, params }); return { rows: [event()] }; };
    const rows = await sender.claimPendingWebhooks();
    assert.equal(rows.length, 1);
    assert.match(calls[0].text, /FOR UPDATE SKIP LOCKED/);
    assert.match(calls[0].text, /lease_until/);
    assert.equal(calls[0].params[1], env.webhookClaimLeaseSeconds);
  });
});

describe('manual resend', () => {
  it('resets attempts and returns delivered when Make accepts the retry', async () => {
    env.webhookUrls['ticket.status_changed'] = event().target_url;
    db.query = async (text, params) => {
      calls.push({ text, params });
      if (/FOR UPDATE SKIP LOCKED/.test(text)) return { rows: [{ ...event(), status: 'failed', attempts: 5 }] };
      if (/status='delivered'/.test(text)) return { rowCount: 1 };
      return { rows: [] };
    };
    axios.post = async () => ({ status: 200 });

    assert.deepEqual(await sender.resendEvent('ev-1'), { id: 'ev-1', delivered: true, status: 'delivered' });
    assert.ok(calls.some((c) => /attempts=0/.test(c.text) && /status='pending'/.test(c.text) && /FOR UPDATE SKIP LOCKED/.test(c.text)));
  });

  it('rejects an event that is not failed', async () => {
    db.query = async (text, params) => {
      calls.push({ text, params });
      if (/FOR UPDATE SKIP LOCKED/.test(text)) return { rows: [] };
      if (/SELECT status, lease_until/.test(text)) return { rows: [{ status: 'delivered', lease_until: null }] };
      return { rows: [] };
    };
    await assert.rejects(() => sender.resendEvent('ev-1'), (e) => e.status === 409);
  });

  it('returns 404 for an unknown event', async () => {
    db.query = async (text, params) => { calls.push({ text, params }); return { rows: [] }; };
    await assert.rejects(() => sender.resendEvent('missing'), (e) => e.status === 404);
  });

  it('reports the real external failure instead of pretending success', async () => {
    env.webhookUrls['ticket.status_changed'] = event().target_url;
    db.query = async (text, params) => {
      calls.push({ text, params });
      if (/FOR UPDATE SKIP LOCKED/.test(text)) return { rows: [{ ...event(), status: 'failed', attempts: 5 }] };
      if (/SET attempts=/.test(text)) return { rowCount: 1 };
      if (/SELECT status, last_error/.test(text)) return { rows: [{ status: 'failed', last_error: 'HTTP 410' }] };
      return { rows: [] };
    };
    axios.post = async () => { throw httpError(410); };

    const result = await sender.resendEvent('ev-1');
    assert.equal(result.delivered, false);
    assert.equal(result.status, 'failed');
    assert.match(result.error, /HTTP 410/);
  });
});

describe('admin redaction', () => {
  it('masks token-bearing URLs and does not echo raw secrets via safeError', () => {
    const masked = sender.redactUrl('https://hook.us2.make.com/abcdefghijklmnop');
    assert.match(masked, /^https:\/\/hook\.us2\.make\.com\/\*\*\*\//);
    assert.ok(!masked.includes('abcdefghijklmnop'));
    assert.equal(sender.safeError(new Error('post https://hook.us2.make.com/secret-token failed')), 'post [url] failed');
  });
});
