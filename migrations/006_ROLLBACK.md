# Rollback plan for migration 006

Migration 006 is forward-only. It adds normalized tables and imports copies of legacy data; it does not remove or rewrite the legacy board snapshots, memberships, or bug reports. The migration deliberately has no `DROP TABLE` rollback because new accounts, comments, or items may have been written to the added tables after deployment.

## Before applying

1. Create a Neon branch or backup from the exact target database.
2. Apply migrations 001–006 to the disposable branch first.
3. Run [`verify_006_phase1.sql`](verify_006_phase1.sql), inspect representative rows, and re-run 006 to confirm imported row counts remain stable.
4. Record the application version and the row counts reported by the verification query.

## If application rollback is needed

1. Roll back the web/CLI deployment to the last compatible application version.
2. Leave migration 006 tables and columns in place. Versions that use migrations 001–005 continue to use the preserved snapshot and legacy bug tables.
3. Do not replay writes from the normalized tables into snapshots automatically. First identify the affected item IDs and reconcile the intended changes with the project owner.
4. Keep the database backup and migration tables until the replacement release has been verified.

## Restoring a backup

If a database-level recovery is necessary, restore the pre-migration Neon branch/backup as a separate recovery operation and point the application to it using the normal deployment process. Do not run ad hoc `DROP` or destructive reverse SQL against the live database. No database or production migration is run by the repository's build or test commands.
