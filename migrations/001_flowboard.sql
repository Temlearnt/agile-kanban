CREATE TABLE IF NOT EXISTS flowboard_projects (
  owner_id text NOT NULL,
  project_key text PRIMARY KEY,
  name varchar(120) NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  revision integer NOT NULL DEFAULT 1,
  release_major integer NOT NULL DEFAULT 1 CHECK (release_major >= 0),
  release_minor integer NOT NULL DEFAULT 0 CHECK (release_minor >= 0),
  release_patch integer NOT NULL DEFAULT 0 CHECK (release_patch >= 0),
  release_revision integer NOT NULL DEFAULT 0 CHECK (release_revision >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS flowboard_project_members (
  owner_id text NOT NULL,
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  user_id text NOT NULL,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('developer', 'viewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, project_key, user_id)
);

CREATE INDEX IF NOT EXISTS flowboard_project_members_user_idx ON flowboard_project_members(user_id);
CREATE INDEX IF NOT EXISTS flowboard_projects_owner_updated_idx ON flowboard_projects(owner_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS flowboard_feedback (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id text NOT NULL,
  email text NOT NULL DEFAULT '',
  category text NOT NULL CHECK (category IN ('bug', 'suggestion', 'other')),
  title varchar(120) NOT NULL,
  description text NOT NULL,
  page_url text NOT NULL DEFAULT '',
  user_agent text,
  attachment_data bytea,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE flowboard_feedback ADD COLUMN IF NOT EXISTS attachment_data bytea;
