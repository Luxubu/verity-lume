-- How likely a review's two records are one person, and the model a load
-- learned it by (triage.lume). The records' tables are made by a load or for
-- a new database (store.lume), with these; those made before have them added
-- here, and their reviews no likelihood until the records are loaded again.
ALTER TABLE IF EXISTS mdm.review ADD COLUMN IF NOT EXISTS likelihood double precision;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'mdm') THEN
    CREATE TABLE IF NOT EXISTS mdm.triage_model (
      field int NOT NULL,
      level int NOT NULL,
      m     double precision NOT NULL,
      u     double precision NOT NULL
    );
  END IF;
END $$;
