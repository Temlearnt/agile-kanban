CREATE TABLE IF NOT EXISTS flowboard_user_roles (
  user_id text PRIMARY KEY,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('superadmin', 'admin', 'developer', 'viewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS flowboard_user_roles_email_idx
  ON flowboard_user_roles (LOWER(email));

-- Preserve current behavior for existing project owners.
INSERT INTO flowboard_user_roles (user_id, email, role)
SELECT p.owner_id, COALESCE(u.email, ''), 'admin'
FROM (SELECT DISTINCT owner_id FROM flowboard_projects) p
LEFT JOIN neon_auth."user" u ON u.id::text = p.owner_id
ON CONFLICT (user_id) DO NOTHING;

-- Seed existing project members from their account email. Owners keep admin.
INSERT INTO flowboard_user_roles (user_id, email, role)
SELECT u.id::text, u.email, CASE WHEN bool_or(m.role = 'developer') THEN 'developer' ELSE 'viewer' END
FROM flowboard_project_members m
JOIN neon_auth."user" u ON LOWER(u.email) = LOWER(m.email)
GROUP BY u.id, u.email
ON CONFLICT (user_id) DO NOTHING;

-- Bootstrap a system administrator after the migration:
-- UPDATE flowboard_user_roles SET role = 'superadmin', updated_at = now()
-- WHERE LOWER(email) = LOWER('your-admin-email@example.com');

-- Include registered accounts that have not joined a project yet.
INSERT INTO flowboard_user_roles (user_id, email, role)
SELECT u.id::text, u.email, 'viewer'
FROM neon_auth."user" u
ON CONFLICT (user_id) DO NOTHING;
