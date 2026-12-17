-- Rows held before data quality was kept (016) have the reasons they were
-- held for, as words, and no problems in mdm.finding: so the Quality
-- overview counted them as held while the Problems page, which lists
-- problems, showed none of them. Each open row with no problem is given one
-- for each of its reasons, read as today's checks would have found it:
--   - a rule's words end "(rule <code>)": that rule, its field and severity;
--   - a built-in's words are matched as quality.lume writes them;
--   - any other reason is `builtin_held`, about the whole record.
-- What a reason quotes between backticks is the value, but an SSN's.
-- Rows held since have their problems already, and are left as they are,
-- so it may run again and change nothing.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'mdm' AND table_name = 'finding')
     AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'mdm' AND table_name = 'quarantine') THEN
    INSERT INTO mdm.finding (quarantine_id, batch_id, source, rule, field, severity, kind, message, value)
    SELECT r.id, r.batch_id, r.source, r.rule,
      coalesce(d.field, r.builtin_field),
      coalesce(d.severity, 'fatal'),
      'problem',
      r.message,
      CASE WHEN coalesce(d.field, r.builtin_field) = 'ssn' THEN NULL ELSE substring(r.why FROM '`([^`]*)`') END
    FROM (
      SELECT q.id, q.batch_id, m.why, m.n,
        coalesce(nullif(b.source, ''), nullif(split_part(q.record::json ->> 'source_object_id', '-', 1), ''), 'UNKNOWN') AS source,
        CASE
          WHEN m.why ~ ' \(rule [A-Za-z0-9_]+\)$' THEN substring(m.why FROM ' \(rule ([A-Za-z0-9_]+)\)$')
          WHEN m.why = 'no id' THEN 'builtin_no_id'
          WHEN m.why LIKE 'the birth date `%` is not one%' THEN 'builtin_unreadable_dob'
          WHEN m.why LIKE 'the state `%` is not one of%' THEN 'builtin_unknown_state'
          WHEN m.why ~ '^the row has [0-9]+ fields' THEN 'builtin_field_count'
          WHEN m.why LIKE '%already%' THEN 'builtin_duplicate_id'
          ELSE 'builtin_held'
        END AS rule,
        CASE
          WHEN m.why LIKE 'the birth date `%` is not one%' THEN 'dob'
          WHEN m.why LIKE 'the state `%` is not one of%' THEN 'state'
          WHEN m.why = 'no id' OR m.why ~ '^the row has [0-9]+ fields' OR m.why LIKE '%already%' THEN 'source_object_id'
          ELSE 'record'
        END AS builtin_field,
        regexp_replace(m.why, ' \(rule [A-Za-z0-9_]+\)$', '') AS message
      FROM mdm.quarantine q
      JOIN mdm.batch b ON b.id = q.batch_id
      CROSS JOIN LATERAL regexp_split_to_table(coalesce(q.reasons, ''), E'\n') WITH ORDINALITY AS m(why, n)
      WHERE q.state = 'open'
        AND btrim(m.why) <> ''
        AND NOT EXISTS (SELECT 1 FROM mdm.finding f WHERE f.quarantine_id = q.id)
    ) r
    LEFT JOIN mdm_config.dq_rule d ON d.code = r.rule
    ORDER BY r.id, r.n;
  END IF;
END $$;
