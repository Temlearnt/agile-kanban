-- Migration 011: Enterprise features for QA API Testing, Card Attachments,
-- Workflow Automations, Document Review Comments, Client Sign-offs, and Timeline/Effort fields.
-- Additive, idempotent, and safe for existing FlowBoard data.

ALTER TABLE flowboard_items
  ADD COLUMN IF NOT EXISTS start_date date,
  ADD COLUMN IF NOT EXISTS blocked_by_keys text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS estimated_hours numeric(6,2),
  ADD COLUMN IF NOT EXISTS logged_hours numeric(6,2) NOT NULL DEFAULT 0;

-- Ensure QA and PM roles have QA permissions and stakeholders keep read/UAT access
UPDATE flowboard_permission_sets
SET permissions = ARRAY(
  SELECT DISTINCT p FROM unnest(
    permissions || CASE
      WHEN id IN ('owner','manager') THEN ARRAY['qa.execute','qa.manage']::text[]
      ELSE '{}'::text[]
    END
  ) p ORDER BY p
), updated_at = now()
WHERE id IN ('owner','manager');

UPDATE flowboard_functional_roles
SET permissions = ARRAY(
  SELECT DISTINCT p FROM unnest(
    permissions || CASE
      WHEN id = 'qa' THEN ARRAY['qa.execute','qa.manage']::text[]
      WHEN id = 'pm_po' THEN ARRAY['qa.manage']::text[]
      ELSE '{}'::text[]
    END
  ) p ORDER BY p
), updated_at = now()
WHERE id IN ('qa','pm_po');

-- 1. QA API Testing Collections & Run History
CREATE TABLE IF NOT EXISTS flowboard_api_collections (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  name text NOT NULL,
  folder text NOT NULL DEFAULT 'General',
  method text NOT NULL CHECK (method IN ('GET','POST','PUT','PATCH','DELETE')),
  url text NOT NULL,
  headers jsonb NOT NULL DEFAULT '{}'::jsonb,
  query_params jsonb NOT NULL DEFAULT '{}'::jsonb,
  body text NOT NULL DEFAULT '',
  assertions jsonb NOT NULL DEFAULT '{}'::jsonb,
  linked_item_key text NOT NULL DEFAULT '',
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS flowboard_api_collections_project_idx
  ON flowboard_api_collections(project_key, folder, updated_at DESC);

CREATE TABLE IF NOT EXISTS flowboard_api_runs (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  collection_id text REFERENCES flowboard_api_collections(id) ON DELETE SET NULL,
  request_name text NOT NULL DEFAULT '',
  method text NOT NULL,
  url text NOT NULL,
  status_code integer,
  latency_ms integer,
  passed boolean NOT NULL DEFAULT false,
  assertion_results jsonb NOT NULL DEFAULT '[]'::jsonb,
  response_headers jsonb NOT NULL DEFAULT '{}'::jsonb,
  response_preview text NOT NULL DEFAULT '',
  error_message text NOT NULL DEFAULT '',
  executed_by text NOT NULL,
  executed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS flowboard_api_runs_project_idx
  ON flowboard_api_runs(project_key, executed_at DESC);

-- 2. Direct Card / Bug / Design File Attachments (validated via magic bytes)
CREATE TABLE IF NOT EXISTS flowboard_item_attachments (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  item_id text NOT NULL REFERENCES flowboard_items(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 3145728),
  content_data_url text NOT NULL,
  uploaded_by text NOT NULL,
  uploaded_by_email text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS flowboard_item_attachments_item_idx
  ON flowboard_item_attachments(project_key, item_id, created_at DESC);

-- 3. No-Code Workflow Automation Rules
CREATE TABLE IF NOT EXISTS flowboard_automation_rules (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  name text NOT NULL,
  trigger_type text NOT NULL CHECK (trigger_type IN ('pr_opened','pr_merged','commit_push','bug_critical_created','test_run_failed')),
  action_type text NOT NULL CHECK (action_type IN ('move_column','notify_team','flag_priority_high')),
  target_column_id text NOT NULL DEFAULT '',
  enabled boolean NOT NULL DEFAULT true,
  last_triggered_at timestamptz,
  trigger_count integer NOT NULL DEFAULT 0,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS flowboard_automation_rules_project_idx
  ON flowboard_automation_rules(project_key, trigger_type, enabled);

-- 4. Stakeholder / Client UAT, Document & Release Sign-Offs
CREATE TABLE IF NOT EXISTS flowboard_signoffs (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('document','release','uat')),
  target_id text NOT NULL,
  target_label text NOT NULL,
  decision text NOT NULL CHECK (decision IN ('approved','changes_requested')),
  comment text NOT NULL DEFAULT '',
  signed_by_user_id text NOT NULL,
  signed_by_email text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS flowboard_signoffs_project_idx
  ON flowboard_signoffs(project_key, created_at DESC);

-- 5. Inline Document Review Comments
CREATE TABLE IF NOT EXISTS flowboard_doc_comments (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  document_id text NOT NULL REFERENCES flowboard_documents(id) ON DELETE CASCADE,
  block_hint text NOT NULL DEFAULT '',
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 3000),
  author_user_id text NOT NULL,
  author_email text NOT NULL DEFAULT '',
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS flowboard_doc_comments_doc_idx
  ON flowboard_doc_comments(project_key, document_id, created_at DESC);
