const db = require('../../config/db');
// Live reference so tests can stub database behaviour without a real DB.
const query = (text, params) => db.query(text, params);
const env = require('../../config/env');
const fs = require('fs');
const path = require('path');
const { pickAgentForCategory } = require('../../services/roundRobin');
const { computeSla } = require('../../services/slaEngine');
const { queueWebhook } = require('../../services/webhookSender');
const { audit } = require('../../services/auditLog');
const { paginate, sanitizeSearch } = require('../../utils/paginate');
const logger = require('../../utils/logger');
const {
  ensureSurveyForResolution,
  resolvedStatusWebhookMeta,
} = require('../surveys/surveys.service');

const ALLOWED_STATUSES = ['open','in_progress','waiting_on_customer','resolved','closed'];
const VALID_TRANSITIONS = {
  open:                 ['in_progress'],
  in_progress:          ['waiting_on_customer','resolved'],
  waiting_on_customer:  ['in_progress','resolved'],
  resolved:             ['closed','in_progress'],
  closed:               [],
};

/** Human-readable actor for webhook consumers; UUID stays in `actor`. */
function actorLabel(user) {
  return user?.name || user?.email || 'System';
}

/**
 * Who may *read* a ticket.
 * Customers see only their own tickets; agents and admins manage the whole
 * queue (the ticket list is already scoped server-side).
 */
function canViewTicket(user, ticket) {
  if (!user || !ticket) return false;
  if (user.role === 'customer') return ticket.created_by === user.sub;
  return user.role === 'agent' || user.role === 'admin';
}

/**
 * Who may *mutate* a ticket (status change, self-assignment).
 * Admins are unrestricted. Agents may only act on unassigned tickets or
 * tickets already assigned to them - re-assigning another agent's ticket
 * requires an admin. Customers never may.
 */
function canManageTicket(user, ticket) {
  if (!user || !ticket) return false;
  if (user.role === 'admin') return true;
  if (user.role !== 'agent') return false;
  return !ticket.assigned_to || ticket.assigned_to === user.sub;
}

/**
 * Status transition validity. Moving to the same status is always allowed
 * (it makes retries and no-op updates harmless).
 */
function isValidTransition(from, to) {
  if (from === to) return true;
  return (VALID_TRANSITIONS[from] || []).includes(to);
}

async function createTicket({ user, body, attachments }) {
  const { subject, description, category_id, priority } = body;
  if (!subject || !description || !category_id || !priority) {
    const e = new Error('subject, description, category_id, priority required'); e.status = 400; throw e;
  }

  // validate category
  const cat = await query('SELECT id FROM categories WHERE id=$1 AND is_active=TRUE', [category_id]);
  if (!cat.rowCount) { const e = new Error('Invalid category'); e.status = 400; throw e; }

  const sla = await computeSla(priority, new Date());

  // round-robin auto-assign
  const assignedTo = await pickAgentForCategory(category_id);

  const { rows } = await query(
    `INSERT INTO tickets
       (subject,description,category_id,priority,status,created_by,assigned_to,
        sla_response_due_at,sla_resolve_due_at)
     VALUES ($1,$2,$3,$4,'open',$5,$6,$7,$8) RETURNING *`,
    [subject, description, category_id, priority, user.sub, assignedTo, sla.response_due, sla.resolve_due]
  );
  const ticket = rows[0];

  // attachments
  if (attachments && attachments.length) {
    for (const a of attachments) {
      await query(
        `INSERT INTO attachments(ticket_id,uploaded_by,original_name,stored_name,mime_type,size_bytes)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [ticket.id, user.sub, a.originalname, a.filename, a.mimetype, a.size]
      );
    }
  }

  await audit({
    ticketId: ticket.id, actorId: user.sub, actorRole: user.role,
    action: 'ticket_created',
    newValue: { status: ticket.status, priority: ticket.priority, assigned_to: assignedTo },
  });

  await queueWebhook('ticket.created', ticket);

  return ticket;
}

async function listTickets({ user, filters }) {
  const { page, limit, offset } = paginate(filters);
  const conds = [];
  const vals = [];
  let i = 1;

  // Every condition is qualified with `t.` — the row query joins `categories`,
  // which also has a `description` column, so an unqualified reference would
  // be ambiguous and fail only on the joined SELECT (not on the COUNT).
  // role scoping
  if (user.role === 'customer') {
    conds.push(`t.created_by = $${i++}`); vals.push(user.sub);
  } else if (user.role === 'agent') {
    if (filters.mine === 'true') {
      conds.push(`t.assigned_to = $${i++}`); vals.push(user.sub);
    }
  }

  if (filters.status)      { conds.push(`t.status = $${i++}`);      vals.push(filters.status); }
  if (filters.unassigned === 'true') { conds.push('t.assigned_to IS NULL'); }
  if (filters.priority)    { conds.push(`t.priority = $${i++}`);    vals.push(filters.priority); }
  if (filters.category_id) { conds.push(`t.category_id = $${i++}`); vals.push(filters.category_id); }
  if (filters.assigned_to) { conds.push(`t.assigned_to = $${i++}`); vals.push(filters.assigned_to); }
  // Free-text search: bounded in length and LIKE-escaped so `%`/`_` in the
  // user's input match literally instead of acting as wildcards.
  const search = sanitizeSearch(filters.search);
  if (search) {
    conds.push(`(t.subject ILIKE $${i} ESCAPE '\\' OR t.description ILIKE $${i} ESCAPE '\\' OR t.ticket_number::text = $${i + 1})`);
    vals.push(`%${search}%`, search); i += 2;
  }

  const where = conds.length ? 'WHERE ' + conds.join(' AND ') : '';
  const totalRes = await query(`SELECT COUNT(*)::int AS n FROM tickets t ${where}`, vals);
  const rows = (await query(
    `SELECT t.*,
            u.full_name AS created_by_name,
            a.full_name AS assigned_to_name,
            c.name      AS category_name
       FROM tickets t
       LEFT JOIN users u ON u.id = t.created_by
       LEFT JOIN users a ON a.id = t.assigned_to
       LEFT JOIN categories c ON c.id = t.category_id
       ${where}
       ORDER BY t.created_at DESC
       LIMIT $${i++} OFFSET $${i++}`,
    [...vals, limit, offset]
  )).rows;

  return { data: rows, page, limit, total: totalRes.rows[0].n };
}

async function ticketSummary({ user }) {
  const conditions = [];
  const values = [];
  if (user.role === 'customer') {
    conditions.push('created_by=$1');
    values.push(user.sub);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT status,COUNT(*)::int AS total
       FROM tickets ${where}
      GROUP BY status`,
    values
  );
  const counts = Object.fromEntries(rows.map((row) => [row.status, row.total]));
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  return { total, by_status: counts };
}

async function getTicket({ user, id }) {
  const { rows } = await query(
    `SELECT t.*, u.full_name AS created_by_name, a.full_name AS assigned_to_name, c.name AS category_name
       FROM tickets t
       LEFT JOIN users u ON u.id = t.created_by
       LEFT JOIN users a ON a.id = t.assigned_to
       LEFT JOIN categories c ON c.id = t.category_id
      WHERE t.id=$1`,
    [id]
  );
  const ticket = rows[0];
  if (!ticket) { const e = new Error('Not found'); e.status = 404; throw e; }
  if (!canViewTicket(user, ticket)) {
    const e = new Error('Forbidden'); e.status = 403; throw e;
  }
  const attachments = (await query(
    `SELECT id,original_name,mime_type,size_bytes,created_at
       FROM attachments WHERE ticket_id=$1 ORDER BY created_at`,
    [id]
  )).rows;
  return { ...ticket, attachments };
}

async function getAttachment({ user, ticketId, attachmentId }) {
  const { rows } = await query(
    `SELECT a.stored_name,a.original_name,t.created_by
       FROM attachments a
       JOIN tickets t ON t.id=a.ticket_id
      WHERE a.id=$1 AND a.ticket_id=$2`,
    [attachmentId, ticketId]
  );
  const attachment = rows[0];
  if (!attachment) { const e = new Error('Not found'); e.status = 404; throw e; }
  if (user.role === 'customer' && attachment.created_by !== user.sub) {
    const e = new Error('Forbidden'); e.status = 403; throw e;
  }
  if (path.basename(attachment.stored_name) !== attachment.stored_name) {
    const e = new Error('Not found'); e.status = 404; throw e;
  }

  const uploadRoot = path.resolve(process.cwd(), env.uploadDir);
  const filePath = path.resolve(uploadRoot, attachment.stored_name);
  const relativePath = path.relative(uploadRoot, filePath);
  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    const e = new Error('Not found'); e.status = 404; throw e;
  }

  try {
    await fs.promises.access(filePath, fs.constants.R_OK);
  } catch (e) {
    if (e.code === 'ENOENT') {
      const notFound = new Error('Attachment not found');
      notFound.status = 404;
      throw notFound;
    }
    throw e;
  }

  return { filePath, originalName: attachment.original_name };
}

async function assignToSelf({ user, id }) {
  if (!['agent', 'admin'].includes(user.role)) { const e = new Error('Forbidden'); e.status = 403; throw e; }
  const old = (await query('SELECT * FROM tickets WHERE id=$1', [id])).rows[0];
  if (!old) { const e = new Error('Not found'); e.status = 404; throw e; }

  // Agents may only take ownership of unassigned tickets or tickets already
  // theirs. Admins are explicitly authorized to take over any ticket.
  if (!canManageTicket(user, old)) {
    const e = new Error('This ticket is assigned to another agent'); e.status = 403; throw e;
  }

  const { rows } = await query(
    `UPDATE tickets SET assigned_to=$1, status = CASE WHEN status='open' THEN 'in_progress' ELSE status END
      WHERE id=$2 RETURNING *`,
    [user.sub, id]
  );
  await audit({
    ticketId: id, actorId: user.sub, actorRole: user.role, action: 'assigned',
    oldValue: { assigned_to: old.assigned_to }, newValue: { assigned_to: user.sub },
  });
  if (old.status !== rows[0].status) {
    await queueWebhook('ticket.status_changed', rows[0], {
      from: old.status,
      to: rows[0].status,
      actor: user.sub,
      actor_name: actorLabel(user),
    });
  }
  return rows[0];
}

async function changeStatus({ user, id, newStatus }) {
  if (!ALLOWED_STATUSES.includes(newStatus)) {
    const e = new Error('Invalid status'); e.status = 400; throw e;
  }
  const old = (await query('SELECT * FROM tickets WHERE id=$1', [id])).rows[0];
  if (!old) { const e = new Error('Not found'); e.status = 404; throw e; }

  if (user.role === 'customer') {
    const e = new Error('Customers cannot change status'); e.status = 403; throw e;
  }
  // Admins may set any status; agents only on tickets they own or that are
  // unassigned (see canManageTicket).
  if (!canManageTicket(user, old)) {
    const e = new Error('This ticket is assigned to another agent'); e.status = 403; throw e;
  }
  // Agents follow the documented workflow; admins may set any status.
  if (user.role !== 'admin' && !isValidTransition(old.status, newStatus)) {
    const e = new Error('Invalid status transition'); e.status = 400; throw e;
  }

  const resolvedAt = newStatus === 'resolved' ? (old.resolved_at || new Date()) : null;
  const closedAt = newStatus === 'closed' ? (old.closed_at || new Date()) : null;

  const { rows } = await query(
    `UPDATE tickets
        SET status=$1, resolved_at=$2, closed_at=$3
      WHERE id=$4 RETURNING *`,
    [newStatus, resolvedAt, closedAt, id]
  );
  const ticket = rows[0];

  await audit({
    ticketId: id, actorId: user.sub, actorRole: user.role,
    action: 'status_changed',
    oldValue: { status: old.status }, newValue: { status: newStatus },
  });
  // A no-op status update must not emit a duplicate external event.
  const statusChanged = old.status !== newStatus;
  const resolving = statusChanged && newStatus === 'resolved';

  // Make.com sends ONE email (resolution confirmation + CSAT link) from the
  // existing `ticket.status_changed` event. Prepare the survey and its URL
  // BEFORE queueing that event so the payload contains the final link.
  // Both lookups are best-effort: a survey/webhook problem must never undo a
  // ticket resolution that has already been committed.
  let survey = null;
  let customer = {};
  if (resolving) {
    try {
      survey = await ensureSurveyForResolution(ticket);
    } catch (err) {
      logger.warn(`survey creation failed for ticket ${ticket.id}: ${err.message}`);
    }
    try {
      customer = (await query(
        'SELECT id,full_name,email FROM users WHERE id=$1', [ticket.created_by]
      )).rows[0] || {};
    } catch (err) {
      logger.warn(`survey customer lookup failed for ticket ${ticket.id}: ${err.message}`);
    }
  }

  if (statusChanged) {
    await queueWebhook('ticket.status_changed', ticket, {
      from: old.status,
      to: newStatus,
      actor: user.sub,
      actor_name: actorLabel(user),
      // survey_url/customer are added ONLY on transitions to `resolved`;
      // every other status change keeps the original payload shape.
      ...(resolving && survey
        ? resolvedStatusWebhookMeta({ survey, ticket, customer })
        : {}),
    });
  }

  if (resolving) {
    // Backwards compatibility: legacy integrations still receive the stored
    // token here. No separate survey email is triggered from this event.
    await queueWebhook('ticket.resolved', ticket, {
      ...(survey ? { survey_token: survey.token } : {}),
      from: old.status,
      to: newStatus,
      actor: user.sub,
      actor_name: actorLabel(user),
    });
  }
  return ticket;
}

module.exports = {
  createTicket, listTickets, ticketSummary, getTicket, getAttachment, assignToSelf, changeStatus,
  ALLOWED_STATUSES, VALID_TRANSITIONS,
  canViewTicket, canManageTicket, isValidTransition,
};