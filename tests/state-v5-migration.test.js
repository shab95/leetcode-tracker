const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { DatabaseSync } = require("node:sqlite");

const StateV5 = require("../state-v5.js");
const DbStore = require("../db-store.js");
const { loadStudyCatalog } = require("../study-catalog.js");

const CATALOG = loadStudyCatalog();
const QA_FIXTURE_PATH = path.join(__dirname, "..", "data", "fixtures", "qa-state.json");

function createLegacyDb(dir, users) {
  const dbPath = path.join(dir, "tracker.sqlite");
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      google_sub TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      name TEXT,
      picture_url TEXT,
      is_allowed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      last_login_at TEXT NOT NULL
    );
    CREATE TABLE tracker_state (
      user_id INTEGER PRIMARY KEY,
      version INTEGER NOT NULL,
      revision INTEGER NOT NULL DEFAULT 0,
      state_json TEXT NOT NULL,
      saved_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE TABLE state_backups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      revision INTEGER NOT NULL,
      state_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      reason TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);
  for (const user of users) {
    const res = db
      .prepare("INSERT INTO users (google_sub, email, name, is_allowed, created_at, last_login_at) VALUES (?, ?, ?, 1, '2026-05-01', '2026-12-01')")
      .run(`sub-${user.email}`, user.email, user.name || "Test User");
    db.prepare("INSERT INTO tracker_state (user_id, version, revision, state_json, saved_at) VALUES (?, ?, ?, ?, ?)")
      .run(res.lastInsertRowid, user.version, user.revision, JSON.stringify(user.state), user.savedAt || "2026-12-01T12:00:00.000Z");
  }
  return { db, dbPath };
}

function heldReviewState(version) {
  return {
    version,
    revision: 0,
    sessions: [],
    problems: [{
      id: "keep-scheduled-review",
      title: "Keep Scheduled Review",
      status: "review",
      stage: 1,
      nextReview: "2026-12-04",
      currentIntervalDays: 3,
      greenStreak: 1,
      reviewHistory: [
        { id: "first", grade: "green", date: "2026-12-01", newStage: 1, intervalDays: 3, nextReview: "2026-12-04" },
        {
          id: "early", grade: "green", date: "2026-12-02", previousStage: 1, newStage: 1,
          heldForEarly: true, scheduledReview: "2026-12-04", nextReview: "2026-12-04", intervalDays: 3,
        },
      ],
    }],
  };
}

test("v5 defaults to Auto and keeps a saved study-list choice", () => {
  assert.equal(StateV5.createEmptyState().practicePlan.studyListScope, "auto");
  const state = StateV5.migrateStateToV5({
    problems: [{ id: "lc", title: "Practice title", listMemberships: ["neetcode250"] }],
  });
  assert.equal(state.practicePlan.studyListScope, "auto");
  const saved = StateV5.migrateStateToV5({
    trainingProfile: { studyListScope: "blind75" },
    practicePlan: { studyListScope: "neetcode150" },
  });
  assert.equal(saved.practicePlan.studyListScope, "neetcode150");
  assert.equal(saved.trainingProfile.studyListScope, "neetcode150");
});

test("every hosted account moves to Auto once and can choose a fixed list afterward", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tracker-auto-scope-"));
  const user = (email, scope) => ({ email, version: 4, revision: 5, state: {
    ...heldReviewState(4), practicePlan: { studyListScope: scope },
  } });
  const { db, dbPath } = createLegacyDb(dir, [user("fixed@example.test", "neetcode150"), user("auto@example.test", "auto")]);
  t.after(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  DbStore.migratePendingUsersToV5(db, dbPath, { catalog: CATALOG });
  const read = (id) => DbStore.hydrateUserState(db, id, { catalog: CATALOG });
  const previous = read(1);
  const alreadyAuto = read(2);
  assert.equal(previous.revision, 6);
  assert.equal(previous.migratedFromRevision, 5);
  assert.equal(previous.practicePlan.studyListScope, "auto");
  const alreadyV5 = { ...previous, practicePlan: { ...previous.practicePlan, studyListScope: "blind75" } };
  assert.equal(DbStore.saveUserState(db, 1, alreadyV5, { catalog: CATALOG }).status, 200);
  const beforeAuto = read(1);
  assert.equal(DbStore.applyAutoStudyScopeDefault(db), 1);
  const next = read(1);
  assert.equal(next.practicePlan.studyListScope, "auto");
  assert.equal(next.trainingProfile.studyListScope, "auto");
  assert.equal(next.practiceV2Queue, null);
  assert.equal(next.revision, previous.revision + 2);
  assert.equal(next.migratedFromRevision, previous.revision + 1);
  assert.deepEqual(next.problems, beforeAuto.problems);
  assert.deepEqual(read(2), alreadyAuto);

  next.practicePlan.studyListScope = "blind75";
  assert.equal(DbStore.saveUserState(db, 1, next, { catalog: CATALOG }).status, 200);
  assert.equal(DbStore.applyAutoStudyScopeDefault(db), 0);
  assert.equal(read(1).practicePlan.studyListScope, "blind75");
});

test("hosted migration and saves preserve colliding problems, distinct legacy reps, and unlinked activity", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tracker-v5-unlinked-"));
  const dated = { grade: "green", date: "2026-12-02" };
  const state = {
    version: 4,
    problems: [
      { id: "two-sum", title: "Two Sum", solution: { timeComplexity: "O(n)" }, reviewHistory: [{ ...dated, id: "first" }] },
      { id: "two-sum", title: "3Sum", reviewHistory: [{ ...dated, id: "second", date: "2026-12-01" }] },
    ],
    sessions: [
      { ...dated, problemId: "two-sum", title: "3Sum", occurredAt: "2026-12-02T09:00:00Z" },
      { ...dated, problemId: "two-sum", title: "3Sum", occurredAt: "2026-12-02T19:00:00Z" },
      { grade: "yellow", problemId: "two-sum", title: "3Sum", completedAt: "2026-12-03T16:00:00Z" },
      { ...dated, problemId: "two-sum", note: "Ambiguous original ID" },
      { grade: "red", problemId: "missing-title", completedAt: "2026-12-04T12:00:00Z" },
    ],
    practiceGoals: [
      { id: "known-goal", problemId: "two-sum", sourceAttemptId: "second" },
      { id: "ambiguous-goal", problemId: "two-sum" },
    ],
  };
  const { db, dbPath } = createLegacyDb(dir, [{ email: "unlinked@example.test", version: 4, revision: 3, state }]);
  t.after(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  DbStore.migratePendingUsersToV5(db, dbPath, { catalog: CATALOG });
  const read = () => DbStore.hydrateUserState(db, 1, { catalog: CATALOG });

  for (let pass = 0; pass < 2; pass += 1) {
    const current = read();
    const twoSum = current.problems.find(({ title }) => title === "Two Sum");
    const threeSum = current.problems.find(({ title }) => title === "3Sum");
    assert.notEqual(twoSum.id, threeSum.id);
    assert.equal(current.problems.length, 2);
    assert.deepEqual(twoSum.reviewHistory.map(({ id }) => id), ["first"]);
    assert.equal(twoSum.approaches.length, 1);
    assert.equal(threeSum.reviewHistory.length, 4);
    assert.deepEqual(threeSum.reviewHistory.slice(1).map(({ occurredAt }) => occurredAt), [
      "2026-12-02T09:00:00Z", "2026-12-02T19:00:00Z", "2026-12-03T16:00:00Z",
    ]);
    assert.equal(current.sessions.find(({ note }) => note === "Ambiguous original ID").problemId, "two-sum");
    assert.equal(current.sessions.find(({ problemId }) => problemId === "missing-title").grade, "red");
    assert.equal(StateV5.projectActivitySessions(current).length, 7);
    assert.equal(DbStore.hasGradedAttemptOnDate(db, 1, "2026-12-04"), true);
    assert.equal(current.practiceGoals.find(({ id }) => id === "known-goal").problemId, threeSum.id);
    assert.equal(current.practiceGoals.find(({ id }) => id === "ambiguous-goal").status, "paused");
    assert.equal(DbStore.saveUserState(db, 1, current, { catalog: CATALOG }).status, 200);
  }
});

test("an ID-less date-only copy does not add a second grade to an explicit session", () => {
  const grade = { date: "2026-12-01", grade: "green" };
  const state = StateV5.migrateStateToV5({
    version: 5,
    problems: [{ id: "two-sum", title: "Two Sum", reviewHistory: [{ ...grade, id: "first" }] }],
    sessions: [{ ...grade, problemId: "two-sum", historyEntryId: "first" }, { ...grade, problemId: "two-sum" }],
  }, { catalog: CATALOG });
  assert.deepEqual(state.problems[0].reviewHistory.map(({ id }) => id), ["first"]);
  assert.deepEqual(state.sessions.map(({ historyEntryId }) => historyEntryId), ["first", undefined]);
  assert.equal(StateV5.projectActivitySessions(state).length, 1);
});

test("a legacy upgrade honors an early clean review and orders date-only backfills by practice date", () => {
  const early = heldReviewState(4);
  early.problems[0].reviewHistory.unshift({
    id: "earlier-recorded-later", grade: "red", date: "2026-11-30", createdAt: "2026-12-03T14:00:00Z", backfilled: true,
  });
  const [problem] = StateV5.migrateStateToV5(early).problems;
  assert.equal(problem.stage, 1);
  assert.equal(problem.nextReview, "2026-12-04");
  assert.equal(problem.greenStreak, 1);
  assert.deepEqual(problem.reviewHistory.map((attempt) => attempt.id), ["earlier-recorded-later", "first", "early"]);
});

test("normalizing and saving a v5 state keeps the problem's scheduled date and stage", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tracker-v5-schedule-"));
  const legacy = heldReviewState(4);
  const { db, dbPath } = createLegacyDb(dir, [{ email: "schedule@example.test", version: 4, revision: 0, state: legacy }]);
  t.after(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  DbStore.migratePendingUsersToV5(db, dbPath, { catalog: CATALOG });

  const state = heldReviewState(5);
  state.algorithmVersion = "readiness-v2.2";
  state.revision = DbStore.hydrateUserState(db, 1, { catalog: CATALOG }).revision;
  assert.equal(DbStore.saveUserState(db, 1, state, { catalog: CATALOG }).status, 200);
  const saved = DbStore.hydrateUserState(db, 1, { catalog: CATALOG });
  assert.equal(saved.problems[0].stage, 1);
  assert.equal(saved.problems[0].nextReview, "2026-12-04");
  assert.equal(saved.problems[0].greenStreak, 1);
  assert.equal(saved.problems[0].reviewHistory.at(-1).heldForEarly, true);
  assert.equal(saved.algorithmVersion, "readiness-v2.2");

  // Deliberate current-state edits also survive normalization even when old attempts could advance the stage.
  const editable = heldReviewState(5);
  editable.problems[0].reviewHistory[1].heldForEarly = false;
  editable.problems[0].nextReview = "2026-12-06";
  const [normalized] = StateV5.migrateStateToV5(editable).problems;
  assert.equal(normalized.stage, 1);
  assert.equal(normalized.nextReview, "2026-12-06");
});

test("activity includes unmatched graded history and counts distinct same-day IDs once each", () => {
  const date = "2026-12-05";
  const grade = { date, grade: "green" };
  const problem = { id: "graded-problem", title: "Graded Problem", reviewHistory: [
    { ...grade, id: "morning", note: "History only" },
    { ...grade, id: "afternoon" },
    { date, grade: "imported", id: "history-import" },
  ] };
  const sessions = [{ ...grade, problemId: problem.id, historyEntryId: "afternoon", durationMinutes: 12 }];
  const activity = StateV5.projectActivitySessions({ problems: [problem], sessions });
  assert.deepEqual(activity.map((entry) => entry.historyEntryId), ["morning", "afternoon"]);
  assert.equal(activity[0].note, "History only");
  assert.equal(activity[1].durationMinutes, 12);
  const withLegacyCopy = StateV5.projectActivitySessions({
    problems: [problem],
    sessions: [...sessions, { ...grade, problemId: problem.id }],
  });
  assert.equal(withLegacyCopy.filter((entry) => StateV5.isProperGrade(entry.grade)).length, 2);
});

test("a legacy state that cannot be read is left intact for recovery", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tracker-v5-corrupt-"));
  const { db, dbPath } = createLegacyDb(dir, [{ email: "recovery@example.test", version: 4, revision: 3, state: {} }]);
  t.after(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  db.prepare("UPDATE tracker_state SET state_json = ? WHERE user_id = 1").run('{"problems":');
  assert.throws(() => DbStore.migratePendingUsersToV5(db, dbPath, { catalog: CATALOG }), /Legacy tracker state could not be read/);
  const row = db.prepare("SELECT version, revision, state_json FROM tracker_state WHERE user_id = 1").get();
  assert.equal(row.version, 4);
  assert.equal(row.revision, 3);
  assert.equal(row.state_json, '{"problems":');
});

test("migration keeps a newer revision saved by another SQLite connection", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tracker-v5-concurrent-"));
  const legacy = { version: 4, revision: 7, problems: [{ id: "old", title: "Old title" }], sessions: [] };
  const { db, dbPath } = createLegacyDb(dir, [{ email: "migration@example.test", version: 4, revision: 7, state: legacy }]);
  const writer = new DatabaseSync(dbPath);
  t.after(() => {
    writer.close();
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const interleaved = {
    prepare: db.prepare.bind(db),
    exec(sql) {
      if (sql === "BEGIN IMMEDIATE") {
        const latest = { ...legacy, version: 5, problems: [{ id: "new", title: "New title" }] };
        const saved = DbStore.saveUserState(writer, 1, latest, { catalog: CATALOG });
        assert.equal(saved.status, 200);
      }
      return db.exec(sql);
    },
  };
  assert.deepEqual(DbStore.migratePendingUsersToV5(interleaved, dbPath, { catalog: CATALOG }), { migratedUsers: 0 });
  const state = DbStore.hydrateUserState(db, 1, { catalog: CATALOG });
  assert.equal(state.revision, 8);
  assert.deepEqual(state.problems.map((problem) => problem.title), ["New title"]);
});

test("state-v5 deduplicates aliases, merges sessions into history, converts legacy solution, and unsticks trapped stages", () => {
  const fixture = JSON.parse(fs.readFileSync(QA_FIXTURE_PATH, "utf8"));
  const v4Mixed = {
    ...fixture,
    version: 4,
    revision: 42,
    recoveryProblemIds: ["dup-soduku-id"],
    practiceV2Queue: {
      version: 1,
      recommendation: { problemId: "dup-soduku-id", title: "Valid Soduku" },
      recommendationDate: "2026-12-03",
      skippedProblemIds: ["dup-soduku-id"],
    },
    problems: [
      ...fixture.problems,
      {
        id: "dup-soduku-id",
        title: "Valid Soduku",
        titleSlug: "valid-soduku",
        difficulty: "Medium",
        notes: "Check 3x3 box index",
        reviewHistory: [{ id: "sod-1", date: "2026-11-01", occurredAt: "2026-11-01T10:00:00.000Z", grade: "yellow", assistance: "hint", newStage: 0 }],
      },
      {
        id: "canonical-sudoku-id",
        title: "Valid Sudoku",
        titleSlug: "valid-sudoku",
        difficulty: "Medium",
        notes: "Use bitmasks for speed",
        solution: {
          approach: "Hash sets for row/col/box",
          timeComplexity: "O(1)",
          spaceComplexity: "O(1)",
          explanation: "9x9 constant board.",
        },
        reviewHistory: [{ id: "sod-2", date: "2026-11-15", occurredAt: "2026-11-15T10:00:00.000Z", grade: "green", assistance: "none", newStage: 1 }],
      },
      {
        id: "word-search-ii",
        title: "Word Search II",
        titleSlug: "word-search-ii",
        difficulty: "Hard",
        stage: 0,
        lastGrade: "green",
        nextReview: "2026-11-28",
        reviewHistory: [
          { id: "ws-1", date: "2026-08-01", occurredAt: "2026-08-01T10:00:00.000Z", grade: "red", assistance: "solution", newStage: 0, nextReview: "2026-08-02" },
          { id: "ws-2", date: "2026-08-12", occurredAt: "2026-08-12T10:00:00.000Z", grade: "green", assistance: "none", newStage: 0, nextReview: "2026-08-13" },
          { id: "ws-3", date: "2026-09-01", occurredAt: "2026-09-01T10:00:00.000Z", grade: "green", assistance: "none", newStage: 0, nextReview: "2026-09-02" },
          { id: "ws-4", date: "2026-10-05", occurredAt: "2026-10-05T10:00:00.000Z", grade: "green", assistance: "none", newStage: 0, nextReview: "2026-10-06" },
          { id: "ws-5", date: "2026-11-27", occurredAt: "2026-11-27T10:00:00.000Z", grade: "green", assistance: "none", newStage: 0, nextReview: "2026-11-28" },
        ],
      },
    ],
  };

  const migrated = StateV5.migrateStateToV5(v4Mixed, { catalog: CATALOG });
  assert.equal(migrated.version, 5);
  assert.equal(migrated.algorithmVersion, "readiness-v3.0");

  // Alias merge checks
  const sudokus = migrated.problems.filter((p) => p.titleSlug === "valid-sudoku");
  assert.equal(sudokus.length, 1);
  assert.equal(sudokus[0].reviewHistory.length, 2);
  assert.match(sudokus[0].notes, /Check 3x3 box index/);
  assert.match(sudokus[0].notes, /Use bitmasks for speed/);
  assert.equal(sudokus[0].approaches.length, 1);
  assert.equal(sudokus[0].approaches[0].tier, "interview-optimal");
  assert.equal(migrated.recoveryProblemIds[0], sudokus[0].id);
  assert.equal(migrated.practiceV2Queue.recommendation.problemId, sudokus[0].id);

  // Orphaned session merged into reviewHistory for qa-non-blind-notes
  const notesProblem = migrated.problems.find((p) => p.id === "qa-non-blind-notes");
  assert.ok(notesProblem.reviewHistory.some((h) => h.grade === "red" && h.date === "2026-05-08"));

  // Trapped Word Search II Stage 0 promoted cleanly through Stages 0 & 1 without overdue hold
  const ws = migrated.problems.find((p) => p.titleSlug === "word-search-ii");
  assert.ok(ws.stage >= 2, `expected Word Search II unstuck from stage 0, got ${ws.stage}`);
});

test("v5 repair merges aliases with canonical rows and preserves both histories", () => {
  const state = {
    version: 5,
    problems: [
      {
        id: "older-subsets", title: "Subsets 2", titleSlug: "subsets-2",
        url: "https://leetcode.com/problems/subsets-2/", notes: "Old reference note", createdAt: "2026-11-01T12:00:00Z",
        stage: 1, nextReview: "2026-11-04", lastGrade: "yellow", lastReviewedAt: "2026-11-01", completionCount: 1,
        reviewHistory: [{ id: "old-attempt", date: "2026-11-01", grade: "yellow" }],
      },
      {
        id: "canonical-subsets", title: "Subsets II", titleSlug: "subsets-ii",
        url: "https://leetcode.com/problems/subsets-ii/", notes: "New reference note", createdAt: "2026-12-01T12:00:00Z",
        stage: 2, nextReview: "2026-12-08", lastGrade: "green", lastReviewedAt: "2026-12-01", completionCount: 1,
        reviewHistory: [{ id: "new-attempt", date: "2026-12-01", grade: "green", nextReview: "2026-12-08" }],
      },
      {
        id: "course-schedule-personal", title: "course schedule 2",
        url: "https://example.test/my-notes/", reviewHistory: [],
      },
    ],
  };
  const migrated = StateV5.migrateStateToV5(state, { catalog: CATALOG });
  assert.equal(migrated.problems.length, 2);
  const subsets = migrated.problems.find(({ titleSlug }) => titleSlug === "subsets-ii");
  assert.equal(subsets.title, "Subsets II");
  assert.equal(subsets.url, "https://leetcode.com/problems/subsets-ii/");
  assert.deepEqual(subsets.reviewHistory.map(({ id }) => id), ["old-attempt", "new-attempt"]);
  assert.equal(subsets.id, "older-subsets");
  assert.equal(subsets.nextReview, "2026-12-08");
  assert.equal(subsets.completionCount, 2);
  assert.equal(subsets.stage, 2);
  assert.match(subsets.notes, /Old reference note/);
  assert.match(subsets.notes, /New reference note/);
  const schedule = migrated.problems.find(({ titleSlug }) => titleSlug === "course-schedule-ii");
  assert.equal(schedule.title, "Course Schedule II");
  assert.equal(schedule.url, "https://example.test/my-notes/");
  assert.ok(schedule.listMemberships.includes("neetcode250"));
  assert.deepEqual(StateV5.migrateStateToV5(migrated, { catalog: CATALOG }).problems, migrated.problems);
});

test("SQLite v4->v5 migration creates pre-v5 snapshot, hydrates normalized rows, rejects stale v4 writes, and avoids queue backup bloat", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "lc-tracker-v5-"));
  const fixture = JSON.parse(fs.readFileSync(QA_FIXTURE_PATH, "utf8"));
  fixture.practiceGoals = [
    {
      id: "goal-lis",
      problemId: fixture.problems[0].id,
      goalType: "optimize",
      targetTier: "stretch",
      targetComplexity: "O(n log n) time, O(n) space",
      techniqueHint: "Patience sorting + binary search",
      dueDate: "2026-12-10",
      status: "active",
    },
    {
      id: "goal-orphan-ignored",
      problemId: "non-existent-problem-id",
      goalType: "stretch",
      targetTier: "stretch",
      dueDate: "2026-12-10",
      status: "active",
    },
  ];
  const roundTripProblem = fixture.problems[0];
  const sameDayFeedback = {
    rating: "good",
    reasons: ["useful-practice"],
    energy: "fresh",
    recordedAt: "2026-12-04T20:00:00.000Z",
    localTime: "15:00:00",
    timeZone: "America/New_York",
  };
  fixture.sessions = [
    ...(fixture.sessions || []),
    {
      date: "2026-12-04",
      occurredAt: "2026-12-04T20:00:00.000Z",
      problemId: roundTripProblem.id,
      title: roundTripProblem.title,
      grade: "green",
      historyEntryId: "same-day-rep-a",
      pickFeedback: sameDayFeedback,
    },
    {
      date: "2026-12-04",
      occurredAt: "2026-12-04T21:00:00.000Z",
      problemId: roundTripProblem.id,
      title: roundTripProblem.title,
      grade: "green",
      historyEntryId: "same-day-rep-b",
      pickFeedback: { ...sameDayFeedback, recordedAt: "2026-12-04T21:00:00.000Z", localTime: "16:00:00" },
    },
  ];
  // Add familiarity + imported rows cleanly
  fixture.problems[0].reviewHistory.push(
    { id: "imp-1", date: "2026-05-01", grade: "imported", source: "leetcode-progress" },
    { id: "fam-1", kind: "familiarity", date: "2026-05-20", intervalDays: 14, eligibleAgainAt: "2026-06-03", revokedAt: "" },
  );

  const { db, dbPath } = createLegacyDb(tmpDir, [
    { email: "user@example.com", version: 4, revision: 12, state: fixture },
  ]);

  const migrationResult = DbStore.migratePendingUsersToV5(db, dbPath, { catalog: CATALOG, backupRetention: 20 });
  assert.equal(migrationResult.migratedUsers, 1);

  const files = fs.readdirSync(tmpDir);
  assert.ok(files.some((name) => name.startsWith("tracker-pre-v5-") && name.endsWith(".sqlite")));

  // Envelope cleared bloat, incremented revision
  const envRow = db.prepare("SELECT version, revision, migrated_from_revision, state_json FROM tracker_state WHERE user_id = 1").get();
  assert.equal(envRow.version, 5);
  assert.equal(envRow.revision, 13);
  assert.equal(envRow.migrated_from_revision, 12);
  assert.equal(envRow.state_json, "");

  // Normalized child rows populated
  const probCount = db.prepare("SELECT COUNT(*) AS c FROM problems WHERE user_id = 1").get().c;
  const attCount = db.prepare("SELECT COUNT(*) AS c FROM attempts WHERE user_id = 1").get().c;
  const goalCount = db.prepare("SELECT COUNT(*) AS c FROM practice_goals WHERE user_id = 1").get().c;
  assert.equal(probCount, fixture.problems.length);
  assert.ok(attCount >= fixture.problems.reduce((sum, p) => sum + (p.reviewHistory?.length || 0), 0));
  assert.equal(goalCount, 1);

  // Fast SQL index check for daily reminder completeness
  assert.equal(DbStore.hasGradedAttemptOnDate(db, 1, "2026-04-15"), true);
  assert.equal(DbStore.hasGradedAttemptOnDate(db, 1, "2099-01-01"), false);

  // Hydration reproduces lossless v5 state
  const hydrated = DbStore.hydrateUserState(db, 1, { catalog: CATALOG });
  assert.equal(hydrated.version, 5);
  assert.equal(hydrated.revision, 13);
  assert.equal(hydrated.problems.length, fixture.problems.length);
  assert.equal(hydrated.practiceGoals.length, 1);
  assert.equal(hydrated.practiceGoals[0].id, "goal-lis");
  assert.ok(hydrated.problems[0].reviewHistory.some((h) => h.grade === "imported" && h.source === "leetcode-progress"));
  assert.ok(hydrated.problems[0].reviewHistory.some((h) => h.kind === "familiarity" && h.eligibleAgainAt === "2026-06-03"));
  const sameDayReps = hydrated.problems[0].reviewHistory.filter((h) => ["same-day-rep-a", "same-day-rep-b"].includes(h.id));
  assert.equal(sameDayReps.length, 2);
  assert.deepEqual(sameDayReps.map((h) => h.pickFeedback), [
    sameDayFeedback,
    { ...sameDayFeedback, recordedAt: "2026-12-04T21:00:00.000Z", localTime: "16:00:00" },
  ]);

  // Stale v4 write at matching revision gets rejected cleanly without wiping v5 data
  const staleV4 = DbStore.saveUserState(
    db,
    1,
    { ...fixture, version: 4, revision: 13 },
    { catalog: CATALOG, backupRetention: 20 },
  );
  assert.equal(staleV4.status, 409);
  assert.equal(staleV4.body.requiresReload, true);

  // Queue-only update increments revision without bloating state_backups
  const backupsBeforeQueue = db.prepare("SELECT COUNT(*) AS c FROM state_backups WHERE user_id = 1").get().c;
  const qRes = DbStore.savePracticeQueue(
    db,
    1,
    { version: 1, recommendation: { problemId: hydrated.problems[0].id, title: hydrated.problems[0].title }, recommendationDate: "2026-12-04" },
    13,
  );
  assert.equal(qRes.status, 200);
  assert.equal(qRes.body.revision, 14);
  const backupsAfterQueue = db.prepare("SELECT COUNT(*) AS c FROM state_backups WHERE user_id = 1").get().c;
  assert.equal(backupsAfterQueue, backupsBeforeQueue);

  // Valid v5 save preserves approaches and goals on unrelated changes
  const nextV5 = structuredClone(hydrated);
  nextV5.revision = 14;
  nextV5.practicePlan.studyListScope = "auto";
  const reviewed = nextV5.problems[0].reviewHistory.find((entry) => entry.grade === "green");
  assert.ok(reviewed);
  const clock = { recordedAt: "2026-12-04T22:15:00.000Z", localTime: "17:15:00", timeZone: "America/New_York" };
  const feedback = { rating: "good", reasons: ["right-challenge", "useful-review"], energy: "fresh", ...clock };
  reviewed.pickFeedback = feedback;
  nextV5.practiceTelemetry.push({
    id: "skip-with-feedback",
    kind: "choose-another",
    date: "2026-12-04",
    recommendationId: "pick-1",
    problemId: nextV5.problems[0].id,
    skipReasons: ["wanted-new", "repeated-topic"],
    skipFeedback: { energy: "tired", ...clock },
  });
  nextV5.problems[0].approaches.push({
    id: "app-two-sum-opt",
    tier: "interview-optimal",
    title: "Hash map complement lookup",
    timeComplexity: "O(n)",
    spaceComplexity: "O(n)",
    isExpected: true,
  }, {
    id: "app-two-sum-custom",
    tier: "unverified",
    title: "Sort and scan",
    timeComplexity: "O(n log n)",
    spaceComplexity: "O(n)",
  });
  const saveRes = DbStore.saveUserState(db, 1, nextV5, { catalog: CATALOG, backupRetention: 20 });
  assert.equal(saveRes.status, 200);
  assert.equal(saveRes.body.revision, 15);
  const afterSave = DbStore.hydrateUserState(db, 1, { catalog: CATALOG });
  assert.equal(afterSave.problems[0].approaches.length, 2);
  assert.equal(afterSave.practiceGoals.length, 1);
  assert.equal(afterSave.practicePlan.studyListScope, "auto");
  assert.deepEqual(afterSave.problems[0].reviewHistory.find((entry) => entry.id === reviewed.id).pickFeedback, feedback);
  const skip = afterSave.practiceTelemetry.find((entry) => entry.id === "skip-with-feedback");
  assert.deepEqual(skip.skipReasons, ["wanted-new", "repeated-topic"]);
  assert.deepEqual(skip.skipFeedback, { energy: "tired", ...clock });
  const custom = afterSave.problems[0].approaches.find((approach) => approach.id === "app-two-sum-custom");
  assert.equal(custom.tier, "unverified");
  assert.equal(custom.isExpected, false);

  // A full-state write based on the revision before the successful save must
  // conflict and leave the normalized state untouched.
  const staleFullWrite = DbStore.saveUserState(db, 1, {
    ...structuredClone(nextV5),
    revision: 14,
    practicePlan: { ...nextV5.practicePlan, studyListScope: "blind75" },
  }, { catalog: CATALOG, backupRetention: 20 });
  assert.equal(staleFullWrite.status, 409);
  assert.equal(staleFullWrite.body.currentRevision, 15);
  const afterConflict = DbStore.hydrateUserState(db, 1, { catalog: CATALOG });
  assert.equal(afterConflict.revision, 15);
  assert.equal(afterConflict.practicePlan.studyListScope, "auto");

  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test("v5 migration keeps baseline nextReview when a familiarity deferral is due later", () => {
  const migrated = StateV5.migrateStateToV5({
    version: 4,
    problems: [{
      id: "deferred-review",
      title: "Deferred Review",
      titleSlug: "deferred-review",
      stage: 2,
      nextReview: "2026-12-20",
      currentIntervalDays: 7,
      reviewHistory: [
        {
          id: "baseline-green",
          grade: "green",
          date: "2026-12-01",
          occurredAt: "2026-12-01T15:00:00.000Z",
          newStage: 2,
          intervalDays: 7,
        },
        {
          id: "familiarity-delay",
          kind: "familiarity",
          date: "2026-12-03",
          priorNextReview: "2026-12-08",
          eligibleAgainAt: "2026-12-20",
          intervalDays: 17,
        },
      ],
    }],
  });
  assert.equal(migrated.problems[0].nextReview, "2026-12-08");
});

test("v5 migration preserves complexityKnown, solvedAt, and masteredAt when merging duplicates", () => {
  const migrated = StateV5.migrateStateToV5({
    version: 5,
    problems: [
      {
        id: "dup-rich",
        title: "Two Sum",
        titleSlug: "two-sum",
        difficulty: "Easy",
        topic: "Arrays & Hashing",
        complexityKnown: true,
        solvedAt: "2026-11-01",
        masteredAt: "2026-11-20",
        updatedAt: "2026-11-20T10:00:00.000Z",
        reviewHistory: [
          { id: "r1", date: "2026-11-01", grade: "green", newStage: 1, intervalDays: 3 },
        ],
      },
      {
        id: "dup-newer",
        title: "Two Sum",
        titleSlug: "two-sum",
        difficulty: "Easy",
        topic: "Arrays & Hashing",
        complexityKnown: false,
        solvedAt: "",
        masteredAt: "",
        updatedAt: "2026-12-01T10:00:00.000Z",
        reviewHistory: [
          { id: "r2", date: "2026-12-01", grade: "green", newStage: 2, intervalDays: 7 },
        ],
      },
    ],
  }, { catalog: CATALOG.catalog });
  assert.equal(migrated.problems.length, 1);
  assert.equal(migrated.problems[0].complexityKnown, true);
  assert.equal(migrated.problems[0].solvedAt, "2026-11-01");
  assert.equal(migrated.problems[0].masteredAt, "2026-11-20");
});
