const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
require('./helpers/testEnv');

const db = require('../src/config/db');
const env = require('../src/config/env');
const svc = require('../src/modules/surveys/surveys.service');
const { redactPayload } = require('../src/modules/webhooks/webhooks.service');

const TOKEN = 'a'.repeat(64);
const LEGACY_TOKEN = 'tok_3f1c9a2e-1111-4222-8333-444455556666';

const originalQuery = db.query;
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
  env.surveyTokenTtlHours = 168;
  env.surveyFeedbackMaxLength = 5000;
});

function respond(matcher, rows) {
  db.query = async (text, params) => {
    calls.push({ text, params });
    if (matcher(text)) return { rows, rowCount: rows.length };
    return { rows: [], rowCount: 0 };
  };
}

function pendingRow(overrides = {}) {
  return {
    id: 's-1', ticket_id: 't-1', rating: null, feedback: null,
    expires_at: null, submitted_at: null, created_at: new Date(),
    ticket_number: 42, subject: 'Printer broken',
    ...overrides,
  };
}

describe('survey token validation', () => {
  it('accepts a 64-char hex token and a legacy tok_<uuid> link', () => {
    assert.equal(svc.isValidToken(TOKEN), true);
    assert.equal(svc.isValidToken('A'.repeat(64)), true);
    assert.equal(svc.isValidToken(LEGACY_TOKEN), true);
  });

  it('rejects garbage, SQL, whitespace, oversized and non-string tokens', () => {
    for (const bad of [
      '', 'short', "a' OR 1=1 --", `${TOKEN} `, `${TOKEN}\n`,
      'x'.repeat(256), 123, null, undefined, {}, ['a'],
      `tok_${'x'.repeat(36)}`, 'tok_3f1c9a2e-1111-4222-8333-44445555666g',
    ]) {
      assert.equal(svc.isValidToken(bad), false, `accepted ${String(bad)}`);
    }
  });

  it('builds the exact public URL without double slashes', () => {
    assert.equal(svc.buildSurveyUrl(TOKEN, 'https://site.example/'), `https://site.example/survey?token=${TOKEN}`);
    assert.equal(svc.buildSurveyUrl(TOKEN, 'https://site.example/app'), `https://site.example/app/survey?token=${TOKEN}`);
  });

  it('refuses to build a URL from an invalid token or bad base URL', () => {
    assert.throws(() => svc.buildSurveyUrl('short'), (e) => e.status === 400);
    assert.throws(() => svc.buildSurveyUrl(TOKEN, 'javascript:alert(1)'));
  });
});

describe('survey input validation', () => {
  it('accepts only integer ratings from 1 to 5', () => {
    for (const good of [1, 2, 3, 4, 5, '1', ' 5 ']) assert.equal(svc.parseRating(good), Number(good));
    for (const bad of [0, 6, -1, 1.5, NaN, true, null, undefined, '5.0', 'five', {}, []]) {
      assert.throws(() => svc.parseRating(bad), (e) => e.status === 400, `accepted ${String(bad)}`);
    }
  });

  it('trims optional feedback and bounds its length', () => {
    env.surveyFeedbackMaxLength = 12;
    assert.equal(svc.parseFeedback(undefined), null);
    assert.equal(svc.parseFeedback(null), null);
    assert.equal(svc.parseFeedback('   '), null);
    assert.equal(svc.parseFeedback('  great  '), 'great');
    assert.throws(() => svc.parseFeedback('x'.repeat(13)), (e) => e.status === 400);
    assert.throws(() => svc.parseFeedback({ text: 'no' }), (e) => e.status === 400);
  });
});

describe('CSAT calculation', () => {
  it('is (4- and 5-star responses / total submitted) * 100', () => {
    assert.equal(svc.csatFromCounts(4, 3), 75);
    assert.equal(svc.csatFromCounts(3, 2), 66.67);
    assert.equal(svc.csatFromCounts(2, 2), 100);
  });

  it('returns 0 for no responses and never exceeds 100', () => {
    assert.equal(svc.csatFromCounts(0, 0), 0);
    assert.equal(svc.csatFromCounts(null, undefined), 0);
    assert.equal(svc.csatFromCounts(10, 50), 100);
  });
});

describe('public survey details', () => {
  it('returns only safe fields and never the token or customer email', async () => {
    respond((text) => /FROM ticket_surveys ts/.test(text), [pendingRow()]);
    const out = await svc.getByToken(TOKEN);
    assert.equal(out.survey.ticket_number, 42);
    assert.equal(out.survey.status, 'pending');
    assert.equal(out.survey.question, 'How satisfied were you with the support you received?');
    const json = JSON.stringify(out);
    assert.ok(!json.includes(TOKEN));
    assert.ok(!/email/i.test(json));
    assert.ok(!json.includes('customer_id'));
  });

  it('rejects an invalid token before touching the database', async () => {
    await assert.rejects(() => svc.getByToken('bad'), (e) => e.status === 404);
    assert.equal(calls.length, 0);
  });

  it('reports expired links with 410 and already answered links as submitted', async () => {
    respond(() => true, [pendingRow({ expires_at: new Date(Date.now() - 1000) })]);
    await assert.rejects(() => svc.getByToken(TOKEN), (e) => e.status === 410);

    respond(() => true, [pendingRow({ submitted_at: new Date(), rating: 5 })]);
    const out = await svc.getByToken(TOKEN);
    assert.equal(out.survey.status, 'submitted');
    assert.equal(out.survey.rating, 5);
  });
});

describe('survey submission', () => {
  it('stores the rating and trimmed feedback atomically, once', async () => {
    respond((text) => {
      if (/SELECT ts.id/.test(text)) return true;
      if (/UPDATE ticket_surveys/.test(text)) {
        return Boolean(calls.find((c) => /UPDATE ticket_surveys/.test(c.text)) || true);
      }
      return false;
    }, [pendingRow()]);
    db.query = async (text, params) => {
      calls.push({ text, params });
      if (/SELECT ts.id/.test(text)) return { rows: [pendingRow()] };
      if (/UPDATE ticket_surveys/.test(text)) {
        return { rows: [pendingRow({ rating: 4, submitted_at: new Date(), feedback: 'Helpful' })] };
      }
      return { rows: [], rowCount: 0 };
    };

    const out = await svc.submitSurvey({ token: TOKEN, rating: '4', feedback: '  Helpful  ' });
    assert.equal(out.already_submitted, undefined);
    assert.equal(out.survey.status, 'submitted');
    const update = calls.find((c) => /UPDATE ticket_surveys/.test(c.text));
    assert.match(update.text, /submitted_at IS NULL/);
    assert.match(update.text, /expires_at IS NULL OR expires_at > NOW\(\)/);
    assert.equal(update.params[0], 4);
    assert.equal(update.params[1], 'Helpful');
    assert.ok(calls.some((c) => /INSERT INTO audit_log/.test(c.text)));
  });

  it('returns the stored answer for duplicates and never overwrites it', async () => {
    db.query = async (text, params) => {
      calls.push({ text, params });
      if (/SELECT ts.id/.test(text)) return { rows: [pendingRow({ submitted_at: new Date(), rating: 2 })] };
      return { rows: [], rowCount: 0 };
    };
    const out = await svc.submitSurvey({ token: TOKEN, rating: 5 });
    assert.equal(out.already_submitted, true);
    assert.equal(out.survey.rating, 2);
    assert.equal(calls.filter((c) => /UPDATE ticket_surveys/.test(c.text)).length, 0);
  });

  it('handles the race where a concurrent request wins the UPDATE', async () => {
    let selectCount = 0;
    db.query = async (text, params) => {
      calls.push({ text, params });
      if (/SELECT ts.id/.test(text)) {
        selectCount += 1;
        return { rows: [selectCount === 1 ? pendingRow() : pendingRow({ submitted_at: new Date(), rating: 3 })] };
      }
      return { rows: [], rowCount: 0 };
    };
    const out = await svc.submitSurvey({ token: TOKEN, rating: 5 });
    assert.equal(out.already_submitted, true);
    assert.equal(out.survey.rating, 3);
  });

  it('refuses expired links and invalid ratings without writing', async () => {
    respond(() => true, [pendingRow({ expires_at: new Date(Date.now() - 1000) })]);
    await assert.rejects(() => svc.submitSurvey({ token: TOKEN, rating: 5 }), (e) => e.status === 410);
    assert.equal(calls.filter((c) => /UPDATE/.test(c.text)).length, 0);

    await assert.rejects(() => svc.submitSurvey({ token: TOKEN, rating: 9 }), (e) => e.status === 400);
    assert.equal(calls.filter((c) => /SELECT ts.id/.test(c.text)).length, 1);
  });

  it('accepts the legacy Make.com `comment` field as feedback', async () => {
    db.query = async (text, params) => {
      calls.push({ text, params });
      if (/SELECT ts.id/.test(text)) return { rows: [pendingRow()] };
      if (/UPDATE ticket_surveys/.test(text)) return { rows: [pendingRow({ rating: 5, submitted_at: new Date() })] };
      return { rows: [], rowCount: 0 };
    };
    await svc.submitSurvey({ token: TOKEN, rating: 5, comment: 'Old integration' });
    const update = calls.find((c) => /UPDATE ticket_surveys/.test(c.text));
    assert.equal(update.params[1], 'Old integration');
  });
});

describe('one survey per ticket resolution', () => {
  it('creates a survey with a fresh token and marks it as newly created', async () => {
    respond((text) => /INSERT INTO ticket_surveys/.test(text), [pendingRow()]);
    const survey = await svc.ensureSurveyForResolution({ id: 't-1', created_by: 'u-1' });
    assert.equal(survey.created, true);
    const insert = calls.find((c) => /INSERT INTO ticket_surveys/.test(c.text));
    assert.match(insert.params[2], /^[0-9a-f]{64}$/, 'stored token must be 256 bits of entropy');
    assert.match(insert.text, /ON CONFLICT \(ticket_id\) DO NOTHING/);
    assert.equal(insert.params[1], 'u-1');
    assert.ok(insert.params[3] instanceof Date);
  });

  it('reuses the existing token instead of generating another on re-resolution', async () => {
    db.query = async (text, params) => {
      calls.push({ text, params });
      if (/SELECT \* FROM ticket_surveys/.test(text)) return { rows: [pendingRow({ token: LEGACY_TOKEN })] };
      return { rows: [], rowCount: 0 };
    };
    const survey = await svc.ensureSurveyForResolution({ id: 't-1', created_by: 'u-1' });
    assert.equal(survey.created, false);
    assert.equal(survey.token, LEGACY_TOKEN);
    assert.equal(calls.filter((c) => /INSERT INTO ticket_surveys/.test(c.text)).length, 1);
  });

  it('supports non-expiring links when TTL is 0', async () => {
    env.surveyTokenTtlHours = 0;
    respond(() => true, [pendingRow()]);
    await svc.ensureSurveyForResolution({ id: 't-1', created_by: 'u-1' });
    const insert = calls.find((c) => /INSERT INTO ticket_surveys/.test(c.text));
    assert.equal(insert.params[3], null);
  });
});

describe('webhook payload for ticket.survey_requested', () => {
  it('contains ticket number, customer name/email, token and full survey URL', () => {
    const meta = svc.surveyWebhookMeta({
      survey: { id: 's-1', token: TOKEN },
      ticket: { id: 't-1', ticket_number: 42, created_by: 'u-1' },
      customer: { id: 'u-1', full_name: 'Jane Customer', email: 'jane@example.com' },
      from: 'in_progress',
      actor: 'a-1',
      actorName: 'Alex Agent',
    });
    assert.equal(meta.survey_token, TOKEN);
    assert.equal(meta.survey_url, `http://localhost:5173/survey?token=${TOKEN}`);
    assert.equal(meta.customer.name, 'Jane Customer');
    assert.equal(meta.customer.email, 'jane@example.com');
    assert.equal(meta.from, 'in_progress');
    assert.equal(meta.actor_name, 'Alex Agent');
  });
});

describe('webhook payload for resolved ticket.status_changed', () => {
  it('uses the configured frontend URL, a valid token, and the customer record', () => {
    const meta = svc.resolvedStatusWebhookMeta({
      survey: { id: 's-1', token: TOKEN },
      ticket: { id: 't-1', ticket_number: 42, created_by: 'u-1' },
      customer: { id: 'u-1', full_name: 'Jane Customer', email: 'jane@example.com' },
    });

    const url = new URL(meta.survey_url);
    assert.equal(`${url.protocol}//${url.host}`, env.surveyBaseUrl);
    assert.equal(url.pathname, '/survey');
    assert.equal(svc.isValidToken(url.searchParams.get('token')), true);
    assert.equal(meta.customer.id, 'u-1');
    assert.equal(meta.customer.name, 'Jane Customer');
    assert.equal(meta.customer.email, 'jane@example.com');
    assert.equal(meta.survey_id, 's-1');
    assert.equal(Object.hasOwn(meta, 'survey_token'), false);
  });

  it('falls back to the ticket creator when the customer lookup is empty', () => {
    const meta = svc.resolvedStatusWebhookMeta({
      survey: { id: 's-1', token: TOKEN },
      ticket: { id: 't-1', created_by: 'u-1' },
    });
    assert.equal(meta.customer.id, 'u-1');
    assert.equal(meta.customer.name, null);
    assert.equal(meta.customer.email, null);
  });
});

describe('admin CSAT reporting', () => {
  it('computes analytics and a 1-5 star distribution', async () => {
    let step = 0;
    db.query = async (text, params) => {
      calls.push({ text, params });
      step += 1;
      if (step === 1) return { rows: [{
        total_submitted: 4, pending: 6, expired: 1, average_rating: 4.25, satisfied: 3,
      }] };
      if (step === 2) return { rows: [{ rating: 4, count: 2 }, { rating: 5, count: 1 }, { rating: 1, count: 1 }] };
      return { rows: [{ id: 's-1', ticket_number: 42, feedback: 'Great', submitted_at: new Date() }] };
    };
    const out = await svc.analytics();
    assert.equal(out.total_submitted, 4);
    assert.equal(out.pending, 6);
    assert.equal(out.csat_percentage, 75);
    assert.equal(out.average_rating, 4.25);
    assert.deepEqual(out.distribution.map((d) => d.count), [1, 0, 0, 2, 1]);
    assert.equal(out.distribution[3].percentage, 50); // rating 4: 2 of 4
    assert.equal(out.recent_feedback[0].ticket_number, 42);
  });

  it('filters the response list safely and never selects the token', async () => {
    db.query = async (text, params) => {
      calls.push({ text, params });
      return { rows: [{ n: 0 }] };
    };
    const out = await svc.listAdminSurveys({ filters: {
      status: 'submitted', rating: '5', search: '100%_safe', date_from: '2026-01-01', page: '2',
    } });
    assert.equal(out.page, 2);
    const listQuery = calls.find((c) => /ORDER BY COALESCE/.test(c.text)).text;
    const countQuery = calls.find((c) => /COUNT\(\*\)::int/.test(c.text)).text;
    assert.ok(!/ts\.token/.test(listQuery));
    assert.ok(!/ts\.token/.test(countQuery));
    assert.match(listQuery, /ESCAPE '\\'/);
    assert.match(listQuery, /\$2/);
    assert.ok(calls.some((c) => c.params.includes('%100\\%\\_safe%')));
  });

  it('rejects invalid filters', async () => {
    await assert.rejects(() => svc.listAdminSurveys({ filters: { status: 'nope' } }), (e) => e.status === 400);
    await assert.rejects(() => svc.listAdminSurveys({ filters: { rating: '9' } }), (e) => e.status === 400);
    await assert.rejects(() => svc.listAdminSurveys({ filters: { date_from: '01/01/2026' } }), (e) => e.status === 400);
  });
});

describe('admin webhook redaction', () => {
  it('hides nested survey tokens and URLs but keeps harmless fields', () => {
    const redacted = redactPayload({
      survey_token: TOKEN,
      survey_url: `https://site/survey?token=${TOKEN}`,
      survey: { token: TOKEN, id: 's-1' },
      ticket: { ticket_number: 42, customer_email: 'jane@example.com' },
    });
    const json = JSON.stringify(redacted);
    assert.ok(!json.includes(TOKEN));
    assert.equal(redacted.survey.token, '[redacted]');
    assert.equal(redacted.survey_url, '[redacted]');
    assert.equal(redacted.survey.id, 's-1');
    assert.equal(redacted.ticket.ticket_number, 42);
  });
});
