-- Q1 QA grid and case metadata. Additive, repeatable, and safe for existing QA data.
UPDATE flowboard_permission_sets
SET permissions = ARRAY(SELECT DISTINCT p FROM unnest(permissions || CASE WHEN id IN ('owner','manager') THEN ARRAY['qa.execute','qa.manage']::text[] ELSE '{}'::text[] END) p ORDER BY p), updated_at = now()
WHERE id IN ('owner','manager');

UPDATE flowboard_functional_roles
SET permissions = ARRAY(SELECT DISTINCT p FROM unnest(permissions || CASE
  WHEN id = 'qa' THEN ARRAY['qa.execute','qa.manage']::text[]
  WHEN id = 'pm_po' THEN ARRAY['qa.manage']::text[] ELSE '{}'::text[] END) p ORDER BY p), updated_at = now()
WHERE id IN ('qa','pm_po');

ALTER TABLE flowboard_items
  ADD COLUMN IF NOT EXISTS case_key text,
  ADD COLUMN IF NOT EXISTS requirement_ref text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS scenario text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS preconditions text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS test_data text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS test_environment text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS expected_result text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS test_type text NOT NULL DEFAULT 'functional',
  ADD COLUMN IF NOT EXISTS test_tags text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS test_status text NOT NULL DEFAULT 'ready',
  ADD COLUMN IF NOT EXISTS test_owner text,
  ADD COLUMN IF NOT EXISTS test_revision integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS created_by_ai boolean NOT NULL DEFAULT false;
ALTER TABLE flowboard_items ADD COLUMN IF NOT EXISTS import_source_id text;

-- Preserve old case descriptions while making the new grid immediately useful.
UPDATE flowboard_items SET scenario=title, expected_result=description
WHERE type='test_case' AND (scenario='' OR scenario IS NULL);
WITH numbered AS (
  SELECT id, row_number() OVER (PARTITION BY project_key ORDER BY created_at,id) AS sequence
  FROM flowboard_items WHERE type='test_case' AND case_key IS NULL AND deleted_at IS NULL
)
UPDATE flowboard_items item SET case_key='TC-' || lpad(numbered.sequence::text,3,'0')
FROM numbered WHERE item.id=numbered.id;

CREATE UNIQUE INDEX IF NOT EXISTS flowboard_items_case_key_unique ON flowboard_items(project_key, case_key) WHERE case_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS flowboard_items_case_import_id_unique ON flowboard_items(project_key, import_source_id) WHERE import_source_id IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS flowboard_items_qa_cases_idx ON flowboard_items(project_key, test_status, updated_at DESC) WHERE type = 'test_case' AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS flowboard_test_case_links (
  test_case_id text NOT NULL REFERENCES flowboard_items(id) ON DELETE CASCADE,
  linked_item_id text NOT NULL REFERENCES flowboard_items(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(test_case_id, linked_item_id),
  CHECK(test_case_id <> linked_item_id)
);

CREATE TABLE IF NOT EXISTS flowboard_test_case_counters (
  project_key text PRIMARY KEY REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  next_number integer NOT NULL DEFAULT 1 CHECK(next_number > 0)
);
INSERT INTO flowboard_test_case_counters(project_key, next_number)
SELECT project_key, COALESCE(MAX(substring(case_key from 4)::integer), 0) + 1
FROM flowboard_items WHERE type = 'test_case' AND case_key ~ '^TC-[0-9]+$'
GROUP BY project_key ON CONFLICT(project_key) DO UPDATE SET next_number = GREATEST(flowboard_test_case_counters.next_number, EXCLUDED.next_number);

ALTER TABLE flowboard_test_runs ALTER COLUMN plan_id DROP NOT NULL;
ALTER TABLE flowboard_test_runs ADD COLUMN IF NOT EXISTS project_key text REFERENCES flowboard_projects(project_key) ON DELETE CASCADE;
UPDATE flowboard_test_runs run SET project_key=plan.project_key FROM flowboard_test_plans plan WHERE plan.id=run.plan_id AND run.project_key IS NULL;
ALTER TABLE flowboard_test_runs ALTER COLUMN project_key SET NOT NULL;
CREATE INDEX IF NOT EXISTS flowboard_test_runs_project_idx ON flowboard_test_runs(project_key,started_at DESC);
ALTER TABLE flowboard_test_runs ADD COLUMN IF NOT EXISTS run_key text;
ALTER TABLE flowboard_test_runs ADD COLUMN IF NOT EXISTS assigned_to text;
CREATE UNIQUE INDEX IF NOT EXISTS flowboard_test_runs_run_key_unique ON flowboard_test_runs(run_key) WHERE run_key IS NOT NULL;
CREATE TABLE IF NOT EXISTS flowboard_test_run_counters (
  project_key text PRIMARY KEY REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  next_number integer NOT NULL DEFAULT 1 CHECK(next_number > 0)
);
UPDATE flowboard_test_runs run SET run_key = 'RUN-' || lpad(row_number::text, 3, '0')
FROM (
  SELECT run.id, row_number() OVER (PARTITION BY plan.project_key ORDER BY run.started_at, run.id) AS row_number
  FROM flowboard_test_runs run JOIN flowboard_test_plans plan ON plan.id = run.plan_id WHERE run.run_key IS NULL
) numbered WHERE run.id = numbered.id;
INSERT INTO flowboard_test_run_counters(project_key, next_number)
SELECT plan.project_key, count(*)::integer + 1 FROM flowboard_test_runs run JOIN flowboard_test_plans plan ON plan.id = run.plan_id GROUP BY plan.project_key
ON CONFLICT(project_key) DO UPDATE SET next_number = GREATEST(flowboard_test_run_counters.next_number, EXCLUDED.next_number);

ALTER TABLE flowboard_test_results ADD COLUMN IF NOT EXISTS step_results jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE flowboard_test_results ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE flowboard_test_results ADD COLUMN IF NOT EXISTS duration_seconds integer;

