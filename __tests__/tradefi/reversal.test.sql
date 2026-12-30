-- R4 冲正路径 RED→GREEN 验收脚本（psql，ON_ERROR_STOP）。
-- 断言：伴随冲正表存在且不可改删；冲正只追加不改历史；有效值=原值+Σdelta；非法 delta 拒绝。
\set ON_ERROR_STOP on
DO $$
DECLARE
  v_fill bigint; v_txid text; eff numeric; orig_units bigint; n int;
BEGIN
  -- 1) 两张伴随冲正表存在
  IF to_regclass('paper_sim.journal_valuation_reversal') IS NULL THEN
    RAISE EXCEPTION 'R4_FAIL: journal_valuation_reversal missing';
  END IF;
  IF to_regclass('tradefi_chain_txs_reversal') IS NULL THEN
    RAISE EXCEPTION 'R4_FAIL: tradefi_chain_txs_reversal missing';
  END IF;

  -- 2) 估值冲正：造一笔 fill（直接经受控 record_fill）→ 原估值行不动 → 追加冲正行
  INSERT INTO paper_ledger.accounts(id,owner_id,usdt_units,btc_units) VALUES ('paper:r4-acct','r4-owner',1000000000,0) ON CONFLICT DO NOTHING;
  INSERT INTO paper_sim.quotes(id,price_units,source,observed_at) VALUES ('q-r4',100000000000,'sim-engine',clock_timestamp()) ON CONFLICT DO NOTHING;
  INSERT INTO paper_sim.orders(id,owner_id,account_id,quote_id,side,quantity,fee_version,fee_bps) VALUES ('o-r4','r4-owner','paper:r4-acct','q-r4','buy',100000,'paper-v1',2) ON CONFLICT DO NOTHING;
  v_fill := paper_sim.record_fill('o-r4','q-r4','f-r4',100000);
  SELECT usd_units INTO orig_units FROM paper_sim.journal_valuation WHERE fill_id=v_fill AND asset='BTC';
  IF orig_units IS NULL THEN RAISE EXCEPTION 'R4_FAIL: no valuation row for fill %', v_fill; END IF;
  -- 冲正：USD 估值多记 1000 → delta=-1000
  INSERT INTO paper_sim.journal_valuation_reversal(fill_id,asset,usd_units_delta,reason,corrected_rate,corrected_rate_source)
  VALUES (v_fill,'BTC',-1000,'R4 selftest: rate overstated',100000.0,'sim_quote');
  SELECT orig_units + COALESCE(sum(usd_units_delta),0) INTO eff
  FROM paper_sim.journal_valuation_reversal WHERE fill_id=v_fill AND asset='BTC';
  IF eff <> orig_units - 1000 THEN RAISE EXCEPTION 'R4_FAIL: effective % <> %', eff, orig_units-1000; END IF;
  -- 历史行未被改动
  SELECT usd_units INTO n FROM paper_sim.journal_valuation WHERE fill_id=v_fill AND asset='BTC';
  IF n <> orig_units THEN RAISE EXCEPTION 'R4_FAIL: original valuation mutated'; END IF;

  -- 3) 链上台账冲正：fee_usd 多记 → 追加负 delta
  INSERT INTO tradefi_chain_txs(network,txid,purpose,asset,amount_units,fee_usd_units,usd_rate,usd_rate_source,valued_at)
  VALUES ('NILE','r4-tx-1','settlement_publish','USDT',12600000,5000,0.5,'sim_quote',clock_timestamp())
  ON CONFLICT DO NOTHING;
  INSERT INTO tradefi_chain_txs_reversal(txid,field,units_delta,reason)
  VALUES ('r4-tx-1','fee_usd_units',-1000,'R4 selftest: gas USD overstated');
  SELECT 5000 + COALESCE(sum(units_delta),0) INTO eff FROM tradefi_chain_txs_reversal WHERE txid='r4-tx-1' AND field='fee_usd_units';
  IF eff <> 4000 THEN RAISE EXCEPTION 'R4_FAIL: chain effective fee_usd % <> 4000', eff; END IF;

  -- 4) 非法 delta=0 必须被 CHECK 拒
  BEGIN
    INSERT INTO paper_sim.journal_valuation_reversal(fill_id,asset,usd_units_delta,reason) VALUES (v_fill,'BTC',0,'must fail');
    RAISE EXCEPTION 'R4_FAIL: zero delta accepted on valuation reversal';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO tradefi_chain_txs_reversal(txid,field,units_delta,reason) VALUES ('r4-tx-1','fee_usd_units',0,'must fail');
    RAISE EXCEPTION 'R4_FAIL: zero delta accepted on chain reversal';
  EXCEPTION WHEN check_violation THEN NULL; END;

  -- 5) 冲正行禁改禁删（immutable 触发器）
  BEGIN
    UPDATE paper_sim.journal_valuation_reversal SET reason='tampered' WHERE fill_id=v_fill;
    RAISE EXCEPTION 'R4_FAIL: valuation reversal UPDATE not blocked';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%immutable%' THEN RAISE EXCEPTION 'R4_FAIL: wrong guard %', SQLERRM; END IF; END;
  BEGIN
    DELETE FROM tradefi_chain_txs_reversal WHERE txid='r4-tx-1';
    RAISE EXCEPTION 'R4_FAIL: chain reversal DELETE not blocked';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%immutable%' THEN RAISE EXCEPTION 'R4_FAIL: wrong guard %', SQLERRM; END IF; END;
END $$;
SELECT 'R4_REVERSAL_OK' AS verdict;
