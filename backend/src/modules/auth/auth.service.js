const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { query } = require('../../config/db');
const env = require('../../config/env');
const { assertValidPassword } = require('../../utils/password');
const { publicUser } = require('../../utils/user');

async function signup({ email, password, full_name }) {
  assertValidPassword(password);
  const exists = await query('SELECT 1 FROM users WHERE email=$1', [email]);
  if (exists.rowCount) {
    const err = new Error('Email already registered'); err.status = 409; throw err;
  }
  const hash = await bcrypt.hash(password, 10);
  // signup always creates a customer
  const { rows } = await query(
    `INSERT INTO users(email,password_hash,full_name,role)
     VALUES ($1,$2,$3,'customer') RETURNING *`,
    [email, hash, full_name]
  );
  return { user: publicUser(rows[0]), token: issue(rows[0]) };
}

async function login({ email, password }) {
  const { rows } = await query('SELECT * FROM users WHERE email=$1', [email]);
  const user = rows[0];
  if (!user || !user.is_active) {
    const err = new Error('Invalid credentials'); err.status = 401; throw err;
  }
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) { const err = new Error('Invalid credentials'); err.status = 401; throw err; }

  return { user: publicUser(user), token: issue(user) };
}

/**
 * `ver` lets a password change or "sign out other devices" invalidate older
 * tokens without rotating JWT_SECRET for every user. Tokens issued before
 * this feature have no `ver` claim and are treated as version 0.
 */
function issue(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      email: user.email,
      name: user.full_name,
      ver: Number(user.token_version) || 0,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

module.exports = { signup, login, issue };
