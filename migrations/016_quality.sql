-- Data quality kept with each record (quality.lume). What the rules find in
-- a record kept, or in a row held, is kept in mdm.finding: a problem, or a
-- value fixed as it was kept, as a ZIP of four digits given back its leading
-- zero; never an SSN's digits. The ids a `warn` rule finds wrong are set
-- aside, in mdm.person.set_aside: kept to be shown, and matched on by no
-- rule. The records' tables are made by a load or for a new database
-- (store.lume), with these; those made before have them added here, and
-- their records no findings until they are checked again.
ALTER TABLE IF EXISTS mdm.person ADD COLUMN IF NOT EXISTS set_aside jsonb;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'mdm') THEN
    CREATE TABLE IF NOT EXISTS mdm.finding (
      id            bigserial PRIMARY KEY,
      person_id     text,
      quarantine_id int,
      batch_id      int,
      source        text NOT NULL,
      rule          text NOT NULL,
      field         text NOT NULL,
      severity      text NOT NULL,
      kind          text NOT NULL,
      message       text NOT NULL,
      value         text,
      set_aside     boolean NOT NULL DEFAULT false,
      found_at      timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS finding_person ON mdm.finding (person_id);
    CREATE INDEX IF NOT EXISTS finding_quarantine ON mdm.finding (quarantine_id);
    CREATE INDEX IF NOT EXISTS finding_rule ON mdm.finding (rule);
  END IF;
END $$;

-- Two more checks: that a value is one of a list, or is none of one, their
-- case aside (dq.lume).
ALTER TABLE mdm_config.dq_rule DROP CONSTRAINT IF EXISTS dq_rule_check_type_check;
ALTER TABLE mdm_config.dq_rule ADD CONSTRAINT dq_rule_check_type_check
  CHECK (check_type IN ('required', 'format', 'range', 'one_of', 'not_one_of'));

-- Two rules for an SSN that passes the format rule and is no one's: one
-- written in place of a real one — a digit nine times, 123-45-6789, the
-- one printed on a wallet's sample card in 1938 (078-05-1120), and the one
-- an SSA advertisement showed (219-09-9999) — and one the SSA never issues,
-- with a group of 00 or a serial of 0000. An SSN with no area the SSA
-- issues (000, 666, 9xx) the format rule finds, and the second passes any
-- value that is not nine digits, which the format rule finds too. Both
-- `warn`: the record is kept, and the SSN set aside.
INSERT INTO mdm_config.dq_rule (code, field, check_type, expr, severity, description) VALUES
  ('person_ssn_placeholder', 'ssn', 'not_one_of',
   '111111111, 222222222, 333333333, 444444444, 555555555, 777777777, 888888888, 123456789, 078051120, 219099999', 'warn',
   'SSN must not be a placeholder, such as 123-45-6789 or one digit nine times'),
  ('person_ssn_issued', 'ssn', 'format',
   '^(.{0,8}|.{10,}|[0-9]{3}(0[1-9]|[1-9][0-9])(000[1-9]|00[1-9][0-9]|0[1-9][0-9]{2}|[1-9][0-9]{3}))$', 'warn',
   'SSN must not have a group (its middle two digits) of 00 or a serial (its last four) of 0000, which the SSA never issues')
ON CONFLICT (code) DO NOTHING;

-- An MBI written with the dashes CMS prints it with, 1EG4-TE5-MK73, is one:
-- it is kept as it came, and an MBI the MBI rule finds wrong is now set
-- aside, matched on by no rule. Only the rule as 015 left it changes, and
-- its words as 003 made them; what an admin has changed since is left as
-- they keep it.
UPDATE mdm_config.dq_rule
   SET expr = '^[1-9][AC-HJKMNP-RT-Y][AC-HJKMNP-RT-Y0-9][0-9]-?[AC-HJKMNP-RT-Y][AC-HJKMNP-RT-Y0-9][0-9]-?[AC-HJKMNP-RT-Y]{2}[0-9]{2}$',
       updated_by = 'the migration',
       updated_at = now()
 WHERE code = 'person_mbi_format'
   AND expr = '^[1-9][AC-HJKMNP-RT-Y][AC-HJKMNP-RT-Y0-9][0-9][AC-HJKMNP-RT-Y][AC-HJKMNP-RT-Y0-9][0-9][AC-HJKMNP-RT-Y]{2}[0-9]{2}$';
UPDATE mdm_config.dq_rule
   SET description = 'MBI is 11 characters per the CMS spec, its dashes aside: no S, L, O, I, B or Z, and a digit first',
       updated_by = 'the migration',
       updated_at = now()
 WHERE code = 'person_mbi_format'
   AND description = 'MBI is 11 characters per the CMS spec: no S, L, O, I, B or Z, and a digit first';
