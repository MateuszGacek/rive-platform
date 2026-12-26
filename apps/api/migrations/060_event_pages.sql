CREATE TABLE event_pages (
  event_id text REFERENCES events,
  version integer NOT NULL CHECK (version > 0),
  description text NOT NULL,
  published boolean NOT NULL,
  author text NOT NULL REFERENCES staff,
  at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, version)
);
CREATE TRIGGER immutable_event_pages BEFORE UPDATE OR DELETE ON event_pages FOR EACH ROW EXECUTE FUNCTION protect_core_history();
CREATE TRIGGER immutable_publications BEFORE UPDATE OR DELETE ON publications FOR EACH ROW EXECUTE FUNCTION protect_core_history();
