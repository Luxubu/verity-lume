-- Users, the sessions their browsers keep, and API keys, in a schema of
-- their own: loading the records afresh keeps them. `IF NOT EXISTS`, as the
-- service made them so before it had migrations.
CREATE SCHEMA IF NOT EXISTS mdm_auth;
CREATE TABLE IF NOT EXISTS mdm_auth.app_user (
  id            serial PRIMARY KEY,
  username      text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role          text NOT NULL CHECK (role IN ('admin', 'steward', 'viewer')),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mdm_auth.session (
  token_hash text PRIMARY KEY,
  user_id    int NOT NULL REFERENCES mdm_auth.app_user (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS mdm_auth.api_key (
  id         serial PRIMARY KEY,
  key_hash   text NOT NULL UNIQUE,
  name       text NOT NULL,
  user_id    int NOT NULL REFERENCES mdm_auth.app_user (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used  timestamptz
);
