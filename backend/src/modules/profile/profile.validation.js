/**
 * Pure validation for self-service profile updates. Keeping it separate from
 * the service makes the rules directly unit-testable without a database.
 */
const { assertValidPassword } = require('../../utils/password');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[A-Za-z0-9_.-]{3,30}$/;
const PHONE_RE = /^[0-9+()\-\s.]{5,40}$/;
const LOCALE_RE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;

const BOOLEAN_PREFERENCES = [
  'email_notifications',
  'notify_ticket_assigned',
  'notify_ticket_message',
  'notify_sla_breach',
  'weekly_digest',
];

function badRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function text(value, field, { max, required = false, nullable = false }) {
  if (value === undefined) return undefined;
  if (value === null || value === '') {
    if (required) throw badRequest(`${field} is required`);
    return nullable ? null : '';
  }
  if (typeof value !== 'string') throw badRequest(`${field} must be text`);
  const trimmed = value.trim();
  if (!trimmed) {
    if (required) throw badRequest(`${field} is required`);
    return nullable ? null : '';
  }
  if (trimmed.length > max) throw badRequest(`${field} must be ${max} characters or fewer`);
  return trimmed;
}

function validateTimezone(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 100) {
    throw badRequest('Invalid timezone');
  }
  const tz = value.trim();
  try {
    // Throws for unknown IANA names. UTC remains the default for all users.
    new Intl.DateTimeFormat('en-US', { timeZone: tz }).format();
  } catch {
    throw badRequest('Invalid timezone');
  }
  return tz;
}

function validateSessionTimeout(value) {
  const minutes = Number(value);
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 10080 || (minutes > 0 && minutes < 5)) {
    throw badRequest('Session timeout must be 0 (default) or between 5 minutes and 7 days');
  }
  return minutes;
}

/** Returns only known, validated fields. Unknown keys are ignored. */
function validateProfileInput(body = {}) {
  const out = {};

  const fullName = text(body.full_name, 'Full name', { max: 150, required: true });
  if (fullName !== undefined) out.full_name = fullName;

  const emailValue = text(body.email, 'Email', { max: 255, required: true });
  if (emailValue !== undefined) {
    if (!EMAIL_RE.test(emailValue)) throw badRequest('Enter a valid email address');
    out.email = emailValue.toLowerCase();
  }

  if (body.username !== undefined) {
    const username = text(body.username, 'Username', { max: 30, nullable: true });
    if (username !== null && !USERNAME_RE.test(username)) {
      throw badRequest('Username must be 3–30 characters: letters, numbers, dots, dashes or underscores');
    }
    out.username = username;
  }

  if (body.phone !== undefined) {
    const phone = text(body.phone, 'Phone number', { max: 40, nullable: true });
    if (phone !== null && !PHONE_RE.test(phone)) {
      throw badRequest('Enter a valid phone number (digits, +, -, spaces and parentheses only)');
    }
    out.phone = phone;
  }

  const jobTitle = text(body.job_title, 'Job title', { max: 120, nullable: true });
  if (jobTitle !== undefined) out.job_title = jobTitle;

  const bio = text(body.bio, 'Bio', { max: 500, nullable: true });
  if (bio !== undefined) out.bio = bio;

  if (!Object.keys(out).length) throw badRequest('No profile changes supplied');
  return out;
}

function validatePreferencesInput(body = {}) {
  const out = {};

  for (const key of BOOLEAN_PREFERENCES) {
    if (body[key] === undefined) continue;
    if (typeof body[key] !== 'boolean') throw badRequest(`${key} must be true or false`);
    out[key] = body[key];
  }

  if (body.timezone !== undefined) out.timezone = validateTimezone(body.timezone);
  if (body.locale !== undefined) {
    const locale = text(body.locale, 'Language', { max: 20, required: true });
    if (!LOCALE_RE.test(locale)) throw badRequest('Invalid language code');
    out.locale = locale;
  }
  if (body.session_timeout_minutes !== undefined) {
    out.session_timeout_minutes = validateSessionTimeout(body.session_timeout_minutes);
  }

  if (!Object.keys(out).length) throw badRequest('No preference changes supplied');
  return out;
}

function validatePasswordChange(body = {}) {
  const { current_password: current, new_password: next, confirm_password: confirm } = body;
  if (!current || !next || !confirm) {
    throw badRequest('Current password, new password and confirmation are required');
  }
  if (typeof current !== 'string' || typeof next !== 'string' || typeof confirm !== 'string') {
    throw badRequest('Passwords must be text');
  }
  if (next !== confirm) throw badRequest('New password and confirmation do not match');
  if (current === next) throw badRequest('New password must be different from your current password');
  assertValidPassword(next);
  return { currentPassword: current, newPassword: next };
}

module.exports = {
  BOOLEAN_PREFERENCES,
  validateProfileInput,
  validatePreferencesInput,
  validatePasswordChange,
  validateSessionTimeout,
  validateTimezone,
};
