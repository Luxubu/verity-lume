-- Single sign-on (sso.lume): the identity provider's name for the person
-- an account is linked to, its issuer and its `sub`, set the first time
-- they sign in there, matched by the email the provider has confirmed, and
-- how they are known after. One account to one person at one provider.
-- An account made for single sign-on alone has no password: its
-- `password_hash` is `!`, which no password matches.
ALTER TABLE mdm_auth.app_user ADD COLUMN sso_issuer text, ADD COLUMN sso_subject text;
ALTER TABLE mdm_auth.app_user ADD CONSTRAINT app_user_sso UNIQUE (sso_issuer, sso_subject);
ALTER TABLE mdm_auth.app_user ADD CONSTRAINT app_user_sso_both CHECK ((sso_issuer IS NULL) = (sso_subject IS NULL));
