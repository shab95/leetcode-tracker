const assert = require("node:assert/strict");
const { test } = require("node:test");
const { DatabaseSync } = require("node:sqlite");
const history = require("../extension/leetcode-history/session-history");
const DbStore = require("../db-store");
const { createEmptyState } = require("../state-v5");
const { loadStudyCatalog } = require("../study-catalog");

const problem = { slug: "fizz-buzz", title: "Fizz Buzz", reportedSubmissions: 4 };
const capturedAt = "2026-12-07T12:00:00Z";

test("sessions roll over only after a gap greater than 24 hours", () => {
  const entry = history.fromDetails(problem, [
    { at: "2026-12-01T20:00:00Z", id: "123" },
    { at: "2026-12-02T20:00:00Z" },
    { at: "2026-12-03T20:00:00Z", accepted: true },
    { at: "2026-12-04T20:00:00.001Z" },
    { at: "2026-12-01T20:00:00Z", id: "123" },
  ], { complete: true, capturedAt });
  assert.deepEqual(entry.sessions.map(({ submissions, outcome }) => [submissions, outcome]),
    [[3, "accepted"], [1, "no-acceptance"]]);
  assert.equal(JSON.stringify(entry).includes("123"), false);
});

test("date-only rows and interrupted scans do not invent timed sessions", () => {
  const dateOnly = history.fromDetails(problem, [
    { date: "2026-12-01" },
    { date: "2026-12-01", accepted: true },
    { date: "2026-12-02" },
  ], { complete: true, capturedAt });
  assert.equal(dateOnly.sessions.length, 0);
  assert.equal(dateOnly.everAccepted, true);
  assert.deepEqual(dateOnly.activity[1], { date: "2026-12-01", submissions: 2, accepted: true });
  const partial = history.fromDetails(problem, [{ at: "2026-12-01T20:00:00Z" }], { capturedAt });
  assert.equal(partial.coverage, "partial");
  assert.deepEqual(partial.sessions, []);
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

test("a later full scan can close a session while partial scans preserve prior timed evidence", () => {
  const start = { at: "2026-12-07T10:00:00Z" };
  const first = history.fromDetails(problem, [start], { complete: true, capturedAt });
  assert.equal(first.sessions[0].outcome, "unknown");
  const later = history.fromDetails(problem, [
    start, { at: "2026-12-07T14:00:00Z", accepted: true },
  ], { complete: true, capturedAt: "2026-12-07T15:00:00Z" });
  const partial = history.fromDetails(problem, [
    { date: "2026-12-07", accepted: true },
  ], { capturedAt: "2026-12-07T18:00:00Z" });
  const [saved] = history.mergeEntries([first], [later, partial]);
  assert.equal(saved.sessions[0].outcome, "accepted");
  assert.equal(saved.coverage, "partial");
  assert.equal(saved.sessions[0].submissions, 2);
  assert.deepEqual(history.mergeEntries([saved], [partial]), [saved]);
});

test("a re-import with additional undetailed submissions marks coverage partial and preserves timed sessions", () => {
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
  assert.deepEqual(saved.activity, confirmed.activity);
  assert.deepEqual(history.normalizeEntry(saved).sessions, confirmed.sessions);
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
  assert.deepEqual(entry.sessions, []);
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
  assert.deepEqual(entry.activity, []);

  const [confirmedDay] = history.fromLegacyRows([
    { ...problem, date: "2026-11-21", result: "Accepted", submissions: 2, observation: "submission-day" },
  ], capturedAt);
  assert.equal(confirmedDay.everAccepted, true);
  assert.deepEqual(confirmedDay.activity, [{ date: "2026-11-21", submissions: 2, accepted: true }]);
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
    const shared = { ...problem, url: "https://example.test/private", title: "Fizz Buzz" };
    const alice = history.fromDetails(shared, [{ date: "2026-12-01", accepted: true }], { capturedAt });
    const bob = history.fromDetails(shared, [{ date: "2026-12-03" }], { capturedAt });
    assert.equal(DbStore.saveUserState(db, 1, { ...createEmptyState(), leetcodeImportHistory: [alice] }, { catalog }).status, 200);
    assert.equal(DbStore.saveUserState(db, 2, { ...createEmptyState(), leetcodeImportHistory: [bob] }, { catalog }).status, 200);
    const rows = db.prepare("SELECT slug, title, url FROM leetcode_catalog").all().map((row) => ({ ...row }));
    assert.deepEqual(rows, [{ slug: "fizz-buzz", title: "Fizz Buzz", url: "https://leetcode.com/problems/fizz-buzz/" }]);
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
