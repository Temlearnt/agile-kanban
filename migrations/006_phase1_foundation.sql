-- Phase 1 foundation. Additive only: legacy snapshots and tables remain intact
-- so the existing web app and CLI continue to work during the application rollout.

CREATE TABLE IF NOT EXISTS flowboard_migration_state (
  migration_id text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS flowboard_accounts (
  user_id text PRIMARY KEY,
  email text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'superadmin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS flowboard_accounts_email_idx ON flowboard_accounts (LOWER(email));

INSERT INTO flowboard_accounts (user_id, email, role, created_at, updated_at)
SELECT user_id, email, CASE WHEN role = 'superadmin' THEN 'superadmin' ELSE 'user' END, created_at, updated_at
FROM flowboard_user_roles
ON CONFLICT (user_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS flowboard_permission_sets (
  id text PRIMARY KEY,
  label text NOT NULL,
  permissions text[] NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO flowboard_permission_sets (id, label, permissions) VALUES
  ('owner', 'Pemilik', ARRAY['project.manage','members.manage','item.create','item.edit','item.transition','item.comment','item.view_internal','item.view_shared','item.view_confidential','bug.verify','doc.create','doc.approve','diagram.edit','release.manage','security.manage','integration.manage','cli.push','cli.pull','export.data']),
  ('manager', 'Pengelola', ARRAY['members.manage','item.create','item.edit','item.transition','item.comment','item.view_internal','item.view_shared','item.view_confidential','bug.verify','doc.create','doc.approve','diagram.edit','release.manage','security.manage','integration.manage','cli.push','cli.pull','export.data']),
  ('member', 'Anggota', ARRAY['item.create','item.edit','item.transition','item.comment','item.view_internal','doc.create','diagram.edit','cli.push','cli.pull']),
  ('stakeholder', 'Stakeholder', ARRAY['item.comment','item.view_shared'])
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS flowboard_functional_roles (
  id text PRIMARY KEY,
  label text NOT NULL,
  permissions text[] NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO flowboard_functional_roles (id, label, permissions) VALUES
  ('developer', 'Developer', ARRAY['item.create','item.edit','item.transition','item.comment','item.view_internal','cli.push','cli.pull']),
  ('qa', 'QA', ARRAY['item.comment','item.view_internal','bug.verify','cli.pull']),
  ('devops', 'DevOps', ARRAY['item.comment','item.view_internal','release.manage','cli.push','cli.pull']),
  ('designer', 'Designer', ARRAY['item.create','item.edit','item.comment','item.view_internal','diagram.edit','doc.create']),
  ('analyst', 'Analyst (BA/SA)', ARRAY['item.create','item.edit','item.comment','item.view_internal','doc.create','doc.approve','diagram.edit']),
  ('security', 'Security', ARRAY['item.comment','item.view_internal','item.view_confidential','bug.verify','security.manage','cli.pull']),
  ('pm_po', 'PM/PO', ARRAY['item.create','item.edit','item.transition','item.comment','item.view_internal','doc.create','doc.approve','release.manage','export.data'])
ON CONFLICT (id) DO NOTHING;

ALTER TABLE flowboard_project_members
  ADD COLUMN IF NOT EXISTS access_level text NOT NULL DEFAULT 'member',
  ADD COLUMN IF NOT EXISTS functional_roles text[] NOT NULL DEFAULT '{}';

ALTER TABLE flowboard_project_members DROP CONSTRAINT IF EXISTS flowboard_project_members_access_level_check;
ALTER TABLE flowboard_project_members ADD CONSTRAINT flowboard_project_members_access_level_check
  CHECK (access_level IN ('manager', 'member', 'stakeholder'));

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM flowboard_migration_state WHERE migration_id = '006_member_access_backfill') THEN
    UPDATE flowboard_project_members
    SET access_level = CASE WHEN role = 'viewer' THEN 'stakeholder' ELSE 'member' END,
        functional_roles = CASE WHEN role = 'developer' THEN ARRAY['developer']::text[] ELSE '{}'::text[] END;
    INSERT INTO flowboard_migration_state(migration_id) VALUES ('006_member_access_backfill') ON CONFLICT DO NOTHING;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS flowboard_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  email text NOT NULL,
  access_level text NOT NULL CHECK (access_level IN ('manager', 'member', 'stakeholder')),
  functional_roles text[] NOT NULL DEFAULT '{}',
  token_hash text NOT NULL UNIQUE,
  invited_by text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired', 'revoked')),
  expires_at timestamptz NOT NULL,
  accepted_by text,
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS flowboard_invitations_project_status_idx ON flowboard_invitations(project_key, status, expires_at);
CREATE INDEX IF NOT EXISTS flowboard_invitations_email_idx ON flowboard_invitations(LOWER(email), status);

CREATE TABLE IF NOT EXISTS flowboard_items (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  item_key text NOT NULL,
  legacy_card_id text,
  type text NOT NULL CHECK (type IN ('epic','story','task','subtask','bug','test_case','design_task','incident','risk','finding')),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'backlog',
  parent_id text REFERENCES flowboard_items(id) ON DELETE SET NULL,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','critical')),
  estimate numeric,
  due_date date,
  visibility text NOT NULL DEFAULT 'internal' CHECK (visibility IN ('internal','shared','confidential')),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  UNIQUE(project_key, item_key),
  UNIQUE(project_key, legacy_card_id)
);

CREATE INDEX IF NOT EXISTS flowboard_items_project_status_idx ON flowboard_items(project_key, status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS flowboard_items_project_parent_idx ON flowboard_items(project_key, parent_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS flowboard_items_project_updated_idx ON flowboard_items(project_key, updated_at DESC);

CREATE OR REPLACE FUNCTION flowboard_try_timestamptz(value text) RETURNS timestamptz
LANGUAGE plpgsql AS $$
BEGIN
  RETURN value::timestamptz;
EXCEPTION WHEN others THEN
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION flowboard_try_date(value text) RETURNS date
LANGUAGE plpgsql AS $$
BEGIN
  RETURN value::date;
EXCEPTION WHEN others THEN
  RETURN NULL;
END;
$$;

-- Import cards once with deterministic IDs. The original JSON remains untouched for rollback.
WITH cards AS (
  SELECT p.project_key, card.value AS card,
         row_number() OVER (PARTITION BY p.project_key ORDER BY card.ordinality) AS sequence,
         COALESCE(NULLIF(card.value->>'id',''), 'legacy-' || card.ordinality::text) AS legacy_id
  FROM flowboard_projects p
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(p.data->'cards') = 'array' THEN p.data->'cards' ELSE '[]'::jsonb END
  ) WITH ORDINALITY AS card(value, ordinality)
), keyed AS (
  SELECT *, upper(COALESCE(NULLIF(left(regexp_replace(project_key, '[^a-zA-Z0-9]', '', 'g'), 3), ''), 'FB')) AS prefix
  FROM cards
)
INSERT INTO flowboard_items (id, project_key, item_key, legacy_card_id, type, title, description, status, priority, due_date, visibility, attributes, created_at, updated_at)
SELECT md5(project_key || ':' || legacy_id), project_key, prefix || '-' || sequence, legacy_id,
       'task', COALESCE(NULLIF(card->>'title',''), 'Untitled task'), COALESCE(card->>'description',''),
       COALESCE(NULLIF(card->>'columnId',''), 'backlog'),
       CASE WHEN card->>'priority' IN ('low','medium','high') THEN card->>'priority' ELSE 'medium' END,
       flowboard_try_date(card->>'dueDate'),
       CASE WHEN card->>'visibility' IN ('shared','confidential') THEN card->>'visibility' ELSE 'internal' END,
       card,
       COALESCE(flowboard_try_timestamptz(card->>'createdAt'), now()),
       COALESCE(flowboard_try_timestamptz(card->>'updatedAt'), now())
FROM keyed
ON CONFLICT (project_key, legacy_card_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS flowboard_item_counters (
  project_key text PRIMARY KEY REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  next_number bigint NOT NULL DEFAULT 1 CHECK (next_number > 0)
);

INSERT INTO flowboard_item_counters (project_key, next_number)
SELECT project.project_key, COALESCE(MAX(NULLIF(regexp_replace(item.item_key, '^.*-', ''), '')::bigint), COUNT(item.id)) + 1
FROM flowboard_projects project LEFT JOIN flowboard_items item ON item.project_key = project.project_key
GROUP BY project.project_key
ON CONFLICT (project_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS flowboard_item_assignees (
  item_id text NOT NULL REFERENCES flowboard_items(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  assigned_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (item_id, user_id)
);

CREATE TABLE IF NOT EXISTS flowboard_item_watchers (
  item_id text NOT NULL REFERENCES flowboard_items(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (item_id, user_id)
);

CREATE TABLE IF NOT EXISTS flowboard_item_permissions (
  item_id text NOT NULL REFERENCES flowboard_items(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  permissions text[] NOT NULL DEFAULT '{}',
  granted_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (item_id, user_id)
);

CREATE TABLE IF NOT EXISTS flowboard_item_links (
  source_item_id text NOT NULL REFERENCES flowboard_items(id) ON DELETE CASCADE,
  target_item_id text NOT NULL REFERENCES flowboard_items(id) ON DELETE CASCADE,
  link_type text NOT NULL CHECK (link_type IN ('blocks','depends_on','duplicates','relates_to')),
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_item_id, target_item_id, link_type),
  CHECK (source_item_id <> target_item_id)
);

CREATE TABLE IF NOT EXISTS flowboard_comments (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  item_id text REFERENCES flowboard_items(id) ON DELETE CASCADE,
  legacy_comment_id text,
  author_user_id text,
  author_name text NOT NULL DEFAULT '',
  body text NOT NULL,
  mentions text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_key, legacy_comment_id)
);

WITH source_comments AS (
  SELECT p.project_key, comment.value AS comment, comment.ordinality,
         COALESCE(NULLIF(comment.value->>'id',''), 'legacy-' || comment.ordinality::text) AS legacy_id,
         COALESCE(NULLIF(comment.value->>'cardId',''), NULLIF(comment.value->>'itemId','')) AS legacy_item_id
  FROM flowboard_projects p
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(p.data->'comments') = 'array' THEN p.data->'comments' ELSE '[]'::jsonb END
  ) WITH ORDINALITY AS comment(value, ordinality)
)
INSERT INTO flowboard_comments (id, project_key, item_id, legacy_comment_id, author_name, body, created_at)
SELECT md5('legacy-comment:' || source_comments.project_key || ':' || source_comments.legacy_id),
       source_comments.project_key, item.id, source_comments.legacy_id,
       COALESCE(source_comments.comment->>'userName',''), COALESCE(source_comments.comment->>'text',''),
       COALESCE(flowboard_try_timestamptz(source_comments.comment->>'createdAt'), now())
FROM source_comments LEFT JOIN flowboard_items item ON item.project_key = source_comments.project_key AND item.legacy_card_id = source_comments.legacy_item_id
ON CONFLICT (project_key, legacy_comment_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS flowboard_workflows (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  name text NOT NULL,
  item_type text NOT NULL DEFAULT 'task',
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_key, item_type, name)
);

CREATE TABLE IF NOT EXISTS flowboard_workflow_states (
  id text PRIMARY KEY,
  workflow_id text NOT NULL REFERENCES flowboard_workflows(id) ON DELETE CASCADE,
  state_key text NOT NULL,
  label text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  wip_limit integer,
  color text NOT NULL DEFAULT '#64748B',
  definition_of_done text NOT NULL DEFAULT '',
  UNIQUE(workflow_id, state_key)
);

CREATE TABLE IF NOT EXISTS flowboard_workflow_transitions (
  id text PRIMARY KEY,
  workflow_id text NOT NULL REFERENCES flowboard_workflows(id) ON DELETE CASCADE,
  from_state_id text NOT NULL REFERENCES flowboard_workflow_states(id) ON DELETE CASCADE,
  to_state_id text NOT NULL REFERENCES flowboard_workflow_states(id) ON DELETE CASCADE,
  required_permissions text[] NOT NULL DEFAULT '{}',
  UNIQUE(workflow_id, from_state_id, to_state_id)
);

INSERT INTO flowboard_workflows (id, project_key, name, item_type, is_default)
SELECT md5('legacy-workflow:' || project_key), project_key, 'Workflow awal', 'task', true FROM flowboard_projects
ON CONFLICT (id) DO NOTHING;

WITH source_states AS (
  SELECT p.project_key, state.value AS state, state.ordinality
  FROM flowboard_projects p
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(p.data->'columns') = 'array' THEN p.data->'columns' ELSE '[]'::jsonb END
  ) WITH ORDINALITY AS state(value, ordinality)
)
INSERT INTO flowboard_workflow_states (id, workflow_id, state_key, label, position, wip_limit, color)
SELECT md5('legacy-state:' || source_states.project_key || ':' || COALESCE(state->>'id', ordinality::text)),
       md5('legacy-workflow:' || source_states.project_key), COALESCE(state->>'id', 'state-' || ordinality::text),
       COALESCE(state->>'name', 'Status ' || ordinality::text), (ordinality - 1)::int,
       CASE WHEN state->>'wipLimit' ~ '^\d+$' THEN (state->>'wipLimit')::int ELSE NULL END,
       COALESCE(state->>'color', '#64748B')
FROM source_states
ON CONFLICT (workflow_id, state_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS flowboard_audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id text,
  project_key text,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS flowboard_item_activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  item_id text NOT NULL REFERENCES flowboard_items(id) ON DELETE CASCADE,
  actor_user_id text,
  action text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

WITH source_history AS (
  SELECT p.project_key, entry.value AS event, entry.ordinality,
         COALESCE(NULLIF(entry.value->>'cardId',''), NULLIF(entry.value->>'itemId','')) AS legacy_item_id
  FROM flowboard_projects p
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(p.data->'history') = 'array' THEN p.data->'history' ELSE '[]'::jsonb END
  ) WITH ORDINALITY AS entry(value, ordinality)
)
INSERT INTO flowboard_item_activity (item_id, actor_user_id, action, details, created_at)
SELECT item.id, NULLIF(event->>'userId',''), COALESCE(event->>'action','legacy_activity'), event,
       COALESCE(flowboard_try_timestamptz(event->>'timestamp'), now())
FROM source_history JOIN flowboard_items item ON item.project_key = source_history.project_key AND item.legacy_card_id = source_history.legacy_item_id
WHERE NOT EXISTS (
  SELECT 1 FROM flowboard_item_activity activity
  WHERE activity.item_id = item.id AND activity.details = event
);

CREATE INDEX IF NOT EXISTS flowboard_audit_project_created_idx ON flowboard_audit_log(project_key, created_at DESC);
CREATE INDEX IF NOT EXISTS flowboard_audit_actor_created_idx ON flowboard_audit_log(actor_user_id, created_at DESC);

CREATE OR REPLACE FUNCTION flowboard_reject_audit_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'flowboard_audit_log is append-only';
END;
$$;

DROP TRIGGER IF EXISTS flowboard_audit_log_no_update ON flowboard_audit_log;
CREATE TRIGGER flowboard_audit_log_no_update BEFORE UPDATE OR DELETE ON flowboard_audit_log
FOR EACH ROW EXECUTE FUNCTION flowboard_reject_audit_mutation();

CREATE TABLE IF NOT EXISTS flowboard_item_bugs (
  id text PRIMARY KEY,
  item_id text NOT NULL REFERENCES flowboard_items(id) ON DELETE CASCADE,
  description text NOT NULL CHECK (char_length(description) <= 3000),
  severity text NOT NULL DEFAULT 'medium' CHECK (severity IN ('low','medium','high','critical')),
  reproduction_steps text NOT NULL DEFAULT '',
  expected_result text NOT NULL DEFAULT '',
  actual_result text NOT NULL DEFAULT '',
  environment text NOT NULL DEFAULT '',
  app_version text NOT NULL DEFAULT '',
  image_data bytea,
  image_mime text CHECK (image_mime IN ('image/png','image/jpeg','image/webp')),
  reporter_user_id text,
  reporter_email text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','fix_submitted','verified','reopened')),
  fix_description text,
  fixed_by_user_id text,
  verified_by_user_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((image_data IS NULL) = (image_mime IS NULL))
);

CREATE INDEX IF NOT EXISTS flowboard_item_bugs_item_status_idx ON flowboard_item_bugs(item_id, status, created_at DESC);

INSERT INTO flowboard_item_bugs (id, item_id, description, image_data, image_mime, reporter_user_id, reporter_email, status, fix_description, fixed_by_user_id, verified_by_user_id, created_at, updated_at)
SELECT md5('legacy-bug:' || old.project_key || ':' || old.card_id), item.id, old.description, old.image_data, old.image_mime,
       old.reporter_user_id, old.reporter_email, old.status, old.fix_description, old.fixed_by_user_id, old.verified_by_user_id,
       old.updated_at, old.updated_at
FROM flowboard_card_bug_reports old
JOIN flowboard_items item ON item.project_key = old.project_key AND item.legacy_card_id = old.card_id
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS flowboard_item_bug_messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  legacy_message_id bigint UNIQUE,
  bug_id text NOT NULL REFERENCES flowboard_item_bugs(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  user_email text NOT NULL DEFAULT '',
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 3000),
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO flowboard_item_bug_messages (legacy_message_id, bug_id, user_id, user_email, message, created_at)
SELECT message.id, md5('legacy-bug:' || message.project_key || ':' || message.card_id), message.user_id, message.user_email, message.message, message.created_at
FROM flowboard_card_bug_messages message
ON CONFLICT (legacy_message_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS flowboard_documents (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  title text NOT NULL,
  type text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','review','approved','archived')),
  owner_user_id text,
  current_version integer NOT NULL DEFAULT 1,
  visibility text NOT NULL DEFAULT 'internal' CHECK (visibility IN ('internal','shared','confidential')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS flowboard_document_versions (
  document_id text NOT NULL REFERENCES flowboard_documents(id) ON DELETE CASCADE,
  version integer NOT NULL,
  content text NOT NULL,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id, version)
);

CREATE TABLE IF NOT EXISTS flowboard_document_links (
  document_id text NOT NULL REFERENCES flowboard_documents(id) ON DELETE CASCADE,
  item_id text NOT NULL REFERENCES flowboard_items(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id, item_id)
);

CREATE TABLE IF NOT EXISTS flowboard_diagrams (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  title text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('mermaid','plantuml')),
  source text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  visibility text NOT NULL DEFAULT 'internal' CHECK (visibility IN ('internal','shared','confidential')),
  created_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS flowboard_design_links (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  item_id text REFERENCES flowboard_items(id) ON DELETE SET NULL,
  url text NOT NULL,
  provider text NOT NULL DEFAULT 'other',
  title text NOT NULL DEFAULT '',
  thumbnail_url text,
  review_status text NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','approved','changes_requested')),
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS flowboard_git_repos (
  id text PRIMARY KEY,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('github','gitlab')),
  external_repo_id text NOT NULL,
  full_name text NOT NULL,
  default_branch text NOT NULL DEFAULT 'main',
  connected_by text,
  connected_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_key, provider, external_repo_id)
);

CREATE TABLE IF NOT EXISTS flowboard_git_events (
  id text PRIMARY KEY,
  repo_id text NOT NULL REFERENCES flowboard_git_repos(id) ON DELETE CASCADE,
  item_id text REFERENCES flowboard_items(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN ('commit','branch','pull_request','ci','release')),
  external_id text NOT NULL,
  branch_name text,
  title text NOT NULL DEFAULT '',
  url text,
  status text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(repo_id, event_type, external_id)
);

CREATE INDEX IF NOT EXISTS flowboard_git_events_repo_time_idx ON flowboard_git_events(repo_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS flowboard_notifications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id text NOT NULL,
  project_key text REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  item_id text REFERENCES flowboard_items(id) ON DELETE CASCADE,
  kind text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS flowboard_notification_prefs (
  user_id text NOT NULL,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  kind text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, project_key, kind)
);

CREATE INDEX IF NOT EXISTS flowboard_notifications_user_created_idx ON flowboard_notifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS flowboard_cli_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  project_key text REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);

