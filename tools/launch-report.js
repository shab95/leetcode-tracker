#!/usr/bin/env node
"use strict";
// Reads only aggregate counts. Never print raw rows, identifiers, or exception text.
const { DatabaseSync } = require("node:sqlite");
const path = require("node:path");
function report(db) {
  const result = { accounts: null, returning_login_days: null, retained_practice: null, grades: null, explicit_pick_feedback: null, imports: null, storage: null };
  try {
    const row = db.prepare("SELECT count(*) AS accounts, sum(CASE WHEN date(last_login_at) > date(created_at) THEN 1 ELSE 0 END) AS return_count FROM users").get();
    result.accounts = row.accounts; result.returning_login_days = row.return_count || 0;
  } catch (_) {}
  let normalized = false;
  try { normalized = db.prepare("SELECT count(*) AS n FROM tracker_state WHERE version < 5 OR version IS NULL").get().n === 0; } catch (_) {}
  try {
    if (!normalized) throw Error();
    let startedUsers = 0, starts = 0, skips = 0;
    for (const row of db.prepare("SELECT practice_telemetry_json FROM tracker_state").iterate()) {
      const events = JSON.parse(row.practice_telemetry_json);
      if (!Array.isArray(events)) throw Error();
      let started = false;
      for (const event of events) {
        if (event?.kind === "practice-started") { starts++; started = true; }
        if (["choose-another", "choose-another-familiar"].includes(event?.kind) && !event.restoredAt) skips++;
      }
      if (started) startedUsers++;
    }
    result.retained_practice = { users_with_start: startedUsers, starts, active_rotations: skips };
  } catch (_) {}
  try {
    if (!normalized) throw Error();
    const row = db.prepare("SELECT count(*) AS grades, count(DISTINCT user_id) AS users FROM attempts WHERE entry_kind = 'attempt' AND grade IN ('green','yellow','red')").get();
    result.grades = { grades: row.grades, users: row.users };
    let good = 0, bad = 0;
    for (const row of db.prepare("SELECT extras_json FROM attempts WHERE entry_kind = 'attempt'").iterate()) {
      const extra = JSON.parse(row.extras_json);
      if (extra?.pickFeedback?.rating === "good") good++;
      if (extra?.pickFeedback?.rating === "bad") bad++;
    }
    result.explicit_pick_feedback = { good, bad };
  } catch (_) {}
  try {
    if (!normalized) throw Error();
    let withImport = 0;
    for (const row of db.prepare("SELECT import_meta_json, extras_json FROM tracker_state").iterate()) {
      const meta = JSON.parse(row.import_meta_json || "null");
      const extras = JSON.parse(row.extras_json || "{}");
      if (meta || (Array.isArray(extras?.leetcodeImportHistory) && extras.leetcodeImportHistory.length)) withImport++;
    }
    result.imports = { users_with_retained_import_metadata: withImport };
  } catch (_) {}
  try {
    const pageCount = db.prepare("PRAGMA page_count").get().page_count;
    const pageSize = db.prepare("PRAGMA page_size").get().page_size;
    const backupCount = db.prepare("SELECT count(*) AS n FROM state_backups").get().n;
    result.storage = { sqlite_page_bytes: pageCount * pageSize, recovery_limit_bytes: 268435456, account_backup_rows: backupCount };
  } catch (_) {}
  return result;
}
if (require.main === module) {
  if (process.argv.length !== 3 || !path.isAbsolute(process.argv[2])) {
    console.error("Usage: node tools/launch-report.js /absolute/path/to/existing.sqlite"); process.exitCode = 2;
  } else {
    let db;
    try {
      db = new DatabaseSync(process.argv[2], { readOnly: true });
      db.exec("PRAGMA query_only = ON; BEGIN");
      console.log(JSON.stringify(report(db), null, 2));
      db.exec("ROLLBACK");
    } catch (_) { console.error("Unable to read the specified SQLite database."); process.exitCode = 1; }
    finally { db?.close(); }
  }
}
module.exports = { report };
