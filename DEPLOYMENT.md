# HOS deployment

## Render backend

Import this repository as a Render Blueprint using [render.yaml](render.yaml).
Select the branch you intend to deploy. The blueprint starts the Express API
and Socket.IO on one Node 24 web service. Render provides the listening port.

Set `MONGODB_URI` to the existing database to retain events, attendance, accounts,
and site settings. Copy the existing `JWT_SECRET`, `ADMIN_USERNAME`, and
`ADMIN_PASSWORD` to preserve admin access. Set `CLIENT_ORIGIN` to the frontend
origin, without a trailing slash. Use a comma-separated list for multiple trusted
origins. Include any Vercel preview origin that needs to sign in, submit forms,
or connect to chat. Copy the existing `CLOUDINARY_*` settings if gallery uploads are in use.
Recruitment email uses a separate [Vercel mail relay](mail-relay/README.md).

## Vercel frontend

Use the Next.js framework preset and the repository root. Set
`NEXT_PUBLIC_API_URL` to the Render service URL ending in `/api` and
`NEXT_PUBLIC_SOCKET_URL` to the same service URL without `/api`. Redeploy after
changing either variable.

Next.js forwards same-origin API requests to Render so the browser can use
its existing HTTP-only admin cookie. Gallery uploads go directly to Render
to support larger files. Socket.IO also connects directly to Render. Vercel
requires neither database credentials nor admin credentials.

Confirm the Render `/health` endpoint and test public events, Roll Call, admin
sign-in and edits, uploads, and chat on the Vercel deployment. A free Render
service can take time to wake up after inactivity.

## Roll Call

Roll Call reads participation-enabled Events and its own standalone events from
the same database. Linked rosters follow the Events signups, and Roll Call
removals are recorded only on the attendance sheet. Linked events use their
scheduled duration. Standalone events run for two hours. Both kinds move to History when they end.
Repeating Events create a new occurrence with a fresh roster. Roll Call stores
completed signup rosters separately so their history and attendance remain
available after the original Events record is removed.

Public Upcoming follows the Events page’s participation-enabled occurrences.
Admins also see upcoming Roll Call–only events.
