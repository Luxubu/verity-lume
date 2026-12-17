-- How to reach a person (contacts.lume): each record may carry a phone, an
-- email and a preferred language, beside its address; a person shows every
-- one their records carry, each once, and one of each kind is the primary.
-- A steward may choose the primary, or mark a value outdated. These are
-- shown, never matched on.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'mdm') THEN
    ALTER TABLE mdm.person ADD COLUMN IF NOT EXISTS phone text;
    ALTER TABLE mdm.person ADD COLUMN IF NOT EXISTS email text;
    ALTER TABLE mdm.person ADD COLUMN IF NOT EXISTS language text;
    -- when a source last sent the record; those kept before, now
    ALTER TABLE mdm.person ADD COLUMN IF NOT EXISTS seen_at timestamptz NOT NULL DEFAULT now();
    CREATE TABLE IF NOT EXISTS mdm.contact_choice (
      id           serial PRIMARY KEY,
      kind         text NOT NULL CHECK (kind IN ('address', 'phone', 'email', 'language')),
      value_key    text NOT NULL,
      choice       text NOT NULL CHECK (choice IN ('primary', 'outdated')),
      records      text[] NOT NULL,
      reason       text NOT NULL,
      made_by      text NOT NULL,
      made_at      timestamptz NOT NULL DEFAULT now(),
      withdrawn_by text,
      withdrawn_at timestamptz
    );
    CREATE INDEX IF NOT EXISTS contact_choice_records ON mdm.contact_choice USING gin (records);
  END IF;
END $$;

-- Three ready-made checks for them, each only flagging what it finds: a
-- phone that is not a US number of 10 digits, an email with no @ and domain,
-- a language the app does not know.
INSERT INTO mdm_config.dq_rule (code, field, check_type, expr, severity, description, preset, advice) VALUES
  ('person_phone_format', 'phone', 'format', '^(\+?1[ .-]?)?(\([0-9]{3}\)|[0-9]{3})[ .-]?[0-9]{3}[ .-]?[0-9]{4}$', 'warn',
   'Phone must be a US number of 10 digits', 'phone',
   'Check the number with the member or the source: a US phone has 10 digits, as (206) 555-0142.'),
  ('person_email_format', 'email', 'format', '^[^@\s]+@[^@\s]+\.[^@\s]+$', 'warn',
   'Email must have one @ and a domain', 'email',
   'Check the address with the member: it has one @ and a domain, as jane.doe@example.com.'),
  ('person_language_known', 'language', 'one_of',
   'en, es, zh, vi, ko, tl, ru, ar, fr, ht, pt, de, it, pl, ja, hi, fa, ur, bn, pa, gu, hy, km, hmn, so, am, uk, el, he, ne, my, lo, th, sw, ase', 'warn',
   'Language must be one the app knows', 'language',
   'Use the language''s name or code, as Spanish or es. If it is a language the app does not know, accept the problem.')
ON CONFLICT (code) DO NOTHING;
