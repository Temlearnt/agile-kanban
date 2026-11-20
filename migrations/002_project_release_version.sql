-- Rollback: retain these additive columns when reverting application code; older versions can ignore them.
ALTER TABLE flowboard_projects
  ADD COLUMN IF NOT EXISTS release_major integer NOT NULL DEFAULT 1 CHECK (release_major >= 0),
  ADD COLUMN IF NOT EXISTS release_minor integer NOT NULL DEFAULT 0 CHECK (release_minor >= 0),
  ADD COLUMN IF NOT EXISTS release_patch integer NOT NULL DEFAULT 0 CHECK (release_patch >= 0),
  ADD COLUMN IF NOT EXISTS release_revision integer NOT NULL DEFAULT 0 CHECK (release_revision >= 0);