# ADR 0002: Phase 2/3 surfaces on existing FlowBoard storage

- Status: Accepted
- Date: 2026-11-21

## Context

FlowBoard keeps a JSON board snapshot for compatibility while migrations 006–009 add normalized work-management tables. The project owner reports these migrations were applied manually in Neon. This workspace must not run them or assume a live database connection.

## Decisions

1. Add workflow definitions, filters, design annotations, and design tokens through the already-added schema. Do not introduce a new database migration in this change.
2. Keep board history and item writes compatible with the existing snapshot API. Workflow definitions are stored and viewable, but they do not replace the legacy board's transition engine until status migration/enforcement is designed and tested.
3. Import Jira/Linear data through a bounded CSV export flow in the browser. Create each item through the same authenticated FlowBoard API and project permission checks. Do not store external credentials or silently call third-party APIs.
4. Keep release management as tracking metadata. No pipeline URL is invoked and no deployment is triggered by FlowBoard.
5. The PWA caches only its offline message and icon/static shell. It never caches `/api`, project pages, or confidential records.
6. The VS Code extension delegates identity and synchronization to the existing CLI. It does not upload workspace source files.

## Consequences

- Users can work with CSV exports without granting FlowBoard Jira/Linear API access.
- Workflow configuration is preparatory and is not yet enforced in board transitions.
- CSV import creates FlowBoard items but does not preserve source system IDs or synchronize later updates.
- PWA offline mode is installable and provides an offline state; it does not offer offline project editing.
- The extension requires the CLI to be installed and authenticated separately.
