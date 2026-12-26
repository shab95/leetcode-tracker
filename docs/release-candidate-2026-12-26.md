# Release candidate runbook — December 26, 2026 UTC

This is a staged candidate, not a statement that the candidate is deployed. It covers first-practice orientation, desktop Chrome import guidance, clearer rescan activity and fewer avoidable repeats with large imported histories. Website and Chrome extension are separate releases. Preserve previous changelog entries.

## Verified snapshot

Read-only checks on December 26 found production deployment `a7953451-a261-4695-8beb-375035befb6e` and QA deployment `11c06004-9233-4c2c-baa6-4ce361051a33` successful, both at commit `b9fcd00e9583b33f3ebe5059a5a6132e6841bbe1`. Both health endpoints returned OK; served app, recommendation engine and workflow assets matched that commit. Both reported current release `2026-12-memory-checks`. This supersedes older handbook statements that production import is off.

Both environments reported import, Web Store link, Practice v2, recommendation v4, memory checks, Practice focus and list progress on; Friend Pulse, phone reminders, reviewed-only outside picks and recovery lane off. Practice v2 shadow was off in production and on in QA. Outside-list overflow remains possible when reviewed-only picks are off, subject to eligibility and Premium settings. Recheck `/api/env` before release: these are time-bound observations.

The public Chrome Web Store listing reported 0.4.9, matching the manifest and production download link. Version agreement does not establish package identity or successful installation. No signed-in live account, real scan, personalized recommendation or installed package was tested in that snapshot. Health and asset checks do not establish end-to-end correctness.

## Candidate acceptance before rollout

Use isolated synthetic accounts and data in QA. Record the exact candidate commit, checks and deployment IDs. Run `npm run check:release` with Node 22.13 or newer. Package the extension with `npm run package:extension`; compare the intended 0.4.9 artifact, manifest, download link and installed extension, and separately verify store publication. Do not assume a website deployment updates the extension.

- Fresh free user: confirm first practice is accessible without an interrupting release dialog, complete and reload a rep. Confirm Settings, backup restore entry and desktop Chrome guidance. Returning experienced user: verify the current release appears between reps, can be dismissed, and the full changelog retains earlier releases.
- Import with an experienced test history across multiple LeetCode pages; review counts and outcomes before saving. Rescan unchanged, then with new submissions, and with a partial scan. Confirm prior saved evidence survives, new activity is clear, outcomes are not invented, and imported submissions do not become grades. Check a large history for suitable fresh alternatives, without requiring an absolute no-repeat guarantee.
- Check free and Premium settings and accessible recommendations. Exercise a wrong LeetCode account and a changed tracker account: identity must be clear and unintended data must not be saved. Test a restore only against a disposable account after exporting its current state; confirm destination identity, expected replacement and recovery. Exercise settings, reloads and multiple tabs, including an active rep and a stale save.
- Perform a voluntary signed-in QA scan using the intended installed extension and review the result with the account owner. The live verification above did not perform this test; local fixtures cannot close that gap.

Before **public signup**, resolve the reported backup gap: establish and test an independent recoverable database backup and restoration procedure, including retention and recovery objectives; per-user rolling backups on the same database are not a substitute. Confirm privacy disclosures and retention, an effective account-deletion process including backups, and operational alerts with ownership and a tested response. These are gates and recommendations, not verified capabilities.

## Optional private local download

`LOCAL_TRACKER_DOWNLOAD_ENABLED` defaults off. If an operator chooses to enable
it in hosted QA, ensure the build includes the packager, guide and all allowlisted
sources; restart the server and check `localTrackerDownloadEnabled` in `/api/env`.
Test an invited session with the session-binding header, a guest, a revoked user,
and the disabled and incomplete-package cases. Extract the download on a clean
machine with Node 22.13 or newer and verify startup, backup and restore before
considering production. The endpoint is private and does not publish an archive;
keep the feature off if preparation or validation fails. This does not authorize a
deployment or configuration change.

## Rollout and recovery

After the gates pass, review the exact candidate diff and release notes, run checks, deploy to QA and repeat signed-in smoke tests. Record health, flags, release ID and deployment. Only then decide on production rollout; verify the same details and a signed-in read after deployment. Do not include customer data, credentials or invite lists in release records.

For rollback, identify and restore a compatible previous application deployment and verify health, flags and signed-in reads. Code rollback and database restore are separate decisions. Preserve the existing volume and capture a verified database backup before recovery; restoring a snapshot can discard later practice. Follow [hosting and recovery](online-hosting-plan.md#backups-and-recovery) and verify compatibility before any restore. Escalate unresolved data integrity concerns rather than overwriting state.
