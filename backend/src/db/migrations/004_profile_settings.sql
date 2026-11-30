-- ============================================================
-- HelpDesk Lite — Profile & account settings
--
-- Idempotent: safe to re-run against a database that already has some or all
-- of these columns. No existing data is modified or deleted.
-- ============================================================

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS username                 VARCHAR(50),
  ADD COLUMN IF NOT EXISTS phone                    VARCHAR(50),
  ADD COLUMN IF NOT EXISTS job_title                VARCHAR(120),
  ADD COLUMN IF NOT EXISTS bio                      TEXT,
  ADD COLUMN IF NOT EXISTS avatar_path              VARCHAR(255),
  ADD COLUMN IF NOT EXISTS avatar_mime_type         VARCHAR(100),

  -- Account preferences
  ADD COLUMN IF NOT EXISTS timezone                 VARCHAR(100) NOT NULL DEFAULT 'UTC',
  ADD COLUMN IF NOT EXISTS locale                   VARCHAR(20)  NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS email_notifications      BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS notify_ticket_assigned   BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS notify_ticket_message    BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS notify_sla_breach        BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS weekly_digest            BOOLEAN NOT NULL DEFAULT FALSE,

  -- 0 keeps the JWT_EXPIRES_IN lifetime; any other value is a per-account
  -- maximum token age in minutes (checked on every authenticated request).
  ADD COLUMN IF NOT EXISTS session_timeout_minutes  INTEGER NOT NULL DEFAULT 0
    CHECK (session_timeout_minutes = 0 OR (session_timeout_minutes >= 5 AND session_timeout_minutes <= 10080)),

  -- Bumped on password change and on "sign out other devices" so tokens
  -- issued before the change stop being accepted.
  ADD COLUMN IF NOT EXISTS token_version            INTEGER NOT NULL DEFAULT 0;

-- Usernames are optional and display-only (login remains email-based), but
-- must not collide regardless of case. Partial index keeps NULLs unlimited.
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower
  ON users (lower(username)) WHERE username IS NOT NULL;

-- Faster lookup of the handful of columns sent to the browser on /auth/me.
CREATE INDEX IF NOT EXISTS idx_users_email_active ON users (email) WHERE is_active = TRUE;
