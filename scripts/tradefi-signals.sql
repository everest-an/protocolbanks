-- Independent B1 signal storage; apply after tradefi-b1.sql in a trusted database.
BEGIN;
CREATE TABLE tradefi_b1_signals (
  revision_id uuid NOT NULL REFERENCES tradefi_b1_revisions(id),
  signal_id text NOT NULL CHECK (length(btrim(signal_id)) > 0),
  sequence bigint NOT NULL CHECK (sequence > 0 AND sequence <= 9007199254740991),
  symbol text NOT NULL CHECK (symbol = 'BTC/USDT'),
  target_bps integer NOT NULL CHECK (target_bps BETWEEN 0 AND 10000),
  observed_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at > observed_at),
  accepted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (revision_id, signal_id),
  UNIQUE (revision_id, sequence)
);
COMMIT;
