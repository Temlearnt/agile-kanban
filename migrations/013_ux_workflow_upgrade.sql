-- FlowBoard Migration 013: UI/UX Studio, Workflow Guardrails & Automation Logs
-- Additive and idempotent: safe to run on existing databases.

ALTER TABLE flowboard_design_links
  ADD COLUMN IF NOT EXISTS frame_image_url text NOT NULL DEFAULT '';

ALTER TABLE flowboard_design_annotations
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'layout';

ALTER TABLE flowboard_workflow_states
  ADD COLUMN IF NOT EXISTS require_qa_pass boolean NOT NULL DEFAULT false;

ALTER TABLE flowboard_workflow_states
  ADD COLUMN IF NOT EXISTS require_design_approved boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS flowboard_automation_logs (
  id uuid PRIMARY KEY,
  project_key text NOT NULL,
  rule_id uuid NULL,
  rule_name text NOT NULL DEFAULT '',
  trigger_type text NOT NULL,
  action_type text NOT NULL,
  channel_type text NOT NULL DEFAULT 'rule',
  target_summary text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'failed', 'skipped')),
  detail text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_flowboard_automation_logs_project_time
  ON flowboard_automation_logs (project_key, created_at DESC);
