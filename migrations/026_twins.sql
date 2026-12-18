-- Records that look like twins (twins.lume): a steward's word on them, kept
-- between two records and holding between the masters they are in; and an
-- index to find records of one last name and birth date.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'mdm' AND table_name = 'person') THEN
    CREATE TABLE IF NOT EXISTS mdm.twin_check (
      id       serial PRIMARY KEY,
      a        text NOT NULL,
      b        text NOT NULL,
      verdict  text NOT NULL CHECK (verdict IN ('twins', 'not twins')),
      note     text,
      made_by  text NOT NULL,
      made_at  timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS twin_check_a ON mdm.twin_check (a);
    CREATE INDEX IF NOT EXISTS twin_check_b ON mdm.twin_check (b);
    CREATE INDEX IF NOT EXISTS person_last_dob ON mdm.person (last_name, dob);
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'twin_check_a_fkey') THEN
      ALTER TABLE mdm.twin_check ADD CONSTRAINT twin_check_a_fkey FOREIGN KEY (a) REFERENCES mdm.person (id) DEFERRABLE INITIALLY DEFERRED;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'twin_check_b_fkey') THEN
      ALTER TABLE mdm.twin_check ADD CONSTRAINT twin_check_b_fkey FOREIGN KEY (b) REFERENCES mdm.person (id) DEFERRABLE INITIALLY DEFERRED;
    END IF;
  END IF;
END $$;
