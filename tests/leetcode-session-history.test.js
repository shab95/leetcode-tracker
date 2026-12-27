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

function createImportTestDatabase() {
  const db = new DatabaseSync(":memory:");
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
  return db;
}

test("a repeated scan keeps eight graded reps intact and the two missed titles import-only", (t) => {
  const db = createImportTestDatabase();
  t.after(() => db.close());
  const catalog = loadStudyCatalog();
  const plans = catalog.catalog.filter((plan) => !plan.premium && !plan.extended).slice(0, 10);
  const day = (i) => `2026-12-${String(i + 1).padStart(2, "0")}`;
  const problems = plans.slice(0, 8).map((plan, i) => ({
    ...plan, id: plan.slug, titleSlug: plan.slug, stage: 1,
    reviewHistory: [{
      id: `grade-${i}`, attemptId: `attempt-${i}`, date: day(i), occurredAt: `${day(i)}T15:06:00Z`,
      startedAt: `${day(i)}T15:00:00Z`, attemptEndedAt: `${day(i)}T15:05:00Z`,
      grade: "green", backfilled: false, assistance: i === 0 ? "hint" : "none", solutionQuality: "expected", note: `rep ${i}`,
    }],
  }));
  const save = (state) => {
    assert.equal(DbStore.saveUserState(db, 1, state, { catalog }).status, 200);
    return DbStore.hydrateUserState(db, 1, { catalog });
  };
  const pick = (state) => require("../recommendation-engine").recommendNextRepV4({
    state, today: "2026-12-13", now: "2026-12-13T17:00:00Z", catalog: catalog.catalog, studyListScope: "auto",
  }).public?.problemId;
  const original = save({ ...createEmptyState(), problems });
  const baseline = pick(original);
  assert.ok(baseline);
  let state = original;
  for (const capturedAt of ["2026-12-11T17:00:00Z", "2026-12-12T17:00:00Z"]) {
    const scan = plans.map((plan, i) => history.fromApiSubmissions(plan, [
      apiRow(String(1000 + 2 * i), Date.parse(`${day(i)}T15:01:00Z`) / 1000, "Wrong Answer"),
      apiRow(String(1001 + 2 * i), Date.parse(`${day(i)}T15:02:00Z`) / 1000, "Accepted"),
    ], { capturedAt }));
    state = save({ ...state, leetcodeImportHistory: history.mergeEntries(state.leetcodeImportHistory, scan) });
    const ids = state.leetcodeImportHistory.flatMap((entry) => entry.submissions.map((row) => row.id));
    assert.equal(ids.length, 20);
    assert.equal(new Set(ids).size, 20);
    assert.deepEqual(state.problems.map((p) => p.reviewHistory), original.problems.map((p) => p.reviewHistory));
    assert.equal(state.problems.length, 8);
    assert.deepEqual(state.sessions, original.sessions);
    const logged = new Set(state.problems.map((p) => p.titleSlug));
    assert.deepEqual(state.leetcodeImportHistory.filter((entry) => !logged.has(entry.slug)).map((entry) => entry.slug).sort(),
      plans.slice(8).map((plan) => plan.slug).sort());
    assert.equal(pick(state), baseline);
  }
});

test("the shared catalog deduplicates a canonical URL without sharing private activity", () => {
  const db = createImportTestDatabase();
  try {
    const catalog = loadStudyCatalog();
    // A problem newer than the built-in catalog, so it goes to the shared table.
    const shared = { ...problem, slug: "a-brand-new-problem", url: "https://example.test/private", title: "A Brand New Problem" };
    const alice = history.fromDetails(shared, [{ date: "2026-12-01", accepted: true }], { capturedAt });
    const bob = history.fromDetails(shared, [{ date: "2026-12-03", accepted: false }], { capturedAt });
    assert.equal(DbStore.saveUserState(db, 1, { ...createEmptyState(), leetcodeImportHistory: [alice] }, { catalog }).status, 200);
    assert.equal(DbStore.saveUserState(db, 2, { ...createEmptyState(), leetcodeImportHistory: [bob] }, { catalog }).status, 200);
    const rows = db.prepare("SELECT slug, title, url FROM leetcode_catalog").all().map((row) => ({ ...row }));
    assert.deepEqual(rows, [{ slug: "a-brand-new-problem", title: "A Brand New Problem", url: "https://leetcode.com/problems/a-brand-new-problem/" }]);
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

test("an incomplete API rescan retains a missing acceptance and never duplicates IDs", () => {
  const first = history.fromApiSubmissions(problem, [apiRow("1", 1701000200, "Accepted"), apiRow("2", 1701000400, "Wrong Answer")], { capturedAt });
  const next = history.fromApiSubmissions(problem, [
    apiRow("1", null, "Accepted"), apiRow("2", 1701000400, "Internal Error"), apiRow("3", 1701000600, "Runtime Error"),
  ], { capturedAt: "2026-12-08T00:00:00Z" });
  assert.equal(next.coverage, "partial");
  assert.equal(next.reportedSubmissions, 3);
  const [merged] = history.mergeEntries([first], [next]);
  assert.equal(merged.coverage, "partial");
  assert.deepEqual(merged.submissions.map((row) => [row.id, row.result]), [["3", "Runtime Error"], ["2", "Wrong Answer"], ["1", "Accepted"]]);
  assert.equal(merged.everAccepted, true);
  assert.equal(merged.lastAccepted, false);
  assert.deepEqual(history.mergeEntries([merged], [next]), [merged]);
  assert.deepEqual(history.mergeEntries([next], [first]), [merged]);
});

test("shorter complete snapshots cannot erase verified submissions or regress last activity", () => {
  const first = history.fromApiSubmissions(problem, [apiRow("1", 1701000200, "Wrong Answer"), apiRow("2", 1701900400, "Accepted")], { capturedAt });
  const shorter = history.fromApiSubmissions(problem, [apiRow("1", 1701000200, "Wrong Answer")],
    { capturedAt: "2026-12-08T00:00:00Z" });
  const [merged] = history.mergeEntries([first], [shorter]);
  assert.deepEqual(merged.submissions, first.submissions);
  assert.equal(merged.coverage, "partial");
  assert.equal(merged.lastSubmitted, first.lastSubmitted);
  assert.equal(merged.lastAccepted, true);
  assert.deepEqual(history.mergeEntries([merged], [shorter]), [merged]);
  const fallback = history.fromDetails({ ...problem, reportedSubmissions: 1 }, [{ date: first.submissions[1].date, result: "Wrong Answer" }],
    { capturedAt: "2026-12-09T00:00:00Z", complete: true });
  assert.deepEqual(history.mergeEntries([merged], [fallback])[0].submissions, first.submissions);
});

test("a shorter complete Progress page cannot erase anonymous same-day submissions", () => {
  const failed = { date: "2026-12-01", result: "Wrong Answer" };
  const solved = { date: "2026-12-02", result: "Accepted" };
  const old = history.fromDetails({ ...problem, reportedSubmissions: 3, lastAccepted: true }, [failed, failed, solved],
    { complete: true, capturedAt });
  const shorter = history.fromDetails({ ...problem, reportedSubmissions: 1, lastAccepted: false }, [failed],
    { complete: true, capturedAt: "2026-12-08T00:00:00Z" });
  const [saved] = history.mergeEntries([old], [shorter]);
  assert.equal(saved.coverage, "partial");
  assert.deepEqual(saved.submissions, old.submissions);
  assert.equal(saved.lastAccepted, true);
  assert.deepEqual(history.mergeEntries([saved], [shorter]), [saved]);
});

test("the same ID moving across local dates is one event with the improved verdict", () => {
  const old = history.fromApiSubmissions(problem, [apiRow("9", 1701000200, "Unavailable")], { capturedAt });
  const updated = history.fromApiSubmissions(problem, [apiRow("9", 1701000200, "Accepted")], { capturedAt: "2026-12-08T00:00:00Z" });
  updated.submissions[0].date = "2023-11-27";
  const [saved] = history.mergeEntries([old], [updated]);
  assert.equal(saved.submissions.length, 1);
  assert.equal(saved.submissions[0].date, old.submissions[0].date);
  assert.equal(saved.submissions[0].result, "Accepted");
  assert.equal(saved.lastAccepted, true);
});

test("a shifted Progress day cannot duplicate an exact solve or create an ungraded day", () => {
  const plan = { ...problem, reportedSubmissions: 1 };
  const timed = history.fromDetails(plan, [
    { date: "2026-12-01", at: "2026-12-02T02:00:00Z", id: "11", result: "Accepted" },
  ], { complete: true, capturedAt });
  const fallback = history.fromDetails(plan, [{ date: "2026-12-02", result: "Accepted" }],
    { complete: true, capturedAt: "2026-12-08T10:00:00Z" });
  const [merged] = history.mergeEntries([timed], [fallback]);
  assert.deepEqual(merged.submissions, timed.submissions);
  assert.equal(merged.lastSubmitted, "2026-12-01");
  assert.equal(merged.lastAccepted, true);
  const polluted = { ...fallback, coverage: "partial", submissions: [...fallback.submissions, ...timed.submissions] };
  const full = { ...timed, capturedAt: "2026-12-09T10:00:00Z" };
  const [repaired] = history.mergeEntries([polluted], [full]);
  assert.deepEqual(repaired.submissions, timed.submissions);
  assert.equal(repaired.lastSubmitted, "2026-12-01");
  assert.deepEqual(history.mergeEntries([repaired], [full]), [repaired]);
  const state = { problems: [{ titleSlug: plan.slug, reviewHistory: [{ date: "2026-12-01", grade: "red" }] }],
    leetcodeImportHistory: [repaired] };
  assert.equal(require("../recommendation-engine").v4ImportExposure({ state, today: "2026-12-10" }).summary.covered, 1);

  // A real second submission, different verdict, or distinct ID must survive.
  const more = { ...fallback, reportedSubmissions: 2, submissions: [...fallback.submissions, ...fallback.submissions] };
  const [extra] = history.mergeEntries([timed], [more]);
  assert.equal(extra.submissions.length, 2);
  assert.equal(extra.submissions.filter((row) => row.id).length, 1);
  for (const row of [{ result: "Wrong Answer" }, { id: "12" }]) {
    const other = { ...fallback, submissions: [{ ...fallback.submissions[0], ...row }] };
    assert.equal(history.mergeEntries([timed], [other])[0].submissions.length, 2);
  }
});

test("a full scan with IDs removes date-only copies, including ones without a verdict", () => {
  const plan = { ...problem, reportedSubmissions: 1, lastAccepted: true };
  const exact = (at) => history.fromDetails(plan, [{ date: "2026-12-15", at: "2026-12-15T16:00:00Z", id: "100", result: "Accepted" }],
    { complete: true, capturedAt: at });
  const progress = (row) => history.fromDetails(plan, [row], { complete: true, capturedAt: "2026-12-18T10:00:00Z" });
  for (const row of [
    { date: "2026-12-16", accepted: null }, { date: "2026-12-17", accepted: null },
    { date: "2026-12-16", result: "Accepted" }, { date: "2026-12-17", accepted: true },
  ]) {
    const older = exact("2026-12-17T10:00:00Z");
    const later = exact("2026-12-19T10:00:00Z");
    // Repairs history an earlier version already saved with the extra row.
    const saved = { ...older, coverage: "partial", capturedAt: "2026-12-18T10:00:00Z", submissions: [...older.submissions, row] };
    for (const current of [[saved], history.mergeEntries([older], [progress(row)])]) {
      const repaired = history.mergeEntries(current, [later]);
      assert.deepEqual(repaired, [later]);
      assert.deepEqual(history.mergeEntries(repaired, [later]), repaired);
    }
  }
  const missing = history.fromDetails(plan, [{ date: "2026-12-15", at: "2026-12-15T16:00:00Z", id: "100", accepted: null }],
    { complete: true, capturedAt: "2026-12-19T10:00:00Z" });
  const [filled] = history.mergeEntries([progress({ date: "2026-12-16", result: "Accepted" })], [missing]);
  assert.deepEqual(filled.submissions.map((row) => [row.id, row.result]), [["100", "Accepted"]]);
});

test("a shorter list with IDs keeps saved rows it cannot explain", () => {
  const old = history.fromDetails({ ...problem, reportedSubmissions: 3 }, [
    { date: "2026-01-05", result: "Accepted" }, { date: "2026-01-04", result: "Wrong Answer" }, { date: "2026-12-16", result: "Accepted" },
  ], { complete: true, capturedAt: "2026-12-17T10:00:00Z" });
  const listed = history.fromDetails({ ...problem, reportedSubmissions: 1 },
    [{ date: "2026-12-15", at: "2026-12-15T16:00:00Z", id: "100", result: "Accepted" }],
    { complete: true, capturedAt: "2026-12-19T10:00:00Z" });
  const [saved] = history.mergeEntries([old], [listed]);
  assert.deepEqual(saved.submissions.map((row) => [row.date, row.id]),
    [["2026-12-15", "100"], ["2026-01-05", undefined], ["2026-01-04", undefined]]);
});

test("the last result follows exact times across time zones and is never guessed", () => {
  const plan = (reportedSubmissions) => ({ ...problem, reportedSubmissions });
  const tokyo = history.fromDetails(plan(1), [{ id: "1", at: "2026-12-16T02:00:00Z", date: "2026-12-16", result: "Wrong Answer" }],
    { complete: true, capturedAt: "2026-12-16T03:00:00Z" });
  const la = history.fromDetails(plan(2), [
    { id: "2", at: "2026-12-16T05:00:00Z", date: "2026-12-15", result: "Accepted" },
    { id: "1", at: "2026-12-16T02:00:00Z", date: "2026-12-15", result: "Wrong Answer" },
  ], { complete: true, capturedAt: "2026-12-16T06:00:00Z" });
  assert.equal(history.mergeEntries([tokyo], [la])[0].lastAccepted, true);
  const unread = history.fromApiSubmissions(problem, [apiRow("1", 1701000200, "Accepted"), apiRow("2", "bad", "Wrong Answer")], { capturedAt });
  const once = history.mergeEntries([], [unread]);
  assert.equal(once[0].lastAccepted, null);
  assert.deepEqual(history.mergeEntries(once, [unread]), once);
});

test("mixed scans of the same submissions always settle on exactly those submissions", () => {
  let seed = 20261221;
  const random = (n) => { seed = (seed * 1664525 + 1013904223) >>> 0; return Math.floor(seed / 2 ** 32 * n); };
  const zones = [-12, -5, 0, 9, 14];
  const day = (at, zone) => new Date(at + zone * 3600000).toISOString().slice(0, 10);
  for (let run = 0; run < 400; run++) {
    const events = Array.from({ length: 1 + random(6) }, () => Date.UTC(2026, 10, 20) + random(360) * 3600000).sort((a, b) => a - b)
      .map((at, index) => ({ id: String(1000 + index), at: at + index * 1000, result: ["Accepted", "Wrong Answer"][random(2)] }));
    const exact = (list, at) => {
      const zone = zones[random(5)];
      return history.fromDetails({ ...problem, reportedSubmissions: list.length }, list.map((row) =>
        ({ ...row, at: new Date(row.at).toISOString(), date: day(row.at, zone) })), { complete: true, capturedAt: new Date(at).toISOString() });
    };
    const progress = (list, at) => {
      const zone = zones[random(5)];
      return history.fromDetails({ ...problem, reportedSubmissions: list.length }, list.map((row) => ({
        date: day(row.at + random(2) * 86400000, zone), ...(random(4) ? { result: row.result } : { accepted: null }),
      })), { complete: true, capturedAt: new Date(at).toISOString() });
    };
    let saved = [];
    for (let scan = 1; scan <= 3; scan++) {
      const list = events.slice(0, Math.ceil(events.length * scan / 3));
      saved = history.mergeEntries(saved, [(random(2) ? exact : progress)(list, Date.UTC(2026, 11, 8 + scan))]);
      assert.ok(saved[0].submissions.length >= list.length);
    }
    const full = exact(events, Date.UTC(2026, 11, 20));
    const settled = history.mergeEntries(saved, [full]);
    assert.deepEqual(settled[0].submissions.map((row) => row.id).sort(), events.map((row) => row.id));
    assert.equal(settled[0].lastAccepted, events.at(-1).result === "Accepted");
    assert.deepEqual(history.mergeEntries(settled, [full]), settled);
  }
});

test("repeating a partial Progress scan from another time zone never adds a copy", () => {
  const list = [["1000", "2026-12-15T05:00:00Z", "Accepted"], ["1001", "2026-12-17T05:00:00Z", "Runtime Error"], ["1002", "2026-12-19T05:00:00Z", "Wrong Answer"]];
  const exact = history.fromApiSubmissions(problem, list.map(([id, at, statusDisplay]) => ({ id, timestamp: Date.parse(at) / 1000, statusDisplay })),
    { capturedAt: "2026-12-20T00:00:00Z" });
  // The same three submissions read in Hawaii, where each date is a day earlier, with rows missing.
  const progress = (rows) => history.fromDetails({ ...problem, reportedSubmissions: 3 },
    rows.map(([date, result]) => ({ date, result })), { capturedAt: "2026-12-20T01:00:00Z" });
  for (const rows of [[["2026-12-16", "Runtime Error"]], [["2026-12-16", "Runtime Error"], ["2026-12-18", "Wrong Answer"]]]) {
    let saved = history.mergeEntries([exact], [progress(rows)]);
    for (let scan = 0; scan < 3; scan += 1) saved = history.mergeEntries(saved, [progress(rows)]);
    assert.deepEqual(saved[0].submissions, exact.submissions);
    assert.equal(saved[0].coverage, "complete");
  }
  // A fourth submission is still added.
  const more = history.fromDetails({ ...problem, reportedSubmissions: 4 }, [{ date: "2026-12-19", result: "Accepted" }], { capturedAt: "2026-12-20T02:00:00Z" });
  assert.equal(history.mergeEntries([exact], [more])[0].submissions.length, 4);
});

test("removing imported history persists an empty list and a stale tab cannot restore it", (t) => {
  const db = createImportTestDatabase();
  t.after(() => db.close());
  const catalog = loadStudyCatalog();
  const hydrate = () => DbStore.hydrateUserState(db, 1, { catalog });
  const entry = history.fromDetails(problem, [{ date: "2026-12-01", accepted: true }], { capturedAt });
  assert.equal(DbStore.saveUserState(db, 1, { ...createEmptyState(), leetcodeImportHistory: [entry] }, { catalog }).status, 200);
  const stale = hydrate();
  assert.equal(DbStore.saveUserState(db, 1, { ...stale, leetcodeImportHistory: [] }, { catalog }).status, 200);
  assert.deepEqual(hydrate().leetcodeImportHistory, []);
  assert.equal(DbStore.saveUserState(db, 1, stale, { catalog }).status, 409);
  assert.deepEqual(hydrate().leetcodeImportHistory, []);
  // A later unrelated save round-trips the empty list.
  assert.equal(DbStore.saveUserState(db, 1, hydrate(), { catalog }).status, 200);
  assert.deepEqual(hydrate().leetcodeImportHistory, []);
  // The rolling backup still holds what was removed.
  const backups = db.prepare("SELECT state_json FROM state_backups").all();
  assert.ok(backups.some((row) => require("../backup-codec").decodeBackup(row.state_json).leetcodeImportHistory?.length === 1));
});

// Date-only Progress rows, read in whichever time zone the browser was in.
const scanOf = (total, rows, hour, complete = rows.length === total) => history.fromDetails(
  { ...problem, reportedSubmissions: total, lastSubmitted: `2026-12-${rows.map(([day]) => day).sort().at(-1)}` },
  rows.map(([day, result, id]) => ({ date: `2026-12-${day}`, ...(result ? { result } : { accepted: null }),
    ...(id ? { id, at: `2026-12-${day}T12:00:00Z` } : {}) })),
  { complete, capturedAt: `2026-12-20T${String(hour).padStart(2, "0")}:00:00Z` });
const rowsOf = (entries) => entries[0].submissions.map((row) => [row.date.slice(8), row.result || row.accepted, row.id].filter((v) => v !== undefined).join(" ")).sort();

test("alternating time zones never adds copies of date-only rows", () => {
  for (const total of [3, 5]) {
    const here = [["09", "Wrong Answer"], ["10", "Wrong Answer"], ["11", "Accepted"]];
    const there = [["10", "Wrong Answer"], ["11", "Wrong Answer"], ["12", "Accepted"]];
    let saved = history.mergeEntries([], [scanOf(total, here, 1)]);
    for (let hour = 2; hour < 8; hour++) {
      saved = history.mergeEntries(saved, [scanOf(total, hour % 2 ? here : there, hour)]);
      assert.equal(saved[0].submissions.length, 3);
      assert.deepEqual(history.mergeEntries(saved, [scanOf(total, hour % 2 ? here : there, hour)]), saved);
    }
    // A partial read keeps the saved dates, including the last-submitted date.
    if (total === 5) {
      assert.deepEqual(rowsOf(saved), rowsOf(history.mergeEntries([], [scanOf(total, here, 1)])));
      assert.equal(saved[0].lastSubmitted, "2026-12-11");
    }
  }
});

test("genuine same-day and adjacent-day submissions are not collapsed", () => {
  const rows = [["09", "Wrong Answer"], ["09", "Wrong Answer"], ["10", "Wrong Answer"], ["11", "Wrong Answer"]];
  const once = history.mergeEntries([], [scanOf(4, rows, 1)]);
  assert.equal(once[0].submissions.length, 4);
  assert.equal(history.mergeEntries(once, [scanOf(4, rows, 2)])[0].submissions.length, 4);
  // A grown total leaves room for both rows, two days apart or on the same verdict.
  const [merged] = history.mergeEntries([scanOf(2, [["09", "Wrong Answer"]], 1)], [scanOf(3, [["10", "Wrong Answer"]], 2)]);
  assert.equal(merged.submissions.length, 2);
  assert.equal(history.mergeEntries([scanOf(3, [["09", "Wrong Answer"]], 1)],
    [scanOf(3, [["11", "Wrong Answer"]], 2)])[0].submissions.length, 2);
  // Without a reported total nothing shows the rows are copies, so both stay.
  assert.equal(history.mergeEntries([scanOf(0, [["09", "Wrong Answer"]], 1)],
    [scanOf(0, [["10", "Wrong Answer"]], 2)])[0].submissions.length, 2);
});

test("a new submission after shifted dates is kept", () => {
  const old = scanOf(2, [["09", "Wrong Answer"], ["10", "Wrong Answer"]], 1);
  const next = scanOf(3, [["10", "Wrong Answer"], ["11", "Wrong Answer"], ["15", "Accepted"]], 2);
  const [saved] = history.mergeEntries([old], [next]);
  assert.equal(saved.submissions.length, 3);
  assert.equal(saved.lastSubmitted, "2026-12-15");
  assert.equal(saved.everAccepted, true);
});

test("rows with missing IDs or verdicts fold into their copies without losing IDs or acceptances", () => {
  const known = scanOf(3, [["09", "Wrong Answer", "1"], ["10", null, "2"], ["10", "Accepted"]], 1);
  const next = scanOf(3, [["10", "Wrong Answer"], ["11", "Accepted"], ["11", null]], 2);
  const [saved] = history.mergeEntries([known], [next]);
  assert.equal(saved.submissions.length, 3);
  assert.deepEqual(saved.submissions.map((row) => row.id).filter(Boolean).sort(), ["1", "2"]);
  assert.equal(saved.submissions.filter((row) => row.accepted).length, 1);
  const [verdict] = history.mergeEntries([scanOf(2, [["09", null]], 1)], [scanOf(2, [["10", "Accepted"]], 2)]);
  assert.deepEqual(rowsOf([verdict]), ["09 Accepted"]);
});
