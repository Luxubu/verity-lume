-- The links between tables that only the app kept, now kept by the database
-- itself (store.lume LINK_KEYS makes the same for a database loaded afresh).
--
-- * A user is deactivated, never deleted, so the audit can name them.
-- * The built-in checks are rules too, so every problem names a rule.
-- * A master merged away, or left with no records, is kept and marked, so
--   merge history can name it; one that history names and an earlier
--   version deleted is put back, marked.
-- * Each link is added for new rows, and checked on the rows there already
--   only when none would break it; else a notice says how many would, and
--   nothing is deleted to make it hold.

ALTER TABLE mdm_auth.app_user ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;

ALTER TABLE mdm_config.dq_rule DROP CONSTRAINT IF EXISTS dq_rule_check_type_check;
ALTER TABLE mdm_config.dq_rule ADD CONSTRAINT dq_rule_check_type_check
  CHECK (check_type IN ('required', 'format', 'range', 'one_of', 'not_one_of', 'built_in'));

INSERT INTO mdm_config.dq_rule (code, field, check_type, expr, severity, active, description, updated_by) VALUES
  ('builtin_no_id', 'source_object_id', 'built_in', NULL, 'fatal', true, 'A record must have an id', 'built in'),
  ('builtin_unreadable_dob', 'dob', 'built_in', NULL, 'fatal', true, 'A birth date must be a real day, written 1980-01-15 or 01/15/1980', 'built in'),
  ('builtin_unknown_state', 'state', 'built_in', NULL, 'fatal', true, 'A state must be one of the United States''', 'built in'),
  ('builtin_field_count', 'source_object_id', 'built_in', NULL, 'fatal', true, 'A row of a file must have as many fields as its header', 'built in'),
  ('builtin_duplicate_id', 'source_object_id', 'built_in', NULL, 'fatal', true, 'A record''s id must not be another record''s', 'built in'),
  -- a row held, before data quality was kept, for a reason no check writes
  -- now (migrations/021)
  ('builtin_held', 'record', 'built_in', NULL, 'fatal', true, 'A row held for a reason given in words', 'built in')
ON CONFLICT (code) DO UPDATE SET field = excluded.field, check_type = 'built_in', expr = NULL, description = excluded.description,
  active = true, updated_by = 'built in', updated_at = now();

DO $$
DECLARE
  l record;
  n bigint;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'audit_user_id_fkey' AND conrelid = 'mdm_auth.audit'::regclass) THEN
    ALTER TABLE mdm_auth.audit ADD CONSTRAINT audit_user_id_fkey FOREIGN KEY (user_id) REFERENCES mdm_auth.app_user (id) NOT VALID;
    SELECT count(*) INTO n FROM mdm_auth.audit a
      WHERE a.user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM mdm_auth.app_user u WHERE u.id = a.user_id);
    IF n = 0 THEN
      ALTER TABLE mdm_auth.audit VALIDATE CONSTRAINT audit_user_id_fkey;
    ELSE
      RAISE NOTICE '% audit rows name a user deleted before users were deactivated instead: the link checks new rows only', n;
    END IF;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'mdm' AND table_name = 'master') THEN
    RETURN;
  END IF;

  ALTER TABLE mdm.master ADD COLUMN IF NOT EXISTS state text NOT NULL DEFAULT 'active';
  ALTER TABLE mdm.master ADD COLUMN IF NOT EXISTS merged_into int;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'master_state_check' AND conrelid = 'mdm.master'::regclass) THEN
    ALTER TABLE mdm.master ADD CONSTRAINT master_state_check CHECK (state IN ('active', 'merged', 'emptied'));
  END IF;

  -- a master merge history names that is gone: merged into the master kept
  -- by the last steward merge it lost, not undone; else emptied
  INSERT INTO mdm.master (id, records, state, merged_into)
  SELECT g.id, 0, CASE WHEN s.kept IS NULL THEN 'emptied' ELSE 'merged' END, s.kept
  FROM (SELECT DISTINCT x AS id FROM mdm.merge_event e, LATERAL (VALUES (e.kept), (e.gone)) AS v (x) WHERE x IS NOT NULL) g
  LEFT JOIN LATERAL (
    SELECT e.kept FROM mdm.merge_event e
    WHERE e.gone = g.id AND e.kind = 'steward' AND e.reversed_by IS NULL
    ORDER BY e.id DESC LIMIT 1
  ) s ON true
  WHERE NOT EXISTS (SELECT 1 FROM mdm.master m WHERE m.id = g.id);
  -- one merged into a master that is gone too, and not put back: emptied
  UPDATE mdm.master m SET state = 'emptied', merged_into = NULL
  WHERE m.merged_into IS NOT NULL AND NOT EXISTS (SELECT 1 FROM mdm.master k WHERE k.id = m.merged_into);
  PERFORM setval(pg_get_serial_sequence('mdm.master', 'id'), greatest((SELECT max(id) FROM mdm.master), 1));

  FOR l IN SELECT * FROM (VALUES
    ('mdm.master', 'master_merged_into_fkey', 'merged_into', 'mdm.master', 'id', false),
    ('mdm.finding', 'finding_person_id_fkey', 'person_id', 'mdm.person', 'id', true),
    ('mdm.finding', 'finding_quarantine_id_fkey', 'quarantine_id', 'mdm.quarantine', 'id', true),
    ('mdm.finding', 'finding_batch_id_fkey', 'batch_id', 'mdm.batch', 'id', true),
    ('mdm.finding', 'finding_rule_fkey', 'rule', 'mdm_config.dq_rule', 'code', true),
    ('mdm.finding', 'finding_corrected_by_fkey', 'corrected_by', 'mdm.correction', 'id', true),
    ('mdm.finding_decision', 'finding_decision_person_id_fkey', 'person_id', 'mdm.person', 'id', true),
    ('mdm.finding_decision', 'finding_decision_rule_fkey', 'rule', 'mdm_config.dq_rule', 'code', true),
    ('mdm.correction', 'correction_person_id_fkey', 'person_id', 'mdm.person', 'id', true),
    ('mdm.correction', 'correction_batch_id_fkey', 'batch_id', 'mdm.batch', 'id', true),
    ('mdm.merge_event', 'merge_event_review_id_fkey', 'review_id', 'mdm.review', 'id', true),
    ('mdm.merge_event', 'merge_event_kept_fkey', 'kept', 'mdm.master', 'id', true),
    ('mdm.merge_event', 'merge_event_gone_fkey', 'gone', 'mdm.master', 'id', true)
  ) AS v (tbl, con, col, ref, refcol, deferred)
  LOOP
    CONTINUE WHEN EXISTS (SELECT 1 FROM pg_constraint WHERE conname = l.con AND conrelid = l.tbl::regclass);
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %s (%I)%s NOT VALID',
      l.tbl, l.con, l.col, l.ref, l.refcol, CASE WHEN l.deferred THEN ' DEFERRABLE INITIALLY DEFERRED' ELSE '' END);
    EXECUTE format('SELECT count(*) FROM %s x WHERE x.%I IS NOT NULL AND NOT EXISTS (SELECT 1 FROM %s y WHERE y.%I = x.%I)',
      l.tbl, l.col, l.ref, l.refcol, l.col) INTO n;
    IF n = 0 THEN
      EXECUTE format('ALTER TABLE %s VALIDATE CONSTRAINT %I', l.tbl, l.con);
    ELSE
      RAISE NOTICE '% rows of % name a % that is not there: % checks new rows only', n, l.tbl, l.ref, l.con;
    END IF;
  END LOOP;

  CREATE OR REPLACE FUNCTION mdm.records_exist() RETURNS trigger LANGUAGE plpgsql AS $f$
  DECLARE missing text;
  BEGIN
    SELECT r INTO missing FROM unnest(NEW.records) AS r WHERE NOT EXISTS (SELECT 1 FROM mdm.person p WHERE p.id = r) LIMIT 1;
    IF missing IS NOT NULL THEN
      RAISE EXCEPTION 'no record %, which a row of % names', missing, TG_TABLE_NAME USING ERRCODE = 'foreign_key_violation';
    END IF;
    RETURN NULL;
  END $f$;
  DROP TRIGGER IF EXISTS merge_event_records ON mdm.merge_event;
  CREATE CONSTRAINT TRIGGER merge_event_records AFTER INSERT OR UPDATE OF records ON mdm.merge_event
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION mdm.records_exist();
  DROP TRIGGER IF EXISTS contact_choice_records ON mdm.contact_choice;
  CREATE CONSTRAINT TRIGGER contact_choice_records AFTER INSERT OR UPDATE OF records ON mdm.contact_choice
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION mdm.records_exist();
END $$;
