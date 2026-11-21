-- Which value a master's golden record keeps where its records disagree,
-- set by an admin: survive.lume reads it. One row, the policy as JSON; none
-- is the plain policy, what most records say.
CREATE SCHEMA mdm_config;
CREATE TABLE mdm_config.survivorship (
  id         int PRIMARY KEY CHECK (id = 1),
  policy     jsonb NOT NULL,
  updated_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
