-- When each record first arrived (store.lume `times_of`). `seen_at` moves
-- forward when a source sends the record again or a steward corrects it;
-- `received_at` never moves. A record kept before this gets the earliest
-- time known of it: when it was last sent, first corrected, or first merged.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'mdm' AND table_name = 'person') THEN
    ALTER TABLE mdm.person ADD COLUMN IF NOT EXISTS received_at timestamptz;
    UPDATE mdm.person p SET received_at = least(
      p.seen_at,
      (SELECT min(c.made_at) FROM mdm.correction c WHERE c.person_id = p.id),
      (SELECT min(e.made_at) FROM mdm.merge_event e WHERE p.id = ANY(e.records))
    ) WHERE p.received_at IS NULL;
    ALTER TABLE mdm.person ALTER COLUMN received_at SET DEFAULT now();
    ALTER TABLE mdm.person ALTER COLUMN received_at SET NOT NULL;
  END IF;
END $$;
