const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
require('./helpers/testEnv');

const { publicUser } = require('../src/utils/user');
const { assertProfileImage } = require('../src/utils/profileImage');
const {
  validateProfileInput,
  validatePreferencesInput,
  validatePasswordChange,
  validateSessionTimeout,
} = require('../src/modules/profile/profile.validation');

function expectStatus400(fn, pattern) {
  assert.throws(fn, (error) => {
    assert.equal(error.status, 400);
    if (pattern) assert.match(error.message, pattern);
    return true;
  });
}

describe('profile input validation', () => {
  it('keeps only known fields, trims text and normalises email', () => {
    const out = validateProfileInput({
      full_name: '  Ava  Admin  ',
      email: '  AVA@Example.COM ',
      username: ' ava.admin ',
      phone: ' +1 (555) 010-2030 ',
      job_title: ' Support lead ',
      bio: '  Hello there ',
      role: 'customer', // must be ignored
      is_active: false, // must be ignored
    });
    assert.deepEqual(out, {
      full_name: 'Ava  Admin',
      email: 'ava@example.com',
      username: 'ava.admin',
      phone: '+1 (555) 010-2030',
      job_title: 'Support lead',
      bio: 'Hello there',
    });
  });

  it('clears optional fields when the browser sends empty strings', () => {
    const out = validateProfileInput({
      full_name: 'Ava Admin',
      phone: '',
      username: '',
      job_title: null,
    });
    assert.equal(out.phone, null);
    assert.equal(out.username, null);
    assert.equal(out.job_title, null);
  });

  it('rejects an empty request and invalid personal fields', () => {
    expectStatus400(() => validateProfileInput({}), /No profile changes/i);
    expectStatus400(() => validateProfileInput({ full_name: '   ' }), /Full name is required/);
    expectStatus400(() => validateProfileInput({ email: 'not-an-email' }), /valid email/i);
    expectStatus400(() => validateProfileInput({ username: 'a b' }), /Username must be/);
    expectStatus400(() => validateProfileInput({ phone: 'call me' }), /valid phone/i);
    expectStatus400(() => validateProfileInput({ bio: 'x'.repeat(501) }), /Bio must be/);
  });
});

describe('preference validation', () => {
  it('accepts valid preferences and ignores unknown keys', () => {
    const out = validatePreferencesInput({
      email_notifications: false,
      notify_sla_breach: true,
      weekly_digest: true,
      timezone: 'Europe/Berlin',
      locale: 'en-GB',
      session_timeout_minutes: 60,
      role: 'admin',
    });
    assert.equal(out.email_notifications, false);
    assert.equal(out.timezone, 'Europe/Berlin');
    assert.equal(out.session_timeout_minutes, 60);
    assert.equal(out.role, undefined);
  });

  it('rejects non-boolean toggles and unknown timezones', () => {
    expectStatus400(() => validatePreferencesInput({ weekly_digest: 'yes' }), /true or false/);
    expectStatus400(() => validatePreferencesInput({ timezone: 'Mars/Olympus' }), /Invalid timezone/);
    expectStatus400(() => validatePreferencesInput({ locale: 'xx-!!!!' }), /language/i);
  });

  it('allows the default timeout (0) but bounds custom values', () => {
    assert.equal(validateSessionTimeout(0), 0);
    assert.equal(validateSessionTimeout('120'), 120);
    expectStatus400(() => validateSessionTimeout(1), /Session timeout/);
    expectStatus400(() => validateSessionTimeout(10081), /Session timeout/);
    expectStatus400(() => validateSessionTimeout('abc'), /Session timeout/);
  });
});

describe('password change validation', () => {
  it('accepts a strong, confirmed, different password', () => {
    assert.deepEqual(
      validatePasswordChange({
        current_password: 'OldPassword123!',
        new_password: 'BrandNewPassword456!',
        confirm_password: 'BrandNewPassword456!',
      }),
      { currentPassword: 'OldPassword123!', newPassword: 'BrandNewPassword456!' }
    );
  });

  it('requires the current password and a matching confirmation', () => {
    expectStatus400(() => validatePasswordChange({ new_password: 'x' }), /required/);
    expectStatus400(() => validatePasswordChange({
      current_password: 'OldPassword123!',
      new_password: 'BrandNewPassword456!',
      confirm_password: 'Different456!',
    }), /do not match/);
    expectStatus400(() => validatePasswordChange({
      current_password: 'SamePassword123!',
      new_password: 'SamePassword123!',
      confirm_password: 'SamePassword123!',
    }), /different/);
    expectStatus400(() => validatePasswordChange({
      current_password: 'OldPassword123!',
      new_password: 'password123',
      confirm_password: 'password123',
    }), /common|at least/i);
  });
});

describe('profile image validation', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const gif = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(6)]);
  const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(4)]);

  it('accepts the four supported formats by extension, MIME type and magic bytes', () => {
    assert.equal(assertProfileImage({ originalname: 'me.PNG', mimetype: 'image/png', buffer: png }).extension, '.png');
    assert.equal(assertProfileImage({ originalname: 'me.jpeg', mimetype: 'image/jpeg', buffer: jpeg }).mimeType, 'image/jpeg');
    assert.equal(assertProfileImage({ originalname: 'me.gif', mimetype: 'image/gif', buffer: gif }).extension, '.gif');
    assert.equal(assertProfileImage({ originalname: 'me.webp', mimetype: 'image/webp', buffer: webp }).extension, '.webp');
  });

  it('rejects missing files, mismatched MIME types and fake images', () => {
    expectStatus400(() => assertProfileImage(null), /Choose an image/);
    expectStatus400(
      () => assertProfileImage({ originalname: 'me.png', mimetype: 'image/svg+xml', buffer: png }),
      /Only JPEG/
    );
    expectStatus400(
      () => assertProfileImage({ originalname: 'me.png', mimetype: 'image/png', buffer: Buffer.alloc(16) }),
      /does not match/
    );
  });

  it('enforces the configured size limit', () => {
    expectStatus400(
      () => assertProfileImage({ originalname: 'me.png', mimetype: 'image/png', buffer: png }, 4),
      /MB or smaller/
    );
  });
});

describe('public user projection', () => {
  it('exposes profile fields but never secrets or storage paths', () => {
    const user = publicUser({
      id: 'u1', email: 'a@b.test', full_name: 'Ava Admin', role: 'admin',
      username: 'ava', phone: null, job_title: null, bio: null,
      avatar_path: 'avatars/abc.png', avatar_mime_type: 'image/png',
      timezone: 'UTC', locale: 'en',
      email_notifications: true, notify_ticket_assigned: false,
      notify_ticket_message: true, notify_sla_breach: true, weekly_digest: false,
      session_timeout_minutes: 60, token_version: 3, password_hash: '$2b$secret',
      is_active: true, created_at: null, updated_at: null,
    });
    assert.equal(user.has_avatar, true);
    assert.equal(user.preferences.session_timeout_minutes, 60);
    assert.equal(user.preferences.notify_ticket_assigned, false);
    assert.equal(JSON.stringify(user).includes('password_hash'), false);
    assert.equal(JSON.stringify(user).includes('avatar_path'), false);
    assert.equal(JSON.stringify(user).includes('token_version'), false);
  });
});
