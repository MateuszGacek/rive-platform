-- An event can reduce the pool without cancelling existing commitments.
CREATE TABLE spa_limits (
  id text PRIMARY KEY,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
  places integer NOT NULL CHECK (places > 0)
);
