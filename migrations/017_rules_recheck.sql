-- The data-quality rules as an admin reads them (dq.lume): each says which
-- ready-made check it was made from, its `preset`, so the Rules page can
-- say it in a sentence and offer it again; `custom` for one written by hand.
ALTER TABLE mdm_config.dq_rule ADD COLUMN IF NOT EXISTS preset text;

UPDATE mdm_config.dq_rule SET preset = 'required'    WHERE preset IS NULL AND check_type = 'required';
UPDATE mdm_config.dq_rule SET preset = 'date_range'  WHERE preset IS NULL AND check_type = 'range';
UPDATE mdm_config.dq_rule SET preset = 'zip'         WHERE preset IS NULL AND code = 'person_zip_format';
UPDATE mdm_config.dq_rule SET preset = 'ssn'         WHERE preset IS NULL AND code = 'person_ssn_format';
UPDATE mdm_config.dq_rule SET preset = 'mbi'         WHERE preset IS NULL AND code = 'person_mbi_format';
UPDATE mdm_config.dq_rule SET preset = 'placeholder' WHERE preset IS NULL AND code = 'person_ssn_placeholder';
UPDATE mdm_config.dq_rule SET preset = 'ssn_issued'  WHERE preset IS NULL AND code = 'person_ssn_issued';
UPDATE mdm_config.dq_rule SET preset = 'one_of'      WHERE preset IS NULL AND check_type = 'one_of';
UPDATE mdm_config.dq_rule SET preset = 'not_one_of'  WHERE preset IS NULL AND check_type = 'not_one_of';
UPDATE mdm_config.dq_rule SET preset = 'custom'      WHERE preset IS NULL;

-- A re-check of the records kept (recheck.lume), asked for when a rule is
-- saved, turned on or off, or removed, or by an admin: each record judged
-- again by the rules as they are, its problems replaced and its ids set
-- aside or given back; no record is merged or split. One is read at a time,
-- by the server that took it, and a newer one asked for ends an older one.
-- It is kept here, beside the rules, since a load makes the records' tables
-- afresh.
CREATE TABLE IF NOT EXISTS mdm_config.recheck (
  id          serial PRIMARY KEY,
  reason      text NOT NULL,
  asked_by    text NOT NULL,
  asked_at    timestamptz NOT NULL DEFAULT now(),
  -- `queued`, `running`, `done`, `failed`, or `superseded` by a newer one
  state       text NOT NULL DEFAULT 'queued',
  started_at  timestamptz,
  finished_at timestamptz,
  total       int,
  done        int NOT NULL DEFAULT 0,
  changed     int NOT NULL DEFAULT 0,
  -- the last record judged, in order of their ids: one stopped goes on after it
  after       text,
  error       text,
  reader      text,
  beat        timestamptz NOT NULL DEFAULT now()
);

-- The values a record came with that a rule found wrong, or kept fixed —
-- a ZIP of three digits, an MBI in lower case — kept with the record, so a
-- re-check judges them again as they came though their rule was off for a
-- while; taken, for the records kept before, from what was found in them.
ALTER TABLE IF EXISTS mdm.person ADD COLUMN IF NOT EXISTS came jsonb;
DO $$
BEGIN
  IF to_regclass('mdm.finding') IS NOT NULL THEN
    UPDATE mdm.person p SET came = v.came
      FROM (
        SELECT person_id, jsonb_object_agg(field, value) AS came
        FROM (SELECT DISTINCT ON (person_id, field) person_id, field, value FROM mdm.finding
              WHERE person_id IS NOT NULL AND value IS NOT NULL AND field <> 'ssn' ORDER BY person_id, field, id) f
        GROUP BY person_id
      ) v
     WHERE p.id = v.person_id AND p.came IS NULL;
  END IF;
END $$;

-- The records kept before this release have no problems kept with them:
-- the first start after it judges them all once.
DO $$
BEGIN
  -- two steps: a new database has no mdm.person yet, and a query naming it
  -- fails even where it would not run
  IF to_regclass('mdm.person') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM mdm.person) THEN
      INSERT INTO mdm_config.recheck (reason, asked_by) VALUES ('the records kept before the data-quality release', 'the migration');
    END IF;
  END IF;
END $$;
