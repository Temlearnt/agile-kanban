# Phase 0 audit

## Scope and status

This phase documents the original application model, routes, authorization rules, migration behavior, and the board snapshot compatibility layer. Phase 1 changes are tracked in [PHASE1_REVIEW.md](PHASE1_REVIEW.md) and migration 006.

## Data model

- `flowboard_projects` stores one JSONB board snapshot per `project_key`, its `owner_id`, optimistic concurrency `revision`, and release counters (`release_major`, `release_minor`, `release_patch`, `release_revision`).
- `flowboard_project_members` maps a project owner and key to invited email/user identity and a `developer` or `viewer` role.
- `flowboard_feedback` stores authenticated feedback, optional user agent, and optional binary attachment.
- `BoardSnapshot` includes `schemaVersion`, columns, cards, history, comments, and preserves extra top-level JSON keys. `normalizeBoardSnapshot` assigns version 1 to legacy/invalid version values and supplies empty arrays when legacy JSON is missing a collection. Existing card data is retained.
- The initial migration contains the base project/member/feedback tables and release fields. `002_project_release_version.sql` uses `ADD COLUMN IF NOT EXISTS` with nonnegative checks and defaults; it is safe to run more than once and does not rewrite board JSON.

## Shared TypeScript types

- `UserRole`: `admin`, `developer`, `viewer`. `admin` represents project ownership in application views; the membership table stores only developer/viewer.
- `KanbanColumn`: id, name, WIP limit, color, description.
- `KanbanCard`: id, column id, title, description, epic, priority, assignee, optional due date, checklist, created and updated timestamps.
- `ChecklistItem`: id, text, completion flag.
- `CardComment`: id, card id, author name/role, text, timestamp.
- `CardHistoryItem`: id, card id/title, action, optional source/destination columns, actor name/role, timestamp.
- `ProjectMember`: database-shaped user id, email, developer/viewer role, created timestamp.

## API and authorization inventory

All application API handlers use the shared `authenticate` helper except the CLI login/refresh endpoint, which authenticates against Neon Auth directly.

| Route | Methods | Access rule |
| --- | --- | --- |
| `/api/projects` | GET | Authenticated; lists projects owned by the user or shared to their user id/email. |
| `/api/projects` | POST | Authenticated; creates an owned project with the default five columns. |
| `/api/projects` | PATCH, DELETE | Authenticated; SQL predicates require matching owner id. |
| `/api/board` | GET | Authenticated owner or project member; member role is returned. |
| `/api/board` | PUT | Authenticated owner or developer member; viewers are denied. Uses `expectedRevision` and returns 409 on a stale write. Newly completed Done/Complete/Selesai cards increment release counters. |
| `/api/project-members` | GET, POST, DELETE | Authenticated project owner only; assignment accepts developer/viewer. |
| `/api/feedback` | POST | Any authenticated user; validates category, text lengths, and attachment type/size. |
| `/api/cli/auth` | POST | Uses Neon Auth email/password or refresh token for CLI sessions; it does not grant project membership by itself. |

The project owner is identified by `owner_id`, not a stored membership row. Project collaboration reads can match either the member's `user_id` or email.

## Compatibility and operational findings

- Project API handlers return a structured 503 with `PROJECT_RELEASE_MIGRATION_REQUIRED` when PostgreSQL reports a missing release column, including the migration path to apply in Neon SQL Editor.
- Board snapshot normalization occurs on project list/read and board read/write so older JSON snapshots gain a schema marker without dropping unknown top-level data.
- Migration 002 is additive and idempotent. Rollback guidance is to retain the columns when rolling back application code because older versions can ignore the additive fields.
- There is no test script or test framework configured in `package.json`; lint, TypeScript, and production build are the available checks in this repository.
- Lint passes with one pre-existing warning in `app/auth/callback/page.tsx`: its effect references `router` without listing it as a dependency.
- Production build compiled and generated routes successfully after network access was granted for Geist fonts, then Next.js 16.4.2 stopped at finalization with a security advisory fatal notice and recommendation to upgrade. Upgrade was intentionally not started in this phase.
