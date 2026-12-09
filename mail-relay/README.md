# HOS recruitment mail relay

Render sends signed HTTPS requests to this separate Vercel project. The relay
sends the leadership notification and applicant receipt through Resend's HTTPS
API. The existing HOS frontend stays in its own Vercel project.

## 1. Set up the sending domain

Verify a domain in [Resend](https://resend.com/domains) by adding its DNS records.
Create a sending API key scoped to that domain. Use an address on the verified
domain as `MAIL_FROM`. Generate a separate relay secret with
`openssl rand -hex 32`.

## 2. Deploy the relay to Vercel

Create a new Vercel project by importing the **HOS** repository.

| Setting | Value |
| --- | --- |
| Production branch | `feature/roll-call-hq`, or the branch containing this relay |
| Root directory | `mail-relay` |
| Framework preset | Other |
| Build and output overrides | Leave unset |
| Node.js version | 24.x |

Set the **Production** environment variables in [.env.example](.env.example).
`APPLICATION_EMAIL_TO` is a comma-separated allowlist of leadership addresses.
The first address is the default. Deploy and copy the production domain. Render
must be able to reach this project's production endpoint over HTTPS. The
endpoint authenticates Render independently with the shared secret.

## 3. Connect Render

Add the values in [the Render template](../server/.env.relay.example) to the
existing backend service. The relay URL includes `/api/recruitment`. Paste the
same relay secret into Render. Keep the Resend key in the mail relay project.
If the Admin dashboard or Render sets a recipient override, include that
address in the relay's leadership allowlist.

Redeploy the Render backend, then submit a test application using an inbox you
control. Confirm that both messages appear in the Resend activity log. An
application is still saved if delivery fails. Render logs the application ID
and which message failed. The relay logs the provider status without logging
application contents or secrets.

The relay accepts only signed, time-limited recruitment requests. Resend
idempotency keys deduplicate the notification and receipt separately per
application. Rotate the shared secret on both hosts together.
