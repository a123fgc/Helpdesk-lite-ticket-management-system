const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { query } = require('../config/db');

async function authRequired(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing token' });

  let claims;
  try {
    claims = jwt.verify(token, env.jwtSecret);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  if (!claims || typeof claims.sub !== 'string') {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  try {
    const { rows } = await query(
      `SELECT role, token_version, session_timeout_minutes
         FROM users WHERE id=$1 AND is_active=TRUE`,
      [claims.sub]
    );
    if (!rows.length) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    // A password change or "sign out other devices" bumps token_version.
    // Tokens issued before that feature have no `ver` claim => version 0.
    const tokenVersion = Number.isInteger(claims.ver) ? claims.ver : 0;
    if (tokenVersion !== Number(rows[0].token_version || 0)) {
      return res.status(401).json({ error: 'Session has been ended. Please sign in again.' });
    }

    // Optional per-account maximum token age. 0 means use JWT_EXPIRES_IN.
    const timeout = Number(rows[0].session_timeout_minutes) || 0;
    if (timeout > 0 && Number.isFinite(claims.iat)
        && (Date.now() / 1000 - claims.iat) > timeout * 60) {
      return res.status(401).json({ error: 'Session expired. Please sign in again.' });
    }

    req.user = { ...claims, role: rows[0].role };
    next();
  } catch (e) {
    next(e);
  }
}
module.exports = { authRequired };