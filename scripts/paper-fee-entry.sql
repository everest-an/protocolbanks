BEGIN;
CREATE SCHEMA paper_sim;
CREATE TABLE paper_sim.quotes (
 id text PRIMARY KEY, price_units bigint NOT NULL CHECK (price_units > 0),
 source text NOT NULL CHECK (source <> ''), observed_at timestamptz NOT NULL
);
CREATE TABLE paper_sim.fee_versions (
 version text PRIMARY KEY, fee_bps integer NOT NULL CHECK (fee_bps BETWEEN 0 AND 10000)
);
INSERT INTO paper_sim.fee_versions VALUES ('paper-v1',2);
CREATE FUNCTION paper_sim.immutable_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'immutable simulation record' USING ERRCODE='23514'; END $$;
CREATE TRIGGER quotes_immutable BEFORE UPDATE OR DELETE ON paper_sim.quotes FOR EACH ROW EXECUTE FUNCTION paper_sim.immutable_record();
CREATE TRIGGER fees_immutable BEFORE UPDATE OR DELETE ON paper_sim.fee_versions FOR EACH ROW EXECUTE FUNCTION paper_sim.immutable_record();
CREATE TABLE paper_sim.orders (
 id text PRIMARY KEY, owner_id text NOT NULL, account_id text NOT NULL REFERENCES paper_ledger.accounts(id),
 quote_id text NOT NULL REFERENCES paper_sim.quotes(id), side text NOT NULL CHECK (side IN ('buy','sell')),
 quantity bigint NOT NULL CHECK (quantity > 0), filled bigint NOT NULL DEFAULT 0 CHECK (filled >= 0 AND filled <= quantity),
 fee_version text NOT NULL REFERENCES paper_sim.fee_versions(version), fee_bps integer NOT NULL CHECK (fee_bps BETWEEN 0 AND 10000)
);
CREATE FUNCTION paper_sim.lock_order_terms() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.id,NEW.owner_id,NEW.account_id,NEW.quote_id,NEW.side,NEW.quantity,NEW.fee_version,NEW.fee_bps) IS DISTINCT FROM (OLD.id,OLD.owner_id,OLD.account_id,OLD.quote_id,OLD.side,OLD.quantity,OLD.fee_version,OLD.fee_bps) THEN RAISE EXCEPTION 'immutable order terms' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER order_terms_immutable BEFORE UPDATE ON paper_sim.orders FOR EACH ROW EXECUTE FUNCTION paper_sim.lock_order_terms();
CREATE TABLE paper_sim.fills (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id text NOT NULL REFERENCES paper_sim.orders(id),
 external_id text NOT NULL UNIQUE, quote_id text NOT NULL REFERENCES paper_sim.quotes(id),
 quantity bigint NOT NULL CHECK (quantity > 0), price_units bigint NOT NULL CHECK (price_units > 0),
 gross_units bigint NOT NULL CHECK (gross_units > 0), fee_units bigint NOT NULL CHECK (fee_units >= 0),
 ledger_fill_id bigint NOT NULL UNIQUE REFERENCES paper_ledger.fills(id)
);
CREATE TABLE paper_sim.journal (
 fill_id bigint NOT NULL REFERENCES paper_sim.fills(id), asset text NOT NULL CHECK (asset IN ('BTC','USDT')),
 book text NOT NULL CHECK (book IN ('customer','clearing','fee_revenue')),
 delta_units bigint NOT NULL, PRIMARY KEY(fill_id,asset,book)
);
CREATE FUNCTION paper_sim.register_quote(p_id text,p_price bigint,p_source text,p_at timestamptz) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF p_id IS NULL OR p_id='' OR p_source IS NULL OR p_source='' OR p_at IS NULL OR p_price IS NULL OR p_price<=0 THEN RAISE EXCEPTION 'invalid quote' USING ERRCODE='23514'; END IF;
 INSERT INTO paper_sim.quotes VALUES (p_id,p_price,p_source,p_at);
END $$;
CREATE FUNCTION paper_sim.create_order(p_id text,p_owner text,p_account text,p_quote text,p_side text,p_quantity bigint) RETURNS void LANGUAGE plpgsql AS $$
DECLARE locked_bps integer;
BEGIN
 IF p_id IS NULL OR p_id='' OR p_owner IS NULL OR p_owner='' OR p_side IS NULL OR p_side NOT IN ('buy','sell') OR p_quantity IS NULL OR p_quantity<=0 THEN RAISE EXCEPTION 'invalid order' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS (SELECT FROM paper_ledger.accounts WHERE id=p_account AND owner_id=p_owner AND mode='paper') THEN RAISE EXCEPTION 'account unavailable' USING ERRCODE='42501'; END IF;
 SELECT fee_bps INTO STRICT locked_bps FROM paper_sim.fee_versions WHERE version='paper-v1';
 INSERT INTO paper_sim.orders(id,owner_id,account_id,quote_id,side,quantity,fee_version,fee_bps) VALUES(p_id,p_owner,p_account,p_quote,p_side,p_quantity,'paper-v1',locked_bps);
END $$;
CREATE FUNCTION paper_sim.record_fill(p_order text,p_quote text,p_external text,p_quantity bigint) RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE o paper_sim.orders%ROWTYPE; q paper_sim.quotes%ROWTYPE; f paper_sim.fills%ROWTYPE; gross numeric; fee numeric; net bigint; ledger_id bigint; new_id bigint;
BEGIN
 IF p_order IS NULL OR p_quote IS NULL OR p_external IS NULL OR p_external='' OR p_quantity IS NULL OR p_quantity<=0 THEN RAISE EXCEPTION 'invalid fill' USING ERRCODE='23514'; END IF;
 SELECT * INTO o FROM paper_sim.orders WHERE id=p_order FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'order unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO f FROM paper_sim.fills WHERE external_id=p_external;
 IF FOUND THEN
   IF f.order_id<>p_order OR f.quote_id<>p_quote OR f.quantity<>p_quantity THEN RAISE EXCEPTION 'fill conflict' USING ERRCODE='23505'; END IF;
   RETURN f.id;
 END IF;
 IF o.quote_id<>p_quote OR o.filled+p_quantity>o.quantity THEN RAISE EXCEPTION 'invalid order fill' USING ERRCODE='23514'; END IF;
 SELECT * INTO STRICT q FROM paper_sim.quotes WHERE id=p_quote;
 gross := floor(q.price_units::numeric*p_quantity/100000000);
 fee := floor(gross*o.fee_bps/10000);
 IF gross<=0 OR gross>9223372036854775807 OR fee>9223372036854775807 OR (o.side='sell' AND fee>=gross) THEN RAISE EXCEPTION 'invalid amount' USING ERRCODE='23514'; END IF;
 net := CASE WHEN o.side='buy' THEN gross+fee ELSE gross-fee END;
 ledger_id := paper_ledger.record_fill(o.owner_id,o.account_id,'paper-sim',o.account_id,p_external,o.side,p_quantity,net);
 INSERT INTO paper_sim.fills(order_id,external_id,quote_id,quantity,price_units,gross_units,fee_units,ledger_fill_id) VALUES(p_order,p_external,p_quote,p_quantity,q.price_units,gross,fee,ledger_id) RETURNING id INTO new_id;
 INSERT INTO paper_sim.journal(fill_id,asset,book,delta_units) VALUES
  (new_id,'BTC','customer',CASE WHEN o.side='buy' THEN p_quantity ELSE -p_quantity END),
  (new_id,'BTC','clearing',CASE WHEN o.side='buy' THEN -p_quantity ELSE p_quantity END),
  (new_id,'USDT','customer',CASE WHEN o.side='buy' THEN -net ELSE net END),
  (new_id,'USDT','clearing',CASE WHEN o.side='buy' THEN gross ELSE -gross END),
  (new_id,'USDT','fee_revenue',fee);
 UPDATE paper_sim.orders SET filled=filled+p_quantity WHERE id=p_order;
 RETURN new_id;
END $$;
-- ACL statement omitted: Prisma Postgres restricted superuser cannot GRANT/REVOKE; runtime is schema owner.
-- ACL statement omitted: Prisma Postgres restricted superuser cannot GRANT/REVOKE; runtime is schema owner.
-- ACL statement omitted: Prisma Postgres restricted superuser cannot GRANT/REVOKE; runtime is schema owner.
COMMIT;
