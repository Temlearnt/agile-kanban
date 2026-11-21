-- Phase 2 work management. Additive and repeatable; no legacy data is removed.
-- Seed capabilities as data so applications can make all checks through can().
UPDATE flowboard_permission_sets AS permission_set
SET permissions = ARRAY(
  SELECT DISTINCT permission
  FROM unnest(permission_set.permissions || CASE WHEN permission_set.id IN ('owner','manager') THEN ARRAY['sprint.manage','test.manage','workflow.manage','incident.manage']::text[] ELSE '{}'::text[] END) AS permission
  ORDER BY permission
), updated_at = now()
WHERE permission_set.id IN ('owner','manager');

UPDATE flowboard_functional_roles AS functional_role
SET permissions = ARRAY(
  SELECT DISTINCT permission
  FROM unnest(functional_role.permissions || CASE
    WHEN functional_role.id = 'pm_po' THEN ARRAY['sprint.manage','test.manage','workflow.manage']::text[]
    WHEN functional_role.id = 'qa' THEN ARRAY['test.manage']::text[]
    WHEN functional_role.id = 'devops' THEN ARRAY['incident.manage']::text[]
    ELSE '{}'::text[] END) AS permission
  ORDER BY permission
), updated_at = now()
WHERE functional_role.id IN ('pm_po','qa','devops');

CREATE TABLE IF NOT EXISTS flowboard_sprints (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 160),
  goal text NOT NULL DEFAULT '',
  start_date date,
  end_date date,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','active','completed','cancelled')),
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (start_date IS NULL OR end_date IS NULL OR start_date <= end_date)
);
CREATE UNIQUE INDEX IF NOT EXISTS flowboard_one_active_sprint_per_project_idx
  ON flowboard_sprints(project_key) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS flowboard_sprints_project_dates_idx
  ON flowboard_sprints(project_key, start_date, end_date);

CREATE TABLE IF NOT EXISTS flowboard_sprint_items (
  sprint_id text NOT NULL REFERENCES flowboard_sprints(id) ON DELETE CASCADE,
  item_id text NOT NULL REFERENCES flowboard_items(id) ON DELETE CASCADE,
  added_by text,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (sprint_id, item_id)
);
CREATE INDEX IF NOT EXISTS flowboard_sprint_items_item_idx ON flowboard_sprint_items(item_id);

CREATE TABLE IF NOT EXISTS flowboard_releases (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  version text NOT NULL,
  title text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('draft','planned','released','cancelled')),
  released_at timestamptz,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_key, version)
);
CREATE INDEX IF NOT EXISTS flowboard_releases_project_status_idx
  ON flowboard_releases(project_key, status, released_at DESC);

CREATE TABLE IF NOT EXISTS flowboard_release_items (
  release_id text NOT NULL REFERENCES flowboard_releases(id) ON DELETE CASCADE,
  item_id text NOT NULL REFERENCES flowboard_items(id) ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (release_id, item_id)
);

CREATE TABLE IF NOT EXISTS flowboard_environments (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('development','staging','production','custom')),
  url text,
  pipeline_url text,
  notes text NOT NULL DEFAULT '',
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_key, name)
);

CREATE TABLE IF NOT EXISTS flowboard_test_plans (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','completed','archived')),
  owner_user_id text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS flowboard_test_runs (
  id text PRIMARY KEY,
  plan_id text NOT NULL REFERENCES flowboard_test_plans(id) ON DELETE CASCADE,
  build_version text NOT NULL DEFAULT '',
  environment_id text REFERENCES flowboard_environments(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running','passed','failed','blocked','cancelled')),
  started_by text,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS flowboard_test_runs_plan_time_idx ON flowboard_test_runs(plan_id, started_at DESC);

CREATE TABLE IF NOT EXISTS flowboard_test_results (
  id text PRIMARY KEY,
  run_id text NOT NULL REFERENCES flowboard_test_runs(id) ON DELETE CASCADE,
  test_case_item_id text NOT NULL REFERENCES flowboard_items(id) ON DELETE CASCADE,
  result text NOT NULL CHECK (result IN ('passed','failed','blocked','skipped')),
  actual_result text NOT NULL DEFAULT '',
  bug_item_id text REFERENCES flowboard_items(id) ON DELETE SET NULL,
  executed_by text,
  executed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(run_id, test_case_item_id)
);
CREATE INDEX IF NOT EXISTS flowboard_test_results_case_time_idx ON flowboard_test_results(test_case_item_id, executed_at DESC);

CREATE TABLE IF NOT EXISTS flowboard_saved_filters (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  owner_user_id text NOT NULL,
  name text NOT NULL,
  query jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_shared boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS flowboard_saved_filters_owner_idx ON flowboard_saved_filters(project_key, owner_user_id);
