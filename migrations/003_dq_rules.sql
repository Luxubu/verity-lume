-- Data-quality rules, as Verity's ref_dq_rules has them, for the rows a
-- batch reads (dq.lume): an admin keeps them. These are Verity's PERSON
-- rules whose fields a record here has — no email, no phone — with their
-- severities, and its CIL rules for an SSN and an MBI, for every source. An
-- SSN's rule is Verity's without its look-ahead, which Rust's regular
-- expressions have not: no 000, 666 or 9xx area, in nine digits.
CREATE TABLE mdm_config.dq_rule (
  code        text PRIMARY KEY,
  field       text NOT NULL,
  check_type  text NOT NULL CHECK (check_type IN ('required', 'format', 'range')),
  expr        text,
  severity    text NOT NULL CHECK (severity IN ('fatal', 'warn', 'info')),
  source      text,
  active      boolean NOT NULL DEFAULT true,
  description text NOT NULL,
  updated_by  text NOT NULL DEFAULT 'the migration',
  updated_at  timestamptz NOT NULL DEFAULT now()
);

INSERT INTO mdm_config.dq_rule (code, field, check_type, expr, severity, description) VALUES
  ('person_dob_not_null', 'dob', 'required', NULL, 'fatal', 'DOB is required for identity resolution'),
  ('person_dob_range', 'dob', 'range', '1900-01-01..today', 'fatal', 'DOB must be a plausible past date'),
  ('person_name_not_null', 'name', 'required', NULL, 'warn', 'First or last name must be present'),
  ('person_zip_format', 'zip', 'format', '^[0-9]{5}(-[0-9]{4})?$', 'warn', 'ZIP code must be 5 or 9 digits'),
  ('person_ssn_format', 'ssn', 'format', '^(00[1-9]|0[1-9][0-9]|[1-578][0-9]{2}|6[0-57-9][0-9]|66[0-57-9])[0-9]{6}$', 'warn',
   'SSN must be 9 digits, not in an area the SSA never issues (000, 666, 9xx)'),
  ('person_mbi_format', 'mbi', 'format',
   '^[1-9][A-CE-HJ-NPR-TV-Y][A-CE-HJ-NPR-TV-Y0-9][0-9][A-CE-HJ-NPR-TV-Y][A-CE-HJ-NPR-TV-Y0-9][0-9][A-CE-HJ-NPR-TV-Y]{2}[0-9]{2}$',
   'warn', 'MBI is 11 characters per the CMS spec: no S, L, O, I, B or Z, and a digit first');
