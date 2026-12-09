-- Wrong passwords of late, by the name they were tried for (auth.lume): after
-- a few in a quarter of an hour, a name is refused for a while, its password
-- not checked. A name no one has is counted the same. Kept in the database,
-- so every instance counts alike; a name's rows go when it signs in, and
-- any older than the quarter of an hour when anyone does.
CREATE TABLE mdm_auth.login_failure (
  username text NOT NULL,
  at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_failure_name ON mdm_auth.login_failure (username, at);
CREATE INDEX login_failure_at ON mdm_auth.login_failure (at);
