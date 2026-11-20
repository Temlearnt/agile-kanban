# Account roles

FlowBoard has four account roles:

- **Superadmin**: system-wide access to every project, account role management, and system usage counts. This role cannot be chosen during signup.
- **Admin**: can create and manage projects owned by that account, including project members.
- **Developer**: can edit boards shared with them as a developer; cannot create projects or manage project members.
- **Viewer**: can read boards shared with them; cannot write board data.

## Database setup

Run `migrations/003_account_roles.sql` on the production Neon branch after `001_flowboard.sql` (and `002_project_release_version.sql` if not already applied). The migration seeds existing project owners as admins, members from their project membership, and other registered accounts as viewers.

To bootstrap the system administrator, either set the server-only Vercel environment variable `FLOWBOARD_SUPERADMIN_EMAILS` to a comma-separated list of trusted account emails, or update the role in Neon SQL Editor:

```sql
UPDATE flowboard_user_roles
SET role = 'superadmin', updated_at = now()
WHERE lower(email) = lower('your-admin-email@example.com');
```

Never use a `NEXT_PUBLIC_` prefix for the superadmin setting. After changing it in Vercel, redeploy the app. New signups can choose Admin, Developer, or Viewer; a user's selected role is stored once and cannot be escalated through the signup endpoint later. Superadmin promotion is only available through the server allowlist or direct database administration.
