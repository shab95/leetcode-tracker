const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { DatabaseSync } = require("node:sqlite");

const engine = require("../recommendation-engine.js");
const workflow = require("../practice-v2-workflow.js");
const StateV5 = require("../state-v5.js");
const DbStore = require("../db-store.js");
const ServerValidation = require("../server-input-validation.js");
const { problemSlug } = require("../catalog-memberships.js");
const { loadStudyCatalog } = require("../study-catalog.js");

const CATALOG = loadStudyCatalog();

function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickOne(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

function addDaysUtc(iso, days) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

function createInitializedDb(dir) {
  const dbPath = path.join(dir, "chaos.sqlite");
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
  db.prepare("INSERT INTO users (google_sub, email, name, is_allowed, created_at, last_login_at) VALUES ('sub-fuzz', 'fuzz@example.com', 'Fuzz User', 1, '2026-01-01', '2026-01-01')").run();
  db.prepare("INSERT INTO tracker_state (user_id, version, revision, state_json, saved_at) VALUES (1, 5, 0, '', '2026-01-01T00:00:00.000Z')").run();
  DbStore.ensureNormalizedSchema(db);
  return { db, dbPath };
}

function isIsoDateString(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

test("stateful fuzzer preserves engine, migration, validation, and SQLite invariants across 600 steps and DST boundaries", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tracker-chaos-fuzz-"));
  const { db } = createInitializedDb(tmpDir);

  try {
    const rng = createRng(0xdecafbad);
    const scopes = ["auto", "blind75", "neetcode150", "neetcode250", "all"];
    const grades = ["red", "yellow", "green"];
    const frictions = ["none", "implementation", "time-management"];
    const assistances = workflow.ASSISTANCE.filter((value) => value !== "none");
    const blockers = workflow.BLOCKERS.filter((value) => value !== "other");
    const qualities = ["expected", "suboptimal", "brute-force"];
    const startDates = ["2026-03-05", "2026-10-29"];

    let state = StateV5.migrateStateToV5({
      version: 5,
      revision: 0,
      problems: [],
      sessions: [],
      practiceGoals: [],
      practiceTelemetry: [],
      practicePlan: { studyListScope: "blind75", capacityMinutes: 45 },
    }, { catalog: CATALOG });

    let saveRes = DbStore.saveUserState(db, 1, state, { catalog: CATALOG, backupRetention: 5 });
    assert.equal(saveRes.status, 200);
    state = DbStore.hydrateUserState(db, 1, { catalog: CATALOG });

    let simDate = startDates[0];
    let simHour = 8;
    let stepIndex = 0;

    for (let episode = 0; episode < 2; episode += 1) {
      simDate = startDates[episode];
      simHour = 8;
      for (let step = 0; step < 300; step += 1) {
        stepIndex += 1;
        if (rng() < 0.35 || simHour >= 22) {
          simDate = addDaysUtc(simDate, 1 + Math.floor(rng() * 3));
          simHour = 8 + Math.floor(rng() * 4);
        } else {
          simHour = Math.min(22, simHour + 1);
        }
        const hour = String(simHour).padStart(2, "0");
        const nowIso = `${simDate}T${hour}:15:00.000Z`;
        const capacityMinutes = pickOne(rng, [15, 25, 35, 45, 60]);
        const scope = state.practicePlan?.studyListScope || "auto";
        const useV3 = rng() < 0.85;

        const rec = (useV3 ? engine.recommendNextRepV3 : engine.recommendNextRepV2)({
          today: simDate,
          now: nowIso,
          state,
          catalog: CATALOG.catalog,
          studyListScope: scope,
          capacityMinutes,
        });

        // Assert recommendation contract never breaks or returns NaN/corrupt IDs.
        assert.equal(typeof rec, "object");
        const boxMinutes = rec.public?.timeBoxMinutes ?? rec.private?.rankedCandidates?.[0]?.timeBoxMinutes;
        if (rec.public) {
          assert.ok(rec.public.problemId);
          assert.ok(rec.public.title);
          if (boxMinutes !== undefined) assert.ok(Number.isFinite(boxMinutes));
        }

        // Verify red-cooldown invariant on any candidate selected by V3
        if (useV3 && rec.public) {
          const matchedProblem = state.problems.find((p) => p.id === rec.public.problemId);
          if (matchedProblem && matchedProblem.reviewHistory?.length) {
            const nowMs = Date.parse(nowIso);
            const latestRed = [...matchedProblem.reviewHistory]
              .reverse()
              .find((entry) => entry.grade === "red" && entry.occurredAt && Date.parse(entry.occurredAt) <= nowMs && !entry.backfilled);
            if (latestRed) {
              const elapsedHours = (nowMs - Date.parse(latestRed.occurredAt)) / 3600000;
              assert.ok(elapsedHours >= 24 || latestRed.date < simDate,
                `Cooldown violation at step ${stepIndex}: ${matchedProblem.id} red at ${latestRed.occurredAt}, selected at ${nowIso}`);
            }
          }
        }

        // Perform a messy action from the user state space
        const actionRoll = rng();
        if (actionRoll < 0.45 && rec.public) {
          // Live Practice V2 rep via workflow state machine + reflection validation
          let rt = workflow.createRuntime({ recommendation: rec, capacityMinutes, expectedRevision: state.revision });
          rt = workflow.transition(rt, "begin", { nowMs: Date.parse(nowIso) });
          rt = workflow.transition(rt, "finish", { nowMs: Date.parse(nowIso) + 9 * 60000 });
          const grade = pickOne(rng, grades);
          const quality = grade === "red" ? "not-applicable" : pickOne(rng, qualities);
          const qualityToTier = { expected: "interview-optimal", suboptimal: "better-than-brute", "brute-force": "brute-force" };
          const draft = {
            shared: {
              elapsedMinutes: 8.5,
              timeTracked: true,
              complexityStatus: grade === "green" && rng() < 0.7 ? "explained" : "not-checked",
              solutionQuality: quality,
            },
            approach: grade === "red" ? {} : {
              approachTier: qualityToTier[quality] || "interview-optimal",
              approachTitle: "Fuzzed approach",
              timeComplexity: "O(n)",
              spaceComplexity: "O(n)",
            },
            independent: { friction: pickOne(rng, frictions) },
            nonIndependent: { assistance: pickOne(rng, assistances), blocker: pickOne(rng, blockers) },
          };
          const val = workflow.validateReflection({ grade, draft, lockedTimeBoxMinutes: boxMinutes ?? null });
          assert.equal(val.ok, true, `validateReflection failed at step ${stepIndex}: ${JSON.stringify(val.errors)}`);

          let target = state.problems.find((p) => p.id === rec.public.problemId || p.titleSlug === problemSlug(rec.public));
          if (!target) {
            const planned = CATALOG.match(rec.public) || {};
            target = {
              id: planned.slug || problemSlug(rec.public) || rec.public.problemId,
              title: rec.public.title,
              titleSlug: planned.slug || problemSlug(rec.public),
              url: planned.url || rec.public.url || "",
              topic: planned.topic || rec.public.topic || "General",
              difficulty: rec.public.difficulty,
              listMemberships: planned.listMemberships || [],
              stage: 0,
              completionCount: 0,
              nextReview: "",
              reviewHistory: [],
              approaches: [],
            };
            state.problems.push(target);
          }
          const transition = StateV5.getGradeTransition(grade, Number(target.stage || 0), simDate, target.nextReview, {
            solutionQuality: draft.solutionQuality,
            complexityKnown: Boolean(val.metadata.complexityKnown),
          });
          target.reviewHistory.push({
            id: `fuzz-live-${stepIndex}`,
            date: simDate,
            occurredAt: nowIso,
            createdAt: nowIso,
            grade,
            newStage: transition.newStage,
            intervalDays: transition.intervalDays,
            nextReview: transition.nextReview,
            ...val.metadata,
          });
          target.stage = transition.newStage;
          target.nextReview = transition.nextReview;
          target.completionCount = Number(target.completionCount || 0) + 1;
          target.lastGrade = grade;
          target.lastReviewedAt = simDate;
          if (val.metadata.complexityKnown) target.complexityKnown = true;
        } else if (actionRoll < 0.62 && state.problems.length > 0) {
          // Out-of-order manual historical backfill on a random problem
          const target = pickOne(rng, state.problems);
          const backDate = addDaysUtc(simDate, -Math.floor(rng() * 20));
          const grade = pickOne(rng, grades);
          const val = workflow.validateReflection({
            grade,
            historical: true,
            requireTiming: false,
            draft: {
              shared: {
                elapsedMinutes: rng() < 0.5 ? 12.5 : "",
                timeTracked: false,
                complexityStatus: "not-checked",
                solutionQuality: grade === "red" ? "not-applicable" : "expected",
              },
              independent: { friction: "unknown" },
              nonIndependent: { assistance: "unknown", blocker: "unknown" },
            },
          });
          assert.equal(val.ok, true, `historical validateReflection failed: ${JSON.stringify(val.errors)}`);
          const transition = StateV5.getGradeTransition(grade, Number(target.stage || 0), backDate, target.nextReview);
          target.reviewHistory.push({
            id: `fuzz-back-${stepIndex}`,
            date: backDate,
            occurredAt: `${backDate}T12:00:00.000Z`,
            createdAt: nowIso,
            grade,
            backfilled: true,
            backfillSource: "manual",
            newStage: transition.newStage,
            intervalDays: transition.intervalDays,
            nextReview: transition.nextReview,
            ...val.metadata,
          });
          target.completionCount = Number(target.completionCount || 0) + 1;
        } else if (actionRoll < 0.72 && state.problems.some((p) => (p.reviewHistory || []).length > 0)) {
          // Random history entry deletion
          const withHistory = state.problems.filter((p) => (p.reviewHistory || []).length > 0);
          const target = pickOne(rng, withHistory);
          const dropIdx = Math.floor(rng() * target.reviewHistory.length);
          target.reviewHistory.splice(dropIdx, 1);
          const proper = target.reviewHistory.filter((h) => ["red", "yellow", "green"].includes(h.grade));
          target.completionCount = proper.length;
          target.nextReview = proper.at(-1)?.nextReview || "";
          target.stage = proper.at(-1)?.newStage ?? 0;
        } else if (actionRoll < 0.85 && rec.public) {
          // Skip / choose-another telemetry capped cleanly
          state.practiceTelemetry = workflow.retainPracticeTelemetry([
            ...(state.practiceTelemetry || []),
            {
              id: `skip-${stepIndex}`,
              kind: "choose-another",
              date: simDate,
              occurredAt: nowIso,
              problemId: rec.public.problemId,
              skipReasons: [pickOne(rng, ["wanted-new", "too-long", "repeated-topic"])],
            },
          ], { referenceDate: simDate });
        } else {
          // Scope or queue mutation
          state.practicePlan = {
            ...state.practicePlan,
            studyListScope: pickOne(rng, scopes),
            capacityMinutes,
          };
          if (rec.public) {
            state.practiceV2Queue = {
              version: 1,
              recommendation: rec.public,
              recommendationDate: simDate,
              skippedProblemIds: [],
              rotationHistory: [],
            };
          }
        }

        // Re-migrate and assert full invariant suite + SQLite persistence
        state = StateV5.migrateStateToV5(state, { catalog: CATALOG });
        assert.ok((state.practiceTelemetry || []).length <= 500, "Telemetry must never exceed server limit");

        const validation = ServerValidation.validateTrackerState(state, 5);
        assert.equal(validation.ok, true, `Validation failed at step ${stepIndex}: ${validation.error}`);

        // Assert every problem satisfies strict shape invariants
        const slugs = new Set();
        for (const p of state.problems) {
          assert.ok(!Number.isNaN(Number(p.stage)) && Number.isFinite(Number(p.stage)), `Invalid stage on ${p.id}`);
          assert.ok(!Number.isNaN(Number(p.completionCount)) && Number(p.completionCount) >= 0, `Invalid completionCount on ${p.id}`);
          if (p.nextReview) assert.ok(isIsoDateString(p.nextReview), `Malformed nextReview ${p.nextReview} on ${p.id}`);
          const slugKey = problemSlug(p) || p.id;
          assert.equal(slugs.has(slugKey), false, `Duplicate canonical problem slug ${slugKey}`);
          slugs.add(slugKey);
        }

        saveRes = DbStore.saveUserState(db, 1, state, { catalog: CATALOG, backupRetention: 5 });
        assert.equal(saveRes.status, 200, `SQLite save failed at step ${stepIndex}: ${JSON.stringify(saveRes)}`);
        const hydrated = DbStore.hydrateUserState(db, 1, { catalog: CATALOG });
        assert.equal(hydrated.problems.length, state.problems.length);
        assert.equal(hydrated.revision, saveRes.body.revision);
        state = hydrated;
      }
    }
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("migration and SQLite boundary heal dirty backup anomalies, invalid dates, NaN counts, and duplicate aliases", () => {
  const dirty = {
    version: 4,
    revision: 3,
    problems: [
      {
        id: "dirty-vp-1",
        title: "Valid Parenthesis",
        titleSlug: "valid-parenthesis",
        topic: "Arrays & Hashing",
        difficulty: "easy",
        stage: "NaN",
        completionCount: "not-a-number",
        nextReview: "2026-02-31",
        complexityKnown: true,
        solvedAt: "9999-99-99",
        reviewHistory: [
          { id: "bad-date", date: "9999-99-99", grade: "green", nextReview: "2026-02-30" },
          { id: "good-date", date: "2026-11-10", grade: "green", nextReview: "2026-11-17", newStage: 2, intervalDays: 7 },
        ],
      },
      {
        id: "dirty-vp-2",
        title: "Valid Parentheses",
        titleSlug: "valid-parentheses",
        topic: "Math and Geometry",
        completionCount: -5,
        nextReview: "5",
        reviewHistory: [],
      },
    ],
    practiceGoals: [
      { id: "orphan-goal", problemId: "deleted-problem-id", targetComplexity: "O(n)", status: "active" },
    ],
    practiceV2Queue: null,
  };

  const migrated = StateV5.migrateStateToV5(dirty, { catalog: CATALOG });
  assert.equal(migrated.problems.length, 1);
  assert.equal(migrated.problems[0].titleSlug, "valid-parentheses");
  assert.equal(migrated.problems[0].complexityKnown, true);
  assert.ok(Number.isFinite(migrated.problems[0].stage));
  assert.ok(Number.isFinite(migrated.problems[0].completionCount));
  assert.notEqual(migrated.problems[0].nextReview, "2026-02-31");
  assert.notEqual(migrated.problems[0].nextReview, "5");
  assert.equal(ServerValidation.validateTrackerState(migrated, 5).ok, true);

  const rec = engine.recommendNextRepV3({
    today: "2026-12-06",
    now: "2026-12-06T12:00:00.000Z",
    state: migrated,
    catalog: CATALOG.catalog,
  });
  assert.equal(typeof rec, "object");
});

test("2500-action multi-feature chaos test surfaces edge cases across goals, familiarity, skips, deletions, seeding, 409 conflicts, and leap/DST boundaries", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tracker-chaos-2000-"));
  const { db } = createInitializedDb(tmpDir);

  try {
    const rng = createRng(0x2000c4a0);
    const scopes = ["auto", "blind75", "neetcode150", "neetcode250", "all"];
    const grades = ["red", "yellow", "green"];
    const frictions = ["none", "implementation", "time-management"];
    const assistances = workflow.ASSISTANCE.filter((value) => value !== "none");
    const blockers = workflow.BLOCKERS.filter((value) => value !== "other");
    const qualities = ["expected", "suboptimal", "brute-force"];
    const episodes = [
      { startDate: "2026-12-20", actions: 700, seedList: "" },
      { startDate: "2028-02-20", actions: 700, seedList: "blind75" },
      { startDate: "2026-03-05", actions: 600, seedList: "neetcode150" },
      { startDate: "2026-10-30", actions: 500, seedList: "neetcode250" },
    ];
    const BACKUP_LIMIT = 8;

    let state = StateV5.migrateStateToV5({
      version: 5,
      revision: 0,
      problems: [],
      sessions: [],
      practiceGoals: [],
      practiceTelemetry: [],
      practicePlan: { studyListScope: "auto", capacityMinutes: 45 },
    }, { catalog: CATALOG });

    let saveRes = DbStore.saveUserState(db, 1, state, { catalog: CATALOG, backupRetention: BACKUP_LIMIT });
    assert.equal(saveRes.status, 200);
    state = DbStore.hydrateUserState(db, 1, { catalog: CATALOG });

    let actionCounter = 0;

    for (let epIdx = 0; epIdx < episodes.length; epIdx += 1) {
      const ep = episodes[epIdx];
      let simDate = ep.startDate;
      let simHour = 9;
      let sittingSkips = [];
      let queuePin = "";

      if (ep.seedList) {
        const listProblems = CATALOG.catalog.filter((item) => item.listMemberships?.includes(ep.seedList));
        for (const plan of listProblems) {
          if (!state.problems.some((p) => problemSlug(p) === plan.slug)) {
            state.problems.push({
              id: `seed-${plan.slug}`,
              title: plan.title,
              titleSlug: plan.slug,
              url: plan.url,
              topic: plan.topic,
              difficulty: plan.difficulty,
              listMemberships: [...(plan.listMemberships || [])],
              stage: 0,
              completionCount: 0,
              nextReview: "",
              reviewHistory: [],
              approaches: [],
            });
          }
        }
      }

      for (let i = 0; i < ep.actions; i += 1) {
        actionCounter += 1;
        if (rng() < 0.3 || simHour >= 22) {
          simDate = addDaysUtc(simDate, 1 + Math.floor(rng() * 3));
          simHour = 8 + Math.floor(rng() * 4);
          sittingSkips = [];
        } else {
          simHour = Math.min(22, simHour + 1);
        }
        const nowIso = `${simDate}T${String(simHour).padStart(2, "0")}:30:00.000Z`;
        const capacityMinutes = pickOne(rng, [15, 25, 35, 45, 60]);
        const scope = state.practicePlan?.studyListScope || "auto";
        const engineRoll = rng();
        const engineMode = engineRoll < 0.4 ? "v4" : engineRoll < 0.7 ? "v3" : engineRoll < 0.88 ? "v22" : "v2";
        const recommender = engineMode === "v4" ? engine.recommendNextRepV4 : engineMode === "v3"
          ? engine.recommendNextRepV3
          : engineMode === "v22"
            ? engine.recommendNextRepV22
            : engine.recommendNextRepV2;

        const rec = recommender({
          today: simDate,
          now: nowIso,
          state,
          catalog: CATALOG.catalog,
          studyListScope: scope,
          capacityMinutes,
          skippedProblemIds: sittingSkips,
          pinnedProblemId: queuePin,
          includeFamiliarDeferred: rng() < 0.1,
        });

        assert.equal(typeof rec, "object", `Engine ${engineMode} returned non-object at action ${actionCounter}`);
        if (rec.public) {
          assert.ok(rec.public.problemId, `Missing problemId at action ${actionCounter}`);
          assert.ok(rec.public.title, `Missing title at action ${actionCounter}`);
          assert.equal(
            sittingSkips.includes(rec.public.problemId) && queuePin !== rec.public.problemId,
            false,
            `Skipped problem ${rec.public.problemId} resurfaced in same sitting at action ${actionCounter}`,
          );
        }

        const roll = rng();
        if (roll < 0.34 && rec.public) {
          // Full interactive workflow transitions including cancel/back/saving crash recovery/undo paths
          let rt = workflow.createRuntime({ recommendation: rec, capacityMinutes, expectedRevision: state.revision });
          rt = workflow.transition(rt, "begin").runtime;
          if (rng() < 0.15) {
            rt = workflow.transition(rt, "cancel").runtime;
            assert.equal(rt.phase, "ready");
            rt = workflow.transition(rt, "begin").runtime;
          }
          rt = workflow.transition(rt, "finish").runtime;
          if (rng() < 0.15) {
            rt = workflow.transition(rt, "back").runtime;
            assert.equal(rt.phase, "attempting");
            rt = workflow.transition(rt, "finish").runtime;
          }
          rt = workflow.transition(rt, "continue").runtime;
          rt = workflow.transition(rt, "save").runtime;
          assert.equal(rt.phase, "saving");
          // Verify crash recovery in saving returns cleanly to reflecting
          const recovered = workflow.normalizeRuntime(rt, { recoverInterruptedSave: true });
          assert.equal(recovered.phase, "reflecting");

          const grade = pickOne(rng, grades);
          const quality = grade === "red" ? "not-applicable" : pickOne(rng, qualities);
          const qualityToTier = { expected: "interview-optimal", suboptimal: "better-than-brute", "brute-force": "brute-force" };
          const draft = {
            shared: {
              elapsedMinutes: rng() < 0.5 ? 11.5 : 22,
              timeTracked: true,
              complexityStatus: grade === "green" && rng() < 0.7 ? "explained" : "not-checked",
              solutionQuality: quality,
            },
            approach: grade === "red" ? {} : {
              approachTier: qualityToTier[quality],
              approachTitle: "Chaos approach",
              timeComplexity: "O(n)",
              spaceComplexity: "O(1)",
            },
            independent: { friction: pickOne(rng, frictions) },
            nonIndependent: { assistance: pickOne(rng, assistances), blocker: pickOne(rng, blockers) },
          };
          const boxMinutes = rec.public.timeBoxMinutes ?? rec.private?.rankedCandidates?.[0]?.timeBoxMinutes ?? null;
          const val = workflow.validateReflection({ grade, draft, lockedTimeBoxMinutes: boxMinutes });
          assert.equal(val.ok, true, `validateReflection failed at action ${actionCounter}: ${JSON.stringify(val.errors)}`);

          let target = state.problems.find((p) => p.id === rec.public.problemId || problemSlug(p) === problemSlug(rec.public));
          if (!target) {
            const planned = CATALOG.match(rec.public) || {};
            target = {
              id: planned.slug || problemSlug(rec.public) || rec.public.problemId,
              title: rec.public.title,
              titleSlug: planned.slug || problemSlug(rec.public),
              url: planned.url || rec.public.url || "",
              topic: planned.topic || rec.public.topic || "General",
              difficulty: rec.public.difficulty,
              listMemberships: planned.listMemberships || [],
              stage: 0,
              completionCount: 0,
              nextReview: "",
              reviewHistory: [],
              approaches: [],
            };
            state.problems.push(target);
          }

          const prevProperCount = (target.reviewHistory || []).filter((h) => ["red", "yellow", "green"].includes(h.grade)).length;
          const transition = StateV5.getGradeTransition(grade, Number(target.stage || 0), simDate, target.nextReview, {
            solutionQuality: quality,
            complexityKnown: Boolean(val.metadata.complexityKnown),
          });
          const entryId = `chaos-live-${actionCounter}`;
          target.reviewHistory.push({
            id: entryId,
            date: simDate,
            occurredAt: nowIso,
            createdAt: nowIso,
            grade,
            newStage: transition.newStage,
            intervalDays: transition.intervalDays,
            nextReview: transition.nextReview,
            ...val.metadata,
          });
          target.stage = transition.newStage;
          target.nextReview = transition.nextReview;
          target.completionCount = prevProperCount + 1;
          target.lastGrade = grade;
          target.lastReviewedAt = simDate;
          if (val.metadata.complexityKnown) target.complexityKnown = true;
          if (grade !== "red") {
            target.approaches = [...(target.approaches || []).slice(-10), {
              id: `app-${target.id}-${qualityToTier[quality]}`,
              problemId: target.id,
              tier: qualityToTier[quality],
              title: "Chaos approach",
              timeComplexity: "O(n)",
              spaceComplexity: "O(1)",
            }];
          }

          // Optional goal creation / resolution
          if (grade !== "red" && quality !== "expected" && rng() < 0.4) {
            state.practiceGoals = [
              ...(state.practiceGoals || []),
              {
                id: `goal-${target.id}-${actionCounter}`,
                problemId: target.id,
                goalType: "optimize",
                targetTier: "interview-optimal",
                targetComplexity: "O(n)",
                dueDate: addDaysUtc(simDate, 7),
                status: "active",
                createdAt: nowIso,
                updatedAt: nowIso,
              },
            ];
          } else if (rec.private?.goalContext?.id) {
            const g = (state.practiceGoals || []).find((item) => item.id === rec.private.goalContext.id);
            if (g) g.status = rng() < 0.7 ? "achieved" : "dismissed";
          }

          rt = workflow.transition(rt, "saved").runtime;
          assert.equal(rt.phase, "completed");
          if (rng() < 0.08) {
            // Undo immediate completion
            rt = workflow.transition(rt, "undo").runtime;
            assert.equal(rt.phase, "reflecting");
            target.reviewHistory = target.reviewHistory.filter((h) => h.id !== entryId);
            const properAfterUndo = target.reviewHistory.filter((h) => ["red", "yellow", "green"].includes(h.grade));
            target.completionCount = properAfterUndo.length;
            target.nextReview = properAfterUndo.at(-1)?.nextReview || "";
            target.stage = properAfterUndo.at(-1)?.newStage ?? 0;
          }
          queuePin = "";
        } else if (roll < 0.50 && state.problems.length > 0) {
          // Out-of-order / same-day backfill (before oldest or on simDate)
          const target = pickOne(rng, state.problems);
          const backDate = rng() < 0.2 ? simDate : addDaysUtc(simDate, -Math.floor(rng() * 45));
          const grade = pickOne(rng, grades);
          const beforeProper = (target.reviewHistory || []).filter((h) => ["red", "yellow", "green"].includes(h.grade)).length;
          const val = workflow.validateReflection({
            grade,
            historical: true,
            requireTiming: false,
            draft: {
              shared: {
                elapsedMinutes: rng() < 0.5 ? 15.5 : "",
                timeTracked: false,
                complexityStatus: rng() < 0.3 ? "explained" : "not-checked",
                solutionQuality: grade === "red" ? "not-applicable" : "expected",
              },
              independent: { friction: "unknown" },
              nonIndependent: { assistance: "unknown", blocker: "unknown" },
            },
          });
          assert.equal(val.ok, true);
          const transition = StateV5.getGradeTransition(grade, Number(target.stage || 0), backDate, target.nextReview);
          target.reviewHistory.push({
            id: `chaos-back-${actionCounter}`,
            date: backDate,
            occurredAt: `${backDate}T12:00:00.000Z`,
            createdAt: nowIso,
            grade,
            backfilled: true,
            backfillSource: "manual",
            newStage: transition.newStage,
            intervalDays: transition.intervalDays,
            nextReview: transition.nextReview,
            ...val.metadata,
          });
          target.completionCount = beforeProper + 1;
        } else if (roll < 0.65 && rec.public) {
          // Choose-another + optional restore
          let rt = workflow.createRuntime({ recommendation: rec, capacityMinutes, expectedRevision: state.revision });
          const evId = `chaos-skip-${actionCounter}`;
          const skipped = workflow.chooseAnother(rt, rec.public.problemId, evId, "rotated");
          assert.equal(skipped.ok, true);
          sittingSkips.push(rec.public.problemId);
          state.practiceTelemetry = workflow.retainPracticeTelemetry([
            ...(state.practiceTelemetry || []),
            {
              id: evId,
              kind: "choose-another",
              date: simDate,
              occurredAt: nowIso,
              problemId: rec.public.problemId,
              skipReasons: [pickOne(rng, ["wanted-new", "too-long", "repeated-topic"])],
            },
          ], { referenceDate: simDate });
          if (rng() < 0.25) {
            const restored = workflow.restorePreviousPick(skipped.runtime);
            assert.equal(restored.ok, true);
            assert.equal(restored.previousAction?.problemId, rec.public.problemId);
            sittingSkips = sittingSkips.filter((id) => id !== rec.public.problemId);
            state.practiceTelemetry = workflow.restoreChooseAnotherTelemetry(state.practiceTelemetry, evId, nowIso).events;
            queuePin = rec.public.problemId;
          } else {
            queuePin = "";
          }
        } else if (roll < 0.78 && rec.public) {
          // Mark familiar + verify proper count unchanged + optional familiarity revocation
          const target = state.problems.find((p) => p.id === rec.public.problemId);
          if (target) {
            const beforeProper = (target.reviewHistory || []).filter((h) => ["red", "yellow", "green"].includes(h.grade)).length;
            const famRes = engine.calculateFamiliarityTransition(target, { today: simDate });
            const famEvent = {
              id: `fam-${actionCounter}`,
              kind: "familiarity",
              date: simDate,
              intervalDays: famRes.intervalDays,
              eligibleAgainAt: famRes.eligibleAgainAt,
              priorNextReview: target.nextReview || "",
              revokedAt: rng() < 0.15 ? nowIso : "",
            };
            target.reviewHistory = [...(target.reviewHistory || []), famEvent];
            target.nextReview = famRes.eligibleAgainAt || target.nextReview || "";
            const afterProper = target.reviewHistory.filter((h) => ["red", "yellow", "green"].includes(h.grade)).length;
            assert.equal(afterProper, beforeProper, "Familiarity must never inflate proper grade count");
          }
          queuePin = "";
        } else if (roll < 0.88 && state.problems.some((p) => (p.reviewHistory || []).length > 0)) {
          // Random history entry deletion (simulates deleting grades or familiarity entries)
          const withHistory = state.problems.filter((p) => (p.reviewHistory || []).length > 0);
          const target = pickOne(rng, withHistory);
          target.reviewHistory.splice(Math.floor(rng() * target.reviewHistory.length), 1);
          const proper = target.reviewHistory.filter((h) => ["red", "yellow", "green"].includes(h.grade));
          target.completionCount = proper.length;
          target.nextReview = proper.at(-1)?.nextReview || "";
          target.stage = proper.at(-1)?.newStage ?? 0;
        } else if (roll < 0.93 && state.problems.length > 5) {
          // Delete a whole problem while goals/queue may still reference it
          const victimIndex = Math.floor(rng() * state.problems.length);
          const [victim] = state.problems.splice(victimIndex, 1);
          if (queuePin === victim.id) queuePin = "";
          if (state.practiceV2Queue?.recommendation?.problemId === victim.id) state.practiceV2Queue = null;
        } else {
          // Scope changes + stale queue pins + pin deletion survival
          state.practicePlan = {
            ...state.practicePlan,
            studyListScope: pickOne(rng, scopes),
            capacityMinutes,
          };
          queuePin = rng() < 0.3 && rec.public ? `planned-${problemSlug(rec.public)}` : "";
        }

        state = StateV5.migrateStateToV5(state, { catalog: CATALOG });
        assert.ok((state.practiceTelemetry || []).length <= 500, "Telemetry exceeded 500 cap");
        const valRes = ServerValidation.validateTrackerState(state, 5);
        assert.equal(valRes.ok, true, `validateTrackerState failed at action ${actionCounter}: ${valRes.error}`);

        for (const p of state.problems) {
          assert.ok(Number.isFinite(Number(p.stage)), `Non-finite stage on ${p.id} at action ${actionCounter}`);
          assert.ok(Number.isFinite(Number(p.completionCount)) && Number(p.completionCount) >= 0, `Invalid completionCount on ${p.id}`);
          if (p.nextReview) {
            assert.ok(isIsoDateString(p.nextReview), `Invalid nextReview '${p.nextReview}' on ${p.id} at action ${actionCounter}`);
          }
        }

        // Persist through SQLite every 5th action (400 full DB writes) + test 409 stale-revision protection & backup pruning
        if (actionCounter % 5 === 0) {
          if (state.revision > 0 && rng() < 0.25) {
            const staleWrite = DbStore.saveUserState(
              db,
              1,
              { ...structuredClone(state), revision: state.revision - 1 },
              { catalog: CATALOG, backupRetention: BACKUP_LIMIT },
            );
            assert.equal(staleWrite.status, 409, `Expected 409 for stale write at action ${actionCounter}`);
          }
          saveRes = DbStore.saveUserState(db, 1, state, { catalog: CATALOG, backupRetention: BACKUP_LIMIT });
          assert.equal(saveRes.status, 200, `SQLite save failed at action ${actionCounter}: ${JSON.stringify(saveRes)}`);
          const backupCount = db.prepare("SELECT COUNT(*) AS c FROM state_backups WHERE user_id = 1").get().c;
          assert.ok(backupCount <= BACKUP_LIMIT, `Backup pruning failed: ${backupCount} > ${BACKUP_LIMIT}`);
          state = DbStore.hydrateUserState(db, 1, { catalog: CATALOG });
          assert.equal(ServerValidation.validateTrackerState(state, 5).ok, true, "Hydrated DB state failed validation");
        }
      }
    }

    assert.equal(actionCounter, 2500);
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
