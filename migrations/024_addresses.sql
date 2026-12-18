-- Addresses in the USPS's standard form (postal.lume): each record keeps
-- the line as its source sent it, and the parts of the standard form.
-- A record kept before has none: its address is put in the standard form,
-- and its parts kept, when the service starts (store.restandardize).

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'mdm' AND table_name = 'person') THEN
    ALTER TABLE mdm.person
      ADD COLUMN IF NOT EXISTS address_as_sent text,
      ADD COLUMN IF NOT EXISTS addr_number text,
      ADD COLUMN IF NOT EXISTS addr_predir text,
      ADD COLUMN IF NOT EXISTS addr_street text,
      ADD COLUMN IF NOT EXISTS addr_suffix text,
      ADD COLUMN IF NOT EXISTS addr_postdir text,
      ADD COLUMN IF NOT EXISTS addr_unit_type text,
      ADD COLUMN IF NOT EXISTS addr_unit text,
      ADD COLUMN IF NOT EXISTS addr_po_box text,
      ADD COLUMN IF NOT EXISTS addr_status text;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'person_addr_status_check' AND conrelid = 'mdm.person'::regclass) THEN
      ALTER TABLE mdm.person ADD CONSTRAINT person_addr_status_check CHECK (addr_status IN ('parsed', 'unreadable'));
    END IF;
  END IF;
END $$;

-- the note an address that cannot be read is found with (quality.lume)
INSERT INTO mdm_config.dq_rule (code, field, check_type, expr, severity, active, description, updated_by) VALUES
  ('builtin_address_unread', 'addr_line1', 'built_in', NULL, 'info', true, 'An address should read as a house number and a street, or a PO box', 'built in')
ON CONFLICT (code) DO UPDATE SET field = excluded.field, check_type = 'built_in', severity = 'info', description = excluded.description,
  active = true, updated_by = 'built in', updated_at = now();
