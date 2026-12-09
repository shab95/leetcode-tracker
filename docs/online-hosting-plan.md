# Private Beta Hosting And Operations Guide

**Status:** Implemented. This document describes the current hosted private-beta architecture
and its operating constraints, not a future proposal.

This app can run in two intentionally separate modes:

- **Local mode**: no login, JSON file storage, meant for your laptop.
- **Hosted private beta**: Google login, email allowlist, SQLite storage, meant for a
  small invited group.

Do not expose local mode to the internet. Hosted mode exists so the server can enforce
authentication, authorization, safer static serving, per-user storage, and conflict checks.

## Hosted Architecture

Hosted mode uses the same frontend and tracker state shape, but changes the trust boundary:

```text
Browser -> Express server -> Google OAuth session -> allowlist check -> per-user SQLite records
```

The browser exchanges a v5 JSON document for saves and exports:

```text
version
algorithmVersion
savedAt
revision
importMeta
trainingProfile
practicePlan
problems
sessions
practiceGoals
practiceV2Queue
practiceTelemetry
```

Hosted SQLite stores the problems, attempts, approaches, and goals in per-user tables. The
tracker's revision, preferences, and shared recommendation queue live in its state row. The
server reassembles the JSON document when a client reads state. The rules engine identifies
itself separately as `readiness-v3.0`. `sessions` holds saved graded activity events.

Local mode stores the document as JSON. Move progress between local and hosted mode with a
JSON export and import.

## Required Environment

Hosted mode requires Node.js 22.13 or newer and the following environment variables:

```text
NODE_ENV=production
AUTH_REQUIRED=true
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
GOOGLE_CALLBACK_URL
SESSION_SECRET
ALLOWED_EMAILS
SQLITE_PATH
```

Optional:

```text
MAX_STATE_BYTES=5000000
BACKUP_RETENTION=20
FEATURE_PRACTICE_V2=true
FEATURE_PRACTICE_V2_SHADOW=true
FEATURE_RECOMMENDATION_V3=true
FEATURE_RECOMMENDATION_V22=true
FEATURE_RECOMMENDATION_V2=true
FEATURE_LIST_PROGRESS=true
SQLITE_STARTUP_SNAPSHOT=pre-release-snapshot-name
VAPID_PUBLIC_KEY
VAPID_PRIVATE_KEY
VAPID_SUBJECT=https://your-hosted-app.example.com
NOTIFICATION_CHECK_INTERVAL_MS=60000
```

Practice V2, recommendation V3, and list progress have feature flags. QA enables the Practice V2
shadow comparison. Reminders, pacts, and the LeetCode import extension are optional features.

`ALLOWED_EMAILS` is comma-separated:

```text
you@example.com,friend@example.com
```

`SQLITE_PATH` must point to durable storage. On Railway, put it under the mounted volume.
Set `SESSION_SECRET` to a random value of at least 32 bytes. Terminate HTTPS at the trusted
proxy one hop in front of the app and configure the callback URL on the same origin that users open.

Phone reminders are optional. Generate Web Push VAPID keys locally:

```bash
npx web-push generate-vapid-keys
```

Store the public key in `VAPID_PUBLIC_KEY`, the private key in `VAPID_PRIVATE_KEY`, and
set `VAPID_SUBJECT` to a real contact value: either `mailto:you@example.com` or the
hosted `https://...` origin. Do not use fake `.local` values, and do not commit the
private key.

## Google OAuth Setup

1. Open Google Cloud Console.
2. Create or select a project.
3. Configure the OAuth consent screen.
4. Create an OAuth Client ID for a web application.
5. Add the hosted callback URL:

```text
https://YOUR-APP.up.railway.app/auth/google/callback
```

6. Copy the client ID and secret into environment variables. Use a separate HTTPS staging
   callback to check Google sign-in. Local QA binds to loopback and uses its synthetic fixture.

## Railway Deployment

1. Push the repo to GitHub.
2. Create a Railway project from the GitHub repo.
3. Attach one persistent volume.
4. Set the environment variables:

```text
NODE_ENV=production
AUTH_REQUIRED=true
PORT=5173
HOST=0.0.0.0
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_CALLBACK_URL=https://YOUR-APP.up.railway.app/auth/google/callback
SESSION_SECRET=<random value of at least 32 bytes>
ALLOWED_EMAILS=you@example.com
SQLITE_PATH=/path/to/railway/volume/tracker.sqlite
FEATURE_PRACTICE_V2=true
FEATURE_PRACTICE_V2_SHADOW=true
FEATURE_LIST_PROGRESS=true
VAPID_PUBLIC_KEY=...
VAPID_PRIVATE_KEY=...
VAPID_SUBJECT=https://your-hosted-app.example.com
```

For a major state-schema rollout, set a fresh one-time snapshot name before deploying:

```text
SQLITE_STARTUP_SNAPSHOT=pre-release-snapshot-name
```

On startup, the server creates `<snapshot-name>.sqlite` beside the active database with
SQLite's transactional `VACUUM INTO`, before schema changes. It verifies the snapshot with
`PRAGMA integrity_check` and stops startup if verification fails. Reusing a name verifies the
existing file from that earlier point in time. Record the snapshot's creation time and the
matching server release, then clear the variable once the snapshot is verified. Per-user
rolling backups continue independently.

5. Use one app replica while SQLite is the database.
6. Run `npm run check:release` and confirm the repository checks pass. The hosted tests use a
   temporary SQLite database and synthetic sessions.
7. Check the actual HTTPS staging origin with an invited Google account. Verify a first save,
   reload, sign-out, and access after removing a staging invitation. For services using phone
   reminders, send a test notification to a staging device and verify its Practice link.
8. Verify the snapshot and health check during release. Check that a fresh invited account
   can finish a Practice rep and find it in the Library. Use Settings to import an existing
   JSON backup when checking a returning account.

Before a user-facing production push, prepend an entry to `release-notes.js` with a unique
`id` and short notes covering that release. The tracker shows the latest notes on a returning
user's next visit to Practice when no rep or import flow is active. Settings → Changelog lists
every entry, newest first. Keep existing entries and reuse the ID on redeploys of the same
release. Set `FEATURE_LEETCODE_IMPORT=true`
explicitly when rolling out hosted import, and verify the published Chrome Web Store version
and an actual hosted scan and save.

## Phone Reminders

Hosted mode can send an optional daily practice reminder. The reminder is motivational
only: it checks whether the user has already logged an honest rep for their local date and
sends a notification only when today's rep is still open.

To use reminders on iPhone:

1. Open the hosted site in Safari.
2. Add it to the Home Screen.
3. Launch the tracker from the Home Screen icon.
4. Enable reminders from Settings.

The app uses an in-process reminder loop, SQLite, and Web Push subscriptions, so keep the
Railway service at one replica for this version.
Each account can register eight devices and send one test per minute. The scheduler attempts
one reminder per device per local day. A temporary provider error leaves the subscription
in place for the next day. Reminder settings, tests, and disable actions apply to the browser
where the user opens Settings. After a push key rotation, the browser asks before replacing
the old local registration.

## First User Flow

Hosted state starts empty. That is deliberate because local and hosted data are separate.

To move your current progress online:

1. Run local mode.
2. Go to Settings.
3. Export JSON.
4. Open the hosted app and sign in.
5. Go to Settings.
6. Import JSON.

The hosted import replaces your cloud state and creates a server-side backup first.

## Backups And Recovery

Hosted mode keeps rolling backups in SQLite before replacing state. The default retention is
20 backups per user.

The easiest personal recovery path is still:

1. Export JSON regularly.
2. If cloud state looks wrong, import a known-good JSON export.

The server-side backups are there for operator recovery and accidental import protection.

### Fallback within v5

Keep the v5 server and its SQLite volume together. For a Practice workflow problem, set
`FEATURE_PRACTICE_V2=false` and reload the browser to use the earlier daily review and new
problem cards. The v5 storage still holds saved attempts, approaches, recall goals, and the
shared queue. Practice V2 drafts are available in their original tabs when that workflow is
enabled again, subject to the usual revision check.

To change the policy that generates adaptive recommendations, set
`FEATURE_RECOMMENDATION_V3=false` and reload the browser. V2.2 is next in the selection order,
followed by V2 and the original policy as each preceding flag is disabled. The active policy
rechecks today's queued problem and keeps it if it is still eligible. A pick from a previous day
requires a refresh before starting. An already-started attempt keeps the policy it began with.

### Restore the pre-v5 service

The v5 upgrade moves hosted progress into normalized tables and clears the legacy
`tracker_state.state_json` blob. The v4 server reads that blob and fails to load migrated
accounts even when its health endpoint returns `200`. A whole-database restore is required
when returning to the v4 artifact.

1. Pause traffic and stop the app so all writes have stopped. Keep a separate, verified SQLite
   backup of the current v5 database using SQLite's backup API or `VACUUM INTO`. Keep the exact
   v5 release and its configuration available with that backup.
2. Identify the named snapshot taken before the upgrade. Run `PRAGMA integrity_check` on the
   snapshot and confirm it returns `ok`. Check that the `tracker_state` rows have the legacy
   versions and populated JSON expected by that artifact. Copy the snapshot to a fresh database
   path on the durable volume, separate from the active database and its WAL files.
3. Point `SQLITE_PATH` at the restored copy and start the matching v4 release. Verify an invited
   staging or operator account can sign in, read its state, save, and reload before reopening
   traffic.

The restored service contains the data as of the snapshot's creation time. Later attempts,
settings, and other writes remain in the archived v5 database and are absent from the restored
v4 service. The app has no automatic merge between these databases. Keep the v5 archive for a
forward recovery or for reconciling those writes before making v4 the source of truth again.

## Stale Save Protection

Every hosted state has a `revision`.

1. `GET /api/state` returns the current revision.
2. The frontend includes that revision on `POST /api/state`.
3. If another tab or device saved first, the server returns `409`.
4. The app shows a conflict warning and does not silently overwrite cloud state.

The frontend also serializes state-changing requests so rapid actions cannot reuse the same
revision. It reports success only after acknowledgement. Idle tabs may refresh newer state when
they regain focus, but never while a save is queued or an active Practice V2 attempt is open.
Active stale attempts stay visible for recovery and are blocked from saving until recalculated.
Hosted requests also carry the session binding from `/api/me`. If the account changes in
another tab, the current tab pauses and keeps the original account's practice draft for recovery.

## Static File Safety

Local and hosted servers use a fixed app asset allowlist. The hosted app requires a verified,
currently invited Google account for data access. Browser writes come from the configured HTTPS
origin and use the current account binding. The sign-in session cookie is Secure, HttpOnly,
and SameSite=Lax.

## API Summary

```text
GET  /api/health
GET  /api/env
GET  /api/me
GET  /auth/google
GET  /auth/google/callback
POST /auth/logout
GET  /api/state
POST /api/state
PUT  /api/practice-queue
```

`/api/reset-qa` is local/QA only and is unavailable in hosted production.

Additional leaderboard, social, and Web Push endpoints are exposed only when their hosted
mode and feature requirements are satisfied. They do not bypass the authenticated allowlist or
gain access to another user's private tracker document.

## What This Does Not Solve Yet

- Multi-replica SQLite writes. Keep Railway replicas at one.
- Public self-service signup. Access is allowlist-only.
- Automatic local-to-cloud sync. Use JSON export/import intentionally.
- Server-side synchronization of an in-progress Practice V2 draft. Drafts are deliberately
  scoped to one browser tab; only completed evidence is shared across tabs and devices.
