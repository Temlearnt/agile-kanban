-- FlowBoard Migration 014: Multi-User Live Presence & Collaboration Signals
-- Idempotent migration (safe to re-run).

CREATE TABLE IF NOT EXISTS flowboard_project_presence (
  project_key text NOT NULL,
  user_id text NOT NULL,
  user_name text NOT NULL DEFAULT '',
  active_view text NOT NULL DEFAULT 'board',
  active_target_id text NOT NULL DEFAULT '',
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_key, user_id)
);

CREATE INDEX IF NOT EXISTS idx_flowboard_project_presence_lookup
  ON flowboard_project_presence (project_key, last_seen_at DESC);
