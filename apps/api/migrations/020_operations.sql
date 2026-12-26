CREATE TABLE staff (
 id text PRIMARY KEY REFERENCES "user"(id),
 role text UNIQUE NOT NULL CHECK (role IN ('reception','marketing','housekeeping','admin')),
 active boolean NOT NULL DEFAULT true
);
CREATE TABLE audit_log (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor text NOT NULL, action text NOT NULL, at timestamptz NOT NULL DEFAULT now(), result text NOT NULL
);
CREATE TRIGGER immutable_audit BEFORE UPDATE OR DELETE ON audit_log FOR EACH ROW EXECUTE FUNCTION protect_core_history();
CREATE TABLE commands (
 actor text NOT NULL, key uuid NOT NULL, digest text NOT NULL, response jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(actor,key)
);
CREATE TABLE guest_links (
 booking_id text PRIMARY KEY REFERENCES bookings, digest text NOT NULL UNIQUE,
 expires_at timestamptz NOT NULL, revoked boolean NOT NULL DEFAULT false
);
CREATE TABLE publications (
 version integer PRIMARY KEY, title text NOT NULL, description text NOT NULL,
 photo text NOT NULL CHECK(photo IN ('room','spa','forest')), author text NOT NULL, at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO publications VALUES(1,'Noclegi','Komfortowy odpoczynek w otoczeniu lasu.','room','seed',now());
CREATE TABLE messages (email text NOT NULL, message text NOT NULL, at timestamptz DEFAULT now());
CREATE TABLE consents (
 digest text PRIMARY KEY, email text NOT NULL, policy text NOT NULL, origin text NOT NULL,
 accepted_at timestamptz NOT NULL, withdrawn_at timestamptz
);
CREATE TABLE campaign_queue (
 consent text PRIMARY KEY REFERENCES consents, status text NOT NULL CHECK(status IN ('simulated','suppressed'))
);
CREATE TABLE rights_requests (
 id text PRIMARY KEY DEFAULT gen_random_uuid()::text, email text NOT NULL, kind text NOT NULL,
 status text NOT NULL DEFAULT 'pending', created_at timestamptz DEFAULT now(), reviewed_by text REFERENCES staff
);
CREATE TABLE shifts (
 id text PRIMARY KEY DEFAULT gen_random_uuid()::text, employee text NOT NULL REFERENCES staff,
 started timestamptz NOT NULL, ended timestamptz CHECK(ended>started),
 EXCLUDE USING gist(employee WITH =, tstzrange(started,ended,'[)') WITH &&)
);
CREATE TABLE shift_history (
 shift_id text REFERENCES shifts, started timestamptz NOT NULL,ended timestamptz,actor text REFERENCES staff,at timestamptz DEFAULT now()
);
CREATE TABLE vouchers (
 code text PRIMARY KEY,amount integer NOT NULL CHECK(amount>0), remaining integer NOT NULL CHECK(remaining BETWEEN 0 AND amount),
 created_at timestamptz DEFAULT now(),issuer text REFERENCES staff
);
CREATE TABLE events (
 id text PRIMARY KEY DEFAULT gen_random_uuid()::text,name text NOT NULL,starts_at timestamptz NOT NULL,
 price integer NOT NULL CHECK(price>0),capacity integer NOT NULL CHECK(capacity>0),sold integer NOT NULL DEFAULT 0 CHECK(sold BETWEEN 0 AND capacity)
);
CREATE TABLE service_sales (
 reference text PRIMARY KEY REFERENCES folio_entries(reference),voucher text REFERENCES vouchers,event_id text REFERENCES events,
 quantity integer NOT NULL CHECK(quantity>0),CHECK(num_nonnulls(voucher,event_id)=1)
);
CREATE TABLE simulated_receipts (
 number text PRIMARY KEY,booking_id text NOT NULL UNIQUE REFERENCES bookings,kind text NOT NULL,total integer NOT NULL,at timestamptz DEFAULT now()
);
CREATE TABLE catalog_history (
 pool text REFERENCES room_types, nightly integer NOT NULL, at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION keep_price() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO catalog_history(pool,nightly) VALUES (NEW.id,NEW.nightly);
 RETURN NEW;
END; $$;
CREATE TRIGGER catalog_changes AFTER INSERT OR UPDATE OF nightly ON room_types FOR EACH ROW EXECUTE FUNCTION keep_price();
