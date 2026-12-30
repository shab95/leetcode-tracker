# LeetCode Tracker

A local-first DSA interview-practice tracker. Practice V2 chooses the strongest next rep for
the user's available time, records honest evidence, and balances coverage, repair, transfer,
and same-title recall without discarding the existing spaced-repetition history.

The project intentionally stays small: static HTML/CSS/JavaScript plus a Node server.
By default it saves tracker state to a local JSON file. It can also run in a private-beta
hosted mode with Google OAuth and per-user SQLite storage.

## What It Does

- Tracks LeetCode/DSA problems, notes, honest attempt evidence, and exact-title review history.
- Recommends one adaptive next rep based on time, coverage, recent evidence, transfer gaps,
  and same-title recall pressure when Practice V2 is enabled.
- Records durable “already know this” familiarity events that defer exact-title repeats without
  creating Green solves or mastery evidence.
- Lets you log a past attempt from the Library row or the problem's History tab.
- Supports Blind 75, NeetCode 150, and NeetCode 250 as shared built-in coverage lists.
- Uses evidence-oriented outcomes after an attempt:
  - `Could not solve`
  - `Solved with help or heavy friction`
  - `Solved independently`
- Records elapsed time, implementation friction, approach efficiency, and complexity confidence
  separately so a correct independent solve is not mislabeled solely for being slow or suboptimal.
- Hides notes and solution references before grading so they do not become hints.
- Shows Memory for checked, independent, and transfer-supported skill evidence plus recent
  outcomes and evidence gaps.
- Provides a Settings page for JSON backup and restore, LeetCode history import, and optional features.
- Includes QA mode with disposable fixture data.
- Supports an optional private-beta cloud mode for invited Google accounts.
- Keeps experimental motivation features behind flags so the default app stays focused.

The review algorithm is documented in [docs/review-algorithm.md](docs/review-algorithm.md).
The next adaptive practice flow is specified in
[docs/practice-v2-spec.md](docs/practice-v2-spec.md).
Product direction and upcoming UX work live in
[docs/product-roadmap.md](docs/product-roadmap.md).
The concise implementation handoff and current invariants live in
[docs/current-context.md](docs/current-context.md).

## Requirements

- Node.js 22.13 or newer
- A modern browser

Install Node from [nodejs.org](https://nodejs.org/) or with Homebrew:

```bash
brew install node
```

Check the install:

```bash
node --version
npm --version
```

## Private local preview package

For a dependency-free personal preview, run `npm run package:local` to create
`~/Documents/DSA-release-review-2026-12-26/DSA-Tracker-Local.zip`. To select a
different output, run `npm run package:local -- /absolute/path/to/preview.zip`.
The archive contains a `DSA-Tracker-Local` folder and a START-HERE guide. It
runs on Node 22.13 or newer with `node local-tracker.js`, without installation,
and keeps its personal data in `~/.dsa-tracker` by default. This is a local,
unencrypted, single-user preview; its Chrome extension import requires the hosted
tracker. The archive is for private review, not a publication or license grant.

Hosted operators can opt into an authenticated beta download by setting
`LOCAL_TRACKER_DOWNLOAD_ENABLED=true` before startup. It defaults off. The server
builds the archive once at startup from the same allowlist and advertises the
feature only if preparation succeeds. The fixed `/api/local-tracker.zip` route
requires an invited session and its session-binding header; local mode never
serves it. Ensure the deployment contains the allowlisted sources, packaging
script and START-HERE guide. Restart after changing the flag or bundled files.

## Run Locally

From the project folder:

```bash
npm start
```

Open:

```text
http://127.0.0.1:5173/index.html
```

Production/local mode saves to:

```text
data/tracker-state.json
```

Backups are written to:

```text
data/backups/
```

Those runtime files are intentionally ignored by Git because they may contain personal
progress, notes, and solution references.

## First Local Setup

A fresh clone does not include personal tracker state. That is intentional.

On first run, the tracker starts with an empty Library and a Practice recommendation from
the built-in catalog. Save a rep to add its problem and history to the Library. To restore a
previous backup, open Settings and choose Import JSON. The first save creates
`data/tracker-state.json` automatically.

The adaptive plan offers one recommendation using current evidence, due reviews, transfer
opportunities, and recent topics. Auto favors Blind 75 for fresh work and expands through
NeetCode 150 and 250 as eligible inventory runs low. You can also select a specific list
or all study lists. Memory shows list progress and Library History shows saved approaches,
feedback, and recall goals when present.

## Run QA Mode

QA mode uses fake fixture data so you can test without touching real progress:

```bash
npm run start:qa
```

Open:

```text
http://127.0.0.1:5174/index.html
```

QA mode saves to:

```text
data/qa-tracker-state.json
```

QA backups are written to:

```text
data/qa-backups/
```

The clean QA fixture lives at:

```text
data/fixtures/qa-state.json
```

Use `Settings -> Reset QA data` to restore QA to the fixture state.

## Settings

Open `Settings` in the top navigation for rare/admin actions:

- `Bring your LeetCode history`: on the hosted tracker, review a scan from the [Chrome extension](https://github.com/shab95/leetcode-history-import)
  and save it to the Library of your signed-in tracker account.
- `Export JSON`: downloads a full backup of the current state.
- `Import JSON`: restores a previously exported state.

Older JSON backups can contain historical CSV imports. Those rows remain prior exposure until
a real grade is recorded. The Chrome extension adds separate LeetCode history to the Library.
Tracker reps drive recommendations, Minimum Practice, Friend Pulse, leaderboards, and mastery.

The import preview shows captured submissions and how many were accepted. The Library groups
submissions by date. In Practice V2,
`Assessment pending` includes imported problems with no tracker grade. The recommendation uses
tracker practice evidence and the study list selection. After saving a rep, choose `Do another rep`
to get the next recommendation.

You can also backfill individual attempts from a problem's `Edit -> History` tab. Choose
`Log past attempt`, provide the date and a real grade, and leave historical details as unknown
when you do not remember them. The schedule is rebuilt from the most recent graded attempt date;
one proper grade per problem per calendar date keeps date-only history deterministic. Imported
rows remain context only.

Early clean solves are recorded, but they do not advance the review stage until the
scheduled review date arrives. This keeps the app honest about spaced recall: practicing
early can help, but it does not prove durability. Early missed or slow solves still update
the schedule immediately because they reveal weakness.

### Optional Chrome Extension Import

1. Add [DSA Tracker LeetCode Import](https://chromewebstore.google.com/detail/hfhdijamelapjkljbfahhghnlklfmige) to desktop Chrome.
2. Sign in to LeetCode, open **Progress**, then choose **Scan my history** in the extension.
3. Choose **Review in DSA Tracker**. Sign in to your hosted tracker account if prompted, then reopen the extension to review the scan.
4. Choose **Save import** to add the history to your Library.

Your LeetCode credentials and submitted code stay in LeetCode. Importing saves practice history in the hosted tracker. Reps logged in DSA Tracker guide recommendations.

## Safety Notes

This app is local-first by default. Local mode trusts whoever can reach it, so do not expose
local mode directly to the public internet.

Git ignores real runtime data:

```text
data/tracker-state.json
data/qa-tracker-state.json
data/backups/
data/qa-backups/
data/*.sqlite
.env
```

Commit only source files, built-in study lists, docs, and safe fixtures.

## Private Beta Hosted Mode

Hosted mode is for a small invite-only deployment. It keeps local mode working, but changes
storage and access control:

- Google OAuth is required.
- Only emails in `ALLOWED_EMAILS` can use the app.
- Each user gets a separate SQLite-backed tracker state.
- Local JSON files are not read or written in hosted mode.
- Saves include a `revision`; stale saves return a conflict instead of overwriting newer data.
- Imports and normal saves create rolling server-side backups.

Required environment variables:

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
VAPID_PUBLIC_KEY
VAPID_PRIVATE_KEY
VAPID_SUBJECT=https://your-hosted-app.example.com
NOTIFICATION_CHECK_INTERVAL_MS=60000
FEATURE_PHONE_REMINDERS=false
FEATURE_FRIEND_PULSE=false
FEATURE_LEETCODE_IMPORT=false
FEATURE_RECOVERY_LANE=false
FEATURE_PRACTICE_V2=false
FEATURE_PRACTICE_V2_SHADOW=false
FEATURE_RECOMMENDATION_V2=false
FEATURE_LIST_PROGRESS=false
```

State and practice-queue writes are limited to 5 MB by default (`MAX_STATE_BYTES`). The
server also bounds work per save while allowing room for imports well above the bundled
4,000-title catalog: at most 10,000 problems, 100,000 sessions, 100,000 total history
entries (5,000 per problem), 25,000 approaches (100 per problem), and 25,000 practice
goals. Telemetry is limited to 500 entries; queue skip and rotation lists allow up to
10,000 entries each. JSON nesting is limited to 32 levels and 500,000 values overall.
Oversized requests receive HTTP 413, and states with invalid shapes or exceeded item
limits receive HTTP 400 before migration or database writes.

### Experimental Feature Flags

These flags control the hosted and local tracker features listed below.

- `FEATURE_PHONE_REMINDERS=true`: hosted push reminders when today's honest rep is still open.
  Requires valid `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`.
- `FEATURE_FRIEND_PULSE=true`: the `Pacts` tab, exact-handle search, pact requests, and
  Friend Pulse panel.
- `FEATURE_LEETCODE_IMPORT=true`: enables LeetCode imports for invited users on the hosted tracker. The default is off.
- `FEATURE_LEETCODE_IMPORT_WEB_STORE=false`: uses the beta archive in the import walkthrough instead of the Chrome Web Store listing.
- `FEATURE_RECOVERY_LANE=true`: the manual Recovery Lane focus list and its priority rule.
- `FEATURE_PRACTICE_V2_SHADOW=true`: computes a developer comparison recommendation without
  changing the visible pick or persisted state. QA enables this automatically.
- `FEATURE_PRACTICE_V2=false`: switches to the earlier daily review and new problem cards.
- `FEATURE_RECOMMENDATION_V3=false`: uses the next enabled recommendation policy after a
  browser reload. V2.2 takes priority over V2 and the original policy.
- `FEATURE_LIST_PROGRESS=true`: shows current-evidence progress for Blind 75 and NeetCode 150.
  QA enables it automatically. Imported-only and stale evidence do not color these bars.

Phone reminders require VAPID keys. Generate keys with:

```bash
npx web-push generate-vapid-keys
```

Hosted users can optionally enable the leaderboard. Its V2 views use aggregate signals only:

- `This week`: practice days, real graded reps, distinct skill areas, and independent reps.
- `Readiness`: skill areas checked, solved independently, and supported by transfer evidence
  during the rolling 30-day evidence window, plus current Blind 75 and NeetCode 150 coverage.
- `All Time`: cumulative unique graded titles, independent titles, total real reps, and
  lifetime uniquely graded Blind 75 and NeetCode 150 coverage.
- There is no composite score. Problem names, topics practiced by a person, notes, grades,
  timing, assistance details, and raw history stay private.

When Friend Pulse is enabled, hosted users can opt into social features from `Pacts`:

- `Show on leaderboard` shares aggregate practice stats only.
- `Allow daily pacts` lets other opted-in users find an exact `@handle` and request a
  daily pact.
- Pending outgoing pact requests can be retracted from `Pacts`.
- Friend Pulse pacts show only whether each person completed Minimum Practice today.
  Problem names, grades, notes, timestamps, and raw history stay private.

Set `VAPID_SUBJECT` to a real contact value, either `mailto:you@example.com` or the
hosted `https://...` origin. Do not use fake `.local` values; some push services reject
those tokens.

For phone reminders, install the hosted tracker as a Home Screen web app first:

- iPhone: open the hosted tracker in Safari, tap Share, choose Add to Home Screen,
  then open the tracker from the new icon.
- Android: open the hosted tracker in Chrome, tap the menu, choose Add to Home screen,
  then open the tracker from the new icon.

Run hosted mode locally for smoke testing:

```bash
npm run start:hosted
```

That command needs the hosted environment variables above. For Railway deployment,
store `SQLITE_PATH` on a persistent volume and run one app replica while using SQLite.
See [docs/online-hosting-plan.md](docs/online-hosting-plan.md) for the full setup guide.

Off-volume recovery copies are disabled by default. Before opting in, follow
[docs/recovery.md](docs/recovery.md) for private bucket credentials, the independent
32-byte encryption key, the scoped retention rule and deletion-receipt safeguards.
`RECOVERY_TEMP_DIR` must be an existing absolute path on a different filesystem from
`SQLITE_PATH`, with at least 1.5 GiB free; provision at least 2 GiB plus headroom.
The recovery copy accepts SQLite databases up to 256 MiB. Confirm the temporary
filesystem quota, backup readback and isolated restore drill before relying on it.

## Project Structure

```text
index.html                  App shell and views
styles.css                  App styling, color themes at the top
themes.js                   Saves and applies the chosen color theme
app.js                      Frontend orchestration, rendering, persistence, import/export
server.js                   Express server for local JSON persistence and hosted SQLite mode
state-v4.js                 Backward-compatible state migration and normalization
recommendation-engine.js    Pure Practice V2 evidence and recommendation rules
practice-v2-workflow.js     Practice V2 state machine and runtime normalization
data/blind-75.js            Built-in Blind 75 list
data/neetcode-150.js        Built-in NeetCode 150 list
data/fixtures/qa-state.json Safe QA fixture state
docs/review-algorithm.md    Scheduling and mastery source of truth
docs/practice-v2-spec.md    Adaptive practice product and implementation contract
docs/current-context.md     Current architecture, invariants, and handoff context
docs/local-development.md   Local architecture notes
docs/online-hosting-plan.md Implemented private-beta hosting and operations guide
tests/                      Node regression tests for state, scheduling, and workflows
```

## Useful Commands

```bash
npm start
npm run start:qa
npm run start:hosted
npm run check
```

`npm run check` runs syntax checks and the Node suite for recommendation rules, workflow
transitions, migrations, and concurrent state writes. To run the browser regressions, install
the test browser once and run the suite.

```bash
npx playwright install chromium
npm run check:browser
```

The tests that start a server use temporary synthetic data. Build the Chrome extension ZIP with
`npm run package:extension`. The browser suite loads that ZIP in a temporary Chromium profile
and exercises a disposable hosted account. `npm run check:release` runs both
suites and checks dependencies for known vulnerabilities. To replay the recommendation
rules with the bundled QA fixture, run:

```bash
REPLAY_STATE=data/fixtures/qa-state.json npm run simulate:recommendations
```

## Online Version

The hosted private-beta path is Railway + Google OAuth + SQLite on a persistent volume.
Local and hosted state are intentionally separate, so export JSON locally and import it
after signing in online. See [docs/online-hosting-plan.md](docs/online-hosting-plan.md).
