# Gmail SMTP for FlowBoard Auth emails

FlowBoard uses Supabase Auth to send project invitations and password recovery emails. Configure SMTP in Supabase so both flows use Gmail. Do not put the Gmail password or app password in browser code, Git, or the Next.js `.env` file; Supabase Auth connects to Gmail directly.

## Gmail settings

1. Enable 2-Step Verification on the Google account.
2. Create an App Password for FlowBoard from the Google Account App Passwords page. Google may hide this option for accounts managed by an organization or protected by Advanced Protection.
3. In the Supabase Dashboard, open the project and go to **Authentication → SMTP Settings**. Enable custom SMTP and enter:

   | Setting | Value |
   | --- | --- |
   | Sender name | `FlowBoard` |
   | Sender email | The Gmail address used for SMTP login |
   | SMTP host | `smtp.gmail.com` |
   | SMTP port | `465` for SSL, or `587` for TLS/STARTTLS |
   | SMTP username | The full Gmail address |
   | SMTP password | The Google App Password |

4. Save the settings and use Supabase's email test / invitation flow to confirm delivery. Check spam if the message does not appear.

Google requires 2-Step Verification for App Passwords and revokes existing App Passwords when the Google Account password changes. Generate a replacement and update Supabase SMTP settings if that happens.

## Customize the project invitation

Supabase Auth sends project invitations using its **Invite user** email template. To give that message FlowBoard branding:

1. Open **Authentication → Email Templates → Invite user** in the Supabase Dashboard.
2. Set the subject to `Undangan bergabung dengan proyek FlowBoard`.
3. Replace the message body with the contents of [`email-templates/project-invitation.html`](./email-templates/project-invitation.html), then save.
4. Send a fresh project invitation to verify the button, project name, and rendering in Gmail.

The template uses `{{ .ConfirmationURL }}` for the invitation link and `{{ .Data.invited_project_name }}` for the project name supplied by the app. The app also keeps the project key and role in the invitation metadata. Changes in the dashboard are separate from the repository, so reapply the template if you set up another Supabase project.

Invitation redirects use `NEXT_PUBLIC_SITE_URL` when set, unless it points to localhost in production. Add the public app origin (for example, `https://agilekanban.vercel.app` or your custom domain) to the Vercel project's Environment Variables, then redeploy. Vercel's production deployment URL is used as a fallback, followed by the FlowBoard production domain; in local development the request origin is used. Add `https://agilekanban.vercel.app/auth/callback` and `https://agilekanban.vercel.app/dashboard` (or the matching paths on your custom domain) to Supabase's allowed redirect URLs. Newly sent invitations use the updated URL; previously sent invitations keep their original link.

If an invitee has an unconfirmed account, submitting the invitation again sends a new signup confirmation link. Supabase applies its own email rate limits, so wait before retrying if it reports a rate limit. Confirmed accounts are added to the project without another invite email; if they cannot sign in, use **Lupa kata sandi?** to request a password reset.

Branding improves readability, not inbox placement. Gmail can still classify a message as spam based on sender reputation and authentication. If invitations land in spam, verify the Gmail SMTP setup above, check Gmail's spam notice, and ask the recipient to mark a legitimate invitation as **Not spam**.

Gmail SMTP host and port details: [Google Gmail SMTP settings](https://support.google.com/mail/answer/7104828). App Password requirements: [Google Account App Passwords](https://support.google.com/accounts/answer/185833). Supabase configuration: [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp).

## What still needs account access

The repository cannot configure the Gmail account or hosted Supabase project by itself. A project owner must enter the Gmail App Password in Supabase Dashboard. Keep it there as a secret; it is not an application environment variable.
