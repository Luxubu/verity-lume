-- Where a try at signing in, and each request the audit holds, came from
-- (api.address): the client's address, the connection's own or, behind a
-- proxy, the one in the header VERITY_CLIENT_HEADER names. Wrong passwords
-- from one address are counted as a name's are (auth.lume), so one machine
-- trying a password across many names is refused for a while. Rows from
-- before have none.
ALTER TABLE mdm_auth.login_failure ADD COLUMN address text;
CREATE INDEX login_failure_address ON mdm_auth.login_failure (address, at) WHERE address IS NOT NULL;
ALTER TABLE mdm_auth.audit ADD COLUMN address text;
