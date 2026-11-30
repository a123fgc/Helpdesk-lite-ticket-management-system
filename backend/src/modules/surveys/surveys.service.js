const db = require('../../config/db');
// Live reference so tests can stub delivery/database behaviour without a DB.
const query = (text, params) => db.query(text, params);
const env = require('../../config/env');
const logger = require('../../utils/logger');
const { generateSurveyToken } = require('../../utils/tokens');
const { paginate, sanitizeSearch } = require('../../utils/paginate');
const { audit } = require('../../services/auditLog');

const SECURE_TOKEN = /^[0-9a-f]{64}$/i;
// Legacy links were emailed with `tok_<uuid>` before tokens were hardened.
// They stay valid so already-sent invitations do not break.
const LEGACY_TOKEN = /^tok_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const QUESTION = 'How satisfied were you with the support you received?';

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/** Shape validation before a token ever reaches the database. */
function isValidToken(token) {
  return typeof token === 'string'
    && token.length > 0
    && token.length <= 255
    && !/\s/.test(token)
    && (SECURE_TOKEN.test(token) || LEGACY_TOKEN.test(token));
}

/** Full public URL embedded in the Make.com webhook and sent by email. */
function buildSurveyUrl(token, baseUrl = env.surveyBaseUrl) {
  const base = String(baseUrl || '').replace(/\/+$/, '');
  if (!isValidToken(token)) throw httpError(400, 'Invalid survey token');
  if (!/^https?:\/\//i.test(base)) throw new Error('SURVEY_BASE_URL must be an http(s) URL');
  return `${base}/survey?token=${encodeURIComponent(token)}`;
}

function expiresAtFromNow(now = new Date()) {
  if (!env.surveyTokenTtlHours) return null;
  return new Date(now.getTime() + env.surveyTokenTtlHours * 60 * 60 * 1000);
}

/** Accept only integers 1..5 (including clean numeric strings from forms). */
function parseRating(value) {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5) return value;
  if (typeof value === 'string' && /^[1-5]$/.test(value.trim())) return Number(value.trim());
  throw httpError(400, 'rating must be an integer between 1 and 5');
}

/** Optional feedback: trimmed, length-bounded, non-string values rejected. */
function parseFeedback(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw httpError(400, 'feedback must be a string');
  const text = value.trim();
  if (text.length > env.surveyFeedbackMaxLength) {
    throw httpError(400, `feedback must be at most ${env.surveyFeedbackMaxLength} characters`);
  }
  return text || null;
}

function statusOf(row, now = Date.now()) {
  if (row.submitted_at) return 'submitted';
  if (row.expires_at && new Date(row.expires_at).getTime() <= now) return 'expired';
  return 'pending';
}

/**
 * Public projection: deliberately omits the token, customer e-mail, customer
 * id and ticket contents. Knowledge of the token is the only credential.
 */
function toPublicSurvey(row) {
  const status = statusOf(row);
  return {
    id: row.id,
    ticket_number: row.ticket_number ?? null,
    question: QUESTION,
    status,
    expires_at: row.expires_at || null,
    submitted_at: row.submitted_at || null,
    rating: status === 'submitted' ? row.rating : null,
  };
}

/** Admin projection: safe to show to staff, never includes the raw token. */
function toAdminSurvey(row) {
  return {
    id: row.id,
    ticket_id: row.ticket_id,
    ticket_number: row.ticket_number ?? null,
    ticket_subject: row.subject ?? null,
    customer_id: row.customer_id ?? null,
    customer_name: row.customer_name ?? null,
    customer_email: row.customer_email ?? null,
    rating: row.rating ?? null,
    feedback: row.feedback ?? null,
    status: row.status || statusOf(row),
    expires_at: row.expires_at || null,
    email_sent_at: row.email_sent_at || null,
    submitted_at: row.submitted_at || null,
    created_at: row.created_at || null,
    updated_at: row.updated_at || null,
  };
}

async function findByToken(token) {
  if (!isValidToken(token)) throw httpError(404, 'This survey link is invalid');
  const { rows } = await query(
    `SELECT ts.id, ts.ticket_id, ts.rating, ts.feedback, ts.expires_at,
            ts.email_sent_at, ts.submitted_at, ts.created_at,
            t.ticket_number, t.subject
       FROM ticket_surveys ts
       JOIN tickets t ON t.id = ts.ticket_id
      WHERE ts.token = $1`,
    [token]
  );
  if (!rows.length) throw httpError(404, 'This survey link is invalid');
  return rows[0];
}

async function getByToken(token) {
  const row = await findByToken(token);
  const status = statusOf(row);
  if (status === 'expired') throw httpError(410, 'This survey link has expired');
  return { survey: toPublicSurvey(row) };
}

/**
 * Atomic one-shot submission. The WHERE clause is the race-condition guard:
 * two simultaneous POSTs with the same token cannot both update the row.
 */
async function submitSurvey({ token, rating, feedback, comment } = {}) {
  const cleanToken = token;
  const safeRating = parseRating(rating);
  // Make.com scenarios written against the old endpoint send `comment`.
  const safeFeedback = parseFeedback(feedback === undefined ? comment : feedback);
  const existing = await findByToken(cleanToken);
  const status = statusOf(existing);

  if (status === 'submitted') {
    return { already_submitted: true, survey: toPublicSurvey(existing) };
  }
  if (status === 'expired') throw httpError(410, 'This survey link has expired');

  const updated = (await query(
    `UPDATE ticket_surveys
        SET rating=$1, feedback=$2, submitted_at=NOW(), updated_at=NOW()
      WHERE id=$3 AND submitted_at IS NULL
        AND (expires_at IS NULL OR expires_at > NOW())
      RETURNING id,ticket_id,rating,feedback,expires_at,submitted_at,created_at`,
    [safeRating, safeFeedback, existing.id]
  )).rows[0];

  if (!updated) {
    // A concurrent request won the race: return the stored answer, never
    // overwrite it and never report a second submission.
    const current = await findByToken(cleanToken);
    return { already_submitted: true, survey: toPublicSurvey(current) };
  }

  try {
    await audit({
      ticketId: updated.ticket_id,
      actorId: null,
      actorRole: 'system',
      action: 'survey_submitted',
      newValue: { rating: safeRating, feedback: safeFeedback },
    });
  } catch (err) {
    // Auditing is secondary: a survey answer must survive an audit failure.
    logger.warn(`survey audit failed for ticket ${updated.ticket_id}: ${err.message}`);
  }

  return { survey: toPublicSurvey({ ...updated, ticket_number: existing.ticket_number }) };
}

/**
 * Called only on the open -> resolved transition. The unique ticket_id key
 * makes this a one-per-ticket operation even under concurrent requests.
 * `created` tells the caller whether an invitation e-mail should be sent.
 */
async function ensureSurveyForResolution(ticket) {
  if (!ticket || !ticket.id) return null;
  const inserted = (await query(
    `INSERT INTO ticket_surveys(ticket_id,customer_id,token,expires_at)
     VALUES ($1,$2,$3,$4)
     ON CONFLICT (ticket_id) DO NOTHING
     RETURNING *`,
    [ticket.id, ticket.created_by || null, generateSurveyToken(), expiresAtFromNow()]
  )).rows[0];

  if (inserted) return { ...inserted, created: true };

  const existing = (await query(
    'SELECT * FROM ticket_surveys WHERE ticket_id=$1',
    [ticket.id]
  )).rows[0];
  return existing ? { ...existing, created: false } : null;
}

/** Customer projection shared by the resolved webhook payloads. */
function customerMeta(customer = {}, ticket) {
  return {
    id: customer.id || ticket?.created_by || null,
    name: customer.full_name || customer.name || null,
    email: customer.email || null,
  };
}

/**
 * Event payload additions for `ticket.survey_requested`. Built from the stored
 * survey token (never a freshly generated one) so the emailed link and the
 * database row always agree, including after a ticket is resolved twice.
 */
function surveyWebhookMeta({ survey, ticket, customer = {}, from = null, actor = null, actorName = null }) {
  return {
    survey_id: survey.id,
    survey_token: survey.token,
    survey_url: buildSurveyUrl(survey.token),
    customer: customerMeta(customer, ticket),
    from,
    to: 'resolved',
    actor,
    actor_name: actorName,
  };
}

/**
 * Additions to the EXISTING `ticket.status_changed` event when a ticket becomes
 * resolved. Make.com sends the single resolution + CSAT email from this event,
 * so the customer and the complete survey URL must be present in its payload.
 *
 * Built from the stored token (never a freshly generated one) so the emailed
 * link always matches the database row, including after re-resolution. The raw
 * token is deliberately not a separate field here: it is already part of
 * `survey_url` and must not leak into more payloads than necessary.
 * `survey_id` is included only so delivery can record `email_sent_at`.
 */
function resolvedStatusWebhookMeta({ survey, ticket, customer = {} }) {
  return {
    customer: customerMeta(customer, ticket),
    survey_id: survey.id,
    survey_url: buildSurveyUrl(survey.token),
  };
}

/** CSAT = (4- and 5-star responses / total submitted responses) * 100. */
function csatFromCounts(totalSubmitted, satisfiedResponses) {
  const total = Number(totalSubmitted) || 0;
  const satisfied = Number(satisfiedResponses) || 0;
  if (total <= 0) return 0;
  return Math.round((Math.min(satisfied, total) / total) * 10000) / 100;
}

function parseDateParam(value, key) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const raw = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw httpError(400, `${key} must be YYYY-MM-DD`);
  const date = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw) {
    throw httpError(400, `${key} must be a valid date`);
  }
  return date;
}

const ADMIN_SELECT = `
  SELECT ts.id, ts.ticket_id, ts.customer_id, ts.rating, ts.feedback,
         ts.expires_at, ts.email_sent_at, ts.submitted_at, ts.created_at, ts.updated_at,
         t.ticket_number, t.subject,
         u.full_name AS customer_name, u.email AS customer_email,
         CASE WHEN ts.submitted_at IS NOT NULL THEN 'submitted'
              WHEN ts.expires_at IS NOT NULL AND ts.expires_at <= NOW() THEN 'expired'
              ELSE 'pending' END AS status
    FROM ticket_surveys ts
    JOIN tickets t ON t.id = ts.ticket_id
    LEFT JOIN users u ON u.id = ts.customer_id`;

function adminConditions(filters) {
  const conds = [];
  const vals = [];
  let i = 1;

  if (filters.status) {
    if (!['pending', 'submitted', 'expired'].includes(String(filters.status))) {
      throw httpError(400, 'Invalid status filter');
    }
    conds.push(`CASE WHEN ts.submitted_at IS NOT NULL THEN 'submitted'
                WHEN ts.expires_at IS NOT NULL AND ts.expires_at <= NOW() THEN 'expired'
                ELSE 'pending' END = $${i++}`);
    vals.push(String(filters.status));
  }

  if (filters.rating !== undefined && String(filters.rating).trim() !== '') {
    const rating = Number(filters.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw httpError(400, 'rating filter must be 1..5');
    }
    conds.push(`ts.rating = $${i++}`);
    vals.push(rating);
  }

  const search = sanitizeSearch(filters.search);
  if (search) {
    conds.push(`(t.ticket_number::text = $${i} OR u.full_name ILIKE $${i + 1} ESCAPE '\\' OR u.email ILIKE $${i + 1} ESCAPE '\\')`);
    vals.push(search, `%${search}%`);
    i += 2;
  }

  const from = parseDateParam(filters.date_from, 'date_from');
  const to = parseDateParam(filters.date_to, 'date_to');
  if (from) { conds.push(`ts.created_at >= $${i++}`); vals.push(from); }
  if (to) {
    // Inclusive end of the selected day in UTC.
    conds.push(`ts.created_at < $${i++}`);
    vals.push(new Date(to.getTime() + 24 * 60 * 60 * 1000));
  }
  if (from && to && from > to) throw httpError(400, 'date_from must be before date_to');

  return { where: conds.length ? 'WHERE ' + conds.join(' AND ') : '', vals, next: i };
}

async function listAdminSurveys({ filters = {} } = {}) {
  const { page, limit, offset } = paginate(filters);
  const { where, vals, next } = adminConditions(filters);
  const total = (await query(
    `SELECT COUNT(*)::int AS n FROM ticket_surveys ts
     JOIN tickets t ON t.id = ts.ticket_id
     LEFT JOIN users u ON u.id = ts.customer_id ${where}`, vals
  )).rows[0].n;
  const rows = (await query(
    `${ADMIN_SELECT} ${where}
      ORDER BY COALESCE(ts.submitted_at, ts.created_at) DESC
      LIMIT $${next} OFFSET $${next + 1}`,
    [...vals, limit, offset]
  )).rows;
  return { data: rows.map(toAdminSurvey), page, limit, total };
}

async function getAdminSurvey(id) {
  const { rows } = await query(`${ADMIN_SELECT} WHERE ts.id = $1`, [id]);
  if (!rows.length) throw httpError(404, 'Survey not found');
  return toAdminSurvey(rows[0]);
}

async function analytics() {
  const totals = (await query(
    `SELECT
       COUNT(*) FILTER (WHERE submitted_at IS NOT NULL)::int AS total_submitted,
       COUNT(*) FILTER (WHERE submitted_at IS NULL AND (expires_at IS NULL OR expires_at > NOW()))::int AS pending,
       COUNT(*) FILTER (WHERE submitted_at IS NULL AND expires_at IS NOT NULL AND expires_at <= NOW())::int AS expired,
       COALESCE(ROUND(AVG(rating) FILTER (WHERE submitted_at IS NOT NULL)::numeric, 2), 0)::float8 AS average_rating,
       COUNT(*) FILTER (WHERE submitted_at IS NOT NULL AND rating >= 4)::int AS satisfied
     FROM ticket_surveys`
  )).rows[0];

  const distributionRows = (await query(
    `SELECT rating, COUNT(*)::int AS count
       FROM ticket_surveys
      WHERE submitted_at IS NOT NULL AND rating BETWEEN 1 AND 5
      GROUP BY rating`
  )).rows;
  const counts = Object.fromEntries(distributionRows.map((r) => [r.rating, r.count]));
  const totalSubmitted = Number(totals.total_submitted) || 0;
  const distribution = [1, 2, 3, 4, 5].map((rating) => {
    const count = counts[rating] || 0;
    return {
      rating,
      count,
      percentage: totalSubmitted ? Math.round((count / totalSubmitted) * 10000) / 100 : 0,
    };
  });

  const feedback = (await query(
    `SELECT ts.id, t.ticket_number, u.full_name AS customer_name,
            ts.rating, ts.feedback, ts.submitted_at
       FROM ticket_surveys ts
       JOIN tickets t ON t.id = ts.ticket_id
       LEFT JOIN users u ON u.id = ts.customer_id
      WHERE ts.submitted_at IS NOT NULL
        AND ts.feedback IS NOT NULL AND btrim(ts.feedback) <> ''
      ORDER BY ts.submitted_at DESC
      LIMIT 10`
  )).rows;

  return {
    average_rating: Number(totals.average_rating) || 0,
    total_submitted: totalSubmitted,
    pending: Number(totals.pending) || 0,
    expired: Number(totals.expired) || 0,
    csat_percentage: csatFromCounts(totalSubmitted, totals.satisfied),
    distribution,
    recent_feedback: feedback,
  };
}

module.exports = {
  QUESTION, SECURE_TOKEN, LEGACY_TOKEN,
  isValidToken, buildSurveyUrl, parseRating, parseFeedback, statusOf,
  toPublicSurvey, toAdminSurvey, surveyWebhookMeta, resolvedStatusWebhookMeta,
  getByToken, submitSurvey, ensureSurveyForResolution,
  csatFromCounts, listAdminSurveys, getAdminSurvey, analytics,
};
