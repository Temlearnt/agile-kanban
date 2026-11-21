-- Phase 3 specialization. Security findings/incidents remain FlowBoard records;
-- no deployment or infrastructure action is performed by this schema.
ALTER TABLE flowboard_items
  ADD COLUMN IF NOT EXISTS cvss_score numeric(3,1),
  ADD COLUMN IF NOT EXISTS owasp_category text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS cwe_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS remediation_due_at timestamptz,
  ADD COLUMN IF NOT EXISTS accepted_risk boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS accepted_risk_reason text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS remediation_evidence text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS incident_severity text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS incident_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS incident_resolved_at timestamptz,
  ADD COLUMN IF NOT EXISTS incident_timeline jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS postmortem_document_id text REFERENCES flowboard_documents(id) ON DELETE SET NULL;

ALTER TABLE flowboard_items DROP CONSTRAINT IF EXISTS flowboard_items_cvss_score_check;
ALTER TABLE flowboard_items ADD CONSTRAINT flowboard_items_cvss_score_check
  CHECK (cvss_score IS NULL OR cvss_score BETWEEN 0 AND 10);
ALTER TABLE flowboard_items DROP CONSTRAINT IF EXISTS flowboard_items_incident_severity_check;
ALTER TABLE flowboard_items ADD CONSTRAINT flowboard_items_incident_severity_check
  CHECK (incident_severity IN ('','low','medium','high','critical'));

CREATE INDEX IF NOT EXISTS flowboard_security_findings_sla_idx
  ON flowboard_items(project_key, remediation_due_at) WHERE type = 'finding' AND deleted_at IS NULL AND accepted_risk = false;
CREATE INDEX IF NOT EXISTS flowboard_security_findings_severity_idx
  ON flowboard_items(project_key, cvss_score DESC NULLS LAST) WHERE type = 'finding' AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS flowboard_incidents_open_idx
  ON flowboard_items(project_key, incident_started_at DESC) WHERE type = 'incident' AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS flowboard_design_annotations (
  id text PRIMARY KEY,
  design_link_id text NOT NULL REFERENCES flowboard_design_links(id) ON DELETE CASCADE,
  item_id text NOT NULL REFERENCES flowboard_items(id) ON DELETE CASCADE,
  author_user_id text NOT NULL,
  x numeric(7,4) NOT NULL CHECK (x BETWEEN 0 AND 1),
  y numeric(7,4) NOT NULL CHECK (y BETWEEN 0 AND 1),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 3000),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS flowboard_design_annotations_link_idx
  ON flowboard_design_annotations(design_link_id, created_at);

CREATE TABLE IF NOT EXISTS flowboard_design_system_tokens (
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  token_key text NOT NULL,
  category text NOT NULL CHECK (category IN ('color','typography','spacing','component','link')),
  value jsonb NOT NULL,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(project_key, token_key)
);
