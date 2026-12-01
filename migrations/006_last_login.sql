-- When each user last signed in, as Verity's user list shows it.
ALTER TABLE mdm_auth.app_user ADD COLUMN last_login timestamptz;
