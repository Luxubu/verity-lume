-- What a batch needs to be read on after the service stopped as it read it:
-- its file and mapping, the last line of it kept, who reads it, and when
-- they last kept a row. The records' tables are made by a load or for a new
-- database (store.lume), with these; those made before them have them added
-- here.
ALTER TABLE IF EXISTS mdm.batch ADD COLUMN IF NOT EXISTS path text;
ALTER TABLE IF EXISTS mdm.batch ADD COLUMN IF NOT EXISTS mapping text;
ALTER TABLE IF EXISTS mdm.batch ADD COLUMN IF NOT EXISTS line int NOT NULL DEFAULT 0;
ALTER TABLE IF EXISTS mdm.batch ADD COLUMN IF NOT EXISTS reader text;
ALTER TABLE IF EXISTS mdm.batch ADD COLUMN IF NOT EXISTS beat timestamptz NOT NULL DEFAULT now();
