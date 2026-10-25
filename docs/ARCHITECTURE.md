# FlowBoard architecture

FlowBoard consists of a Next.js web application, Route Handler API endpoints, Supabase Auth and PostgreSQL, and a small Node.js CLI.

```mermaid
flowchart LR
  Browser[Browser UI\nNext.js + React] -->|HTTPS + Supabase session| API[Next.js Route Handlers]
  CLI[FlowBoard CLI\nNode.js] -->|HTTPS + Supabase session| API
  API --> Auth[Supabase Auth]
  API --> DB[(Supabase PostgreSQL)]
```

## Responsibilities

- **Web app:** sign-in, project dashboard, Kanban board, and project membership.
- **Route Handlers:** validate the caller's Supabase session and project role before reading or updating project data.
- **Supabase Auth:** account sessions, invitations, and password recovery emails.
- **PostgreSQL:** project records, backlog snapshots, memberships, and revision numbers.
- **CLI:** stores a local backlog snapshot and exchanges it with the API using expected revisions. Concurrent updates with an older revision are rejected so they cannot silently overwrite a newer push.

## Main flows

1. A user signs in through Supabase Auth.
2. The browser or CLI sends its access token to the Next.js API.
3. The API validates the token and checks project access.
4. The API reads or updates Supabase. Writes compare the expected revision before accepting changes.
5. Supabase Auth delivers invite and password recovery emails through the SMTP provider configured in the Supabase project.

## Related documentation

- [Project README](../README.md)
- [CLI guide](../cli/README.md)
- [Gmail SMTP setup](GMAIL-SMTP.md)
