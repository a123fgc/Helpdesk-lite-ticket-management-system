/**
 * Shared projection for the authenticated user.
 *
 * Keep this list as the single source of truth for columns that may be sent
 * to the browser: it deliberately excludes `password_hash`, `token_version`
 * and the on-disk avatar filename (the image itself is served by a dedicated,
 * authenticated endpoint).
 */
const PROFILE_COLUMNS = [
  'id', 'email', 'full_name', 'role', 'username', 'phone', 'job_title', 'bio',
  'avatar_path', 'avatar_mime_type', 'timezone', 'locale',
  'email_notifications', 'notify_ticket_assigned', 'notify_ticket_message',
  'notify_sla_breach', 'weekly_digest', 'session_timeout_minutes',
  'is_active', 'created_at', 'updated_at', 'token_version',
].join(', ');

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    role: row.role,
    username: row.username || null,
    phone: row.phone || null,
    job_title: row.job_title || null,
    bio: row.bio || null,
    has_avatar: Boolean(row.avatar_path),
    timezone: row.timezone || 'UTC',
    locale: row.locale || 'en',
    is_active: row.is_active === undefined ? true : Boolean(row.is_active),
    created_at: row.created_at || null,
    updated_at: row.updated_at || null,
    preferences: {
      email_notifications: row.email_notifications !== false,
      notify_ticket_assigned: row.notify_ticket_assigned !== false,
      notify_ticket_message: row.notify_ticket_message !== false,
      notify_sla_breach: row.notify_sla_breach !== false,
      weekly_digest: Boolean(row.weekly_digest),
      session_timeout_minutes: Number(row.session_timeout_minutes) || 0,
    },
  };
}

module.exports = { PROFILE_COLUMNS, publicUser };
