-- The records whose address is not in the USPS's standard form yet, found
-- at once by the service as it starts (store.restandardize), however many
-- records there are: the index holds only those, so it is empty once all
-- are converted.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'mdm' AND table_name = 'person') THEN
    CREATE INDEX IF NOT EXISTS person_addr_unconverted ON mdm.person (id) WHERE addr_status IS NULL AND address IS NOT NULL;
  END IF;
END $$;
