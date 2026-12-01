-- The service's secret for what it signs: the tickets its live feed is
-- opened with (auth.lume). One row, made by the first instance to want it,
-- so every instance behind a load balancer reads one another's tickets.
CREATE TABLE mdm_auth.signing_key (
  id      int PRIMARY KEY CHECK (id = 1),
  secret  text NOT NULL,
  made_at timestamptz NOT NULL DEFAULT now()
);
