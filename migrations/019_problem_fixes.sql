-- A problem the data-quality rules found is one a steward can deal with
-- (fixes.lume): each rule says what to do about it; a steward may accept a
-- problem as no problem, or correct a record's values, and a source may send
-- a record again, corrected, by the API or in a file.

-- What to do about what a rule finds, said to whoever reads the problem;
-- each ready-made check's, as dq.PRESET_ADVICE says it, and none for a
-- rule written by hand until an admin writes it.
ALTER TABLE mdm_config.dq_rule ADD COLUMN IF NOT EXISTS advice text;
UPDATE mdm_config.dq_rule SET advice = 'Ask the source for the missing value, or correct the record here if you know it.'
  WHERE advice IS NULL AND preset = 'required';
UPDATE mdm_config.dq_rule SET advice = 'Check the date with the source: it is likely mistyped, as a year of 1901 for 2001.'
  WHERE advice IS NULL AND preset = 'date_range';
UPDATE mdm_config.dq_rule SET advice = 'Check the ZIP code against the address: five digits, or five and four as 02134-1234.'
  WHERE advice IS NULL AND preset = 'zip';
UPDATE mdm_config.dq_rule SET advice = 'Check the SSN with the member or the enrolling source. It is 9 digits, and never begins 000, 666 or 9.'
  WHERE advice IS NULL AND preset = 'ssn';
UPDATE mdm_config.dq_rule SET advice = 'This SSN is one the SSA never issues. Ask the source for the member''s real SSN; if the source has none, accept the problem.'
  WHERE advice IS NULL AND preset = 'ssn_issued';
UPDATE mdm_config.dq_rule SET advice = 'A placeholder stands where the real value is missing. Ask the source for the real one; if there is none, accept the problem.'
  WHERE advice IS NULL AND preset = 'placeholder';
UPDATE mdm_config.dq_rule SET advice = 'Check the member''s Medicare card. An MBI is 11 characters, as 1EG4-TE5-MK73, with no S, L, O, I, B or Z.'
  WHERE advice IS NULL AND preset = 'mbi';
UPDATE mdm_config.dq_rule SET advice = 'Check the HICN on the member''s older Medicare card: 9 digits and a letter, as 123456789A.'
  WHERE advice IS NULL AND preset = 'hicn';
UPDATE mdm_config.dq_rule SET advice = 'Use the state''s two-letter code, as MA. Check it against the city and ZIP code.'
  WHERE advice IS NULL AND preset = 'state';
UPDATE mdm_config.dq_rule SET advice = 'Change the value to one the rule lists, or ask an admin to add it to the list.'
  WHERE advice IS NULL AND preset = 'one_of';
UPDATE mdm_config.dq_rule SET advice = 'Ask the source for the real value; if this one is right, accept the problem.'
  WHERE advice IS NULL AND preset = 'not_one_of';

-- the records' tables, made by a load or for a new database (store.lume),
-- with these; those made before have them added here
ALTER TABLE IF EXISTS mdm.finding ADD COLUMN IF NOT EXISTS corrected_by int;
ALTER TABLE IF EXISTS mdm.review ADD COLUMN IF NOT EXISTS after_change text;
ALTER TABLE IF EXISTS mdm.batch ADD COLUMN IF NOT EXISTS updates boolean NOT NULL DEFAULT false;
ALTER TABLE IF EXISTS mdm.batch ADD COLUMN IF NOT EXISTS updated int NOT NULL DEFAULT 0;
ALTER TABLE IF EXISTS mdm.batch ADD COLUMN IF NOT EXISTS unchanged int NOT NULL DEFAULT 0;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'mdm') THEN
    CREATE TABLE IF NOT EXISTS mdm.finding_decision (
      id           bigserial PRIMARY KEY,
      person_id    text NOT NULL,
      rule         text NOT NULL,
      field        text NOT NULL,
      value_key    text NOT NULL,
      reason       text NOT NULL,
      decided_by   text NOT NULL,
      decided_at   timestamptz NOT NULL DEFAULT now(),
      withdrawn_by text,
      withdrawn_at timestamptz
    );
    CREATE INDEX IF NOT EXISTS finding_decision_person ON mdm.finding_decision (person_id);
    CREATE TABLE IF NOT EXISTS mdm.correction (
      id        serial PRIMARY KEY,
      person_id text NOT NULL,
      via       text NOT NULL CHECK (via IN ('steward', 'api', 'file')),
      made_by   text NOT NULL,
      made_at   timestamptz NOT NULL DEFAULT now(),
      reason    text,
      batch_id  int,
      before    jsonb NOT NULL,
      after     jsonb NOT NULL,
      -- the SSN's hash before, to put it back; never shown
      ssn_hash_before text
    );
    CREATE INDEX IF NOT EXISTS correction_person ON mdm.correction (person_id);
  END IF;
END $$;
