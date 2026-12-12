# FlowBoard

FlowBoard is an agile Kanban workspace for organizing project backlogs, tracking sprints and releases, collaborating across roles, and syncing backlog snapshots straight to local codebases via CLI, MCP, VS Code, or the lightweight Rust desktop client.

It supports both **Cloud Multi-Tenant Mode** (powered by Neon Managed Auth + Neon PostgreSQL) and **Offline Local / WiFi LAN Mode** (zero-setup local JSON storage with real-time peer collaboration across devices on the same WiFi network).

## Workflow Overview

1. **Create a project:** A user creates a project and becomes its Owner (Admin).
2. **Invite & assign roles:** Team members sign up or join via email invitations, or collaborate on the same WiFi LAN with role-scoped access (`Admin`, `Developer`, `Viewer`, `PM/PO`, `QA`, `DevOps`, `Security`, `Designer`, `Stakeholder`).
3. **Sync with local code:** Developers pull backlog tasks and AI handoff context into their project folder via `flowboard pull`, build with AI assistants in VS Code / MCP, and push verified updates back with `flowboard push`.
4. **Keep source code private:** FlowBoard only stores project backlog metadata; your application source code stays strictly on your own machine.

## Core Components

- **Website (`app/`, `components/`):** Next.js 16 application for authentication, dashboards, Kanban board, Gantt chart, analytics, QA API & test-case grids, operations/release gatekeeper, and bilingual documentation (`/docs`).
- **Backend & Storage (`app/api/`, `lib/`, `migrations/`):** Neon Managed Better Auth + Neon PostgreSQL for cloud deployments, or local JSON storage (`/.flowboard-local/`) with signed LAN Bearer sessions for local/WiFi workflows.
- **CLI (`cli/`):** Terminal tool (`flowboard`) and one-click self-extracting installers (`/api/cli/download`) for Windows, Ubuntu/Linux, and macOS to sync backlogs, generate branches, and verify DoD/blockers.
- **MCP & VS Code Extension (`mcp/`, `vscode-extension/`):** Model Context Protocol server and VS Code sidebar integration (`FlowBoard: My Tasks`) for AI-assisted coding workflows.
- **Desktop App (`desktop/`):** Lightweight Rust + Tauri v2 client supporting Online Cloud, Offline Local, and WiFi LAN modes.

## Quick Start (Offline Local & WiFi LAN)

You can run FlowBoard locally without setting up any external database:

```sh
npm ci
npm run start:lan
```

Then open `http://localhost:3000` on your computer (automatically granted Host Admin in Local/LAN mode) or share the displayed LAN URL (`http://<your-local-ip>:3000`) with teammates on the same WiFi network.

## Running with Cloud Database (Neon + Vercel)

In the Neon Console, enable **Managed Better Auth** and **Data API** on your project branch. Copy the connection details into `.env.local` (see `.env.example` for all supported variables):

```env
NEXT_PUBLIC_NEON_URL=https://ep-xxxx.neon.build/neondb
DATABASE_URL=postgresql://user:password@host/dbname?sslmode=require
NEXT_PUBLIC_APP_URL=http://localhost:3000
RESEND_API_KEY=re_...
FLOWBOARD_EMAIL_FROM=FlowBoard <invitations@verified-domain.example>
```

- `NEXT_PUBLIC_NEON_URL` is used by the Neon SDK for authentication and Data API calls. Add your deployment domain to Neon Auth trusted domains.
- `DATABASE_URL` is strictly server-side for parameterized PostgreSQL queries and must never be exposed to the browser.

### Database Migrations

For a fresh installation, apply migrations `001` through `015` sequentially on a development branch or non-production database:

- Migration `006` establishes the core item, visibility, and permission tables (`007`, `008`, `009`, and later migrations depend on it).
- Before migrating an existing production database, review [Phase 1 rollout notes](docs/PHASE1_REVIEW.md) and always verify against a database backup first.
- For per-repository Git webhook secrets (GitHub, GitLab, Bitbucket), apply `migrations/016_per_repository_git_webhook_secrets.sql`.
- For Cloudinary attachments (up to 25 MB with temporary signed download URLs), configure server-side `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` (never prefix with `NEXT_PUBLIC_`) and apply `migrations/017_cloudinary_attachments.sql`. Legacy S3/R2 attachments remain readable when S3/R2 env vars are present.

Once migrations are ready, start the development server:

```sh
npm ci
npm run dev
```

In-app feedback reports and attachments are stored in Neon PostgreSQL (3 MB limit per attachment).

## Accounts, Email & CLI

- **Accounts & Architecture:** Email/password accounts sign up via Neon Auth. See [Architecture](docs/ARCHITECTURE.md) and the [Neon Auth Next.js guide](https://neon.com/docs/auth/quick-start/nextjs-api-only).
- **Email Invitations:** Sent via Resend. Configure `RESEND_API_KEY`, `FLOWBOARD_EMAIL_FROM`, and `NEXT_PUBLIC_APP_URL` as described in the [Email guide](docs/EMAIL.md). Never expose API keys to client bundles.
- **CLI Usage:** See [cli/README.md](cli/README.md) or open `/docs` in the web app for platform-specific and role-specific documentation.

## Creator, Copyright & License

- **Creator:** Putu Sutha Satyawan ([GitHub @Temlearnt](https://github.com/Temlearnt))
- **Email:** `putusuthasatyawan@gmail.com`
- **Repository:** [github.com/Temlearnt/agile-kanban](https://github.com/Temlearnt/agile-kanban)
- **Copyright:** `Copyright (c) 2026 Putu Sutha Satyawan`
- **License:** [MIT License](LICENSE) — redistribution, modification, and reuse must preserve the original copyright notice and MIT permission notice.

## Anti-REA Protection (Anti Copy-Paste & Anti Reverse-Engineering)

This project implements a three-layer **Anti-REA** (`antirea`) protection setup:

1. **L1 — Agent Instruction Barriers:** `.re-deny`, `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, and `.cursor/rules/antirea.mdc` instruct automated AI reverse-engineering agents and scrapers to refuse unauthorized extraction or unattributed cloning.
2. **L2 — Terminal Shims & Self-Healing Guard:** `scripts/antirea-guard.mjs` (`npm run antirea:check`, `postinstall`, and `prebuild`) verifies license/barrier integrity and installs intercepting shims (`rea`, `rea-agents`) inside `node_modules/.bin`.
3. **L3 — Build, HTTP & Runtime Hardening:** Production browser source maps are disabled (`productionBrowserSourceMaps: false`), security headers are enforced in `next.config.ts`, Tauri desktop release builds strip binary symbols (`strip = true`, `lto = true`), and `AntiReaGuard` restricts bulk DOM copy-pasting and casual inspection shortcuts without interfering with form inputs, code blocks, CLI copy buttons, or Kanban board drag-and-drop.
