const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');

const { query } = require('../../config/db');
const env = require('../../config/env');
const { audit } = require('../../services/auditLog');
const { issue } = require('../auth/auth.service');
const { PROFILE_COLUMNS, publicUser } = require('../../utils/user');
const { assertProfileImage } = require('../../utils/profileImage');

const AVATAR_ROOT = path.resolve(process.cwd(), env.uploadDir, 'avatars');

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function ensureAvatarDir() {
  fs.mkdirSync(AVATAR_ROOT, { recursive: true });
}

async function fetchUser(userId) {
  const { rows } = await query(
    `SELECT ${PROFILE_COLUMNS} FROM users WHERE id=$1 AND is_active=TRUE`, [userId]
  );
  if (!rows.length) throw fail(404, 'Account not found');
  return rows[0];
}

async function applyUpdates(userId, patch) {
  const entries = Object.entries(patch);
  if (!entries.length) return fetchUser(userId);
  const sets = entries.map(([column], i) => `${column}=$${i + 1}`);
  const values = [...entries.map(([, value]) => value), userId];
  const { rows } = await query(
    `UPDATE users SET ${sets.join(', ')} WHERE id=$${values.length} RETURNING ${PROFILE_COLUMNS}`,
    values
  );
  if (!rows.length) throw fail(404, 'Account not found');
  return rows[0];
}

function logProfileAction({ userId, role, action, oldValue, newValue }) {
  return audit({
    actorId: userId,
    actorRole: role,
    action,
    oldValue: oldValue || null,
    newValue: newValue || null,
  });
}

async function getProfile(userId) {
  return publicUser(await fetchUser(userId));
}

async function updateProfile({ userId, role, body, validators }) {
  const { validateProfileInput } = validators;
  const patch = validateProfileInput(body);

  // Pre-checks give a clear 409 instead of a raw PostgreSQL unique violation.
  if (patch.email) {
    const { rows } = await query('SELECT id FROM users WHERE email=$1 AND id<>$2', [patch.email, userId]);
    if (rows.length) throw fail(409, 'Email is already registered');
  }
  if (patch.username) {
    const { rows } = await query(
      'SELECT id FROM users WHERE lower(username)=lower($1) AND id<>$2', [patch.username, userId]
    );
    if (rows.length) throw fail(409, 'Username is already taken');
  }

  const before = await fetchUser(userId);
  const updated = await applyUpdates(userId, patch);
  await logProfileAction({
    userId,
    role,
    action: 'profile.updated',
    oldValue: {
      full_name: before.full_name, email: before.email, username: before.username,
      phone: before.phone, job_title: before.job_title,
    },
    newValue: {
      full_name: updated.full_name, email: updated.email, username: updated.username,
      phone: updated.phone, job_title: updated.job_title,
    },
  });

  return { user: publicUser(updated), token: issue(updated) };
}

async function updatePreferences({ userId, role, body, validators }) {
  const { validatePreferencesInput } = validators;
  const patch = validatePreferencesInput(body);
  const before = await fetchUser(userId);
  const updated = await applyUpdates(userId, patch);

  await logProfileAction({
    userId,
    role,
    action: 'profile.preferences_updated',
    oldValue: Object.fromEntries(Object.keys(patch).map((key) => [key, before[key]])),
    newValue: patch,
  });

  return publicUser(updated);
}

async function changePassword({ userId, role, body, validators }) {
  const { validatePasswordChange } = validators;
  const { currentPassword, newPassword } = validatePasswordChange(body);

  const { rows } = await query('SELECT * FROM users WHERE id=$1 AND is_active=TRUE', [userId]);
  const user = rows[0];
  if (!user) throw fail(404, 'Account not found');
  const matches = await bcrypt.compare(currentPassword, user.password_hash);
  if (!matches) throw fail(401, 'Current password is incorrect');

  const hash = await bcrypt.hash(newPassword, 10);
  const updated = await applyUpdates(userId, {
    password_hash: hash,
    token_version: Number(user.token_version || 0) + 1,
  });
  await logProfileAction({ userId, role, action: 'profile.password_changed' });

  // The current device stays signed in with a freshly issued token; all
  // previously issued tokens are invalid because token_version changed.
  return { token: issue(updated) };
}

async function uploadPhoto({ userId, role, file }) {
  const { extension, mimeType } = assertProfileImage(file);
  const before = await fetchUser(userId);
  ensureAvatarDir();

  const storedName = `${crypto.randomUUID()}${extension}`;
  const destination = path.join(AVATAR_ROOT, storedName);
  await fs.promises.writeFile(destination, file.buffer, { mode: 0o600 });

  let updated;
  try {
    updated = await applyUpdates(userId, {
      avatar_path: storedName,
      avatar_mime_type: mimeType,
    });
  } catch (error) {
    await removeStoredFile(storedName);
    throw error;
  }

  // Audit is best-effort here: the file and database row are already in a
  // consistent state, so a logging failure must not orphan the new photo.
  try {
    await logProfileAction({
      userId,
      role,
      action: 'profile.photo_updated',
      oldValue: { had_photo: Boolean(before.avatar_path) },
      newValue: { had_photo: true },
    });
  } catch (error) {
    require('../../utils/logger').error('Failed to audit profile photo update:', error.message);
  }
  if (before.avatar_path) {
    await removeStoredFile(before.avatar_path);
  }
  return publicUser(updated);
}

async function removePhoto({ userId, role }) {
  const before = await fetchUser(userId);
  if (!before.avatar_path) return publicUser(before);

  const updated = await applyUpdates(userId, { avatar_path: null, avatar_mime_type: null });
  await removeStoredFile(before.avatar_path);
  await logProfileAction({
    userId,
    role,
    action: 'profile.photo_removed',
    oldValue: { had_photo: true },
    newValue: { had_photo: false },
  });
  return publicUser(updated);
}

async function getPhoto(userId) {
  const { rows } = await query(
    'SELECT avatar_path, avatar_mime_type FROM users WHERE id=$1 AND is_active=TRUE', [userId]
  );
  const row = rows[0];
  if (!row || !row.avatar_path) throw fail(404, 'No profile photo uploaded');

  // Only ever read from our own avatar directory. basename() prevents a
  // tampered database value from pointing at an arbitrary file.
  const filePath = path.resolve(AVATAR_ROOT, path.basename(row.avatar_path));
  if (path.dirname(filePath) !== AVATAR_ROOT) throw fail(404, 'No profile photo uploaded');

  try {
    const data = await fs.promises.readFile(filePath);
    return { data, mimeType: row.avatar_mime_type || 'application/octet-stream' };
  } catch (error) {
    if (error.code === 'ENOENT') throw fail(404, 'No profile photo uploaded');
    throw error;
  }
}

async function revokeOtherSessions({ userId, role }) {
  const { rows } = await query(
    `UPDATE users SET token_version=token_version+1
      WHERE id=$1 AND is_active=TRUE RETURNING ${PROFILE_COLUMNS}`, [userId]
  );
  if (!rows.length) throw fail(404, 'Account not found');
  await logProfileAction({ userId, role, action: 'profile.sessions_revoked' });
  return { token: issue(rows[0]) };
}

async function removeStoredFile(storedName) {
  if (!storedName) return;
  try {
    await fs.promises.unlink(path.join(AVATAR_ROOT, path.basename(storedName)));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      // Non-fatal: the database no longer references the file.
      require('../../utils/logger').error('Failed to remove old profile photo:', error.message);
    }
  }
}

module.exports = {
  getProfile,
  updateProfile,
  updatePreferences,
  changePassword,
  uploadPhoto,
  removePhoto,
  getPhoto,
  revokeOtherSessions,
};
