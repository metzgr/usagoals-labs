-- Only published content belongs in this schema. The importer's transaction
-- creates the first release and advances the live pointer after validation.
CREATE SCHEMA apex_catalog;
REVOKE ALL ON SCHEMA apex_catalog FROM PUBLIC;
SET LOCAL search_path TO apex_catalog, pg_catalog;
CREATE TABLE releases (
  id text PRIMARY KEY CHECK (id ~ '^[a-f0-9]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  manifest jsonb NOT NULL
);
CREATE TABLE live (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  release text NOT NULL REFERENCES releases,
  previous text REFERENCES releases
);
-- Stable identities survive content releases, including temporary retirement.
CREATE TABLE targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_key text UNIQUE NOT NULL
);
CREATE TABLE nodes (
  release text REFERENCES releases,
  kind text NOT NULL CHECK(kind IN ('agencies','documents','goals','objectives','plan-elements','measures','priorities','pma-goals','pma-objectives','themes')),
  id int NOT NULL,
  target_id uuid NOT NULL REFERENCES targets,
  parent_kind text,
  parent_id int,
  document_id int,
  agency_id int,
  position int NOT NULL,
  payload jsonb NOT NULL,
  PRIMARY KEY(release,kind,id),
  UNIQUE(release,target_id),
  CHECK ((parent_id IS NULL) = (parent_kind IS NULL)),
  FOREIGN KEY(release,parent_kind,parent_id) REFERENCES nodes(release,kind,id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX nodes_order ON nodes(release,kind,position);
CREATE INDEX nodes_parent ON nodes(release,parent_kind,parent_id);
CREATE INDEX nodes_document ON nodes(release,document_id,kind);
CREATE INDEX nodes_agency ON nodes(release,agency_id,kind);
CREATE TABLE topic_links (
  release text NOT NULL,
  topic uuid NOT NULL,
  goal uuid NOT NULL,
  PRIMARY KEY(release,topic,goal),
  FOREIGN KEY (release,topic) REFERENCES nodes(release,target_id),
  FOREIGN KEY (release,goal) REFERENCES nodes(release,target_id)
);
-- Preserve curated wire representations of reviews, connection evidence,
-- agency profiles and other read models that do not require free-text search.
CREATE TABLE resources (
  release text REFERENCES releases,
  path text NOT NULL,
  payload jsonb NOT NULL,
  PRIMARY KEY(release,path)
);
CREATE TABLE articles (
  release text REFERENCES releases,
  id int NOT NULL,
  source text NOT NULL,
  published_at timestamptz NOT NULL,
  title text NOT NULL,
  url text NOT NULL,
  payload jsonb NOT NULL,
  PRIMARY KEY(release,id),
  UNIQUE(release,url)
);
CREATE INDEX articles_source ON articles(release,source,published_at DESC,id DESC);
CREATE INDEX articles_date ON articles(release,published_at DESC,id DESC);
CREATE TABLE matches (
  release text NOT NULL,
  id int NOT NULL,
  article_id int NOT NULL,
  goal_id int NOT NULL,
  objective_id int NOT NULL,
  status text NOT NULL,
  position int NOT NULL,
  payload jsonb NOT NULL,
  PRIMARY KEY(release,id),
  FOREIGN KEY(release,article_id) REFERENCES articles(release,id)
);
CREATE INDEX matches_article ON matches(release,article_id,position);
CREATE INDEX matches_objective ON matches(release,objective_id,status);
CREATE INDEX matches_goal ON matches(release,goal_id,status);
