const { encodeBackup } = require("./backup-codec.js");
const path = require("node:path");
const { createVerifiedSnapshot } = require("./sqlite-snapshot.js");
const StateV5 = require("./state-v5.js");
const AUTO_SCOPE_MIGRATION = "auto-study-scope-default";

const STANDARD_PROBLEM_KEYS = new Set([
  "id",
  "title",
  "titleSlug",
  "slug",
  "url",
  "difficulty",
  "topic",
  "topics",
  "listMemberships",
  "catalogOrder",
  "stage",
  "completionCount",
  "greenStreak",
  "lastGrade",
  "lastReviewedAt",
  "firstAttemptAt",
  "nextReview",
  "currentIntervalDays",
  "complexityKnown",
  "confidence",
  "status",
  "masteredAt",
  "solvedAt",
  "notes",
  "solution",
  "approaches",
  "reviewHistory",
  "createdAt",
  "updatedAt",
]);

const STANDARD_ATTEMPT_KEYS = new Set([
  "id",
  "kind",
  "entryKind",
  "grade",
  "date",
  "occurredAt",
  "createdAt",
  "assistance",
  "blocker",
  "friction",
  "solutionQuality",
  "approachId",
  "approachTier",
  "approachTitle",
  "timeComplexity",
  "spaceComplexity",
  "goalId",
  "goalOutcome",
  "complexityStatus",
  "complexityKnown",
  "previousStage",
  "newStage",
  "wasOverdue",
  "daysOverdue",
  "intervalDays",
  "elapsedMinutes",
  "timingStatus",
  "tags",
  "note",
  "isBacklogRepair",
  "source",
  "eligibleAgainAt",
  "revokedAt",
]);

const STANDARD_APPROACH_KEYS = new Set([
  "id",
  "problemId",
  "ladderTierKey",
  "tier",
  "title",
  "timeComplexity",
  "spaceComplexity",
  "isExpected",
  "explanation",
  "achieved",
  "achievedAt",
  "attemptCount",
  "createdAt",
  "updatedAt",
]);

const STANDARD_GOAL_KEYS = new Set([
  "id",
  "problemId",
  "goalType",
  "targetTier",
  "targetComplexity",
  "techniqueHint",
  "sourceAttemptId",
  "sourceApproachId",
  "dueDate",
  "status",
  "attemptCount",
  "lastAttemptedAt",
  "resolvedAt",
  "createdAt",
  "updatedAt",
]);

const STANDARD_TOP_LEVEL_KEYS = new Set([
  "version",
  "revision",
  "migratedFromRevision",
  "savedAt",
  "algorithmVersion",
  "trainingProfile",
  "practicePlan",
  "practiceV2Queue",
  "problems",
  "sessions",
  "unmatchedSessions",
  "unmatchedGoals",
  "practiceGoals",
  "practiceTelemetry",
  "recoveryProblemIds",
  "importMeta",
]);

function safeJsonParse(raw, fallback) {
  if (raw == null || raw === "") return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function extractExtras(obj, standardSet) {
  const extras = {};
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return extras;
  for (const key of Object.keys(obj)) {
    if (!standardSet.has(key) && obj[key] !== undefined) {
      extras[key] = obj[key];
    }
  }
  return extras;
}

function ensureColumn(database, tableName, columnName, definition) {
  const columns = database.prepare(`PRAGMA table_info(${tableName})`).all();
  if (columns.some((col) => col.name === columnName)) return;
  database.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
}

function ensureNormalizedSchema(database) {
  database.exec("PRAGMA busy_timeout = 5000");
  database.exec("PRAGMA journal_mode = WAL");
  database.exec("PRAGMA foreign_keys = ON");

  ensureColumn(database, "tracker_state", "migrated_from_revision", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(database, "tracker_state", "algorithm_version", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(database, "tracker_state", "training_profile_json", "TEXT NOT NULL DEFAULT '{}'");
  ensureColumn(database, "tracker_state", "practice_plan_json", "TEXT NOT NULL DEFAULT '{}'");
  ensureColumn(database, "tracker_state", "recovery_problem_ids_json", "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(database, "tracker_state", "practice_v2_queue_json", "TEXT");
  ensureColumn(database, "tracker_state", "practice_telemetry_json", "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(database, "tracker_state", "import_meta_json", "TEXT");
  ensureColumn(database, "tracker_state", "extras_json", "TEXT NOT NULL DEFAULT '{}'");
  ensureColumn(database, "tracker_state", "updated_at", "TEXT NOT NULL DEFAULT ''");

  database.exec(`
    CREATE TABLE IF NOT EXISTS problems (
      id TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      title_slug TEXT NOT NULL,
      url TEXT NOT NULL DEFAULT '',
      difficulty TEXT NOT NULL DEFAULT 'Medium',
      topic TEXT NOT NULL DEFAULT '',
      topics_json TEXT NOT NULL DEFAULT '[]',
      list_memberships_json TEXT NOT NULL DEFAULT '[]',
      catalog_order INTEGER,
      stage INTEGER NOT NULL DEFAULT 0,
      completion_count INTEGER NOT NULL DEFAULT 0,
      green_streak INTEGER NOT NULL DEFAULT 0,
      last_grade TEXT NOT NULL DEFAULT '',
      last_reviewed_at TEXT NOT NULL DEFAULT '',
      first_attempt_at TEXT NOT NULL DEFAULT '',
      next_review TEXT NOT NULL DEFAULT '',
      current_interval_days INTEGER NOT NULL DEFAULT 0,
      complexity_known INTEGER NOT NULL DEFAULT 0,
      confidence INTEGER,
      status TEXT NOT NULL DEFAULT 'todo',
      mastered_at TEXT NOT NULL DEFAULT '',
      solved_at TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      solution_json TEXT,
      extras_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (user_id, id),
      UNIQUE (user_id, title_slug),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS leetcode_catalog (
      slug TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      url TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attempts (
      id TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      problem_id TEXT NOT NULL,
      seq INTEGER NOT NULL DEFAULT 0,
      entry_kind TEXT NOT NULL CHECK(entry_kind IN ('attempt', 'imported', 'familiarity')),
      grade TEXT,
      date TEXT NOT NULL DEFAULT '',
      occurred_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT '',
      assistance TEXT NOT NULL DEFAULT '',
      blocker TEXT NOT NULL DEFAULT '',
      friction TEXT NOT NULL DEFAULT '',
      solution_quality TEXT NOT NULL DEFAULT '',
      approach_id TEXT NOT NULL DEFAULT '',
      approach_tier TEXT NOT NULL DEFAULT '',
      approach_title TEXT NOT NULL DEFAULT '',
      time_complexity TEXT NOT NULL DEFAULT '',
      space_complexity TEXT NOT NULL DEFAULT '',
      goal_id TEXT NOT NULL DEFAULT '',
      goal_outcome TEXT NOT NULL DEFAULT '',
      complexity_status TEXT NOT NULL DEFAULT '',
      complexity_known INTEGER,
      previous_stage INTEGER,
      new_stage INTEGER,
      was_overdue INTEGER,
      days_overdue INTEGER,
      interval_days INTEGER,
      elapsed_minutes REAL,
      timing_status TEXT NOT NULL DEFAULT '',
      tags_json TEXT NOT NULL DEFAULT '[]',
      note TEXT NOT NULL DEFAULT '',
      is_backlog_repair INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT '',
      eligible_again_at TEXT NOT NULL DEFAULT '',
      revoked_at TEXT NOT NULL DEFAULT '',
      extras_json TEXT NOT NULL DEFAULT '{}',
      PRIMARY KEY (user_id, id),
      FOREIGN KEY (user_id, problem_id) REFERENCES problems(user_id, id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS problem_approaches (
      id TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      problem_id TEXT NOT NULL,
      ladder_tier_key TEXT NOT NULL DEFAULT '',
      tier TEXT NOT NULL,
      title TEXT NOT NULL,
      time_complexity TEXT NOT NULL DEFAULT '',
      space_complexity TEXT NOT NULL DEFAULT '',
      is_expected INTEGER NOT NULL DEFAULT 0,
      explanation TEXT NOT NULL DEFAULT '',
      achieved INTEGER NOT NULL DEFAULT 1,
      achieved_at TEXT NOT NULL DEFAULT '',
      attempt_count INTEGER NOT NULL DEFAULT 1,
      extras_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (user_id, id),
      FOREIGN KEY (user_id, problem_id) REFERENCES problems(user_id, id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS practice_goals (
      id TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      problem_id TEXT NOT NULL,
      goal_type TEXT NOT NULL CHECK(goal_type IN ('optimize', 'alternative', 'stretch')),
      target_tier TEXT NOT NULL,
      target_complexity TEXT NOT NULL DEFAULT '',
      technique_hint TEXT NOT NULL DEFAULT '',
      source_attempt_id TEXT NOT NULL DEFAULT '',
      source_approach_id TEXT NOT NULL DEFAULT '',
      due_date TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('active', 'achieved', 'paused', 'dismissed')),
      attempt_count INTEGER NOT NULL DEFAULT 0,
      last_attempted_at TEXT NOT NULL DEFAULT '',
      resolved_at TEXT NOT NULL DEFAULT '',
      extras_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (user_id, id),
      FOREIGN KEY (user_id, problem_id) REFERENCES problems(user_id, id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS problems_user_due_idx ON problems(user_id, next_review);
    CREATE INDEX IF NOT EXISTS problems_user_grade_idx ON problems(user_id, last_grade);
    CREATE INDEX IF NOT EXISTS attempts_user_problem_idx ON attempts(user_id, problem_id, seq);
    CREATE INDEX IF NOT EXISTS attempts_user_kind_date_idx ON attempts(user_id, entry_kind, date);
    CREATE INDEX IF NOT EXISTS approaches_user_problem_idx ON problem_approaches(user_id, problem_id);
    CREATE INDEX IF NOT EXISTS goals_user_status_due_idx ON practice_goals(user_id, status, due_date);
  `);
}

function createPreV5MigrationSnapshot(database, dbPath) {
  const dir = path.dirname(dbPath);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const snapshotPath = path.join(dir, `tracker-pre-v5-${stamp}.sqlite`);
  const created = createVerifiedSnapshot(database, dbPath, snapshotPath);
  console.log(`${created ? "Created" : "Verified existing"} pre-v5 migration snapshot: ${snapshotPath}`);
  return snapshotPath;
}

function uniqueProblemSlug(problem, usedSlugs) {
  const base = StateV5.canonicalizeSlug(problem.titleSlug || problem.slug, problem.title, problem.url) || String(problem.id || "problem").toLowerCase();
  let slug = base;
  let counter = 2;
  while (usedSlugs.has(slug)) {
    slug = `${base}-${counter++}`;
  }
  usedSlugs.add(slug);
  return slug;
}

function upsertProblemStmt(database) {
  return database.prepare(`
    INSERT INTO problems (
      id, user_id, title, title_slug, url, difficulty, topic,
      topics_json, list_memberships_json, catalog_order, stage, completion_count,
      green_streak, last_grade, last_reviewed_at, first_attempt_at, next_review,
      current_interval_days, complexity_known, confidence, status, mastered_at,
      solved_at, notes, solution_json, extras_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, id) DO UPDATE SET
      title = excluded.title,
      title_slug = excluded.title_slug,
      url = excluded.url,
      difficulty = excluded.difficulty,
      topic = excluded.topic,
      topics_json = excluded.topics_json,
      list_memberships_json = excluded.list_memberships_json,
      catalog_order = excluded.catalog_order,
      stage = excluded.stage,
      completion_count = excluded.completion_count,
      green_streak = excluded.green_streak,
      last_grade = excluded.last_grade,
      last_reviewed_at = excluded.last_reviewed_at,
      first_attempt_at = excluded.first_attempt_at,
      next_review = excluded.next_review,
      current_interval_days = excluded.current_interval_days,
      complexity_known = excluded.complexity_known,
      confidence = excluded.confidence,
      status = excluded.status,
      mastered_at = excluded.mastered_at,
      solved_at = excluded.solved_at,
      notes = excluded.notes,
      solution_json = excluded.solution_json,
      extras_json = excluded.extras_json,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at
  `);
}

function upsertAttemptStmt(database) {
  return database.prepare(`
    INSERT INTO attempts (
      id, user_id, problem_id, seq, entry_kind, grade, date, occurred_at, created_at,
      assistance, blocker, friction, solution_quality, approach_id, approach_tier,
      approach_title, time_complexity, space_complexity, goal_id, goal_outcome,
      complexity_status, complexity_known, previous_stage, new_stage, was_overdue,
      days_overdue, interval_days, elapsed_minutes, timing_status, tags_json, note,
      is_backlog_repair, source, eligible_again_at, revoked_at, extras_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, id) DO UPDATE SET
      problem_id = excluded.problem_id,
      seq = excluded.seq,
      entry_kind = excluded.entry_kind,
      grade = excluded.grade,
      date = excluded.date,
      occurred_at = excluded.occurred_at,
      created_at = excluded.created_at,
      assistance = excluded.assistance,
      blocker = excluded.blocker,
      friction = excluded.friction,
      solution_quality = excluded.solution_quality,
      approach_id = excluded.approach_id,
      approach_tier = excluded.approach_tier,
      approach_title = excluded.approach_title,
      time_complexity = excluded.time_complexity,
      space_complexity = excluded.space_complexity,
      goal_id = excluded.goal_id,
      goal_outcome = excluded.goal_outcome,
      complexity_status = excluded.complexity_status,
      complexity_known = excluded.complexity_known,
      previous_stage = excluded.previous_stage,
      new_stage = excluded.new_stage,
      was_overdue = excluded.was_overdue,
      days_overdue = excluded.days_overdue,
      interval_days = excluded.interval_days,
      elapsed_minutes = excluded.elapsed_minutes,
      timing_status = excluded.timing_status,
      tags_json = excluded.tags_json,
      note = excluded.note,
      is_backlog_repair = excluded.is_backlog_repair,
      source = excluded.source,
      eligible_again_at = excluded.eligible_again_at,
      revoked_at = excluded.revoked_at,
      extras_json = excluded.extras_json
  `);
}

function upsertApproachStmt(database) {
  return database.prepare(`
    INSERT INTO problem_approaches (
      id, user_id, problem_id, ladder_tier_key, tier, title,
      time_complexity, space_complexity, is_expected, explanation,
      achieved, achieved_at, attempt_count, extras_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, id) DO UPDATE SET
      problem_id = excluded.problem_id,
      ladder_tier_key = excluded.ladder_tier_key,
      tier = excluded.tier,
      title = excluded.title,
      time_complexity = excluded.time_complexity,
      space_complexity = excluded.space_complexity,
      is_expected = excluded.is_expected,
      explanation = excluded.explanation,
      achieved = excluded.achieved,
      achieved_at = excluded.achieved_at,
      attempt_count = excluded.attempt_count,
      extras_json = excluded.extras_json,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at
  `);
}

function upsertGoalStmt(database) {
  return database.prepare(`
    INSERT INTO practice_goals (
      id, user_id, problem_id, goal_type, target_tier, target_complexity,
      technique_hint, source_attempt_id, source_approach_id, due_date, status,
      attempt_count, last_attempted_at, resolved_at, extras_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, id) DO UPDATE SET
      problem_id = excluded.problem_id,
      goal_type = excluded.goal_type,
      target_tier = excluded.target_tier,
      target_complexity = excluded.target_complexity,
      technique_hint = excluded.technique_hint,
      source_attempt_id = excluded.source_attempt_id,
      source_approach_id = excluded.source_approach_id,
      due_date = excluded.due_date,
      status = excluded.status,
      attempt_count = excluded.attempt_count,
      last_attempted_at = excluded.last_attempted_at,
      resolved_at = excluded.resolved_at,
      extras_json = excluded.extras_json,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at
  `);
}

function syncNormalizedTablesForUser(database, userId, v5State) {
  const problems = Array.isArray(v5State.problems) ? v5State.problems : [];
  const pStmt = upsertProblemStmt(database);
  const aStmt = upsertAttemptStmt(database);
  const appStmt = upsertApproachStmt(database);
  const gStmt = upsertGoalStmt(database);

  const usedSlugs = new Set();
  const activeProblemIds = new Set();
  const activeAttemptIds = new Set();
  const activeApproachIds = new Set();
  const activeGoalIds = new Set();

  // Clear slug uniqueness conflicts by removing deleted/replaced problems first (non-cascading for surviving IDs).
  const candidateProblemIds = new Set(problems.map((p) => String(p.id || "")).filter(Boolean));
  const existingProblemRows = database.prepare("SELECT id, title_slug FROM problems WHERE user_id = ?").all(userId);
  for (const row of existingProblemRows) {
    if (!candidateProblemIds.has(row.id)) {
      database.prepare("DELETE FROM problems WHERE user_id = ? AND id = ?").run(userId, row.id);
    }
  }
  // If any surviving ID swapped slugs with another surviving ID, temporarily park colliding slugs so UPDATE doesn't hit UNIQUE(user_id, title_slug).
  const preparedProblems = problems.map((p, index) => {
    const pid = String(p.id || p.titleSlug || `p-${index + 1}`);
    const slug = uniqueProblemSlug({ ...p, id: pid }, usedSlugs);
    activeProblemIds.add(pid);
    return { raw: p, pid, slug };
  });

  // Temporary rename pass only when needed to avoid UNIQUE swap conflicts
  const existingSlugById = new Map(existingProblemRows.filter((r) => candidateProblemIds.has(r.id)).map((r) => [r.id, r.title_slug]));
  const slugCollision = preparedProblems.some(({ pid, slug }) => {
    const prevSlug = existingSlugById.get(pid);
    return prevSlug !== undefined && prevSlug !== slug;
  });
  if (slugCollision) {
    database.prepare("UPDATE problems SET title_slug = '__tmp_' || id WHERE user_id = ?").run(userId);
  }

  for (const { raw: p, pid, slug } of preparedProblems) {
    const extras = extractExtras(p, STANDARD_PROBLEM_KEYS);
    pStmt.run(
      pid,
      userId,
      String(p.title || pid),
      slug,
      String(p.url || ""),
      String(p.difficulty || "Medium"),
      String(p.topic || ""),
      JSON.stringify(Array.isArray(p.topics) ? p.topics : []),
      JSON.stringify(Array.isArray(p.listMemberships) ? p.listMemberships : []),
      p.catalogOrder == null ? null : Number(p.catalogOrder),
      Number(p.stage || 0),
      Number(p.completionCount || 0),
      Number(p.greenStreak || 0),
      String(p.lastGrade || ""),
      String(p.lastReviewedAt || ""),
      String(p.firstAttemptAt || ""),
      String(p.nextReview || ""),
      Number(p.currentIntervalDays || 0),
      p.complexityKnown ? 1 : 0,
      p.confidence == null ? null : Number(p.confidence),
      String(p.status || "todo"),
      String(p.masteredAt || ""),
      String(p.solvedAt || ""),
      String(p.notes || ""),
      p.solution ? JSON.stringify(p.solution) : null,
      JSON.stringify(extras),
      String(p.createdAt || ""),
      String(p.updatedAt || ""),
    );

    const history = Array.isArray(p.reviewHistory) ? p.reviewHistory : [];
    history.forEach((h, seqIdx) => {
      if (!h || typeof h !== "object") return;
      const entryKind =
        h.kind === "familiarity" ? "familiarity" : h.grade === "imported" ? "imported" : "attempt";
      let aid = String(h.id || "").trim();
      if (!aid || activeAttemptIds.has(aid)) {
        aid = `${pid}-${entryKind}-${h.date || "nd"}-${seqIdx + 1}`;
        while (activeAttemptIds.has(aid)) aid += "_";
      }
      activeAttemptIds.add(aid);
      const aExtras = extractExtras(h, STANDARD_ATTEMPT_KEYS);
      aStmt.run(
        aid,
        userId,
        pid,
        seqIdx,
        entryKind,
        h.grade == null ? null : String(h.grade),
        String(h.date || StateV5.normalizeIsoDate(h.occurredAt || h.createdAt) || ""),
        String(h.occurredAt || ""),
        String(h.createdAt || ""),
        String(h.assistance || ""),
        String(h.blocker || ""),
        String(h.friction || ""),
        String(h.solutionQuality || ""),
        String(h.approachId || ""),
        String(h.approachTier || ""),
        String(h.approachTitle || ""),
        String(h.timeComplexity || ""),
        String(h.spaceComplexity || ""),
        String(h.goalId || ""),
        String(h.goalOutcome || ""),
        String(h.complexityStatus || ""),
        h.complexityKnown == null ? null : h.complexityKnown ? 1 : 0,
        h.previousStage == null ? null : Number(h.previousStage),
        h.newStage == null ? null : Number(h.newStage),
        h.wasOverdue == null ? null : h.wasOverdue ? 1 : 0,
        h.daysOverdue == null ? null : Number(h.daysOverdue),
        h.intervalDays == null ? null : Number(h.intervalDays),
        h.elapsedMinutes == null || h.elapsedMinutes === "" ? null : Number(h.elapsedMinutes),
        String(h.timingStatus || ""),
        JSON.stringify(Array.isArray(h.tags) ? h.tags : []),
        String(h.note || ""),
        h.isBacklogRepair ? 1 : 0,
        String(h.source || ""),
        String(h.eligibleAgainAt || ""),
        String(h.revokedAt || ""),
        JSON.stringify(aExtras),
      );
    });

    const approaches = Array.isArray(p.approaches) ? p.approaches : [];
    approaches.forEach((app, idx) => {
      const normalized = StateV5.normalizeProblemApproach(app, pid);
      if (!normalized) return;
      let appId = normalized.id || `${pid}-app-${idx + 1}`;
      while (activeApproachIds.has(appId)) appId += "_";
      activeApproachIds.add(appId);
      const appExtras = extractExtras(app, STANDARD_APPROACH_KEYS);
      appStmt.run(
        appId,
        userId,
        pid,
        normalized.ladderTierKey,
        normalized.tier,
        normalized.title,
        normalized.timeComplexity,
        normalized.spaceComplexity,
        normalized.isExpected ? 1 : 0,
        normalized.explanation,
        normalized.achieved ? 1 : 0,
        normalized.achievedAt,
        normalized.attemptCount,
        JSON.stringify(appExtras),
        normalized.createdAt,
        normalized.updatedAt,
      );
    });
  }

  // Delete attempts and approaches removed since last save
  for (const row of database.prepare("SELECT id FROM attempts WHERE user_id = ?").all(userId)) {
    if (!activeAttemptIds.has(row.id)) {
      database.prepare("DELETE FROM attempts WHERE user_id = ? AND id = ?").run(userId, row.id);
    }
  }
  for (const row of database.prepare("SELECT id FROM problem_approaches WHERE user_id = ?").all(userId)) {
    if (!activeApproachIds.has(row.id)) {
      database.prepare("DELETE FROM problem_approaches WHERE user_id = ? AND id = ?").run(userId, row.id);
    }
  }

  const goals = Array.isArray(v5State.practiceGoals) ? v5State.practiceGoals : [];
  for (const rawGoal of goals) {
    const g = StateV5.normalizePracticeGoal(rawGoal);
    if (!g || !activeProblemIds.has(g.problemId)) continue;
    let gid = g.id;
    if (activeGoalIds.has(gid)) continue;
    activeGoalIds.add(gid);
    const gExtras = extractExtras(rawGoal, STANDARD_GOAL_KEYS);
    gStmt.run(
      gid,
      userId,
      g.problemId,
      g.goalType,
      g.targetTier,
      g.targetComplexity,
      g.techniqueHint,
      g.sourceAttemptId,
      g.sourceApproachId,
      g.dueDate,
      g.status,
      g.attemptCount,
      g.lastAttemptedAt,
      g.resolvedAt,
      JSON.stringify(gExtras),
      g.createdAt,
      g.updatedAt,
    );
  }
  for (const row of database.prepare("SELECT id FROM practice_goals WHERE user_id = ?").all(userId)) {
    if (!activeGoalIds.has(row.id)) {
      database.prepare("DELETE FROM practice_goals WHERE user_id = ? AND id = ?").run(userId, row.id);
    }
  }
}

function unmatchedSessions({ problems = [], sessions = [] }) {
  const attemptIds = new Map(problems.map(({ id, reviewHistory }) => [String(id), new Set(
    (reviewHistory || []).filter((entry) => StateV5.isProperGrade(entry.grade)).map((entry) => entry.id),
  )]));
  return sessions.filter((session) => !StateV5.isProperGrade(session.grade) || !session.historyEntryId ||
    !attemptIds.get(String(session.problemId))?.has(session.historyEntryId));
}

function writeEnvelopeRow(database, { userId, v5State, revision, migratedFromRevision, savedAt }) {
  const extras = extractExtras(v5State, STANDARD_TOP_LEVEL_KEYS);
  const preservedSessions = unmatchedSessions(v5State);
  if (preservedSessions.length) extras.unmatchedSessions = preservedSessions;
  const preservedGoals = v5State.practiceGoals.filter(({ problemId }) => problemId.startsWith("unlinked:"));
  if (preservedGoals.length) extras.unmatchedGoals = preservedGoals;
  database.prepare(`
    INSERT INTO tracker_state (
      user_id, version, revision, migrated_from_revision, algorithm_version,
      training_profile_json, practice_plan_json, recovery_problem_ids_json,
      practice_v2_queue_json, practice_telemetry_json, import_meta_json, extras_json,
      state_json, saved_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      version = excluded.version,
      revision = excluded.revision,
      migrated_from_revision = CASE
        WHEN excluded.migrated_from_revision > 0 THEN excluded.migrated_from_revision
        ELSE tracker_state.migrated_from_revision
      END,
      algorithm_version = excluded.algorithm_version,
      training_profile_json = excluded.training_profile_json,
      practice_plan_json = excluded.practice_plan_json,
      recovery_problem_ids_json = excluded.recovery_problem_ids_json,
      practice_v2_queue_json = excluded.practice_v2_queue_json,
      practice_telemetry_json = excluded.practice_telemetry_json,
      import_meta_json = excluded.import_meta_json,
      extras_json = excluded.extras_json,
      state_json = '',
      saved_at = excluded.saved_at,
      updated_at = excluded.updated_at
  `).run(
    userId,
    StateV5.STATE_VERSION,
    revision,
    Number(migratedFromRevision || 0),
    String(v5State.algorithmVersion || StateV5.ALGORITHM_VERSION),
    JSON.stringify(v5State.trainingProfile || StateV5.DEFAULT_TRAINING_PROFILE),
    JSON.stringify(v5State.practicePlan || StateV5.DEFAULT_PRACTICE_PLAN),
    JSON.stringify(Array.isArray(v5State.recoveryProblemIds) ? v5State.recoveryProblemIds : []),
    v5State.practiceV2Queue ? JSON.stringify(v5State.practiceV2Queue) : null,
    JSON.stringify(Array.isArray(v5State.practiceTelemetry) ? v5State.practiceTelemetry : []),
    v5State.importMeta == null ? null : JSON.stringify(v5State.importMeta),
    JSON.stringify(extras),
    savedAt,
    savedAt,
  );
}

function readLegacyTrackerState(row) {
  const state = safeJsonParse(row.state_json, null);
  if (!state || !Array.isArray(state.problems) || (state.sessions !== undefined && !Array.isArray(state.sessions))) {
    throw new Error(`Legacy tracker state could not be read for user ${row.user_id}`);
  }
  return { ...state, version: row.version };
}

function migratePendingUsersToV5(database, dbPath, { catalog, backupRetention = 20 } = {}) {
  ensureNormalizedSchema(database);
  const pendingUsers = database.prepare("SELECT user_id FROM tracker_state WHERE version < ?").all(StateV5.STATE_VERSION);
  if (pendingUsers.length === 0) return { migratedUsers: 0 };

  createPreV5MigrationSnapshot(database, dbPath);
  const alreadyApplied = readAutoScopeMigration(database);
  const readLegacyState = database.prepare("SELECT user_id, version, revision, state_json, saved_at FROM tracker_state WHERE user_id = ? AND version < ?");

  let migratedUsers = 0;
  for (const { user_id: userId } of pendingUsers) {
    database.exec("BEGIN IMMEDIATE");
    try {
      const row = readLegacyState.get(userId, StateV5.STATE_VERSION);
      if (!row) {
        database.exec("COMMIT");
        continue;
      }
      const oldRevision = Number(row.revision || 0);
      const v5State = StateV5.migrateStateToV5(readLegacyTrackerState(row), { catalog });
      if (!alreadyApplied.get(AUTO_SCOPE_MIGRATION) && v5State.practicePlan.studyListScope !== "auto") {
        v5State.trainingProfile.studyListScope = "auto";
        v5State.practicePlan.studyListScope = "auto";
        v5State.practiceV2Queue = null;
      }
      const now = new Date().toISOString();
      if (row.state_json && row.state_json.trim()) {
        database.prepare("INSERT INTO state_backups (user_id, revision, state_json, created_at, reason) VALUES (?, ?, ?, ?, ?)")
          .run(userId, oldRevision, row.state_json, now, "pre-v5-migration");
      }
      syncNormalizedTablesForUser(database, userId, v5State);
      writeEnvelopeRow(database, {
        userId,
        v5State,
        revision: oldRevision + 1,
        migratedFromRevision: oldRevision,
        savedAt: row.saved_at || now,
      });
      trimHostedBackups(database, userId, backupRetention);
      database.exec("COMMIT");
      migratedUsers += 1;
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }

  if (migratedUsers > 0) {
    try {
      database.exec("PRAGMA wal_checkpoint(TRUNCATE)");
      database.exec("VACUUM");
    } catch (error) {
      console.warn(`Post-migration VACUUM skipped: ${error.message}`);
    }
  }
  return { migratedUsers };
}

function readAutoScopeMigration(database) {
  database.exec("CREATE TABLE IF NOT EXISTS tracker_migrations (name TEXT PRIMARY KEY)");
  return database.prepare("SELECT 1 FROM tracker_migrations WHERE name = ?");
}

function applyAutoStudyScopeDefault(database) {
  const alreadyApplied = readAutoScopeMigration(database);
  if (alreadyApplied.get(AUTO_SCOPE_MIGRATION)) return 0;

  database.exec("BEGIN IMMEDIATE");
  try {
    let updated = 0;
    if (!alreadyApplied.get(AUTO_SCOPE_MIGRATION)) {
      const result = database.prepare(`
        UPDATE tracker_state
        SET training_profile_json = json_set(training_profile_json, '$.studyListScope', 'auto'),
            practice_plan_json = json_set(practice_plan_json, '$.studyListScope', 'auto'),
            practice_v2_queue_json = NULL,
            migrated_from_revision = revision,
            revision = revision + 1
        WHERE version = ? AND coalesce(
          json_extract(practice_plan_json, '$.studyListScope'),
          json_extract(training_profile_json, '$.studyListScope'),
          'auto'
        ) <> 'auto'
      `).run(StateV5.STATE_VERSION);
      updated = result.changes;
      database.prepare("INSERT INTO tracker_migrations (name) VALUES (?)").run(AUTO_SCOPE_MIGRATION);
    }
    database.exec("COMMIT");
    return updated;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

function stripUndefinedKeys(obj) {
  for (const key of Object.keys(obj)) {
    if (obj[key] === undefined) delete obj[key];
  }
  return obj;
}

function hydrateUserState(database, userId, { catalog } = {}) {
  const row = database.prepare("SELECT * FROM tracker_state WHERE user_id = ?").get(userId);
  if (!row) return StateV5.createEmptyState();

  // Safety fallback if somehow a legacy blob exists without normalized rows
  if (Number(row.version || 0) < StateV5.STATE_VERSION) {
    const migrated = StateV5.migrateStateToV5(readLegacyTrackerState(row), { catalog });
    return {
      ...migrated,
      version: Number(row.version),
      revision: Number(row.revision || 0),
      migratedFromRevision: Number(row.migrated_from_revision || 0),
      savedAt: row.saved_at,
    };
  }

  const problemRows = database.prepare("SELECT * FROM problems WHERE user_id = ? ORDER BY rowid ASC").all(userId);
  const attemptRows = database.prepare("SELECT * FROM attempts WHERE user_id = ? ORDER BY problem_id ASC, seq ASC, date ASC").all(userId);
  const approachRows = database.prepare("SELECT * FROM problem_approaches WHERE user_id = ? ORDER BY rowid ASC").all(userId);
  const goalRows = database.prepare("SELECT * FROM practice_goals WHERE user_id = ? ORDER BY rowid ASC").all(userId);

  const attemptsByProblem = new Map();
  const sessions = [];
  for (const a of attemptRows) {
    const aExtras = safeJsonParse(a.extras_json, {});
    const parsedTags = safeJsonParse(a.tags_json, []);
    const entry = {
      ...aExtras,
      id: a.id,
      date: a.date,
      occurredAt: a.occurred_at || undefined,
      createdAt: a.created_at || undefined,
      grade: a.grade || undefined,
      kind: a.entry_kind === "familiarity" ? "familiarity" : aExtras.kind,
      assistance: a.assistance || undefined,
      blocker: a.blocker || undefined,
      friction: a.friction || undefined,
      solutionQuality: a.solution_quality || undefined,
      approachId: a.approach_id || undefined,
      approachTier: a.approach_tier || undefined,
      approachTitle: a.approach_title || undefined,
      timeComplexity: a.time_complexity || undefined,
      spaceComplexity: a.space_complexity || undefined,
      goalId: a.goal_id || undefined,
      goalOutcome: a.goal_outcome || undefined,
      complexityStatus: a.complexity_status || undefined,
      complexityKnown: a.complexity_known == null ? undefined : Boolean(a.complexity_known),
      previousStage: a.previous_stage == null ? undefined : a.previous_stage,
      newStage: a.new_stage == null ? undefined : a.new_stage,
      wasOverdue: a.was_overdue == null ? undefined : Boolean(a.was_overdue),
      daysOverdue: a.days_overdue == null ? undefined : a.days_overdue,
      intervalDays: a.interval_days == null ? undefined : a.interval_days,
      elapsedMinutes: a.elapsed_minutes == null ? undefined : a.elapsed_minutes,
      timingStatus: a.timing_status || undefined,
      tags: parsedTags.length > 0 ? parsedTags : undefined,
      note: a.note || undefined,
      isBacklogRepair: a.is_backlog_repair ? true : undefined,
      source: a.source || undefined,
      eligibleAgainAt: a.eligible_again_at || undefined,
      revokedAt: a.revoked_at || undefined,
    };
    stripUndefinedKeys(entry);
    if (!attemptsByProblem.has(a.problem_id)) attemptsByProblem.set(a.problem_id, []);
    attemptsByProblem.get(a.problem_id).push(entry);
  }

  const approachesByProblem = new Map();
  for (const app of approachRows) {
    const appExtras = safeJsonParse(app.extras_json, {});
    const item = {
      ...appExtras,
      id: app.id,
      problemId: app.problem_id,
      ladderTierKey: app.ladder_tier_key,
      tier: app.tier,
      title: app.title,
      timeComplexity: app.time_complexity,
      spaceComplexity: app.space_complexity,
      isExpected: Boolean(app.is_expected),
      explanation: app.explanation,
      achieved: Boolean(app.achieved),
      achievedAt: app.achieved_at,
      attemptCount: app.attempt_count,
      createdAt: app.created_at,
      updatedAt: app.updated_at,
    };
    if (!approachesByProblem.has(app.problem_id)) approachesByProblem.set(app.problem_id, []);
    approachesByProblem.get(app.problem_id).push(item);
  }

  const problems = problemRows.map((p) => {
    const pExtras = safeJsonParse(p.extras_json, {});
    const history = attemptsByProblem.get(p.id) || [];
    for (const h of history) {
      if (StateV5.isProperGrade(h.grade)) {
        const { id: historyEntryId, ...attempt } = h;
        sessions.push(stripUndefinedKeys({
          ...attempt,
          problemId: p.id,
          title: p.title,
          topic: p.topic,
          grade: h.grade,
          assistance: h.assistance || "",
          stage: h.newStage ?? p.stage,
          status: p.status,
          historyEntryId,
          backfilled: Boolean(h.backfilled),
          elapsedMinutes: h.elapsedMinutes,
          goalOutcome: h.goalOutcome,
        }));
      }
    }
    const obj = {
      ...pExtras,
      id: p.id,
      title: p.title,
      titleSlug: p.title_slug,
      url: p.url,
      difficulty: p.difficulty,
      topic: p.topic,
      listMemberships: safeJsonParse(p.list_memberships_json, []),
      stage: p.stage,
      completionCount: p.completion_count,
      greenStreak: p.green_streak,
      lastGrade: p.last_grade,
      lastReviewedAt: p.last_reviewed_at,
      firstAttemptAt: p.first_attempt_at,
      nextReview: p.next_review,
      currentIntervalDays: p.current_interval_days,
      complexityKnown: Boolean(p.complexity_known),
      status: p.status,
      masteredAt: p.mastered_at,
      solvedAt: p.solved_at,
      notes: p.notes,
      approaches: approachesByProblem.get(p.id) || [],
      reviewHistory: history,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    };
    const topics = safeJsonParse(p.topics_json, []);
    if (topics.length > 0) obj.topics = topics;
    if (p.catalog_order != null) obj.catalogOrder = p.catalog_order;
    if (p.confidence != null) obj.confidence = p.confidence;
    if (p.solution_json) obj.solution = safeJsonParse(p.solution_json, null);
    return obj;
  });

  const practiceGoals = goalRows.map((g) => ({
    ...safeJsonParse(g.extras_json, {}),
    id: g.id,
    problemId: g.problem_id,
    goalType: g.goal_type,
    targetTier: g.target_tier,
    targetComplexity: g.target_complexity,
    techniqueHint: g.technique_hint,
    sourceAttemptId: g.source_attempt_id,
    sourceApproachId: g.source_approach_id,
    dueDate: g.due_date,
    status: g.status,
    attemptCount: g.attempt_count,
    lastAttemptedAt: g.last_attempted_at,
    resolvedAt: g.resolved_at,
    createdAt: g.created_at,
    updatedAt: g.updated_at,
  }));

  const { unmatchedSessions: preservedSessions, unmatchedGoals: preservedGoals, ...envelopeExtras } = safeJsonParse(row.extras_json, {}) || {};
  return {
    ...envelopeExtras,
    version: Number(row.version || StateV5.STATE_VERSION),
    revision: Number(row.revision || 0),
    migratedFromRevision: Number(row.migrated_from_revision || 0),
    savedAt: row.saved_at,
    algorithmVersion: row.algorithm_version || StateV5.ALGORITHM_VERSION,
    trainingProfile: safeJsonParse(row.training_profile_json, { ...StateV5.DEFAULT_TRAINING_PROFILE }),
    practicePlan: safeJsonParse(row.practice_plan_json, { ...StateV5.DEFAULT_PRACTICE_PLAN }),
    practiceV2Queue: safeJsonParse(row.practice_v2_queue_json, null),
    problems,
    sessions: [...sessions, ...(Array.isArray(preservedSessions) ? preservedSessions : [])],
    practiceGoals: [...practiceGoals, ...(Array.isArray(preservedGoals) ? preservedGoals : [])],
    practiceTelemetry: safeJsonParse(row.practice_telemetry_json, []),
    recoveryProblemIds: safeJsonParse(row.recovery_problem_ids_json, []),
    importMeta: safeJsonParse(row.import_meta_json, null),
  };
}

function domainFingerprint(state) {
  return JSON.stringify({
    trainingProfile: state.trainingProfile,
    practicePlan: state.practicePlan,
    problems: state.problems,
    unmatchedSessions: unmatchedSessions(state),
    leetcodeImportHistory: state.leetcodeImportHistory,
    practiceGoals: state.practiceGoals,
    recoveryProblemIds: state.recoveryProblemIds,
  });
}

function saveUserState(database, userId, incomingState, { catalog, backupRetention = 20 } = {}) {
  const existing = database.prepare("SELECT version, revision FROM tracker_state WHERE user_id = ?").get(userId);
  const expectedRevision = Number(incomingState.revision || 0);
  const currentRevision = existing ? Number(existing.revision || 0) : 0;

  if (expectedRevision !== currentRevision) {
    return {
      status: 409,
      body: {
        error: "Tracker state changed in another tab or device",
        currentRevision,
      },
    };
  }

  const incomingVersion = Number(incomingState.version || 0);
  if (incomingVersion > 0 && incomingVersion < StateV5.STATE_VERSION) {
    return {
      status: 409,
      body: {
        error: "Your open tab is from an older app version; reload to sync.",
        currentRevision,
        requiresReload: true,
      },
    };
  }

  const previousState = existing ? hydrateUserState(database, userId, { catalog }) : null;
  const savedAt = new Date().toISOString();
  const nextRevision = currentRevision + 1;
  const nextState = StateV5.migrateStateToV5(
    {
      ...incomingState,
      savedAt,
      revision: nextRevision,
    },
    { catalog },
  );
  if (incomingState.leetcodeImportHistory !== undefined) {
    const history = require("./hosted-import-history");
    nextState.leetcodeImportHistory = history.mergeEntries([], incomingState.leetcodeImportHistory);
  }

  const shouldCreateBackup = Boolean(previousState) && domainFingerprint(previousState) !== domainFingerprint(nextState);

  database.exec("BEGIN IMMEDIATE");
  try {
    // The preflight read gives a quick conflict response in the common case,
    // but another connection can commit after it and before this transaction
    // acquires the write lock. Recheck under the lock so a stale full-state
    // save cannot overwrite that newer revision.
    if (!database.prepare("SELECT 1 FROM users WHERE id = ?").get(userId)) {
      database.exec("ROLLBACK");
      return { status: 404, body: { error: "Account no longer exists" } };
    }
    const lockedRow = database.prepare("SELECT revision FROM tracker_state WHERE user_id = ?").get(userId);
    if (Boolean(lockedRow) !== Boolean(existing) || Number(lockedRow?.revision || 0) !== currentRevision) {
      database.exec("ROLLBACK");
      return {
        status: 409,
        body: {
          error: "Tracker state changed in another tab or device",
          currentRevision: Number(lockedRow?.revision || 0),
        },
      };
    }
    if (shouldCreateBackup) {
      database.prepare("INSERT INTO state_backups (user_id, revision, state_json, created_at, reason) VALUES (?, ?, ?, ?, ?)")
        .run(userId, currentRevision, encodeBackup(previousState), savedAt, "save");
      trimHostedBackups(database, userId, backupRetention);
    }
    syncNormalizedTablesForUser(database, userId, nextState);
    if (nextState.leetcodeImportHistory?.length) {
      const addProblem = database.prepare("INSERT OR IGNORE INTO leetcode_catalog (slug, title, url) VALUES (?, ?, ?)");
      for (const entry of nextState.leetcodeImportHistory) {
        if (!catalog?.match?.({ titleSlug: entry.slug })) addProblem.run(entry.slug, entry.title, entry.url);
      }
    }
    writeEnvelopeRow(database, {
      userId,
      v5State: nextState,
      revision: nextRevision,
      migratedFromRevision: 0,
      savedAt,
    });
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }

  return {
    status: 200,
    body: {
      ok: true,
      savedAt,
      revision: nextRevision,
      version: StateV5.STATE_VERSION,
    },
  };
}

function savePracticeQueue(database, userId, queuePayload, expectedRevision) {
  const existing = database.prepare("SELECT revision FROM tracker_state WHERE user_id = ?").get(userId);
  const currentRevision = existing ? Number(existing.revision || 0) : 0;
  if (Number(expectedRevision || 0) !== currentRevision) {
    return {
      status: 409,
      body: { error: "Tracker state changed in another tab or device", currentRevision },
    };
  }
  if (!existing) {
    return {
      status: 404,
      body: { error: "Tracker state not initialized" },
    };
  }

  const savedAt = new Date().toISOString();
  const nextRevision = currentRevision + 1;
  database.exec("BEGIN IMMEDIATE");
  try {
    const check = database.prepare("SELECT revision FROM tracker_state WHERE user_id = ?").get(userId);
    if (!check || Number(check.revision || 0) !== currentRevision) {
      database.exec("ROLLBACK");
      return {
        status: 409,
        body: { error: "Tracker state changed in another tab or device", currentRevision: Number(check?.revision || 0) },
      };
    }
    database.prepare(`
      UPDATE tracker_state
      SET practice_v2_queue_json = ?, algorithm_version = COALESCE(?, algorithm_version),
        revision = ?, saved_at = ?, updated_at = ?
      WHERE user_id = ?
    `).run(queuePayload ? JSON.stringify(queuePayload) : null, queuePayload?.algorithmVersion?.trim() || null,
      nextRevision, savedAt, savedAt, userId);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }

  return { status: 200, body: { ok: true, savedAt, revision: nextRevision } };
}

function hasGradedAttemptOnDate(database, userId, localDate) {
  const row = database.prepare(`
    SELECT 1 AS hit
    FROM attempts
    WHERE user_id = ?
      AND entry_kind = 'attempt'
      AND grade IN ('red', 'yellow', 'green')
      AND date = ?
    LIMIT 1
  `).get(userId, String(localDate || ""));
  if (row) return true;
  const envelope = database.prepare("SELECT extras_json FROM tracker_state WHERE user_id = ?").get(userId);
  const preserved = safeJsonParse(envelope?.extras_json, {})?.unmatchedSessions;
  return Boolean(localDate && Array.isArray(preserved) && preserved.some((entry) =>
    StateV5.isProperGrade(entry.grade) &&
    StateV5.normalizeIsoDate(entry.date || entry.occurredAt || entry.completedAt || entry.createdAt) === localDate));
}

function trimHostedBackups(database, userId, limit = 20) {
  database.prepare(`
    DELETE FROM state_backups
    WHERE user_id = ?
      AND id NOT IN (
        SELECT id FROM state_backups
        WHERE user_id = ?
        ORDER BY created_at DESC, id DESC
        LIMIT ?
      )
  `).run(userId, userId, limit);
}

// Deletes one account atomically. Sessions are bound to Passport's serialized user ID.
function deleteUserAccount(database, userId, options = {}) {
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new TypeError("Invalid user ID");
  database.exec("BEGIN IMMEDIATE");
  try {
    if (!database.prepare("SELECT 1 FROM users WHERE id = ?").get(userId)) {
      database.exec("ROLLBACK");
      return false;
    }
    if (options.recoveryReceipt) {
      const row = database.prepare("SELECT recovery_id FROM users WHERE id = ?").get(userId);
      if (!row || row.recovery_id !== options.recoveryReceipt.id) throw new Error("Recovery account changed");
      database.prepare("INSERT INTO recovery_erasure_outbox (receipt_key, recovery_id) VALUES (?, ?)").run(options.recoveryReceipt.key, row.recovery_id);
    }
    // Malformed session JSON cannot be safely attributed; abort rather than leave
    // a potentially valid session behind.
    if (database.prepare("SELECT 1 FROM sessions WHERE NOT json_valid(sess) LIMIT 1").get()) {
      throw new Error("Cannot identify malformed sessions");
    }
    database.prepare("DELETE FROM sessions WHERE CAST(json_extract(sess, '$.passport.user') AS TEXT) = ?").run(String(userId));
    for (const table of ["attempts", "problem_approaches", "practice_goals", "problems", "push_subscriptions", "push_test_cooldowns", "leaderboard_weekly_baselines", "leaderboard_profiles", "state_backups", "tracker_state"]) {
      database.prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(userId);
    }
    database.prepare("DELETE FROM friend_pacts WHERE requester_id = ? OR receiver_id = ?").run(userId, userId);
    database.prepare("DELETE FROM users WHERE id = ?").run(userId);
    database.exec("COMMIT");
    return true;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

module.exports = {
  deleteUserAccount,
  deleteAccount: deleteUserAccount,
  ensureNormalizedSchema,
  createPreV5MigrationSnapshot,
  migratePendingUsersToV5,
  applyAutoStudyScopeDefault,
  hydrateUserState,
  saveUserState,
  savePracticeQueue,
  hasGradedAttemptOnDate,
  trimHostedBackups,
};
