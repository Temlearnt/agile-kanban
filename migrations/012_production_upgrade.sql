-- Migration 012: Production Upgrade (QA Environments & Chained Runner,
-- Outbound Slack/Discord/Email Channels, Scoped Personal Access Tokens,
-- Object Storage Attachments, Daily Sprint Snapshots, and Scheduled SLA Checks)
-- Additive, idempotent, and safe for existing FlowBoard data.

-- 1. QA API Testing Environments (Dev / Staging / Production variables)
CREATE TABLE IF NOT EXISTS flowboard_api_environments (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  variables jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_default boolean NOT NULL DEFAULT false,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_key, name)
);

CREATE INDEX IF NOT EXISTS flowboard_api_environments_project_idx
  ON flowboard_api_environments(project_key, name);

-- Chained extraction variable support on saved QA  endpoints
ALTER TABLE flowboard_api_collections
  ADD COLUMN IF NOT EXISTS extract_var_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS extract_json_path text NOT NULL DEFAULT '';

-- 2. Outbound Notification Channels (Slack / Discord / Generic Webhook / Email Digest)
CREATE TABLE IF NOT EXISTS flowboard_notification_channels (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  channel_type text NOT NULL CHECK (channel_type IN ('slack','discord','webhook','email')),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  target text NOT NULL CHECK (char_length(target) BETWEEN 3 AND 1000),
  events text[] NOT NULL DEFAULT ARRAY['item.mention','bug.created','automation.triggered','signoff.recorded']::text[],
  enabled boolean NOT NULL DEFAULT true,
  last_dispatched_at timestamptz,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS flowboard_notification_channels_project_idx
  ON flowboard_notification_channels(project_key, enabled);

-- 3. Scoped Personal Access Tokens (PAT) for CLI, CI/CD & Integrations
CREATE TABLE IF NOT EXISTS flowboard_api_tokens (
  id text PRIMARY KEY,
  user_id text NOT NULL,
  user_email text NOT NULL DEFAULT '',
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  token_prefix text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  scopes text[] NOT NULL DEFAULT ARRAY['board:read','board:write']::text[],
  last_used_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS flowboard_api_tokens_user_idx
  ON flowboard_api_tokens(user_id, created_at DESC) WHERE revoked_at IS NULL;

-- 4. External Object Storage Support on Attachments (S3/R2 ready with inline_db fallback)
ALTER TABLE flowboard_item_attachments
  ADD COLUMN IF NOT EXISTS storage_provider text NOT NULL DEFAULT 'inline_db',
  ADD COLUMN IF NOT EXISTS object_key text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS external_url text NOT NULL DEFAULT '';

ALTER TABLE flowboard_item_attachments
  ALTER COLUMN content_data_url SET DEFAULT '';

-- Relax size_bytes check for object_storage (up to 25 MB) while keeping inline_db safe (<= 3 MB)
ALTER TABLE flowboard_item_attachments
  DROP CONSTRAINT IF EXISTS flowboard_item_attachments_size_bytes_check;

ALTER TABLE flowboard_item_attachments
  ADD CONSTRAINT flowboard_item_attachments_size_check
  CHECK (
    size_bytes > 0 AND (
      (storage_provider = 'inline_db' AND size_bytes <= 3145728)
      OR (storage_provider = 'object_storage' AND size_bytes <= 26214400)
    )
  );

-- 5. Daily Sprint Velocity / Burndown Snapshots
CREATE TABLE IF NOT EXISTS flowboard_sprint_snapshots (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  sprint_id text NOT NULL REFERENCES flowboard_sprints(id) ON DELETE CASCADE,
  snapshot_date date NOT NULL DEFAULT CURRENT_DATE,
  total_points numeric(8,2) NOT NULL DEFAULT 0,
  completed_points numeric(8,2) NOT NULL DEFAULT 0,
  open_cards integer NOT NULL DEFAULT 0,
  in_progress_cards integer NOT NULL DEFAULT 0,
  done_cards integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_key, sprint_id, snapshot_date)
);

CREATE INDEX IF NOT EXISTS flowboard_sprint_snapshots_lookup_idx
  ON flowboard_sprint_snapshots(project_key, sprint_id, snapshot_date ASC);

-- 6. Extend automation triggers for scheduled overdue SLA checks
ALTER TABLE flowboard_automation_rules
  DROP CONSTRAINT IF EXISTS flowboard_automation_rules_trigger_type_check;

ALTER TABLE flowboard_automation_rules
  ADD CONSTRAINT flowboard_automation_rules_trigger_type_check
  CHECK (trigger_type IN ('pr_opened','pr_merged','commit_push','bug_critical_created','test_run_failed','sla_overdue_check'));
