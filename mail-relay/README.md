# HOS recruitment mail relay

Render sends signed HTTPS requests to this separate Vercel project. The relay
uses your SMTP account to send the leadership notification and applicant receipt.
The existing HOS frontend stays in its own Vercel project.

## 1. Prepare SMTP

Use your mail provider's SMTP hostname, account name, and SMTP password. Use port
465 for implicit TLS or 587 for required STARTTLS. Set `MAIL_FROM` to the
mailbox address or an alias the SMTP account is authorized to send from. For
Gmail, use `smtp.gmail.com` and an app password when your account supports it.
Generate a separate relay secret with `openssl rand -hex 32`.

## 2. Deploy the relay to Vercel

Create a separate Vercel project by importing the **HOS** repository.

| Setting | Value |
| --- | --- |
| Production branch | `feature/roll-call-hq`, or the branch containing this relay |
| Root directory | `mail-relay` |
| Framework preset | Other |
| Build and output overrides | Disable both overrides |
| Node.js version | 24.x |

The relay uses a native Vercel Node.js function. Its local `vercel.json` selects
**Other** and skips the application build. If the Vercel log says `next build`,
set the framework and clear the build override on the **relay** project, then
deploy this branch again.

Set the **Production** environment variables in [.env.example](.env.example).
`APPLICATION_EMAIL_TO` is a comma-separated allowlist of leadership addresses.
The first address is the default. Deploy and copy the production domain. Render
must be able to reach this project's production endpoint over HTTPS.

## 3. Connect Render

Add the values in [the Render template](../server/.env.relay.example) to the
existing backend service. The relay URL includes `/api/recruitment`. Paste the
same relay secret into Render. Keep SMTP credentials in the relay project.
If the Admin dashboard or Render sets a recipient override, include that
address in the relay's leadership allowlist.

Redeploy the Render backend, then submit a test application using an inbox you
control. Verify both emails. An application is saved even if delivery fails.
Render logs the application ID and which message failed. The relay logs a
generic SMTP failure without logging application contents or credentials.

The relay accepts signed recruitment requests within five minutes of signing.
SMTP uses a stable Message-ID for each application and message type. Delivery
deduplication depends on the mail provider. Rotate the shared secret on both
hosts together.
