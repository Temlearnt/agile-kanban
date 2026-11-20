# Architecture

FlowBoard uses Neon Managed Better Auth for identity, Neon PostgreSQL for application data, Next.js Route Handlers for the API, and a Node.js CLI.

```mermaid
flowchart LR
  Browser[Browser UI] -->|Neon Auth session| API[Next.js Route Handlers]
  CLI[FlowBoard CLI] --> API
  API --> Auth[Neon Managed Better Auth]
  API --> DB[(Neon PostgreSQL)]
```

- The browser and CLI authenticate with Neon Auth. Route Handlers validate the caller and enforce project ownership and membership.
- Neon stores accounts, sessions, projects, board snapshots, project memberships, feedback, and feedback attachments.
- The schema for application tables is in `migrations/001_flowboard.sql`.
- Board writes use revision checks to reject stale snapshots.
- Project access is assigned by email. The invited member must register or sign in using that address.

Configure `NEXT_PUBLIC_NEON_URL` with the Neon Data API URL where Managed Better Auth is enabled. Configure `DATABASE_URL` with the Neon PostgreSQL connection string; keep it server-only. Existing password hashes cannot be transferred from the old provider, and existing project ownership IDs need mapping to the new Neon user IDs.
