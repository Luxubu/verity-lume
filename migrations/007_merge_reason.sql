-- Why a steward merged two masters, or undid a joining, in their words, as
-- Verity's merge_event keeps it. The records' tables are made by a load or
-- for a new database (store.lume), with this; those made before it have it
-- added here.
ALTER TABLE IF EXISTS mdm.merge_event ADD COLUMN IF NOT EXISTS reason text;
