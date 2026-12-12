const assert = require("node:assert/strict");
const { test } = require("node:test");
const { DatabaseSync } = require("node:sqlite");
const history = require("../extension/leetcode-history/session-history");
const DbStore = require("../db-store");
const { createEmptyState } = require("../state-v5");
const { loadStudyCatalog } = require("../study-catalog");

const problem = { slug: "fizz-buzz", title: "Fizz Buzz", reportedSubmissions: 4 };
const capturedAt = "2026-12-07T12:00:00Z";

test("captures date, verdict, and submission identity while dropping unrelated fields", () => {
  const entry = history.fromDetails(problem, [
    { date: "2026-12-01", result: "Wrong Answer", id: "123", at: "2026-12-02T02:00:00Z", code: "private source" },
    { date: "2026-12-02", result: "Wrong Answer" },
    { date: "2026-12-02", result: "Wrong Answer" },
    { date: "2026-12-02", result: "Accepted" },
  ], { complete: true, capturedAt });
  assert.equal(entry.coverage, "complete");
  assert.equal(entry.lastSubmitted, "2026-12-02");
  assert.deepEqual(entry.submissions, [
    { date: "2026-12-02", accepted: false, result: "Wrong Answer" },
    { date: "2026-12-02", accepted: false, result: "Wrong Answer" },
    { date: "2026-12-02", accepted: true, result: "Accepted" },
    { date: "2026-12-01", accepted: false, result: "Wrong Answer", id: "123", at: "2026-12-02T02:00:00.000Z" },
  ]);
  assert.equal(entry.sessions, undefined);
  assert.equal(entry.activity, undefined);
});

const apiRow = (id, seconds, statusDisplay, lang = "python3") => ({ id, timestamp: String(seconds), statusDisplay, lang, runtime: "1 ms", memory: "1 MB", code: "private" });

test("submissions from LeetCode's list keep their IDs and exact times as a complete history", () => {
  const base = Date.parse("2026-12-02T15:00:00Z") / 1000;
  const entry = history.fromApiSubmissions(problem, [
    apiRow("11", base - 86_400 * 2, "Wrong Answer"),
    apiRow("13", base, "Accepted"),
    apiRow("12", base - 60, "Time Limit Exceeded"),
    apiRow("12", base - 60, "Time Limit Exceeded"),
    apiRow("14", base + 60, "Internal Error"),
  ], { capturedAt });
  assert.equal(entry.coverage, "complete");
  assert.equal(entry.reportedSubmissions, 4);
  assert.deepEqual(entry.submissions.map((row) => row.id), ["14", "13", "12", "11"]);
  assert.equal(entry.submissions[0].accepted, null);
  assert.equal(entry.submissions[1].at, "2026-12-02T15:00:00.000Z");
  assert.equal(entry.submissions[1].lang, "python3");
  assert.equal(entry.everAccepted, true);
  assert.equal(entry.lastAccepted, null);
  assert.equal(JSON.stringify(entry).includes("private"), false);
  assert.equal(JSON.stringify(entry).includes("runtime"), false);
});

test("rescans with submission IDs add only new submissions", () => {
  const base = Date.parse("2026-12-02T15:00:00Z") / 1000;
  const first = history.fromApiSubmissions(problem, [apiRow("1", base, "Wrong Answer"), apiRow("2", base + 60, "Wrong Answer")],
    { capturedAt: "2026-12-03T00:00:00.000Z" });
  const second = history.fromApiSubmissions(problem, [apiRow("1", base, "Wrong Answer"), apiRow("2", base + 60, "Wrong Answer"),
    apiRow("3", base + 120, "Accepted")], { capturedAt: "2026-12-04T00:00:00.000Z" });
  const [merged] = history.mergeEntries([first], [second]);
  assert.deepEqual(merged.submissions.map((row) => row.id), ["3", "2", "1"]);
  const [again] = history.mergeEntries([merged], [second]);
  assert.equal(again.submissions.length, 3);
});

test("a Progress rescan keeps the IDs of submissions that were already identified", () => {
  const base = Date.parse("2026-12-02T15:00:00Z") / 1000;
  const day = new Date(base * 1000);
  const date = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
  const identified = history.fromApiSubmissions(problem, [apiRow("1", base, "Wrong Answer"), apiRow("2", base + 60, "Accepted")],
    { capturedAt: "2026-12-03T00:00:00.000Z" });
  const progressPartial = history.fromDetails({ ...problem, reportedSubmissions: 3 }, [
    { date, result: "Wrong Answer" }, { date, result: "Wrong Answer" },
  ], { capturedAt: "2026-12-04T00:00:00.000Z" });
  const [partial] = history.mergeEntries([identified], [progressPartial]);
  assert.equal(partial.submissions.length, 3);
  assert.deepEqual(partial.submissions.filter((row) => row.id).map((row) => row.id).sort(), ["1", "2"]);
  const progressComplete = history.fromDetails({ ...problem, reportedSubmissions: 2 }, [
    { date, result: "Wrong Answer" }, { date, result: "Accepted" },
  ], { complete: true, capturedAt: "2026-12-04T00:00:00.000Z" });
  const [complete] = history.mergeEntries([identified], [progressComplete]);
  assert.equal(complete.submissions.length, 2);
  assert.deepEqual(complete.submissions.map((row) => row.id).sort(), ["1", "2"]);
});

test("daily activity is derived from date-only rows and incomplete captures remain partial", () => {
  const entry = history.fromDetails(problem, [
    { date: "2026-12-01", accepted: false },
    { date: "2026-12-01", accepted: true },
    { date: "2026-12-02", accepted: false },
    { date: "invalid", accepted: null },
  ], { complete: true, capturedAt });
  assert.equal(entry.coverage, "partial");
  assert.equal(entry.everAccepted, true);
  assert.deepEqual(history.getActivity(entry), [
    { date: "2026-12-02", submissions: 1, accepted: false },
    { date: "2026-12-01", submissions: 2, accepted: true },
  ]);
});

test("a complete capture keeps dated submissions without assuming their verdicts", () => {
  const date = "2026-12-07";
  const wrong = { date, result: "Wrong Answer" };
  const unknown = { date, accepted: null };
  const entry = history.fromDetails(problem, [wrong, wrong, unknown, unknown], { complete: true, capturedAt });
  assert.equal(entry.coverage, "complete");
  assert.equal(entry.everAccepted, null);
  assert.deepEqual(entry.submissions.slice(2), [unknown, unknown]);
  assert.deepEqual(history.getActivity(entry), [{ date, submissions: 4, accepted: false }]);
});

test("acceptance history is separate from the last verdict and survives a partial re-import", () => {
  const latestFailed = { ...problem, reportedSubmissions: 1, lastAccepted: false };
  const summary = history.fromDetails(latestFailed, [], { capturedAt });
  assert.equal(summary.everAccepted, null);
  assert.equal(history.fromDetails(latestFailed, [{ date: "2026-12-01", accepted: false }], {
    complete: true, capturedAt,
  }).everAccepted, false);

  const solved = history.fromDetails({ ...latestFailed, everAccepted: true }, [], { capturedAt });
  const next = history.fromDetails({ ...latestFailed, reportedSubmissions: 2 }, [], {
    capturedAt: "2026-12-08T12:00:00Z",
  });
  const [merged] = history.mergeEntries([solved], [next]);
  assert.equal(merged.lastAccepted, false);
  assert.equal(merged.everAccepted, true);
  assert.equal(merged.reportedSubmissions, 2);
  assert.equal(history.normalizeEntry({ ...summary, lastAccepted: true }).everAccepted, true);
});

test("partial scans preserve same-day multiplicity without summing repeat observations", () => {
  const failed = { date: "2026-12-07", result: "Wrong Answer" };
  const accepted = { date: "2026-12-07", result: "Accepted" };
  const scan = (rows, time) => history.fromDetails(problem, rows, { capturedAt: time });
  const earlier = scan([failed, accepted, failed], capturedAt);
  assert.deepEqual(history.mergeEntries([earlier], [earlier]), [earlier]);

  const partial = scan([failed, accepted], "2026-12-08T12:00:00Z");
  const [saved] = history.mergeEntries([earlier], [partial]);
  assert.deepEqual(saved.submissions, earlier.submissions);
  assert.equal(saved.coverage, "partial");
  assert.deepEqual(history.mergeEntries([saved], [partial]), [saved]);

  const repeated = scan([failed, failed, failed, accepted], "2026-12-09T12:00:00Z");
  const [expanded] = history.mergeEntries([saved], [repeated]);
  assert.deepEqual(expanded.submissions, repeated.submissions);
  assert.deepEqual(history.mergeEntries([expanded], [repeated]), [expanded]);
});

test("a newer complete scan replaces older rows and an incomplete scan retains earlier details", () => {
  const summary = { ...problem, reportedSubmissions: 2, lastSubmitted: "2026-12-02", lastAccepted: true };
  const confirmed = history.fromDetails(summary, [
    { at: "2026-12-02T12:00:00Z", accepted: true },
    { at: "2026-12-01T12:00:00Z", accepted: false },
  ], { complete: true, capturedAt });
  const unchanged = history.fromDetails(summary, [], { capturedAt: "2026-12-08T12:00:00Z" });
  assert.equal(history.mergeEntries([confirmed], [unchanged])[0].coverage, "complete");

  const updated = history.fromDetails({ ...summary, lastSubmitted: "2026-12-08", reportedSubmissions: 3 }, [], {
    capturedAt: "2026-12-08T12:00:00Z",
  });
  const [saved] = history.mergeEntries([confirmed], [updated]);
  assert.equal(saved.coverage, "partial");
  assert.deepEqual(saved.submissions, confirmed.submissions);
  const replacement = history.fromDetails(updated, [
    { date: "2026-12-08", accepted: true }, { date: "2026-12-08", accepted: false }, { date: "2026-12-08", accepted: false },
  ], { complete: true, capturedAt: "2026-12-09T12:00:00Z" });
  assert.deepEqual(history.mergeEntries([saved], [replacement]), [replacement]);
});

test("partial scans preserve literal verdicts without duplicating generic older observations", () => {
  const date = "2026-12-06";
  const old = history.fromDetails(problem, [
    { date, accepted: false }, { date, result: "Wrong Answer" },
  ], { capturedAt });
  const current = history.fromDetails(problem, [
    { date, result: "Runtime Error" }, { date, result: "Wrong Answer" },
  ], { capturedAt: "2026-12-08T12:00:00Z" });
  const [saved] = history.mergeEntries([old], [current]);
  assert.deepEqual(saved.submissions, [
    { date, accepted: false, result: "Runtime Error" }, { date, accepted: false, result: "Wrong Answer" },
  ]);
  assert.deepEqual(history.mergeEntries([saved], [current]), [saved]);
  const unlabeled = history.fromDetails(problem, [{ date, accepted: false }], {
    capturedAt: "2026-12-09T12:00:00Z",
  });
  assert.deepEqual(history.mergeEntries([saved], [unlabeled])[0].submissions, saved.submissions);
});

test("partial scans reconcile unavailable verdicts without adding duplicate submissions", () => {
  const date = "2026-12-07";
  const wrong = { date, accepted: false, result: "Wrong Answer" };
  const accepted = { date, accepted: true, result: "Accepted" };
  const unknown = { date, accepted: null };
  const older = history.fromDetails(problem, [wrong, unknown, unknown], { capturedAt });
  const newer = history.fromDetails(problem, [wrong, accepted], { capturedAt: "2026-12-08T12:00:00Z" });
  const [saved] = history.mergeEntries([older], [newer]);
  assert.equal(saved.everAccepted, true);
  assert.deepEqual(saved.submissions, [wrong, accepted, unknown]);
  assert.deepEqual(history.mergeEntries([saved], [newer]), [saved]);
});

test("merged legacy activity cannot certify conflicting individual submissions as complete", () => {
  const summary = { ...problem, reportedSubmissions: 2, lastSubmitted: "2026-12-01", lastAccepted: true };
  const legacy = history.normalizeEntry({ ...summary, capturedAt, coverage: "complete", activity: [
    { date: "2026-12-01", submissions: 2, accepted: true },
  ] });
  const partial = history.fromDetails(summary, [
    { date: "2026-12-01", result: "Accepted" }, { date: "2026-11-01", result: "Wrong Answer" },
  ], { capturedAt: "2026-12-08T12:00:00Z" });
  const [saved] = history.mergeEntries([legacy], [partial]);
  assert.equal(saved.coverage, "partial");
  assert.equal(history.getActivity(saved).reduce((total, day) => total + day.submissions, 0), 3);
  assert.equal(history.normalizeEntry({ ...saved, coverage: "complete" }).coverage, "partial");
});

test("older untagged captures keep dates, counts, and acceptance evidence", () => {
  const [entry] = history.fromLegacyRows([
    { ...problem, date: "2026-11-21", result: "Accepted", submissions: 3 },
    { ...problem, date: "2026-11-22", result: "Wrong Answer", submissions: 1 },
  ], capturedAt);
  assert.equal(entry.reportedSubmissions, 4);
  assert.equal(entry.everAccepted, true);
  assert.equal(entry.lastAccepted, false);
  assert.deepEqual(entry.activity, [
    { date: "2026-11-22", submissions: 1, accepted: false },
    { date: "2026-11-21", submissions: 3, accepted: true },
  ]);
  assert.deepEqual(entry.submissions, []);
});

test("an ambiguous legacy Progress summary keeps its date and total without attributing every submission to that day", () => {
  const [entry] = history.fromLegacyRows([
    { ...problem, date: "2026-11-21", result: "Wrong Answer", submissions: 50 },
  ], capturedAt);
  assert.equal(entry.lastSubmitted, "2026-11-21");
  assert.equal(entry.reportedSubmissions, 50);
  assert.equal(entry.everAccepted, null);
  assert.equal(entry.lastAccepted, false);
  assert.equal(entry.coverage, "summary");
  assert.deepEqual(history.getActivity(entry), []);

  const [confirmedDay] = history.fromLegacyRows([
    { ...problem, date: "2026-11-21", result: "Accepted", submissions: 2, observation: "submission-day" },
  ], capturedAt);
  assert.equal(confirmedDay.everAccepted, true);
  assert.deepEqual(confirmedDay.activity, [{ date: "2026-11-21", submissions: 2, accepted: true }]);
});

test("older summaries and timed records survive a rescan without becoming individual submissions", () => {
  const date = "2026-12-01";
  const sessions = [{ startedAt: `${date}T12:00:00.000Z`, endedAt: `${date}T13:00:00.000Z`, submissions: 4, outcome: "accepted" }];
  const activity = [{ date, submissions: 4, accepted: true }];
  const legacy = history.normalizeEntry({ ...problem, coverage: "complete", capturedAt, activity, sessions });
  const partial = history.fromDetails(problem, [{ date, accepted: true }], { capturedAt: "2026-12-08T12:00:00Z" });
  const [saved] = history.mergeEntries([legacy], [partial]);
  assert.deepEqual(saved.sessions, sessions);
  assert.deepEqual(saved.submissions, partial.submissions);
  assert.deepEqual(history.getActivity(saved), activity);
  assert.equal(saved.coverage, "partial");
});

test("the shared catalog deduplicates a canonical URL without sharing private activity", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`
      CREATE TABLE users (id INTEGER PRIMARY KEY);
      INSERT INTO users VALUES (1),(2);
      CREATE TABLE tracker_state (
        user_id INTEGER PRIMARY KEY, version INTEGER, revision INTEGER, state_json TEXT, saved_at TEXT
      );
      CREATE TABLE state_backups (
        id INTEGER PRIMARY KEY, user_id INTEGER, revision INTEGER, state_json TEXT, created_at TEXT, reason TEXT
      );
    `);
    DbStore.ensureNormalizedSchema(db);
    const catalog = loadStudyCatalog();
    // A premium problem: it is not in the built-in catalog, so it goes to the shared table.
    const shared = { ...problem, slug: "one-edit-distance", url: "https://example.test/private", title: "One Edit Distance" };
    const alice = history.fromDetails(shared, [{ date: "2026-12-01", accepted: true }], { capturedAt });
    const bob = history.fromDetails(shared, [{ date: "2026-12-03", accepted: false }], { capturedAt });
    assert.equal(DbStore.saveUserState(db, 1, { ...createEmptyState(), leetcodeImportHistory: [alice] }, { catalog }).status, 200);
    assert.equal(DbStore.saveUserState(db, 2, { ...createEmptyState(), leetcodeImportHistory: [bob] }, { catalog }).status, 200);
    const rows = db.prepare("SELECT slug, title, url FROM leetcode_catalog").all().map((row) => ({ ...row }));
    assert.deepEqual(rows, [{ slug: "one-edit-distance", title: "One Edit Distance", url: "https://leetcode.com/problems/one-edit-distance/" }]);
    for (const [id, user] of [[1, alice], [2, bob]]) {
      const state = DbStore.hydrateUserState(db, id, { catalog });
      assert.deepEqual(state.leetcodeImportHistory, [user]);
      assert.deepEqual(state.problems, []);
      assert.deepEqual(state.sessions, []);
    }
  } finally {
    db.close();
  }
});
