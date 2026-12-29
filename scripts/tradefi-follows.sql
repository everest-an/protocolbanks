BEGIN;
CREATE TABLE tradefi_follow_previews (
  id uuid PRIMARY KEY,
  owner_id text NOT NULL,
  config jsonb NOT NULL,
  strategy_id uuid NOT NULL,
  strategy_name text NOT NULL,
  available_at_preview numeric NOT NULL,
  terms_version text NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed boolean NOT NULL DEFAULT false
);
CREATE TABLE tradefi_follow_requests (
  owner_id text NOT NULL,
  route text NOT NULL,
  key text NOT NULL,
  digest text NOT NULL,
  response jsonb NOT NULL,
  PRIMARY KEY (owner_id, route, key)
);
CREATE TABLE tradefi_follow_details (
  follow_id text PRIMARY KEY REFERENCES tradefi_budget.follows(id),
  config jsonb NOT NULL
);
COMMIT;
