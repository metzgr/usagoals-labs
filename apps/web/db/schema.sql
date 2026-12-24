-- Bootstrap for an empty Lakebase database. The caller owns the transaction.
CREATE SCHEMA IF NOT EXISTS usagoals;

CREATE TABLE IF NOT EXISTS usagoals.entities (
  id text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('agency', 'topic', 'strategy', 'goal', 'objective')),
  title text NOT NULL,
  short text,
  aliases text[] NOT NULL DEFAULT '{}',
  summary text NOT NULL,
  parent_id text REFERENCES usagoals.entities (id) CHECK (parent_id <> id),
  source_url text,
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_sample boolean NOT NULL DEFAULT false,
  UNIQUE (kind, id)
);

CREATE INDEX IF NOT EXISTS entities_by_parent ON usagoals.entities (parent_id, position);

-- The composite references enforce target kinds without trusting ID prefixes.
CREATE TABLE IF NOT EXISTS usagoals.entity_topics (
  entity_id text NOT NULL REFERENCES usagoals.entities (id),
  topic_id text NOT NULL CHECK (topic_id <> entity_id),
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  is_sample boolean NOT NULL DEFAULT false,
  topic_kind text GENERATED ALWAYS AS ('topic'::text) STORED,
  PRIMARY KEY (entity_id, topic_id),
  FOREIGN KEY (topic_kind, topic_id) REFERENCES usagoals.entities (kind, id)
);

CREATE INDEX IF NOT EXISTS entities_by_topic ON usagoals.entity_topics (topic_id, entity_id);

CREATE TABLE IF NOT EXISTS usagoals.updates (
  id text PRIMARY KEY,
  title text NOT NULL,
  summary text NOT NULL,
  published_on date NOT NULL,
  update_type text NOT NULL,
  agency_id text NOT NULL,
  source text NOT NULL,
  source_url text,
  is_sample boolean NOT NULL DEFAULT false,
  agency_kind text GENERATED ALWAYS AS ('agency'::text) STORED,
  FOREIGN KEY (agency_kind, agency_id) REFERENCES usagoals.entities (kind, id)
);

CREATE INDEX IF NOT EXISTS updates_by_date ON usagoals.updates (published_on DESC, id);
CREATE INDEX IF NOT EXISTS updates_by_agency ON usagoals.updates (agency_id, published_on DESC, id);

CREATE TABLE IF NOT EXISTS usagoals.update_entities (
  update_id text NOT NULL REFERENCES usagoals.updates (id),
  entity_id text NOT NULL REFERENCES usagoals.entities (id),
  position integer NOT NULL CHECK (position >= 0),
  is_sample boolean NOT NULL DEFAULT false,
  PRIMARY KEY (update_id, entity_id),
  UNIQUE (update_id, position)
);

CREATE INDEX IF NOT EXISTS updates_by_entity ON usagoals.update_entities (entity_id, update_id);

-- Reserved for verified identities. No access policies until auth is connected.
CREATE TABLE IF NOT EXISTS usagoals.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject text NOT NULL UNIQUE CHECK (btrim(subject) <> ''),
  display_name text NOT NULL CHECK (btrim(display_name) <> ''),
  agency_id text,
  onboarded boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  agency_kind text GENERATED ALWAYS AS ('agency'::text) STORED,
  FOREIGN KEY (agency_kind, agency_id) REFERENCES usagoals.entities (kind, id)
);

CREATE TABLE IF NOT EXISTS usagoals.follows (
  profile_id uuid NOT NULL REFERENCES usagoals.profiles (id) ON DELETE CASCADE,
  entity_id text NOT NULL REFERENCES usagoals.entities (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, entity_id)
);

REVOKE ALL ON usagoals.profiles, usagoals.follows FROM PUBLIC;
ALTER TABLE usagoals.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE usagoals.profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE usagoals.follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE usagoals.follows FORCE ROW LEVEL SECURITY;

-- Only demo data is eligible here. One row per (update, possible reason).
-- No user activity or employee IDs. Alias/mention edges never grant coverage.
-- UNION (distinct) also bounds traversal if a bad catalog contains a cycle.
CREATE OR REPLACE VIEW usagoals.sample_update_targets WITH (security_invoker = true) AS
WITH RECURSIVE direct(update_id, entity_id) AS (
  SELECT id, agency_id FROM usagoals.updates WHERE is_sample
  UNION
  SELECT l.update_id, l.entity_id
  FROM usagoals.update_entities l
  JOIN usagoals.updates u ON u.id = l.update_id
  WHERE l.is_sample AND u.is_sample
), branch(update_id, entity_id) AS (
  SELECT d.update_id, e.id FROM direct d
  JOIN usagoals.entities e ON e.id = d.entity_id AND e.is_sample
  UNION
  SELECT b.update_id, parent.id FROM branch b
  JOIN usagoals.entities e ON e.id = b.entity_id
  JOIN usagoals.entities parent ON parent.id = e.parent_id AND parent.is_sample
)
SELECT update_id, entity_id FROM branch
UNION
SELECT b.update_id, t.topic_id FROM branch b
JOIN usagoals.entity_topics t ON t.entity_id = b.entity_id AND t.is_sample
JOIN usagoals.entities topic ON topic.id = t.topic_id AND topic.is_sample;
