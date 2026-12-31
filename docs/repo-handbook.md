# DSA Tracker repository handbook

> **December 26, 2026:** For the current verified deployment snapshot and candidate gates, see [release candidate runbook](release-candidate-2026-12-26.md). Older dated status statements below are historical.

The [MVP recommendation contract](mvp-recommendation-contract.md) says what imported history may change. Verify the running release and flags in `/api/env` before troubleshooting. The website and Chrome extension ship separately.

## Start here

- [Production Library](https://leetcode-tracker-production-4cb5.up.railway.app/library) and [live changelog](https://leetcode-tracker-production-4cb5.up.railway.app/changelog)
- [GitHub repository](https://github.com/shab95/leetcode-tracker)
- [Local development](local-development.md), [hosting and recovery](online-hosting-plan.md), and [Chrome extension guide](../extension/leetcode-history/README.md)

Use this handbook and the linked code for the current v5 storage and extension behavior. The older design and development notes also document earlier versions, including the v4 state envelope and earlier import experiments.

## How the pieces connect

```mermaid
flowchart LR
    Browser["Tracker website in Chrome"] --> App["Express on Railway"]
    Browser <-->|"Google sign-in"| Google["Google OAuth"]
    Google -->|"Tracker callback"| App
    App -->|"Session and per-user state"| DB["SQLite on the Railway volume"]
    Progress["Signed-in LeetCode Progress tab"] -->|"Visible submission dates and results"| Extension["Chrome extension"]
    Extension -->|"Preview in Settings"| Browser
    Repo["Git repository and tested checkout"] -->|"Release upload"| App
```

The website uses plain JavaScript, HTML, and CSS. Express serves the application and its API. The browser runs the recommendation engine against the signed-in user's tracker state. The server owns authorization, validates writes, and persists user data.

## What users see

| Area | How it works |
| --- | --- |
| **Practice** | Shows one next rep. The flow is **Ready → Solve → Grade → Reflect → Done**. A live rep can capture elapsed time, pick-fit feedback, energy, and an optional approach recall goal. |
| **Library** | Opens with all 250 NeetCode titles. All LeetCode expands to the larger catalog subject to Premium visibility. Existing tracker attempts and imported history attach to the matching catalog row. An untouched title shows **Unseen**. The catalog is displayed from shared metadata, so opening the Library does not create 250 practice records per user. |
| **Log past attempt** | Available directly from a catalog row. Choose the original date and outcome. Duration, approach details, and notes can be entered when known. A new tracker problem record and its first attempt are saved together. Browsing or canceling the form leaves no empty record behind. Finish or cancel an active rep to log separate history for that same title. |
| **Problem details** | Shows dated History and saved approaches and goals. Catalog metadata is locked for canonical problems. Existing personal notes remain editable. |
| **Memory** | Summarizes dated graded practice, topic evidence, review status, and study-list progress. |
| **Leaderboard** | Uses the site's hosted account and visibility settings. The backend only exposes profiles through the app's leaderboard access checks. |
| **Settings** | Manages account-level options, JSON backups, eligible integrations, and the changelog. |

Blind 75 and NeetCode 150 are subsets of NeetCode 250. The shared matcher recognizes canonical titles, slugs, and known legacy names. Earlier entries such as `subsets-2` now map to the canonical title. Alias merges preserve attempts and notes and take the schedule from the row with the newer graded attempt. Genuine outside-catalog records are accessible through **Other** when present.

### Which kind of activity did we record?

| Record | Meaning in the app |
| --- | --- |
| **Catalog title** | A shared problem and its membership, difficulty, topic, and available approach metadata. Library rows can exist before the account has saved anything for that title. |
| **Practice rep** | A graded attempt tied to the recommendation and policy that served it. Reflection can add elapsed time, support used, blocker, approach, complexity, pick feedback, and a recall goal. |
| **Past attempt** | A graded entry dated from the date picker. `recordedAt` stores when the entry was saved. The replay of dated attempts determines the review schedule. Earlier gaps in the record can be filled later. |
| **Familiarity mark** | A self-reported deferral for an exact title. It changes when the title is eligible and can be undone through the rotation history. |
| **Imported LeetCode history** | Dated submission records or an older summary. It shows prior exposure and acceptance where available. Independence, approach, and blocker come from a graded tracker attempt. |
| **Approach goal** | A separate target for a specific technique or complexity. It can come due alongside the problem's ordinary revisit schedule. |

In schema and export code, `sessions` is the historical name for activity rows. It is distinct from the SQLite authentication `sessions` table and the browser's in-progress Practice state.

## Recommendations and review evidence

- **Engine** — `readiness-v4.0` is a deterministic policy in [recommendation-engine.js](../recommendation-engine.js). It combines topic practice with scheduled check-ins, repairs and approach goals. The practice workflow is still called V2. Storage uses schema v5. These versions change independently.
- **Auto** — The default scope draws from the shared catalog. It prefers foundational lists for new practice and can use NeetCode 150 and 250 as the learner's evidence and available candidates change. Fixed scopes are also available.
- **After a grade** — Green adds independent evidence when applicable and schedules recall. Yellow and red can make the title a repair candidate when due. Approach quality, cooldowns, prerequisites, active goals, and familiarity can affect eligibility.
- **After a backfill** — The selected attempt date drives the history and schedule. Saving can rerank an idle Ready card using the new evidence. A past attempt may already be due when it is added today.
- **Familiar and Restore** — Marking a title familiar records an ungraded deferral. A new-day refresh clears ordinary skips and can leave a familiarity action available to restore. Restoring that action cancels the matching deferral. The earlier entry remains visible in History as undone.

Graded tracker reps and manual backfills supply evidence for review schedules and mastery. Imported activity only adjusts fresh picks, and only while hosted imports and v4 are on.

### V4 changes in this branch

- **Different topic** applies to the next pick across repairs, reviews and fresh work. If all eligible alternatives belong to the same topic, show an explanation. Preserve a rep already in progress.
- **Review dates** come from `v4DueDates` for completion, Library, details and workload. Older `nextReview` values still matter for missed drills, persistent misses and the older policies. A past grade in History is evidence of what happened on that date.
- **Follow-ups** use [practice-patterns.js](../data/practice-patterns.js). After a conceptual miss, prefer another eligible title in the same topic and technique at comparable difficulty. A missed Hard may step down to Medium. The initial card hides the pattern. Extended Hards are not recommended yet. Their dormant transfer gate looks for two different matching Mediums with recent independent results within 180 days. Only a limited set of named pattern families qualifies. Topic-only fallback never satisfies this gate.
- **Coverage** spans 3,720 titles. For 277 problems, the selected primary technique has a corresponding practice kind and approach ladder. Another 3,096 have tag-derived labels and 347 have only a topic. For each additional curated slug, update the pattern, [kind](../data/problem-kinds.js) and [approach presets](../data/approach-ladders.js) together. Never infer the user's actual solution or its complexity from topic tags.

- **Outside the study lists**, with `reviewedOutsidePicks` on (`FEATURE_REVIEWED_OUTSIDE_PICKS`, off by default), a new problem is recommended only if it has a record in [catalog-review.js](../data/catalog-review.js), is Easy or Medium, isn't equivalent to a study-list problem, and is free or allowed by the Premium setting. Only the `auto` and `all` scopes use outside problems. A topic without one brings back a solved problem. Labels and permission are separate: describing an imported problem never makes it recommendable.

Run `node tools/audit-practice-patterns.js --gaps` to list missing fields in JSON, free problems first. Run `node tools/audit-practice-patterns.js` to simulate a single conceptual miss on each free non-drill NC250 problem. A trusted earlier checkout's recommendation-engine.js can be supplied as an argument for comparison. In this fixture, the deployed and proposed policies picked the same topic in 189 of 189 cases. The same technique rose from 48 to 126 cases, and from 45 to 124 of 124 cases with a comparable free core alternative. This measures selection against our own taxonomy. Measure independent follow-up solves and later retention separately.

### Debug a recommendation

1. Capture the expected title, actual title, date and timezone, study scope, and workflow phase. Also record whether the title was skipped, marked familiar, or already left in Ready yesterday.
2. Check the title's **History** and exact-title review date. A future review, recent graded attempt, familiarity deferral, or a Hard acquisition gate can make a title ineligible. An import with an Accepted result is still import context.
3. Reproduce with a synthetic or sanitized export and a fixed date. Check the chosen title's lane and `reasonCodes` in the replay output. Inspect `scoreComponents` in the engine when you need to explain a ranking decision. Separate eligibility from ranking. A valid title can still lose to another eligible title.
4. Use the [recommendation tests](../tests/recommendation-v4.test.js) for policy changes and the [Practice browser tests](../tests/browser/practice.spec.js) when a saved queue, skip, or refresh is involved.

```bash
REPLAY_STATE=data/fixtures/qa-state.json \
  REPLAY_START=2026-12-09 REPLAY_REPS=15 REPLAY_BUDGETS=30,45 \
  npm run simulate:recommendations
```

The older [replay tool](../tools/recommendation-replay.js) reports policy traces and counts such as topic repeats, exact repeats, difficulty mix, and novelty. It compares the original policy, V2, and V3 on simulated reps. Use a specific input file so the result is reproducible. A replay compares policy behavior. Real learning outcomes require real follow-up evidence.

## Source map

| File or directory | Responsibility |
| --- | --- |
| [index.html](../index.html), [styles.css](../styles.css), [app.js](../app.js) | Website screens, navigation, dialogs, user interaction, and API orchestration |
| [practice-v2-workflow.js](../practice-v2-workflow.js) | Practice state transitions and reflection validation |
| [recommendation-engine.js](../recommendation-engine.js), [hard-learning-paths.js](../hard-learning-paths.js) | Candidate eligibility, scoring, and Hard prerequisites |
| [data/](../data/), [catalog-memberships.js](../catalog-memberships.js), [study-catalog.js](../study-catalog.js) | Study lists, approach ladders, canonical identities, and shared catalog loading |
| [state-v5.js](../state-v5.js), [db-store.js](../db-store.js) | State normalization, legacy migration, duplicate reconciliation, and SQLite persistence |
| [server.js](../server.js), [auth-policy.js](../auth-policy.js), [sqlite-session-store.js](../sqlite-session-store.js) | HTTP server, Google sign-in, private beta access, and hosted sessions |
| [extension/leetcode-history/](../extension/leetcode-history/) | Extension popup, Progress scanner, local scan storage, and tracker handoff |
| [service-worker.js](../service-worker.js), [push-reminders.js](../push-reminders.js) | Optional browser push reminders |
| [release-notes.js](../release-notes.js), [tests/](../tests/) | User-facing release history and automated checks |

The root `npm run check:release` covers the website and importer.

## Storage, sessions, and saves

- **Local** defaults to loopback port `5173` and writes `data/tracker-state.json`. **QA** defaults to port `5174` and writes `data/qa-tracker-state.json`; its reset flow uses `data/fixtures/qa-state.json`.
- **Hosted** stores state version 5 in SQLite. `tracker_state` holds the revision and state envelope. Normalized tables hold problems, attempts, approaches, and goals. Separate tables hold hosted sessions and rolling state backups. Imported practice history is stored with the importing user's state.
- **Google OAuth** starts at `/auth/google` and returns to `/auth/google/callback` on the same tracker origin. The invitation policy controls account access. The app binds hosted writes to the current session and requires the expected revision. A stale write returns `409` so the client can preserve the draft and prompt for a reload.
- **Ready queue** is shared across devices through `PUT /api/practice-queue`. Queue-only updates and graded state saves are separate paths. Practice drafts stay in the browser during an in-progress rep.
- **Operational endpoints** include `/api/health` for service health and `/api/env` for public feature flags and release notes. `/api/me` reports session state and `/api/state` reads or saves the current account's tracker.

For schema changes, review the [snapshot and recovery procedures](online-hosting-plan.md#backups-and-recovery) first. Keep the app at one replica while it uses its attached SQLite volume.

### Save lifecycle and recovery

1. The website loads the public configuration and establishes the account with `GET /api/me`. Hosted data requests carry the current `X-Tracker-Session` binding. The server checks the authenticated account and invitation.
2. The website loads the state revision. On save, it sends the expected revision with the update. The hosted write rechecks it under the SQLite write transaction before replacing normalized state.
3. The client shows a successful save after acknowledgement. If no reply arrives within 60 seconds or the connection drops, the client reads the server's state back. It treats its own `lastSaveId` as saved, an unchanged revision as failed (or unconfirmed after a timeout), and says so when it can't check. A later save recognizes that own write instead of reporting another tab, and never moves past a revision it hasn't loaded unless the replacement is stored. A conflict preserves the draft so the user can read or copy it before recovering with a fresh state. Changes in another tab can make an in-progress rep stale. An account switch locks the previous account's tab.
4. Use **Settings → Export JSON** for a portable account backup. Importing a backup replaces the active profile's state, so check the destination account and export its current data first. A queue-only write stays separate from the rolling backups created for substantive state changes.

An older deployment artifact, a per-user backup, and a whole-volume database snapshot solve different recovery problems. A v4 server expects the legacy state blob and requires a compatible snapshot if restored after migration to v5. The [rollback runbook](online-hosting-plan.md#restore-the-pre-v5-service) has the recovery sequence.

## Chrome extension and LeetCode

**Keep hosted imports off for production and new users.** Use the [isolated QA environment](qa-environment.md) to validate 0.4.9. A listing on the Chrome Web Store does not enable the hosted feature.

1. The user signs into LeetCode and starts a scan from Progress. [submission-api.js](../extension/leetcode-history/submission-api.js) reads the paginated list from that tab. It requests IDs, problem identifiers, submission times, verdicts and languages. Credentials and submitted code stay out of the tracker payload.
2. The extension stores the pending scan in Chrome. Review hands it to the signed-in tracker tab. Only Save import persists it to the hosted account. The preview shows the destination account. The tracker cannot verify that two scans used the same LeetCode identity.
3. Where IDs exist, the preview distinguishes new submissions from matches. A rescan adds unseen IDs, fills missing verdicts and retains identified records omitted from a later scan. A malformed timestamp leaves a gap, so a partial scan can still contribute the valid rows.
4. If the list is unavailable, Progress provides dates and results without IDs. For partial or shorter scans, combine observations by date and verdict using the highest observed multiplicity. A complete list with IDs and times is the full record, so it removes every date-only copy it explains, including rows with no verdict and duplicates saved by earlier versions. Rows it can't explain stay. A complete replacement with at least as many rows may revise anonymous observations. A matching verdict on an adjacent date can represent a time zone shift. Reconcile an excess anonymous row only when the recorded timestamp permits that date and a complete scan supports the total. Retain distinct IDs. Exact cross-scan identity is unknowable for those rows. Show the uncertainty in the preview.
5. The Library groups submissions by local date. “Accepted at least once” and the last submission's status are separate. An unavailable verdict stays unknown. A saved import leaves grades, goals and review dates alone. See [Import recommendations](#import-recommendations) for the effect on fresh picks.
6. **Remove imported history** in the saved-history dialog saves an empty list through the revision check and leaves reps, grades, goals and reviews. Rolling state backups and the shared `leetcode_catalog` titles still hold earlier data, so this is not permanent erasure.

- [LeetCode Progress](https://leetcode.com/progress/)
- [Chrome Web Store listing](https://chromewebstore.google.com/detail/hfhdijamelapjkljbfahhghnlklfmige)

### Where to look during an import issue

| Step | Owner and expected behavior |
| --- | --- |
| **Scan** | [capture-worker.js](../extension/leetcode-history/capture-worker.js) advances through Progress. [progress-page.js](../extension/leetcode-history/progress-page.js) reads the visible problem and submission tables. A changed filter or page can leave a partial capture. |
| **Keep the scan** | [capture-storage.js](../extension/leetcode-history/capture-storage.js) stores the pending capture in Chrome. Closing the popup is fine while the Progress tab stays available. |
| **Open preview** | [tracker-bridge.js](../extension/leetcode-history/tracker-bridge.js) checks the hosted Settings page, signed-in account, and session binding before handing off the scan. Check the active Chrome profile, host permissions, and the account shown in the preview. |
| **Save and merge** | The tracker saves into the active account through its usual state API. [session-history.js](../extension/leetcode-history/session-history.js) normalizes results and reconciles repeat scans. Missing IDs in later scans never delete previously identified submissions. Reject an oversized merge and keep the saved state and pending scan. |

For 0.4.9 QA, check all outer and nested Progress pages, same-date submissions with different verdicts, multiple identical rows, missing results, a partial scan, an account switch, canceling the preview, and a failed or oversized save. A successful save acknowledges the capture so Chrome can clear it. The previous QA replay used 179 problems and 1,094 live submission rows, including three with unavailable verdicts. Saving the capture twice kept the same row count.

## Local QA and releases

```bash
npm ci
npm run start:qa
npx playwright install chromium
npm run check:release
```

Use Node.js 22.13 or newer. Run `npm start` for local mode. The release check runs syntax and Node tests, Playwright browser regressions, and a dependency audit. Hosted browser tests create disposable SQLite databases and synthetic sign-ins. For the importer, build the package with `npm run package:extension` before running extension browser checks against a changed manifest or extension source. GitHub Actions runs the release checks for pushes and pull requests.

### Choose a targeted test first

| Change | Fastest relevant check |
| --- | --- |
| Catalog, aliases, or state normalization | `node --test tests/catalog-memberships.test.js tests/state-v5-migration.test.js` |
| Recommendation or grade behavior | `node --test tests/recommendation-v4.test.js tests/leetcode-catalog.test.js tests/practice-v2-workflow.test.js` |
| Library, past attempts, or saved history | `npx playwright test tests/browser/evidence-consistency.spec.js tests/browser/problem-details.spec.js` |
| Hosted accounts, stale writes, or startup | `npx playwright test tests/browser/client-boundaries.spec.js tests/browser/hosted-practice.spec.js` |
| Chrome extension | `npm run package:extension`, then `npx playwright test tests/browser/extension-*.spec.js` |

For a Library or Practice release, also smoke-test the first session on a fresh account and a returning account. On Library load, expect 250 unique catalog rows, zero synthetic attempts, and existing attempts attached to their titles. Log and reload a first attempt in QA. Check that canceling leaves no record, a failed save preserves the form, and retrying creates one attempt. Use a narrow viewport for the Library and backfill dialog.

### Railway connection

| Item | Verified setup |
| --- | --- |
| Project | `stunning-growth` |
| Environment | `production` |
| Service | `leetcode-tracker`, one replica in `sfo` |
| Connected source | `shab95/leetcode-tracker`, branch `codex-private-beta-cloud-sync` |
| Persistent storage | Railway volume mounted at `/data`; the configured `SQLITE_PATH` must point inside it |
| Public origin | `https://leetcode-tracker-production-4cb5.up.railway.app` |
| Health check | `GET /api/health`, 300-second timeout |

Railway holds `AUTH_REQUIRED`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `SESSION_SECRET`, `ALLOWED_EMAILS`, and `SQLITE_PATH`. Optional variables control the feature flags and Web Push. Keep actual credentials, invite lists, database files, and Railway authentication material out of Git.

### Railway configuration migration

[.railway/railway.ts](../.railway/railway.ts) keeps QA on `qa` with its own 5,000 MB volume, production on `codex-private-beta-cloud-sync` with its 500 MB volume, and both mounted at `/data`. Variables stay managed outside the file. This migration changes deployment configuration only. It does not copy or upgrade SQLite.

Preview `railway config plan --environment qa` and `railway config plan --environment production` separately. The reviewed initial changes are the start command, health path and timeout only. Stop for any unexpected volume removal, branch, region or secret change. Apply the approved plan to QA first. Check deployment success, health, flags and a signed-in read before production. Both environments passed deployment and health checks on December 13 before removal of the legacy railway.json.

### Feature switches

| Area | What to check |
| --- | --- |
| Practice and recommendation policy | `FEATURE_PRACTICE_V2` selects the workflow. `FEATURE_RECOMMENDATION_V4` selects v4. V3, V2.2 and V2 have separate fallback flags. Check `/api/env` before debugging a behavior difference between QA and production. |
| LeetCode | `FEATURE_LEETCODE_IMPORT` controls hosted import access. `FEATURE_LEETCODE_IMPORT_WEB_STORE` selects the installation link in the walkthrough. A local ZIP, a published store version, and an enabled import flow are distinct release states. |
| Reminders | `FEATURE_PHONE_REMINDERS` and valid VAPID configuration are both needed. Test on staging with an opted-in browser. |
| Optional panels | Friend Pulse and Recovery Lane each have their own feature switch. |

The December 13, 2026 production snapshot had adaptive Practice and v4 enabled. Hosted import was off in production and enabled in QA.

### Historical deployment example from December 9

1. Isolate the intended changes in a clean checkout and confirm the diff. This release combined the full catalog Library, direct backfill, and alias fixes. The separate importer work remained in the development checkout.
2. Add a unique entry to [release-notes.js](../release-notes.js). Returning users see **What’s new** on Practice when they are between reps. The changelog page keeps the older entries.
3. Run release checks against the exact checkout. This release passed 221 Node tests and 67 browser tests.
4. Upload the clean checkout to the existing Railway service. The GitHub source connection is configured, and this specific release was uploaded through the Railway CLI.

```bash
# In the reviewed checkout, set TRACKER_RAILWAY_PROJECT_ID from the Railway dashboard.
railway up --project "$TRACKER_RAILWAY_PROJECT_ID" \
  --environment production --service leetcode-tracker \
  --detach --json -m "Describe the release"

railway deployment list --project "$TRACKER_RAILWAY_PROJECT_ID" \
  --environment production --service leetcode-tracker --json
```

Track the deployment ID from the upload until it reports `SUCCESS`. Then check health, the release entry in `/api/env`, and the signed-in feature. The production browser check for this release found 250 unique Library titles and 250 **Log attempt** buttons, then opened and canceled the form for Search in Rotated Sorted Array II.

Use [hosting and recovery](online-hosting-plan.md) for configuration, backups, and rollback. A code rollback and a database restore are separate actions. Restores can affect practice saved after the snapshot.

### Website and extension release gates

- **Website** — Verify the clean checkout, release notes, and expected feature flags. Record the commit and Railway deployment ID. A successful health check confirms the service responds. Follow it with signed-in reads and a UI check of the feature being released.
- **Extension** — Match the manifest, versioned ZIP, server download link, and intended Chrome Web Store version. Verify the bundled artifact against the repository source. Treat store review, publication, and hosted enablement as separate checks. Use an installed copy of the released version for a real hosted import smoke test once the feature is enabled.
- **Both** — Confirm which path is being released. The December 9 release shipped the Library and alias fixes while the newer importer stayed separate.

### Quick triage

| Symptom | First check |
| --- | --- |
| Site looks like the previous build | Compare `/api/env` release ID with the intended commit and the specific Railway deployment. If production serves the new release, reload an existing browser tab after saving any open draft. |
| Google sign-in loops or account is denied | Check the exact public origin, configured callback, invited Google account, and app session. A successful Google sign-in and permission to use the tracker are separate checks. |
| Save returns `409` | Distinguish a newer revision from `session_changed`. Keep the draft available, reload the intended account and latest state, and retry through the app. |
| Save returns `413` | Check the payload size against `MAX_STATE_BYTES`. With a pending LeetCode scan, preserve the capture while diagnosing the limit. |
| No import preview appears | Confirm hosted import is enabled, the correct extension version is installed in the active Chrome profile, and the tracker Settings page is signed in and loaded. |
| Too few imports | Check LeetCode's page filters and whether the scan stopped at an outer page or partway through a problem's submissions. Compare captured rows with reported totals before judging save behavior. |
| Library shows fewer than 250 | Check the study-list, evidence, topic, difficulty, and search filters. Use an unfiltered NeetCode 250 view to validate the full catalog count. |
| Release crashes or state seems empty | Inspect deployment logs and the volume mount and `SQLITE_PATH`. Keep the original volume intact while diagnosing. Verify an authenticated state read on the intended environment. |

### Connections and tools used

| Connection | Used for |
| --- | --- |
| **Railway MCP** | Read project, environment, service, volume, and deployment status |
| **Railway CLI** | Upload the clean release checkout and run a scoped read-only production inspection over SSH |
| **Chrome Computer Use** | Read the signed-in LeetCode Progress UI during importer verification and check the signed-in production Library after release |
| **Local Playwright and Node tests** | Verify the website, storage, and extension flows with disposable profiles and accounts |
| **Git and GitHub Actions** | Track source revisions, isolate a release from pending changes, and run the repository's automated checks |

The production catalog audit used a read-only SQLite connection and returned aggregate counts. No user data is required to reproduce the application locally.

For a handoff, start with the shipped commit, Railway deployment ID, live changelog entry, test results, and pending changes. Keep incident notes and test data sanitized. A library screenshot, clear reproduction steps, and a fixture with the minimum needed attempts are usually enough to debug a practice issue.

## Next steps

1. Before enabling imports, test a signed-in QA import, an unchanged rescan, a new submission and a truncated rescan. Check that previously saved rows survive, overlaps and unchanged rescans keep the same pick, and only new external evidence can adjust fresh suggestions. Keep the production flag off until a separate rollout decision.
2. Check pattern follow-ups on varied histories including skips, mixed topics, sparse practice and return after a break. Track skips separately from wrong attempts. Compare unassisted solves on new titles and delayed check-ins, accounting for who returned to practice.
3. Prioritize the next metadata batches using the gap report and actual eligible picks. Verify each approach, complexity and practice kind against the problem's constraints.
4. If building an optional live companion, start with user-initiated submission sync and a quick self-assessment. Keep the extension source public. Any future code analysis needs an explicit opt-in, a preview of the selected code, and an independent retention policy. Keep service keys on the backend. The current extension has no background coaching or AI integration.

### Import recommendations

[QA Settings](https://leetcode-tracker-qa.up.railway.app/settings) → **View saved history** shows what is saved. **Review new scan** previews changes before saving. Use the [QA extension](qa-environment.md#testing-an-extension-release-against-qa) to send a scan to QA. Never use a production account as a test fixture.

1. **Storage.** Preserve graded attempts and LeetCode submission records independently. A submission ID identifies a LeetCode event only. The tracker has no verified link from a submission to a rep. Re-importing several submissions for one problem does not create reps.
2. **Overlap.** Compare the most recent activity day on each canonical title with its last graded day. A grade on that day or later protects the entire title, including two solves on the same date without timers. Later activity on a graded title can prompt an optional reflection. A submission with an exact time before the last timed grade is covered too. A date without a time that falls within two days after a grade is unclear, because Progress dates can shift with time zones and rounding. It never prompts a reflection. None of these cases changes the review schedule or the ranking. The preview counts titles with a new latest day separately from the count of new submission IDs.
3. **Fresh picks.** The website passes `useImportExposure: true` when hosted imports, Practice v2 and recommendation v4 are enabled, in QA and production alike. The engine prefers a comparable fresh alternative to a title seen in the last seven calendar days. An accepted title stays known at any age, whatever was submitted before or after it. Auto chooses the topic and difficulty first, then unseen titles, then previously accepted ones. Within those repeats, titles accepted more than 180 days ago come first and titles touched in the last seven days come last. Imports can suggest a Medium start in any topic without a graded tracker attempt when one of these holds: two distinct accepted Mediums or harder at any age; three distinct problems accepted within 180 days including a Medium or harder; or every available Easy accepted, when the topic has at least two. Only curated titles count toward this. Extended metadata hasn't been audited for it. The thresholds live in `V4_IMPORT_POLICY` in [recommendation-engine.js](../recommendation-engine.js). The first red, yellow or green in a topic hands difficulty selection to its tracker history, even when the graded title is outside the study list. Grades in other topics leave the suggestion available. Imports still order repeats last after that handoff. Private reason codes record the choice: `import-start-accepted-mediums`, `import-start-recent-acceptances`, `import-start-easies-accepted`, `import-accepted-avoided` and `import-accepted-repeat`. Returning ungraded picks say which month LeetCode accepted them, or the date of the last attempt. The preview claims the pick stays the same only after comparing both picks. These are provisional thresholds. This never awards mastery, unlocks a Hard or bypasses a due review. A started rep or a queue changed by skips is preserved.
4. **Optional reflection.** From **Practice → Recent practice → View LeetCode history** or **Settings → View saved history**, open **Log past practice**. While Practice is ready, the list includes every eligible, accessible catalog title with ungraded activity in the past 14 calendar days, including today. First imports and rescans both qualify. Lists longer than three start collapsed. **Log N recent problems** in Settings opens the same list expanded. Each row says how the latest attempt went on LeetCode, such as "Solved after 3 failed tries", when every submission has a time and a result. The count covers wrong tries since the last accepted one or the last graded day. It never picks a grade. Log rep opens the usual backfill form with the date suggested and no grade selected. Phones and tablets can't run the extension, so they say to import from Chrome on a computer. Saved history and logging still work there. A confirmed backfill is a real grade. A matching prompt goes away after the grade. Older attempts can still be added from the Library.
5. **Save safety.** A scan checks for an active rep in other responsive same-account tabs via BroadcastChannel. Suspended tabs, other browsers and devices can be missed. Normal revision conflicts still apply. Save the projected pick and merged history in one write and update the client only after success. The extension keeps a pending scan until the tracker acknowledges it.

Run `node --test tests/import-exposure.test.js tests/leetcode-session-history.test.js` for policy and storage, then `npx playwright test tests/browser/import-recommendation.spec.js` for hosted UI cases. Set `QA_PROOF_DIR` to a local folder to capture screenshots with synthetic accounts. The browser fixtures use the real tracker server and an isolated SQLite database. Submission histories in those tests are synthetic.

Before widening access, validate with voluntary real scans. Compare how often people choose another problem because the suggestion was too easy or too familiar, along with independent first attempts and delayed reviews. Keep ungraded activity separate in that analysis. Confirm account identity before considering automatic continuous sync.
