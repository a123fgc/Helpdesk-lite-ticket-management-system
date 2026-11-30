-- ============================================================
-- 005 — Customer Satisfaction Survey (CSAT)
--
-- Canonical table: ticket_surveys (one survey per resolved ticket).
-- The legacy `surveys` table is kept reachable as a compatibility view so old
-- links, integrations and SQL keep working. All existing rows are preserved.
--
-- Idempotent: safe to re-run against a partially upgraded database.
-- ============================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Promote the existing surveys table (and its data) instead of creating an
-- empty second store. If a ticket_surveys table already exists, legacy rows
-- are copied across below.
DO $$
BEGIN
  IF to_regclass('public.ticket_surveys') IS NULL
     AND to_regclass('public.surveys') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE surveys RENAME TO ticket_surveys';
  ELSIF to_regclass('public.ticket_surveys') IS NULL THEN
    EXECUTE $ddl$
      CREATE TABLE ticket_surveys (
        id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        ticket_id     UUID UNIQUE REFERENCES tickets(id) ON DELETE CASCADE,
        customer_id   UUID REFERENCES users(id) ON DELETE SET NULL,
        rating        INTEGER,
        feedback      TEXT,
        comment       TEXT,
        token         VARCHAR(255) UNIQUE,
        expires_at    TIMESTAMPTZ,
        email_sent_at TIMESTAMPTZ,
        submitted_at  TIMESTAMPTZ,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    $ddl$;
  END IF;
END $$;

ALTER TABLE ticket_surveys
  ADD COLUMN IF NOT EXISTS customer_id   UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS feedback      TEXT,
  ADD COLUMN IF NOT EXISTS comment       TEXT,
  ADD COLUMN IF NOT EXISTS expires_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS email_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Copy rows when both tables pre-existed this migration (manual setups).
DO $$
BEGIN
  IF to_regclass('public.surveys') IS NOT NULL
     AND to_regclass('public.ticket_surveys') IS NOT NULL
     AND to_regclass('public.surveys') <> to_regclass('public.ticket_surveys') THEN
    EXECUTE $sql$
      INSERT INTO ticket_surveys(id,ticket_id,rating,feedback,comment,token,submitted_at,created_at,updated_at)
      SELECT s.id,s.ticket_id,s.rating,s.comment,s.comment,s.token,s.submitted_at,s.created_at,s.created_at
        FROM surveys s
       WHERE NOT EXISTS (SELECT 1 FROM ticket_surveys ts WHERE ts.ticket_id = s.ticket_id)
    $sql$;
  END IF;
END $$;

-- Backfill the new columns from the data that was already there.
UPDATE ticket_surveys ts
   SET customer_id = t.created_by
  FROM tickets t
 WHERE ts.customer_id IS NULL AND ts.ticket_id = t.id;

UPDATE ticket_surveys
   SET feedback = comment
 WHERE feedback IS NULL AND comment IS NOT NULL;

UPDATE ticket_surveys SET updated_at = created_at WHERE updated_at IS NULL;

-- Legacy tokens were tok_<uuid> in very old databases. Give them a secure
-- token only when one is actually missing (never rotate a link already sent).
UPDATE ticket_surveys
   SET token = encode(gen_random_bytes(32), 'hex')
 WHERE token IS NULL OR btrim(token) = '';

ALTER TABLE ticket_surveys ALTER COLUMN ticket_id SET NOT NULL;
ALTER TABLE ticket_surveys ALTER COLUMN token SET NOT NULL;

-- Constraints are created by name so a re-run cannot stack duplicates.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conrelid = 'ticket_surveys'::regclass AND conname = 'ticket_surveys_ticket_id_key') THEN
    ALTER TABLE ticket_surveys ADD CONSTRAINT ticket_surveys_ticket_id_key UNIQUE (ticket_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conrelid = 'ticket_surveys'::regclass AND conname = 'ticket_surveys_token_key') THEN
    ALTER TABLE ticket_surveys ADD CONSTRAINT ticket_surveys_token_key UNIQUE (token);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conrelid = 'ticket_surveys'::regclass AND conname = 'ticket_surveys_rating_check') THEN
    ALTER TABLE ticket_surveys ADD CONSTRAINT ticket_surveys_rating_check
      CHECK (rating IS NULL OR (rating BETWEEN 1 AND 5));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conrelid = 'ticket_surveys'::regclass AND conname = 'ticket_surveys_submitted_requires_rating') THEN
    ALTER TABLE ticket_surveys ADD CONSTRAINT ticket_surveys_submitted_requires_rating
      CHECK (submitted_at IS NULL OR rating BETWEEN 1 AND 5);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conrelid = 'ticket_surveys'::regclass AND conname = 'ticket_surveys_feedback_length') THEN
    ALTER TABLE ticket_surveys ADD CONSTRAINT ticket_surveys_feedback_length
      CHECK (feedback IS NULL OR char_length(feedback) <= 5000);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_ticket_surveys_customer
  ON ticket_surveys (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ticket_surveys_submitted
  ON ticket_surveys (submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_ticket_surveys_pending
  ON ticket_surveys (created_at) WHERE submitted_at IS NULL;

DROP TRIGGER IF EXISTS trg_ticket_surveys_updated ON ticket_surveys;
CREATE TRIGGER trg_ticket_surveys_updated
  BEFORE UPDATE ON ticket_surveys FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Read-only-by-convention compatibility view. Simple column aliases keep it
-- auto-updatable, so legacy `UPDATE surveys SET comment = ...` still works.
DO $$
BEGIN
  IF to_regclass('public.surveys') IS NULL THEN
    EXECUTE $ddl$
      CREATE VIEW surveys AS
        SELECT id, ticket_id, rating, feedback AS comment, token,
               expires_at, email_sent_at, submitted_at, created_at, updated_at
          FROM ticket_surveys
    $ddl$;
  END IF;
END $$;

-- Allow the new event through the existing webhook_events constraint.
DO $$
DECLARE
  c        record;
  has_new  boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'webhook_events'::regclass
       AND pg_get_constraintdef(oid) LIKE '%ticket.survey_requested%'
  ) INTO has_new;

  IF NOT has_new THEN
    FOR c IN
      SELECT conname FROM pg_constraint
       WHERE conrelid = 'webhook_events'::regclass
         AND contype = 'c'
         AND pg_get_constraintdef(oid) LIKE '%event_type%'
    LOOP
      EXECUTE format('ALTER TABLE webhook_events DROP CONSTRAINT %I', c.conname);
    END LOOP;

    ALTER TABLE webhook_events
      ADD CONSTRAINT webhook_events_event_type_check
      CHECK (event_type IN ('ticket.created','ticket.status_changed','ticket.resolved',
                            'ticket.survey_requested','ticket.sla_breach'));
  END IF;
END $$;
