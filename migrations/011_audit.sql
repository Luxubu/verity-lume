-- Who asked for what (audit.lume): a row for each request to the API made
-- by someone signed in, and for each try at signing in, written before the
-- answer is sent. Rows are only ever added: a trigger refuses to change or
-- remove one, so even the service cannot rewrite what was asked. Keeping
-- them only so long — six years, say, as HIPAA keeps its records — is a
-- database owner's act: drop the trigger, remove the old rows, make it again.
CREATE TABLE mdm_auth.audit (
  id       bigserial PRIMARY KEY,
  at       timestamptz NOT NULL DEFAULT now(),
  -- the user's number then, kept when the user is removed
  user_id  int,
  -- who asked; for a try at signing in, the name tried
  username text NOT NULL,
  -- how they were known: `session`, `key`, `ticket`, or `sign-in`
  how      text NOT NULL,
  method   text NOT NULL,
  path     text NOT NULL,
  -- what followed `?`, a ticket's own text left out
  query    text NOT NULL DEFAULT '',
  status   int NOT NULL
);
CREATE INDEX audit_at ON mdm_auth.audit (at);
CREATE INDEX audit_user ON mdm_auth.audit (username, at);

CREATE FUNCTION mdm_auth.audit_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the audit is only added to: % is refused', TG_OP;
END;
$$;
CREATE TRIGGER audit_kept BEFORE UPDATE OR DELETE ON mdm_auth.audit
  FOR EACH ROW EXECUTE FUNCTION mdm_auth.audit_kept();
CREATE TRIGGER audit_kept_whole BEFORE TRUNCATE ON mdm_auth.audit
  FOR EACH STATEMENT EXECUTE FUNCTION mdm_auth.audit_kept();
