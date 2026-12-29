-- Independent B1 schema. Provision verified sources only through a trusted administrative path.
BEGIN;
CREATE TABLE tradefi_b1_signal_sources (
  id text PRIMARY KEY,
  author_id text NOT NULL CHECK (length(author_id) > 0),
  verified boolean NOT NULL DEFAULT false
);
CREATE TABLE tradefi_b1_strategies (
  id uuid PRIMARY KEY,
  author_id text NOT NULL CHECK (length(author_id) > 0),
  signal_source_id text NOT NULL REFERENCES tradefi_b1_signal_sources(id),
  name text NOT NULL CHECK (length(name) > 0),
  kind text NOT NULL CHECK (kind IN ('rules', 'leader')),
  version integer NOT NULL CHECK (version > 0),
  status text NOT NULL CHECK (status IN ('draft', 'published')),
  published_revision_id uuid
);
CREATE TABLE tradefi_b1_revisions (
  id uuid PRIMARY KEY,
  strategy_id uuid NOT NULL REFERENCES tradefi_b1_strategies(id),
  thesis text NOT NULL CHECK (length(thesis) > 0),
  loss_scenario text NOT NULL CHECK (length(loss_scenario) > 0),
  created_version integer NOT NULL CHECK (created_version > 0),
  UNIQUE (strategy_id, created_version),
  UNIQUE (strategy_id, id)
);
ALTER TABLE tradefi_b1_strategies ADD CONSTRAINT tradefi_b1_published_revision_fk
  FOREIGN KEY (id, published_revision_id) REFERENCES tradefi_b1_revisions(strategy_id, id);
COMMIT;
