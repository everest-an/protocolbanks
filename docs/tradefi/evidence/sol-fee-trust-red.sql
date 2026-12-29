\set ON_ERROR_STOP on
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'paper_ledger' AND table_name = 'fills' AND column_name = 'price_units'
  ) THEN
    RAISE EXCEPTION 'TRUSTED_FILL_PRICE_MISSING: cannot independently validate fee';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'paper_ledger' AND table_name = 'fills' AND column_name = 'fee_bps'
  ) THEN
    RAISE EXCEPTION 'LOCKED_FEE_RATE_MISSING: cannot independently validate fee';
  END IF;
END $$;
