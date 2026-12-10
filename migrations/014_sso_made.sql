-- Linking at a first single sign-on, by the account's username, is only for
-- an account made for it: made with no password, by `user add <email>
-- <role> --sso` or the Users page's box; or one an admin has allowed it
-- since, by `user sso <email>` or the Edit dialog's *Allow single sign-on*.
-- One made with a password signs in with it, and until an admin allows it
-- is never linked by its name: no one at the provider who has, or once had,
-- an email that is its name takes it so. An account made for single sign-on
-- stays so when it is given a password later, or unlinked. Those with no
-- password, or linked already, were made for it.
ALTER TABLE mdm_auth.app_user ADD COLUMN for_sso boolean NOT NULL DEFAULT false;
UPDATE mdm_auth.app_user SET for_sso = true WHERE password_hash = '!' OR sso_subject IS NOT NULL;
