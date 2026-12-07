# Review and rollout plan for Phase 1

## Repository facts

- Web app: Next.js 16.4.2, React 19, TypeScript 5, Neon Managed Better Auth, Neon PostgreSQL.
- API: Next.js Route Handlers under `app/api`; authorization currently mixes account-role and membership checks.
- Board storage: one JSONB snapshot per project with a project-wide optimistic revision.
- Existing migrations: `001` through `016`; `007_phase1_completion.sql` adds the remaining Phase 1 columns, indexes, project policy settings, and webhook idempotency. Migration 016 adds per-repository Git webhook secrets and Bitbucket provider support. Legacy bug reports still use a `(project_key, card_id)` primary key, so the old `/api/card-bugs` endpoint remains one report per card.
- CLI: Node.js ESM package version 0.1.1, authenticates with user sessions, syncs the legacy snapshot, and adds `task`, `doc`, `diagram`, and `whoami` commands with `--json` output.
- Automated Node.js tests are configured in `tests/` and run with `npm test`; lint and TypeScript checks are also available.

## Phase 1 decisions

1. Keep migrations 001–005 and all legacy tables intact. Migration 006 adds new tables and columns; it does not drop or rewrite the project snapshot.
2. Model account access separately as `user` or `superadmin`. Project ownership and membership determine project capabilities. Existing account roles are copied to the new table as `user`, except existing superadmins.
3. Store per-project access level and functional roles alongside legacy membership fields during rollout. Existing developers map to Member + Developer; existing viewers map to Stakeholder.
4. Import each legacy card to a deterministic item ID and preserve its full original JSON in `attributes`. Import existing bug reports, comments, workflow columns, and activity without deleting their source data.
5. Keep the snapshot as the compatibility source while mirroring card metadata and per-item revisions into normalized rows. Do not treat normalized rows as the independent write source until the web and CLI API cutover is deployed.
6. Superadmin access to another project is audited; confidential items remain hidden from superadmin unless the superadmin is also an authorized project member.

## Migration sequence

1. Back up a non-production Neon branch and confirm migrations 001–005 are present.
2. Apply `migrations/006_phase1_foundation.sql` to that branch. It creates v2 account/access tables, invitation and permission catalogs, normalized items, many-bug storage, comments/activity/audit, documents/diagrams/design links, Git metadata, notifications, and hashed CLI-token storage. It imports legacy cards and bug reports while leaving source data unchanged.
3. Apply `migrations/007_phase1_completion.sql` after 006. It adds multi-bug metadata, design review metadata, Git automation settings, GitHub delivery idempotency, project policy toggles, item labels/components, and supporting indexes. It is additive and repeatable.
4. Run the read-only assertions in `migrations/verify_006_phase1.sql`; compare its summary counts, inspect representative rows, re-run migration 006, and confirm imported entity counts do not increase. Run this verification immediately after migration and before users create new normalized bug records.
5. Apply `migrations/016_per_repository_git_webhook_secrets.sql` before configuring Git webhooks. It enables Bitbucket repositories and stores a separate webhook secret per connected repository.
6. Deploy the matching application release. New signup is recorded as User and uses project membership for project access. The CLI can continue to use snapshot endpoints; the v2 task/content commands use normalized APIs.
7. Keep the legacy snapshot as the rollback source. Do not remove old tables or columns in Phase 1.

See [`migrations/006_ROLLBACK.md`](../migrations/006_ROLLBACK.md) and [`migrations/007_ROLLBACK.md`](../migrations/007_ROLLBACK.md) for application rollback and backup restoration steps. Both migrations are forward-only; they do not issue destructive reverse SQL.

## Risks and mitigations

- **Snapshot and item stores can diverge until cutover.** Board writes mirror item metadata, but still use a project-wide snapshot revision. Do not treat `flowboard_items` as the sole write source until item APIs and CLI synchronization are switched together.
- **Legacy data may contain invalid dates or sparse JSON.** Migration uses safe parsing helpers and defaults; review imported rows on a data copy before rollout.
- **Superadmin privileges and member access are sensitive.** New account role is not selectable at signup; project writes are checked against ownership/membership. Audit table rejects updates and deletes.
- **Invitation delivery depends on environment configuration.** The code calls Resend when `RESEND_API_KEY`, `FLOWBOARD_EMAIL_FROM`, and an application URL are configured. This workspace cannot prove those values are configured in the deployed environment or that the sender domain is verified.
- **Database verification is not available in this workspace.** The project owner reports that migrations 006–009 were applied manually in Neon. This workspace has no database connection to independently inspect the live schema or imported row counts.

## Current rollout status

- Account signup always creates a User. Project permission checks use the central `can()` helper, database permission catalogs after migration 006, per-item grants, visibility checks, and audited superadmin access. Item revisions returned to clients are filtered to visible cards.
- Invitations now create hashed, seven-day, single-use links; the Resend integration is present and conditional on environment variables. Acceptance requires an authenticated matching email. Pending invitations can be revoked, and invite actions are audited.
- Stakeholders can comment through a dedicated permission-checked endpoint. Comments, activity, and notifications use normalized tables; board reads merge normalized comments into the compatible snapshot response.
- Item-specific grants cannot expand a Stakeholder beyond shared-item comments and reads; bug report routes use the central permission checker rather than a separate legacy role gate. Unit coverage includes the stakeholder boundary and cross-item revision merge behavior.
- Web board card writes include changed card IDs and base item revisions. Stale edits to distinct cards are merged; edits to the same card return a conflict. This is a compatibility bridge; the snapshot remains the storage source and concurrent changes to columns still conflict.
- The CLI can scaffold a role-specific `.flowboard/` context folder and request a permission-filtered item context pack by stable item key. The web board uses an authenticated SSE revision stream with a 30-second polling safety net instead of five-second polling.
- Multiple normalized bug reports are available through `/api/item-bugs`, with severity, reproduction steps, expected/actual results, environment, app version, image magic-byte validation, separated fix/verify flow, watchers, and notifications. The legacy `/api/card-bugs` route and its data remain intact for compatibility.
- Design links are managed through `/api/design-links` with provider detection, review status, versioning, and soft delete. Git repositories, automation toggles, per-repository webhook secret management, webhook ingestion (`/api/git/webhook` with signature verification and delivery idempotency), and a timeline tab in project content are implemented. Apply migration 016 and configure a matching secret on each connected repository and its Git provider.
- In-app notifications are stored per user and honour per-project/per-kind preferences, with a board inbox bell and mark-as-read actions.
- Schema source: migrations 006–009 are additive. The project owner reports all four were applied manually in Neon; this workspace did not execute them or verify the live database. The read-only script `migrations/verify_006_phase1.sql` remains available for checking Phase 1 import counts and invariants.
- Checks: the Node.js test suite, TypeScript check, and ESLint pass in this workspace. These checks do not validate database-specific SQL behavior or live Neon state.
- Phase 1 implementation status: core role/access, normalized item, comments/activity, invitations, notifications, Git metadata/webhooks, design links, and CLI context paths are present. Outstanding limits include snapshot-backed board writes, snapshot-based CLI pull, basic document/diagram authoring, and no GitHub App installation. Database permission and migration integration checks remain unrun.
- Phase 2 implementation status: sprint/backlog planning, weighted sprint progress, item traceability display, test plans/cases/runs/results, release records, environments, and role-gated operations UI/API are present. The board has list, due-date calendar, and simple timeline views; command palette and CSV export import are available. Saved filters and custom workflow definitions have role-gated APIs and a project tools screen; they are not yet enforced by the legacy snapshot board's transition rules. PWA install metadata and a minimal offline page are present; offline project data is intentionally not cached.
- Phase 3 implementation status: confidential security findings with CVSS/SLA/accepted-risk tracking, incident timeline and resolution, release/environment tracking, design annotation/token APIs, and project tools UI are present. The VS Code extension delegates login and sync to the CLI and opens on-demand item context. Design annotations currently use relative coordinates entered in the tools screen rather than a visual canvas. CSV import maps common Jira/Linear export columns but does not call their APIs or preserve external IDs. FlowBoard release records do not trigger deployment; no pipeline credentials or deployment actions are configured.

The project owner reports migrations 006–009 were run manually in Neon. Do not claim independent live-schema validation from this workspace. Apply migration 016 before configuring per-repository webhook secrets; the implementation and local code checks do not establish production configuration or database integration correctness. VS Code extension packaging/publishing, visual design pin placement, direct Jira/Linear API synchronization, and end-to-end database-backed validation remain outstanding.
