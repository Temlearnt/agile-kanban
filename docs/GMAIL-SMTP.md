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

Gmail SMTP host and port details: [Google Gmail SMTP settings](https://support.google.com/mail/answer/7104828). App Password requirements: [Google Account App Passwords](https://support.google.com/accounts/answer/185833). Supabase configuration: [Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp).

## What still needs account access

The repository cannot configure the Gmail account or hosted Supabase project by itself. A project owner must enter the Gmail App Password in Supabase Dashboard. Keep it there as a secret; it is not an application environment variable.
