BEGIN;
CREATE SCHEMA IF NOT EXISTS climate;
CREATE TABLE IF NOT EXISTS climate.sources (
  id text PRIMARY KEY,
  profile jsonb NOT NULL CHECK (id = profile->>'id'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- The private intake store is never read by the site exporter.
CREATE TABLE IF NOT EXISTS climate.intake (
  digest text PRIMARY KEY,
  document_sha256 text NOT NULL,
  month date NOT NULL,
  draft jsonb NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS climate.editions (
  revision text PRIMARY KEY CHECK (revision ~ '^[a-f0-9]{64}$'),
  month date NOT NULL CHECK (extract(day from month) = 1),
  edition jsonb NOT NULL,
  source_snapshot jsonb NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (month, revision),
  CHECK (to_char(month,'YYYY-MM') = edition->>'month')
);
CREATE TABLE IF NOT EXISTS climate.release_history (
  sequence bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  month date NOT NULL,
  revision text NOT NULL,
  approved_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (month,revision) REFERENCES climate.editions(month,revision)
);
CREATE OR REPLACE VIEW climate.published AS
  SELECT DISTINCT ON (r.month) r.month, r.revision, r.sequence, e.edition, e.source_snapshot
  FROM climate.release_history r JOIN climate.editions e USING (month,revision)
  ORDER BY r.month, r.sequence DESC;

-- Each row retains its report membership even when an event falls in another month.
CREATE OR REPLACE VIEW climate.records AS
  SELECT e.month, e.revision, i->>'id' AS item_id, i->>'kind' AS section,
    i->>'sourceId' AS source_id, (i->>'date')::date AS item_date,
    (i->>'endDate')::date AS end_date, i->>'title' AS title, i->>'url' AS source_url,
    i->>'text' AS body, (i->>'page')::integer AS report_page
  FROM climate.editions e CROSS JOIN LATERAL jsonb_array_elements(e.edition->'items') i;
CREATE OR REPLACE VIEW climate.candidates AS
  SELECT b.digest, b.document_sha256, b.month, c->>'ref' AS candidate_ref, c->>'kind' AS section,
    (c->>'page')::integer AS report_page, c AS evidence
  FROM climate.intake b CROSS JOIN LATERAL jsonb_array_elements(b.draft->'candidates') c;
CREATE OR REPLACE VIEW climate.intake_sources AS
  SELECT b.digest, b.document_sha256, b.month, s.section, row_data->>'ref' AS source_ref, row_data AS evidence
  FROM climate.intake b CROSS JOIN (VALUES ('coverage'),('publishers')) s(section)
  CROSS JOIN LATERAL jsonb_array_elements(b.draft->'sources'->s.section) AS data(row_data);
CREATE TABLE IF NOT EXISTS climate.private_batches (
  revision text PRIMARY KEY,
  digests jsonb NOT NULL,
  calendar jsonb NOT NULL,
  imported_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE VIEW climate.private_dates AS
  SELECT b.revision, g->>'id' AS event_id, c.evidence, g->'versions' AS history
  FROM climate.private_batches b
  CROSS JOIN LATERAL jsonb_array_elements(b.calendar) AS entries(g)
  JOIN climate.candidates c ON b.digests ? c.digest AND c.section='events'
    AND c.document_sha256=g->>'issue' AND c.candidate_ref=g->>'ref';
COMMIT;
