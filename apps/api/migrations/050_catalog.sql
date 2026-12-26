-- Keep 020's original nightly history intact. Backfill the recorded rates in
-- order; no historic actor can be inferred for those legacy snapshots.
CREATE TABLE catalog_prices (
  id text NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  amount integer NOT NULL CHECK (amount > 0),
  actor text NOT NULL,
  at timestamptz NOT NULL,
  PRIMARY KEY (id, version)
);
CREATE INDEX catalog_effective ON catalog_prices(id, at DESC, version DESC);
CREATE TRIGGER immutable_prices BEFORE UPDATE OR DELETE ON catalog_prices
  FOR EACH ROW EXECUTE FUNCTION protect_core_history();

INSERT INTO catalog_prices (id,version,amount,actor,at)
SELECT pool, row_number() OVER (PARTITION BY pool ORDER BY at,ctid), nightly,'legacy',at
FROM catalog_history WHERE pool IS NOT NULL;

-- The current stay and SPA tariffs remain the source for quotes. Record their
-- changes in the same transaction, including maintenance outside the editor.
CREATE FUNCTION record_catalog_price(item text, price integer) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  prior catalog_prices%ROWTYPE;
  effective timestamptz := coalesce(nullif(current_setting('rive.price_at',true),'')::timestamptz,clock_timestamp());
BEGIN
  SELECT * INTO prior FROM catalog_prices WHERE id=item ORDER BY version DESC LIMIT 1;
  IF prior.amount IS DISTINCT FROM price THEN
    INSERT INTO catalog_prices(id,version,amount,actor,at)
    VALUES(item,coalesce(prior.version,0)+1,price,
      coalesce(nullif(current_setting('rive.price_actor',true),''),'database'),
      greatest(effective,prior.at));
  END IF;
END; $$;

CREATE FUNCTION track_stay_price() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM record_catalog_price(NEW.id,NEW.nightly);
  RETURN NEW;
END; $$;
CREATE TRIGGER track_room_price AFTER INSERT OR UPDATE OF nightly ON room_types
  FOR EACH ROW EXECUTE FUNCTION track_stay_price();

CREATE FUNCTION track_spa_prices() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM record_catalog_price('minute',NEW.minute_rate);
  PERFORM record_catalog_price('package',NEW.package_price);
  RETURN NEW;
END; $$;
CREATE TRIGGER track_spa_price AFTER INSERT OR UPDATE OF minute_rate,package_price ON spa_tariff
  FOR EACH ROW EXECUTE FUNCTION track_spa_prices();

CREATE FUNCTION seed_pos_prices() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM record_catalog_price('coffee',1200);
  PERFORM record_catalog_price('tea',900);
END; $$;

-- Existing local databases skip seedCore. Fresh databases seed all six items
-- through seedCore using the same clock as the rest of the fixtures.
SELECT record_catalog_price(id,nightly) FROM room_types;
SELECT record_catalog_price('minute',minute_rate), record_catalog_price('package',package_price) FROM spa_tariff;
SELECT seed_pos_prices() WHERE EXISTS (SELECT FROM room_types);

CREATE TABLE product_sales (
  reference text PRIMARY KEY REFERENCES folio_entries(reference),
  product_id text NOT NULL CHECK (product_id IN ('coffee','tea')),
  version integer NOT NULL,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 100),
  FOREIGN KEY (product_id,version) REFERENCES catalog_prices(id,version)
);
CREATE TRIGGER immutable_product_sales BEFORE UPDATE OR DELETE ON product_sales
  FOR EACH ROW EXECUTE FUNCTION protect_core_history();
