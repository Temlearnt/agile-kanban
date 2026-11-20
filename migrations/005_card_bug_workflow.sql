ALTER TABLE flowboard_card_bug_reports
  ADD COLUMN IF NOT EXISTS reporter_user_id text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'open',
  ADD COLUMN IF NOT EXISTS fix_description text,
  ADD COLUMN IF NOT EXISTS fixed_by_user_id text,
  ADD COLUMN IF NOT EXISTS fixed_by_email text,
  ADD COLUMN IF NOT EXISTS fixed_at timestamptz,
  ADD COLUMN IF NOT EXISTS verified_by_user_id text,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz;

ALTER TABLE flowboard_card_bug_reports DROP CONSTRAINT IF EXISTS flowboard_card_bug_reports_status_check;
ALTER TABLE flowboard_card_bug_reports ADD CONSTRAINT flowboard_card_bug_reports_status_check
  CHECK (status IN ('open', 'fix_submitted', 'verified', 'reopened'));

CREATE TABLE IF NOT EXISTS flowboard_card_bug_messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_key text NOT NULL,
  card_id text NOT NULL,
  user_id text NOT NULL,
  user_email text NOT NULL DEFAULT '',
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 3000),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (project_key, card_id) REFERENCES flowboard_card_bug_reports(project_key, card_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS flowboard_card_bug_messages_thread_idx
  ON flowboard_card_bug_messages(project_key, card_id, created_at);
