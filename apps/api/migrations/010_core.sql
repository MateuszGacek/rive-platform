-- Local synthetic catalog is populated separately by seedCore.
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE room_types (
  id text PRIMARY KEY,
  name text NOT NULL,
  capacity integer NOT NULL CHECK (capacity > 0),
  nightly integer NOT NULL CHECK (nightly > 0),
  deposit_percent integer NOT NULL DEFAULT 30 CHECK (deposit_percent BETWEEN 1 AND 100),
  fast_hours integer NOT NULL DEFAULT 2 CHECK (fast_hours > 0),
  transfer_hours integer NOT NULL DEFAULT 24 CHECK (transfer_hours > 0)
);

CREATE TABLE rooms (
  id text PRIMARY KEY,
  pool text NOT NULL REFERENCES room_types,
  status text NOT NULL DEFAULT 'ready' CHECK (status IN ('ready','dirty','cleaning')),
  blocked_until timestamptz
);

CREATE TABLE bookings (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  source text NOT NULL CHECK (source IN ('web','phone','ota','spa')),
  pool text NOT NULL,
  guest_name text NOT NULL,
  email text,
  phone text,
  arrival_time text,
  guests integer NOT NULL CHECK (guests > 0),
  starts_on date NOT NULL,
  ends_on date NOT NULL CHECK (ends_on > starts_on),
  status text NOT NULL CHECK (status IN ('hold','confirmed','checked_in','checked_out','expired','exception','conflict','cancelled')),
  method text NOT NULL CHECK (method IN ('fast','transfer','phone','ota','spa')),
  terms text NOT NULL,
  total integer NOT NULL CHECK (total >= 0),
  deposit integer NOT NULL CHECK (deposit BETWEEN 0 AND total),
  created_at timestamptz NOT NULL,
  expires_at timestamptz,
  -- Inventory is provisionally placed to prove feasibility. Reception controls the actual assignment.
  inventory_id text REFERENCES rooms,
  room_id text REFERENCES rooms,
  external_ref text UNIQUE,
  revision integer NOT NULL DEFAULT 1,
  closed boolean NOT NULL DEFAULT false,
  CHECK ((source = 'spa') = (pool = 'spa')),
  CHECK (source <> 'spa' OR inventory_id IS NULL),
  CHECK (source = 'spa' OR status NOT IN ('confirmed','hold','checked_in') OR inventory_id IS NOT NULL),
  CHECK (room_id IS NULL OR room_id IS NOT DISTINCT FROM inventory_id),
  CHECK (status <> 'hold' OR expires_at IS NOT NULL),
  CHECK ((source = 'ota') = (external_ref IS NOT NULL)),
  CONSTRAINT unique_occupancy EXCLUDE USING gist (
    inventory_id WITH =, daterange(starts_on, ends_on, '[)') WITH &&
  ) WHERE (status IN ('hold','confirmed','checked_in')) DEFERRABLE INITIALLY IMMEDIATE
);
CREATE INDEX expiring_holds ON bookings(expires_at) WHERE status = 'hold';

-- Persist the original purchase before any reschedule, cancellation or price changes.
CREATE TABLE booking_terms (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id text NOT NULL REFERENCES bookings,
  recorded_at timestamptz NOT NULL,
  actor text NOT NULL,
  status text NOT NULL,
  from_date date NOT NULL,
  to_date date NOT NULL,
  pool text NOT NULL,
  guests integer NOT NULL,
  total integer NOT NULL,
  deposit integer NOT NULL,
  terms text NOT NULL
);

CREATE TABLE channel_updates (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  pool text NOT NULL REFERENCES room_types,
  starts_on date NOT NULL,
  ends_on date NOT NULL CHECK (ends_on > starts_on),
  available integer NOT NULL CHECK (available >= 0),
  nightly integer NOT NULL CHECK (nightly > 0),
  actor text NOT NULL,
  at timestamptz NOT NULL
);

CREATE TABLE folio_entries (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  booking_id text NOT NULL REFERENCES bookings,
  kind text NOT NULL CHECK (kind IN ('charge','payment','correction','refund','allocation')),
  category text NOT NULL,
  label text NOT NULL,
  amount integer NOT NULL CHECK (amount > 0),
  payer text NOT NULL,
  reference text UNIQUE,
  original_id text,
  reason text,
  at timestamptz NOT NULL,
  actor text NOT NULL,
  deposit boolean NOT NULL DEFAULT false,
  UNIQUE (booking_id, id),
  FOREIGN KEY (booking_id, original_id) REFERENCES folio_entries(booking_id, id),
  CHECK ((kind IN ('allocation','refund','correction')) = (original_id IS NOT NULL)),
  CHECK (kind NOT IN ('refund','correction') OR length(trim(reason)) > 0 AND reason IS NOT NULL),
  CHECK (kind = 'payment' OR NOT deposit)
);

CREATE FUNCTION protect_core_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Core financial and contractual history is append-only';
END;
$$;
CREATE TRIGGER immutable_folio BEFORE UPDATE OR DELETE ON folio_entries
  FOR EACH ROW EXECUTE FUNCTION protect_core_history();
CREATE TRIGGER immutable_terms BEFORE UPDATE OR DELETE ON booking_terms
  FOR EACH ROW EXECUTE FUNCTION protect_core_history();

CREATE TABLE spa_tariff (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  opens time NOT NULL,
  closes time NOT NULL CHECK (closes > opens),
  capacity integer NOT NULL CHECK (capacity > 0),
  minute_rate integer NOT NULL CHECK (minute_rate > 0),
  package_price integer NOT NULL CHECK (package_price > 0)
);

CREATE TABLE spa_visits (
  id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  booking_id text NOT NULL REFERENCES bookings,
  name text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
  entered_at timestamptz,
  exited_at timestamptz,
  paused_at timestamptz,
  paused_ms bigint NOT NULL DEFAULT 0 CHECK (paused_ms >= 0),
  last_resumed_at timestamptz,
  exit_reason text,
  package boolean NOT NULL,
  minute_rate integer NOT NULL CHECK (minute_rate > 0),
  package_price integer NOT NULL CHECK (package_price > 0),
  override boolean NOT NULL DEFAULT false,
  cancelled boolean NOT NULL DEFAULT false,
  CHECK (entered_at IS NULL OR NOT cancelled),
  CHECK (exited_at IS NULL OR entered_at IS NOT NULL AND entered_at <= exited_at),
  CHECK (paused_at IS NULL OR entered_at IS NOT NULL AND exited_at IS NULL)
);
CREATE INDEX visit_schedule ON spa_visits(starts_at, ends_at) WHERE NOT cancelled;
CREATE INDEX visits_by_group ON spa_visits(booking_id);
