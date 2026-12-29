BEGIN;
CREATE VIEW paper_sim.reconciliation AS
WITH mapped AS (
 SELECT ledger_fill_id,count(*) AS mapping_count,min(id) AS sim_fill_id
 FROM paper_sim.fills GROUP BY ledger_fill_id
), journal AS (
 SELECT fill_id,
   coalesce(sum(delta_units) FILTER (WHERE asset='USDT' AND book='customer'),0) AS customer_usdt,
   coalesce(sum(delta_units) FILTER (WHERE asset='USDT' AND book='clearing'),0) AS clearing_usdt,
   coalesce(sum(delta_units) FILTER (WHERE asset='USDT' AND book='fee_revenue'),0) AS fee_usdt,
   coalesce(sum(delta_units) FILTER (WHERE asset='BTC' AND book='customer'),0) AS customer_btc,
   coalesce(sum(delta_units) FILTER (WHERE asset='BTC'),0) AS btc_sum,
   coalesce(sum(delta_units) FILTER (WHERE asset='USDT'),0) AS usdt_sum,
   count(*) AS entry_count
 FROM paper_sim.journal GROUP BY fill_id
)
SELECT lf.id AS ledger_fill_id,lf.account_id,lf.external_fill_id,coalesce(m.mapping_count,0) AS mapping_count,
 sf.id AS sim_fill_id,sf.price_units,sf.quantity,sf.gross_units,sf.fee_units,
 j.customer_usdt,j.clearing_usdt,j.fee_usdt,j.customer_btc,
 CASE WHEN m.ledger_fill_id IS NULL THEN 'UNMAPPED'
      WHEN m.mapping_count<>1 THEN 'DUPLICATE_MAPPING'
      WHEN sf.order_id IS NULL OR o.id IS NULL OR lf.account_id<>o.account_id OR lf.side<>o.side
        OR q.id IS NULL OR sf.price_units<>q.price_units OR sf.quote_id<>o.quote_id OR lf.btc_units<>sf.quantity OR sf.gross_units<>floor(sf.price_units::numeric*sf.quantity/100000000)
        OR sf.fee_units<>floor(sf.gross_units::numeric*o.fee_bps/10000)
        OR lf.usdt_units<>sf.gross_units+CASE WHEN lf.side='buy' THEN sf.fee_units ELSE -sf.fee_units END
        OR j.entry_count<>5 OR j.btc_sum<>0 OR j.usdt_sum<>0
        OR j.customer_btc<>CASE WHEN lf.side='buy' THEN sf.quantity ELSE -sf.quantity END
        OR j.customer_usdt<>CASE WHEN lf.side='buy' THEN -lf.usdt_units ELSE lf.usdt_units END
        OR j.clearing_usdt<>CASE WHEN lf.side='buy' THEN sf.gross_units ELSE -sf.gross_units END
        OR j.fee_usdt<>sf.fee_units OR j.fill_id IS NULL
        THEN 'AMOUNT_MISMATCH'
      ELSE 'OK' END AS status
FROM paper_ledger.fills lf
LEFT JOIN mapped m ON m.ledger_fill_id=lf.id
LEFT JOIN paper_sim.fills sf ON sf.id=m.sim_fill_id AND m.mapping_count=1
LEFT JOIN paper_sim.orders o ON o.id=sf.order_id
LEFT JOIN paper_sim.quotes q ON q.id=sf.quote_id
LEFT JOIN journal j ON j.fill_id=sf.id;
CREATE VIEW paper_sim.reconciliation_balances AS
SELECT id AS account_id,owner_id,usdt_units,btc_units FROM paper_ledger.accounts;
COMMIT;
