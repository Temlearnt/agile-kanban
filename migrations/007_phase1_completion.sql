-- Phase 1 completion. Additive and repeatable. Legacy snapshot tables remain intact.
-- Safe to run after 006 on a database that already contains user data.

-- Multiple-bug workflow metadata. The normalized table already exists in 006.
ALTER TABLE flowboard_item_bugs
  ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS fixed_by_email text,
  ADD COLUMN IF NOT EXISTS fixed_at timestamptz,
  ADD COLUMN IF NOT EXISTS verified_by_email text,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz;

CREATE INDEX IF NOT EXISTS flowboard_item_bugs_reporter_idx
  ON flowboard_item_bugs(reporter_user_id, created_at DESC);

-- Design review metadata.
ALTER TABLE flowboard_design_links
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS reviewed_by text,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

ALTER TABLE flowboard_design_links DROP CONSTRAINT IF EXISTS flowboard_design_links_version_check;
ALTER TABLE flowboard_design_links ADD CONSTRAINT flowboard_design_links_version_check CHECK (version > 0);

-- Git integration settings and webhook idempotency.
ALTER TABLE flowboard_git_repos
  ADD COLUMN IF NOT EXISTS automation_enabled boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS flowboard_github_deliveries (
  delivery_id text PRIMARY KEY,
  event text NOT NULL DEFAULT '',
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS flowboard_github_deliveries_received_idx
  ON flowboard_github_deliveries(received_at DESC);

-- Project-level policy toggles. Separation of duties defaults to on.
CREATE TABLE IF NOT EXISTS flowboard_project_settings (
  project_key text PRIMARY KEY REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  require_separate_bug_verifier boolean NOT NULL DEFAULT true,
  notification_digest boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO flowboard_project_settings (project_key)
SELECT project_key FROM flowboard_projects
ON CONFLICT (project_key) DO NOTHING;

-- Technical labels used by Frontend, DevOps, and Security contexts.
ALTER TABLE flowboard_items
  ADD COLUMN IF NOT EXISTS labels text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS component text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS service text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS environment text NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS flowboard_items_project_updated_since_idx
  ON flowboard_items(project_key, updated_at DESC) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS flowboard_notifications_user_unread_idx
  ON flowboard_notifications(user_id, created_at DESC) WHERE read_at IS NULL;

CREATE INDEX IF NOT EXISTS flowboard_cli_tokens_user_active_idx
  ON flowboard_cli_tokens(user_id, expires_at) WHERE revoked_at IS NULL;
