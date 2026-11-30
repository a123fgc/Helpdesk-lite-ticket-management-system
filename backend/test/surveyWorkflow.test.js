const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
require('./helpers/testEnv');

const db = require('../src/config/db');
const env = require('../src/config/env');
const logger = require('../src/utils/logger');
const tickets = require('../src/modules/tickets/tickets.service');

const TOKEN = 'b'.repeat(64);
const URL = 'https://8.8.8.8/hook/make';
const originalQuery = db.query;
const originalWarn = logger.warn;
const originalUrls = { ...env.webhookUrls };

const oldTicket = {
  id: 't-1', ticket_number: 42, subject: 'Printer broken', description: 'It jams',
  category_id: 'c-1', priority: 'high', status: 'in_progress',
  created_by: 'u-1', assigned_to: 'a-1', created_at: new Date(), updated_at: new Date(),
};
const resolvedTicket = { ...oldTicket, status: 'resolved', resolved_at: new Date() };
const surveyRow = { id: 's-1', ticket_id: 't-1', customer_id: 'u-1', token: TOKEN, created_at: new Date() };
const customer = { id: 'u-1', full_name: 'Jane Customer', email: 'jane@example.com' };
const user = { sub: 'a-1', role: 'agent', name: 'Alex Agent' };

beforeEach(() => {
  env.webhookUrls['ticket.resolved'] = URL;
  env.webhookUrls['ticket.survey_requested'] = URL;
  logger.warn = () => {};
});

afterEach(() => {
  db.query = originalQuery;
  logger.warn = originalWarn;
  Object.assign(env.webhookUrls, originalUrls);
});

/**
 * Minimal SQL-level fake. The service only needs these shapes; no real
 * database is touched, so the suite runs everywhere.
 */
function stubDb({ current = oldTicket, failSurvey = false, failWebhook = false } = {}) {
  const calls = [];
  db.query = async (text, params) => {
    calls.push({ text, params });
    if (/SELECT \* FROM tickets WHERE id/.test(text)) return { rows: [{ ...current }] };
    if (/UPDATE tickets/.test(text)) return { rows: [{ ...resolvedTicket }] };
    if (/INSERT INTO audit_log/.test(text)) return { rows: [] };
    if (/INSERT INTO ticket_surveys/.test(text)) {
      if (failSurvey) throw new Error('survey db unavailable');
      return { rows: [{ ...surveyRow }] };
    }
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

describe('resolution -> CSAT invitation workflow', () => {
  it('creates one survey and queues both events with the stored token', async () => {
    const calls = stubDb();
    const result = await tickets.changeStatus({ user, id: 't-1', newStatus: 'resolved' });

    assert.equal(result.status, 'resolved');
    assert.equal(calls.filter((c) => /INSERT INTO ticket_surveys/.test(c.text)).length, 1);

    const events = queued(calls);
    // ticket.status_changed is the pre-existing event; both survey events are
    // new and must coexist with it.
    assert.deepEqual(events.map((e) => e.type),
      ['ticket.status_changed', 'ticket.resolved', 'ticket.survey_requested']);

    const resolved = events.find((e) => e.type === 'ticket.resolved').payload;
    assert.equal(resolved.event, 'ticket.resolved');
    assert.equal(resolved.survey_token, TOKEN, 'existing integration must get the stored token');
    assert.equal(resolved.ticket.ticket_number, 42);

    const invitation = events.find((e) => e.type === 'ticket.survey_requested').payload;
    assert.equal(invitation.event, 'ticket.survey_requested');
    assert.equal(invitation.survey_token, TOKEN);
    assert.equal(invitation.survey_url, `http://localhost:5173/survey?token=${TOKEN}`);
    assert.equal(invitation.ticket.ticket_number, 42);
    assert.equal(invitation.customer.name, 'Jane Customer');
    assert.equal(invitation.customer.email, 'jane@example.com');
    assert.equal(invitation.actor_name, 'Alex Agent');
  });

  it('does not send a second invitation when an already resolved ticket is saved again', async () => {
    const calls = stubDb({ current: { ...oldTicket, status: 'resolved' } });
    await tickets.changeStatus({ user, id: 't-1', newStatus: 'resolved' });
    assert.equal(calls.filter((c) => /INSERT INTO ticket_surveys/.test(c.text)).length, 0);
    assert.equal(queued(calls).length, 0);
  });

  it('never blocks resolution when survey creation fails', async () => {
    const calls = stubDb({ failSurvey: true });
    const result = await tickets.changeStatus({ user, id: 't-1', newStatus: 'resolved' });
    assert.equal(result.status, 'resolved');
    const events = queued(calls);
    assert.deepEqual(events.map((e) => e.type), ['ticket.status_changed', 'ticket.resolved']);
    const resolved = events.find((e) => e.type === 'ticket.resolved').payload;
    assert.equal(resolved.survey_token, undefined);
  });

  it('never blocks resolution when the webhook queue fails', async () => {
    const calls = stubDb({ failWebhook: true });
    const result = await tickets.changeStatus({ user, id: 't-1', newStatus: 'resolved' });
    assert.equal(result.status, 'resolved');
    assert.equal(calls.filter((c) => /UPDATE tickets/.test(c.text)).length, 1);
  });
});
