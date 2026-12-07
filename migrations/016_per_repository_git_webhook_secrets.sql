-- Store each Git provider's webhook secret with its connected repository.
ALTER TABLE flowboard_git_repos
  ADD COLUMN IF NOT EXISTS webhook_secret text;

ALTER TABLE flowboard_git_repos
  DROP CONSTRAINT IF EXISTS flowboard_git_repos_provider_check;

ALTER TABLE flowboard_git_repos
  ADD CONSTRAINT flowboard_git_repos_provider_check
  CHECK (provider IN ('github', 'gitlab', 'bitbucket'));
