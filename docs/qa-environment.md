# Hosted QA environment

A second Railway environment runs the same service with its own database, so extension releases and website changes can be tested end to end without touching the production tracker.

| | Production | QA |
| --- | --- | --- |
| Railway environment | `production` | `qa` (same project and service) |
| URL | https://leetcode-tracker-production-4cb5.up.railway.app | https://leetcode-tracker-qa.up.railway.app |
| Database | production volume at `/data` | its own volume at `/data`, started empty |
| Deploys from | `codex-private-beta-cloud-sync` | `qa` |
| `TRACKER_ENV` | unset | `qa` (Settings shows "QA cloud") |
| `FEATURE_LEETCODE_IMPORT` | off | `true` |
| `FEATURE_SOLVE_EDITOR`, `FEATURE_INTERVIEWER` | off | `true` (the editor and its AI watcher) |
| `FEATURE_EXTENSION_SUBMIT_COPY` | off until the Web Store has extension 0.5.0 | on by default (says the extension also submits to LeetCode; needs `FEATURE_SOLVE_EDITOR`) |
| Google sign-in | shared OAuth client | same client, QA callback `https://leetcode-tracker-qa.up.railway.app/auth/google/callback` |
| `SESSION_SECRET` | production value | separate QA value |

The QA callback URL must be listed under **Authorized redirect URIs** on the Google OAuth client, otherwise Google rejects sign-in with `redirect_uri_mismatch`.

## Testing an extension release against QA

1. Deploy the website change to QA by pushing it to the `qa` branch.
2. Build the QA extension: `npm run package:extension:qa`. It writes `extension/qa-build/leetcode-history-<version>-qa/`, which points at the QA tracker and is named "(QA)". The folder is git-ignored and must never be uploaded to the Web Store.
3. In Chrome, open `chrome://extensions`, turn on Developer mode, choose **Load unpacked**, and pick that folder. It installs beside the Web Store extension with its own ID and storage.
4. Sign in on the QA tracker, scan on LeetCode Progress with the QA extension, and review and save the import on QA.
5. Build the Web Store package with `npm run package:extension`. That build refuses to run if any extension file points at a non-production Railway host.

The editor asks for leetcode.com access the first time you choose **Turn it on** under the problem, the same way the Web Store version does.

To point the QA build at another host: `node tools/package-leetcode-extension.js --qa https://<host>`.

## The AI watcher

It needs both flags above and `OPENAI_API_KEY`. Optional settings: `INTERVIEWER_MONTHLY_LIMIT_USD` (everyone together, default 10), `INTERVIEWER_ACCOUNT_MONTHLY_LIMIT_USD` (one account, default 2), and `OWNER_EMAILS` (comma separated), whose accounts can read saved reviews at `/watcher-reviews`. Turning `FEATURE_INTERVIEWER` off leaves the editor working without it.

If you submit a QA-only model comparison to `/api/interviewer`, identify the provider for the selected `compare.model` before sending. Set `X-Interviewer-Providers` to the comma-separated, sorted list from `/api/env` plus the selected model’s provider if it is different. For example, a DeepSeek comparison on an OpenAI watcher uses `DeepSeek,OpenAI`. Use synthetic cases for comparisons.
