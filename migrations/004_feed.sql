-- What changed, as Verity's outbox keeps it (feed.lume): each change to the
-- masters noted in the transaction that made it, for whoever wants to hear
-- of it — the web app, another system — read after the last one it had.
-- In a schema of its own: loading the records afresh keeps it, and says so.
CREATE SCHEMA mdm_feed;
CREATE TABLE mdm_feed.event (
  id      bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  kind    text NOT NULL,
  payload jsonb NOT NULL,
  made_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX event_made_at ON mdm_feed.event (made_at);
