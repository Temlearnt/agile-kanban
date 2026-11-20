CREATE TABLE IF NOT EXISTS flowboard_card_bug_reports (
  project_key text NOT NULL REFERENCES flowboard_projects(project_key) ON DELETE CASCADE,
  card_id text NOT NULL,
  description text NOT NULL CHECK (char_length(description) <= 3000),
  image_data bytea,
  image_mime text CHECK (image_mime IN ('image/png', 'image/jpeg', 'image/webp')),
  reporter_email text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_key, card_id),
  CHECK ((image_data IS NULL) = (image_mime IS NULL))
);
