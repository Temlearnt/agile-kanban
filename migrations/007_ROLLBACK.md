# Rollback plan for migration 007

Migration 007 is forward-only and additive. It adds columns, indexes, and the
`flowboard_project_settings` / `flowboard_github_deliveries` tables. It does not
drop, rewrite, or delete legacy board snapshots, bug reports, or project data.

## Before applying

1. Create a Neon branch or backup from the exact target database.
2. Confirm migrations 001–006 are present and verification for 006 has passed.
3. Apply `007_phase1_completion.sql` to the disposable branch first.
4. Re-run 007 and confirm no error is raised (all statements are idempotent).

## If application rollback is needed

1. Roll back the web/CLI deployment to the last compatible application version.
2. Leave the added columns and tables in place; older application versions ignore them.
3. Do not run destructive reverse SQL against production. If a recovery is
   required, restore the pre-migration Neon branch/backup as a separate operation.

## Data impact

- New columns on `flowboard_item_bugs`, `flowboard_design_links`, `flowboard_git_repos`,
  and `flowboard_items` have defaults and are nullable where appropriate.
- `flowboard_project_settings` is populated for existing projects with
  `require_separate_bug_verifier = true`.
- No existing rows are updated destructively.
