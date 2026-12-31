(function initTrackerStateV5(root, factory) {
  const deps = {
    catalogMemberships:
      typeof module === "object" && module.exports
        ? require("./catalog-memberships.js")
        : root?.CatalogMemberships || null,
  };
  const api = factory(deps);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.TrackerStateV5 = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createTrackerStateV5(deps) {
  "use strict";

  const { catalogMemberships } = deps || {};

  const STATE_VERSION = 5;
  const ALGORITHM_VERSION = "readiness-v3.0";

  const STUDY_LIST_SCOPES = Object.freeze(["all", "blind75", "neetcode150", "neetcode250", "auto"]);
  const PROBLEM_PREFERENCES = Object.freeze(["smart", "new", "review"]);
  const APPROACH_TIERS = Object.freeze([
    "brute-force",
    "better-than-brute",
    "interview-alternative",
    "interview-optimal",
    "stretch",
  ]);
  const GOAL_TYPES = Object.freeze(["optimize", "alternative", "stretch"]);
  const GOAL_STATUSES = Object.freeze(["active", "achieved", "paused", "dismissed"]);
  const GOAL_OUTCOMES = Object.freeze(["achieved", "in-progress", "skipped"]);

  const STAGES = Object.freeze([
    Object.freeze({ label: "Learning", intervalDays: 1 }),
    Object.freeze({ label: "First Recall", intervalDays: 3 }),
    Object.freeze({ label: "Pattern", intervalDays: 7 }),
    Object.freeze({ label: "Transfer", intervalDays: 14 }),
    Object.freeze({ label: "Durable", intervalDays: 30 }),
    Object.freeze({ label: "Maintenance", intervalDays: 60 }),
  ]);

  const DEFAULT_TRAINING_PROFILE = Object.freeze({
    horizonWeeks: 8,
    sessionsPerWeek: 4,
    defaultSessionMinutes: 45,
    studyListScope: "auto",
    timezone: "America/New_York",
  });

  const DEFAULT_PRACTICE_PLAN = Object.freeze({
    onboardingComplete: false,
    baselineStatus: "unknown",
    studyListScope: "auto",
    problemPreference: "smart",
    activeRecommendationId: "",
  });

  const SLUG_ALIASES = Object.freeze({
    "generate-parenthesis": "generate-parentheses",
    "implement-trie": "implement-trie-prefix-tree",
    "valid-parenthesis": "valid-parentheses",
    "valid-soduku": "valid-sudoku",
    ...(catalogMemberships?.SLUG_ALIASES || {}),
  });

  function isPlainObject(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  function cloneValue(value) {
    if (Array.isArray(value)) return value.map(cloneValue);
    if (!isPlainObject(value)) return value;
    const copy = {};
    for (const key of Object.keys(value)) {
      copy[key] = cloneValue(value[key]);
    }
    return copy;
  }

  function normalizeTitle(value) {
    if (catalogMemberships?.normalizeTitle) return catalogMemberships.normalizeTitle(value);
    return String(value || "")
      .toLowerCase()
      .replace(/\bsoduku\b/g, "sudoku")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function slugFromUrl(value) {
    try {
      return new URL(value || "").pathname.split("/").filter(Boolean).at(-1) || "";
    } catch {
      return "";
    }
  }

  function canonicalizeSlug(rawSlug, title = "", url = "") {
    const base = String(rawSlug || slugFromUrl(url) || "")
      .trim()
      .toLowerCase()
      .replace(/\/+$/g, "")
      .replace(/\bsoduku\b/g, "sudoku");
    const slugFromTitle = !base && title ? normalizeTitle(title).replace(/\s+/g, "-") : "";
    const candidate = base || slugFromTitle;
    return Object.hasOwn(SLUG_ALIASES, candidate) ? SLUG_ALIASES[candidate] : candidate;
  }

  function safeHttpUrl(value) {
    const url = String(value || "").trim();
    if (!url) return "";
    try {
      const parsed = new URL(url);
      return (parsed.protocol === "https:" || parsed.protocol === "http:") && !parsed.username && !parsed.password
        ? parsed.href
        : "";
    } catch {
      return "";
    }
  }

  function isValidYmd(year, month, day) {
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
    if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
    const utc = new Date(Date.UTC(year, month - 1, day));
    return utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day;
  }

  function normalizeIsoDate(value) {
    if (!value) return "";
    if (typeof value === "string") {
      const exact = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
      if (exact) {
        const y = Number(exact[1]), m = Number(exact[2]), d = Number(exact[3]);
        return isValidYmd(y, m, d) ? `${exact[1]}-${exact[2]}-${exact[3]}` : "";
      }
      if (/^\d+$/.test(value.trim())) return "";
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "";
    const iso = parsed.toISOString().slice(0, 10);
    const parts = iso.split("-").map(Number);
    return isValidYmd(parts[0], parts[1], parts[2]) ? iso : "";
  }

  function addDaysIso(dateStr, days) {
    const clean = normalizeIsoDate(dateStr);
    if (!clean) return "";
    const [year, month, day] = clean.split("-").map(Number);
    const utc = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    utc.setUTCDate(utc.getUTCDate() + Number(days || 0));
    return utc.toISOString().slice(0, 10);
  }

  function dateDiffDays(fromIso, toIso) {
    const from = normalizeIsoDate(fromIso);
    const to = normalizeIsoDate(toIso);
    if (!from || !to) return 0;
    const [fy, fm, fd] = from.split("-").map(Number);
    const [ty, tm, td] = to.split("-").map(Number);
    return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
  }

  function clampStage(stage) {
    const num = Number(stage);
    if (!Number.isFinite(num)) return 0;
    return Math.max(0, Math.min(STAGES.length - 1, Math.round(num)));
  }

  function isExtremelyOverdue(stage, daysOverdue) {
    const safeStage = clampStage(stage);
    // Stage 0 (1d) and Stage 1 (3d) never hold on clean Green recall — fixes trapped Stage-0 backlog holds.
    if (safeStage <= 1) return false;
    return Number(daysOverdue || 0) > Math.max(14, STAGES[safeStage].intervalDays * 3);
  }

  // Yellow used to cover any struggle. Reps graded from version 2 on use it for help or a slow solve, so
  // one without help was solved alone. Older yellows keep the meaning and dates they were saved with.
  const GRADING_VERSION = 2;

  function isSoloYellow(entry) {
    return entry?.grade === "yellow" && Number(entry.gradingVersion) >= 2 && entry.assistance === "none";
  }

  function isIndependentAttempt(entry) {
    if (isSoloYellow(entry)) return true;
    return entry?.grade === "green" &&
      !["hint", "solution", "editorial", "person", "ai"].includes(String(entry.assistance || "none").toLowerCase());
  }

  function nextStageForGrade(grade, currentStage, daysOverdue = 0, options = {}) {
    const stage = clampStage(currentStage);
    if (grade === "red") return 0;
    const bruteForce = options.solutionQuality === "brute-force" || options.approachTier === "brute-force";
    if (grade === "yellow") {
      if (options.solvedAlone) return bruteForce ? Math.min(stage, 1) : stage;
      return stage <= 1 ? stage : stage - 1;
    }
    if (grade === "green") {
      if (isExtremelyOverdue(stage, daysOverdue)) return stage;
      const upgraded = Math.min(stage + 1, STAGES.length - 1);
      return bruteForce ? Math.min(upgraded, 1) : upgraded;
    }
    return stage;
  }

  function getGradeTransition(grade, currentStage, attemptDate, currentDueDate, options = {}) {
    const previousStage = clampStage(currentStage);
    const date = normalizeIsoDate(attemptDate) || new Date().toISOString().slice(0, 10);
    const due = normalizeIsoDate(currentDueDate);
    const daysOverdue = due && date > due ? dateDiffDays(due, date) : 0;
    const newStage = nextStageForGrade(grade, previousStage, daysOverdue, options);
    let intervalDays = STAGES[newStage].intervalDays;
    if (grade === "red" && options.consecutiveRedRepair) {
      intervalDays = Math.max(intervalDays, 2);
    }
    return {
      previousStage,
      newStage,
      wasOverdue: daysOverdue > 0,
      daysOverdue,
      intervalDays,
      nextReview: addDaysIso(date, intervalDays),
    };
  }

  function isProperGrade(grade) {
    return grade === "red" || grade === "yellow" || grade === "green";
  }

  function historyDate(entry) {
    return normalizeIsoDate(entry.date || entry.occurredAt || entry.completedAt || entry.createdAt);
  }

  function recordedOccurrence(entry) {
    return entry.occurredAt || entry.completedAt || (entry.backfilled ? "" : entry.createdAt);
  }

  function preciseOccurrence(entry) {
    const value = recordedOccurrence(entry);
    return /^\d{4}-\d{2}-\d{2}$/.test(value || "") ? NaN : Date.parse(value);
  }

  function compareHistoryEntries(a, b) {
    const dateOrder = historyDate(a).localeCompare(historyDate(b));
    if (dateOrder) return dateOrder;

    const sortGroup = (entry) => Number(isProperGrade(entry.grade) || entry.kind === "familiarity");
    const groupOrder = sortGroup(a) - sortGroup(b);
    if (groupOrder) return groupOrder;

    const orderTime = (entry) => {
      const value = recordedOccurrence(entry);
      return Date.parse(value) || Date.parse(historyDate(entry)) || 0;
    };
    return orderTime(a) - orderTime(b);
  }

  function deriveMasteryEligibility(problem) {
    const history = Array.isArray(problem?.reviewHistory) ? problem.reviewHistory : [];
    const proper = history.filter((item) => isProperGrade(item?.grade));
    const independentGreens = proper.filter(
      (item) =>
        item.grade === "green" &&
        (!item.assistance || item.assistance === "none") &&
        item.solutionQuality !== "brute-force" &&
        item.approachTier !== "brute-force",
    );
    const diff = String(problem?.difficulty || "Medium");
    const minReps = diff === "Easy" ? 3 : diff === "Hard" ? 5 : 4;
    const last = proper.at(-1);
    return (
      clampStage(problem?.stage) >= STAGES.length - 1 &&
      independentGreens.length >= minReps &&
      Boolean(last && last.grade === "green")
    );
  }

  function rebuildProblemFromHistory(problem, catalogEntry = null, options = {}) {
    const next = cloneValue(problem || {});
    next.url = safeHttpUrl(next.url);
    next.nextReview = normalizeIsoDate(next.nextReview);
    const rawCount = Number(next.completionCount);
    next.completionCount = Number.isFinite(rawCount) ? Math.max(0, Math.trunc(rawCount)) : 0;
    next.stage = clampStage(next.stage);
    if (catalogEntry) {
      if (catalogEntry.difficulty) next.difficulty = catalogEntry.difficulty;
      const mergedLists = new Set([...(Array.isArray(next.listMemberships) ? next.listMemberships : []), ...(catalogEntry.listMemberships || [])]);
      next.listMemberships = [...mergedLists];
      if (!next.topic && catalogEntry.topic) next.topic = catalogEntry.topic;
      if (!next.url && catalogEntry.url) next.url = safeHttpUrl(catalogEntry.url);
    }

    const history = Array.isArray(next.reviewHistory) ? [...next.reviewHistory].sort(compareHistoryEntries) : [];
    const proper = history.filter((item) => isProperGrade(item?.grade));
    if (proper.length === 0) {
      next.reviewHistory = history;
      return next;
    }

    // A current document already has an authoritative schedule from grading or a manual edit.
    const replaySchedule = options.forceRebuild || options.promoteLegacyStage !== false;
    if (replaySchedule) repairLegacySchedule(next, proper, options);
    const lastProper = proper.findLast(historyDate);

    // Deferrals govern recommendation eligibility. Recover a baseline overwritten
    // by an earlier v5 save when the recorded transition identifies both dates.
    for (let i = history.length - 1; i >= 0; i--) {
      const event = history[i];
      if (isProperGrade(event.grade)) break;
      if (event.kind !== "familiarity" || !Object.hasOwn(event, "priorNextReview")
        || next.nextReview !== event.eligibleAgainAt || next.nextReview === event.priorNextReview) continue;
      next.nextReview = event.priorNextReview;
      next.currentIntervalDays = lastProper?.intervalDays ?? STAGES[clampStage(next.stage)].intervalDays;
    }

    if (replaySchedule && next.status !== "solved" && deriveMasteryEligibility(next) && !options.preserveNonSolvedStatus) {
      next.status = "solved";
      next.masteredAt = next.masteredAt || next.lastReviewedAt || "";
    }
    next.reviewHistory = history;
    return next;
  }

  function repairLegacySchedule(problem, attempts, options) {
    let stage = 0;
    let streak = 0;
    let due = "";
    let interval = 0;
    let last = null;

    for (const attempt of attempts) {
      const date = historyDate(attempt);
      if (!date) continue;
      if (attempt.baselinePreserved || attempt.heldForEarly) {
        if (!last) {
          stage = clampStage(attempt.newStage ?? attempt.previousStage);
          due = normalizeIsoDate(attempt.nextReview || attempt.scheduledReview);
          interval = attempt.intervalDays || STAGES[stage].intervalDays;
        }
        if (!attempt.baselinePreserved) last = attempt;
        continue;
      }

      const consecutiveRedRepair = attempt.grade === "red" && last?.grade === "red" && dateDiffDays(historyDate(last), date) <= 3;
      const transition = getGradeTransition(attempt.grade, stage, date, due, {
        solutionQuality: attempt.solutionQuality,
        approachTier: attempt.approachTier,
        consecutiveRedRepair,
        solvedAlone: isSoloYellow(attempt),
      });
      stage = transition.newStage;
      due = transition.nextReview;
      interval = transition.intervalDays;
      streak = attempt.grade === "green" ? streak + 1 : isSoloYellow(attempt) ? streak : 0;
      last = attempt;
      if (options.updateEntries) {
        attempt.previousStage = transition.previousStage;
        attempt.newStage = stage;
        attempt.intervalDays = interval;
      }
    }

    if (!last || (!options.forceRebuild && stage <= clampStage(problem.stage))) return;
    problem.stage = stage;
    problem.currentIntervalDays = interval || STAGES[stage].intervalDays;
    problem.nextReview = due;
    problem.greenStreak = streak;
    problem.lastGrade = last.grade;
    problem.lastReviewedAt = historyDate(last);
    problem.firstAttemptAt = problem.firstAttemptAt || historyDate(attempts[0]);
    problem.completionCount = attempts.length;
  }

  function normalizeApproachTier(value, fallbackQuality = "") {
    if (APPROACH_TIERS.includes(value)) return value;
    if (fallbackQuality === "expected") return "interview-optimal";
    if (fallbackQuality === "suboptimal") return "better-than-brute";
    return "interview-optimal";
  }

  function normalizeProblemApproach(raw = {}, problemId = "") {
    const obj = isPlainObject(raw) ? cloneValue(raw) : {};
    const title = String(obj.title || obj.approach || "").trim();
    const timeComplexity = String(obj.timeComplexity || "").trim();
    const spaceComplexity = String(obj.spaceComplexity || "").trim();
    const explanation = String(obj.explanation || "").trim();
    const tier = obj.tier === "unverified" ? "unverified" : normalizeApproachTier(obj.tier, obj.isExpected ? "expected" : "");
    const ladderTierKey = String(obj.ladderTierKey || "").trim();
    if (!title && !timeComplexity && !spaceComplexity && !explanation && !ladderTierKey) return null;
    const achievedAt = String(obj.achievedAt || obj.createdAt || "").trim();
    return {
      ...obj,
      id: String(obj.id || `app-${canonicalizeSlug("", title) || tier}-${problemId || "p"}`).slice(0, 120),
      problemId: String(obj.problemId || problemId || ""),
      ladderTierKey,
      tier,
      title: title || tier,
      timeComplexity,
      spaceComplexity,
      isExpected: tier !== "unverified" && Boolean(obj.isExpected ?? (tier === "interview-optimal" || tier === "stretch")),
      explanation,
      achieved: obj.achieved === undefined ? true : Boolean(obj.achieved),
      achievedAt,
      attemptCount: Math.max(1, Math.trunc(Number(obj.attemptCount || 1))),
      createdAt: String(obj.createdAt || achievedAt || ""),
      updatedAt: String(obj.updatedAt || achievedAt || ""),
    };
  }

  function normalizePracticeGoal(raw = {}) {
    if (!isPlainObject(raw)) return null;
    const obj = cloneValue(raw);
    const problemId = String(obj.problemId || "").trim();
    if (!problemId) return null;
    const goalType = GOAL_TYPES.includes(obj.goalType) ? obj.goalType : "optimize";
    const status = GOAL_STATUSES.includes(obj.status) ? obj.status : "active";
    const targetTier = APPROACH_TIERS.includes(obj.targetTier)
      ? obj.targetTier
      : goalType === "stretch"
        ? "stretch"
        : goalType === "alternative"
          ? "interview-alternative"
          : "interview-optimal";
    const dueDate = normalizeIsoDate(obj.dueDate);
    return {
      ...obj,
      id: String(obj.id || `goal-${problemId}-${goalType}`).slice(0, 120),
      problemId,
      goalType,
      targetTier,
      targetComplexity: String(obj.targetComplexity || "").trim(),
      techniqueHint: String(obj.techniqueHint || "").trim(),
      sourceAttemptId: String(obj.sourceAttemptId || ""),
      sourceApproachId: String(obj.sourceApproachId || ""),
      dueDate: dueDate || "",
      status,
      attemptCount: Math.max(0, Math.trunc(Number(obj.attemptCount || 0))),
      lastAttemptedAt: String(obj.lastAttemptedAt || ""),
      resolvedAt: String(obj.resolvedAt || ""),
      createdAt: String(obj.createdAt || ""),
      updatedAt: String(obj.updatedAt || ""),
    };
  }

  function findCatalogMatch(problem, catalogOptions = {}) {
    const slug = canonicalizeSlug(problem?.titleSlug || problem?.slug, problem?.title, problem?.url);
    const title = normalizeTitle(problem?.title);
    const titleSlug = canonicalizeSlug("", title);
    const bySlug = catalogOptions.bySlug instanceof Map ? catalogOptions.bySlug : null;
    const byTitle = catalogOptions.byTitle instanceof Map ? catalogOptions.byTitle : null;
    if (bySlug && slug && bySlug.has(slug)) return bySlug.get(slug);
    if (byTitle && title && byTitle.has(title)) return byTitle.get(title);
    if (bySlug && titleSlug && bySlug.has(titleSlug)) return bySlug.get(titleSlug);
    const catalogList = Array.isArray(catalogOptions.catalog)
      ? catalogOptions.catalog
      : Array.isArray(catalogOptions)
        ? catalogOptions
        : [];
    return (
      catalogList.find((entry) => {
        const entrySlug = canonicalizeSlug(entry.slug, entry.title, entry.url);
        if ((slug && entrySlug === slug) || (titleSlug && entrySlug === titleSlug)) return true;
        return Boolean(title && normalizeTitle(entry.title) === title);
      }) || null
    );
  }

  function buildCatalogLookup(catalogInput) {
    const list = Array.isArray(catalogInput?.catalog)
      ? catalogInput.catalog
      : Array.isArray(catalogInput)
        ? catalogInput
        : [];
    const bySlug = new Map();
    const byTitle = new Map();
    for (const item of list) {
      const slug = canonicalizeSlug(item.slug || item.titleSlug, item.title, item.url);
      const title = normalizeTitle(item.title);
      if (slug && !bySlug.has(slug)) bySlug.set(slug, item);
      if (title && !byTitle.has(title)) byTitle.set(title, item);
    }
    return { catalog: list, bySlug, byTitle };
  }

  function dedupeHistoryEntries(entries = []) {
    const result = [];
    const seen = new Set();
    for (const item of entries) {
      if (!isPlainObject(item)) continue;
      const copy = cloneValue(item);
      const d = normalizeIsoDate(copy.date || copy.occurredAt || copy.createdAt);
      const kind = copy.kind === "familiarity" ? "familiarity" : copy.grade === "imported" ? "imported" : "attempt";
      const key =
        copy.id && String(copy.id).trim()
          ? `id:${copy.id}`
          : `${kind}|${d}|${copy.grade || ""}|${copy.occurredAt || copy.createdAt || ""}|${copy.source || ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(copy);
    }
    result.sort(compareHistoryEntries);
    return result;
  }

  function mergeSessionsIntoHistory(problems, sessions = [], idRemap = new Map()) {
    const byId = new Map();
    const bySlug = new Map();
    for (const problem of problems) {
      if (problem.id) byId.set(problem.id, problem);
      if (problem.titleSlug) bySlug.set(problem.titleSlug, problem);
    }

    const normalizedSessions = (Array.isArray(sessions) ? sessions : [])
      .filter(isPlainObject)
      .map((raw) => {
        const session = cloneValue(raw);
        const id = String(session.problemId || "");
        if (id) session.problemId = idRemap.get(id) || id;
        return session;
      });

    // Match explicit IDs first so an older ID-less copy cannot consume a
    // distinct same-day rep. Keep the exported session order intact.
    const ordered = [...normalizedSessions].sort((a, b) => Boolean(b.historyEntryId) - Boolean(a.historyEntryId));
    const claimed = new Set();
    const idsByProblem = new Map();
    for (const session of ordered) {
      if (!isProperGrade(session.grade)) continue;
      const target = byId.get(session.problemId) ||
        bySlug.get(canonicalizeSlug(session.titleSlug || "", session.title || "", ""));
      const date = historyDate(session);
      if (!target || !date) continue;
      session.problemId = target.id;
      const id = String(session.historyEntryId || "").trim();
      const history = target.reviewHistory;
      const occurrence = recordedOccurrence(session);
      const dateOnlyCopy = !id && !Number.isFinite(preciseOccurrence(session));
      if (!idsByProblem.has(target.id)) idsByProblem.set(target.id, new Map(history.filter((item) => item.id).map((item) => [item.id, item])));
      const byEntryId = idsByProblem.get(target.id);
      let matched = id && byEntryId.get(id);
      if (!matched) {
        const time = preciseOccurrence(session);
        const sameDay = history.filter((item) => item.grade === session.grade && historyDate(item) === date && (!id || !item.id));
        matched = (Number.isFinite(time) && sameDay.find((item) => preciseOccurrence(item) === time)) ||
          sameDay.find((item) => !claimed.has(item) && (!Number.isFinite(time) || !Number.isFinite(preciseOccurrence(item))));
        // Keep an extra date-only copy as legacy activity without inventing an attempt or an exact link.
        if (!matched && dateOnlyCopy && sameDay.length) continue;
      }
      const { historyEntryId, problemId, titleSlug, title, topic, status, stage, ...metadata } = session;
      let entryId = id || matched?.id;
      for (let ordinal = history.length + 1; !entryId; ordinal += 1) {
        const candidate = `sess-${target.id}-${date}-${session.grade}-${ordinal}`;
        if (!byEntryId.has(candidate)) entryId = candidate;
      }
      if (!matched || !dateOnlyCopy) session.historyEntryId = entryId;
      if (matched) {
        matched.id ||= entryId;
        byEntryId.set(entryId, matched);
        claimed.add(matched);
        for (const [key, value] of Object.entries(metadata)) {
          if (matched[key] === undefined && value !== undefined) matched[key] = value;
        }
        continue;
      }

      const recovered = {
        ...metadata,
        id: entryId,
        date,
        ...(occurrence ? { occurredAt: String(occurrence) } : {}),
        newStage: stage ?? session.newStage,
        recoveredFromSession: true,
      };
      history.push(recovered);
      byEntryId.set(entryId, recovered);
      claimed.add(recovered);
    }

    return normalizedSessions;
  }

  function convertLegacySolutionToApproaches(problem) {
    const approaches = Array.isArray(problem.approaches)
      ? problem.approaches.map((item) => normalizeProblemApproach(item, problem.id)).filter(Boolean)
      : [];
    const sol = problem.solution;
    if (isPlainObject(sol)) {
      const legacyTitle = String(sol.approach || "").trim();
      const legacyTime = String(sol.timeComplexity || "").trim();
      const legacySpace = String(sol.spaceComplexity || "").trim();
      const legacyExpl = String(sol.explanation || "").trim();
      if (legacyTitle || legacyTime || legacySpace || legacyExpl) {
        const title = legacyTitle || "Optimal Solution";
        const duplicate = approaches.some(
          (a) =>
            normalizeTitle(a.title) === normalizeTitle(title) &&
            a.timeComplexity === legacyTime,
        );
        if (!duplicate) {
          approaches.push(
            normalizeProblemApproach(
              {
                id: `app-legacy-${problem.id || "p"}`,
                tier: "interview-optimal",
                title,
                timeComplexity: legacyTime,
                spaceComplexity: legacySpace,
                explanation: legacyExpl,
                isExpected: true,
                achieved: true,
                achievedAt: problem.lastReviewedAt || problem.updatedAt || "",
                createdAt: problem.createdAt || "",
                updatedAt: problem.updatedAt || "",
              },
              problem.id,
            ),
          );
        }
      }
    }
    return approaches;
  }

  function mergeDuplicateProblems(problems, catalogLookup, { promoteLegacyStage }) {
    const groups = new Map();
    const groupById = new Map();
    const ambiguousIds = new Set();
    for (const rawProblem of problems) {
      if (!isPlainObject(rawProblem)) continue;
      const p = cloneValue(rawProblem);
      const match = findCatalogMatch(p, catalogLookup);
      p.url = safeHttpUrl(p.url);
      const canonSlug = canonicalizeSlug(match?.slug || p.titleSlug || p.slug, match?.title || p.title, p.url);
      if (canonSlug) p.titleSlug = canonSlug;
      if (match) {
        if (match.title && (normalizeTitle(p.title) === normalizeTitle(match.title) ||
            canonicalizeSlug("", p.title) === canonSlug)) {
          p.title = match.title;
        }
        if (match.difficulty) p.difficulty = match.difficulty;
        const mergedLists = new Set([...(Array.isArray(p.listMemberships) ? p.listMemberships : []), ...(match.listMemberships || [])]);
        p.listMemberships = [...mergedLists];
        if (!p.topic && match.topic) p.topic = match.topic;
        const legacyUrlSlug = /^https?:\/\/(?:www\.)?leetcode\.com\/problems\/([^/?#]+)/i.exec(p.url)?.[1]?.toLowerCase();
        if (match.url && (!p.url || (legacyUrlSlug !== canonSlug && canonicalizeSlug(legacyUrlSlug) === canonSlug))) {
          p.url = safeHttpUrl(match.url);
        }
      }
      const groupKey = canonSlug || normalizeTitle(p.title) || String(p.id || "");
      if (p.id) {
        const id = String(p.id);
        if (groupById.has(id) && groupById.get(id) !== groupKey) ambiguousIds.add(id);
        groupById.set(id, groupKey);
      }
      if (!groups.has(groupKey)) groups.set(groupKey, []);
      groups.get(groupKey).push(p);
    }

    const deduped = [];
    const idRemap = new Map();
    const reservedIds = new Set(groupById.keys());
    for (const group of groups.values()) {
      group.sort((a, b) => {
        const aProper = (a.reviewHistory || []).filter((h) => isProperGrade(h?.grade)).length;
        const bProper = (b.reviewHistory || []).filter((h) => isProperGrade(h?.grade)).length;
        if (aProper !== bProper) return bProper - aProper;
        const aAll = (a.reviewHistory || []).length;
        const bAll = (b.reviewHistory || []).length;
        if (aAll !== bAll) return bAll - aAll;
        return String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
      });

      const survivor = group[0];
      if (!survivor.id || ambiguousIds.has(String(survivor.id))) {
        // Keep an ambiguous legacy ID unassigned. A session can still match by title.
        const base = survivor.titleSlug || `problem-${deduped.length + 1}`;
        let id = base;
        for (let suffix = 2; reservedIds.has(id); suffix += 1) id = `${base}-${suffix}`;
        survivor.id = id;
        reservedIds.add(id);
      }
      survivor.id = String(survivor.id);
      const allHistory = [...(survivor.reviewHistory || [])];
      const allApproaches = convertLegacySolutionToApproaches(survivor);
      const listSet = new Set(Array.isArray(survivor.listMemberships) ? survivor.listMemberships : []);
      const topicSet = new Set([...(Array.isArray(survivor.topics) ? survivor.topics : []), ...(survivor.topic ? [survivor.topic] : [])]);
      const notes = survivor.notes ? [String(survivor.notes).trim()] : [];

      for (let i = 1; i < group.length; i++) {
        const dup = group[i];
        if (dup.id && String(dup.id) !== survivor.id && !ambiguousIds.has(String(dup.id))) {
          idRemap.set(String(dup.id), survivor.id);
        }
        if (dup.complexityKnown) survivor.complexityKnown = true;
        if (!survivor.solvedAt && dup.solvedAt) survivor.solvedAt = dup.solvedAt;
        if (!survivor.masteredAt && dup.masteredAt) survivor.masteredAt = dup.masteredAt;
        if (Array.isArray(dup.reviewHistory)) allHistory.push(...dup.reviewHistory);
        for (const app of convertLegacySolutionToApproaches(dup)) {
          if (!allApproaches.some((x) => x.id === app.id || (x.tier === app.tier && normalizeTitle(x.title) === normalizeTitle(app.title)))) {
            allApproaches.push(app);
          }
        }
        for (const m of Array.isArray(dup.listMemberships) ? dup.listMemberships : []) listSet.add(m);
        for (const t of Array.isArray(dup.topics) ? dup.topics : []) topicSet.add(t);
        if (dup.topic) topicSet.add(dup.topic);
        const dupNote = String(dup.notes || "").trim();
        if (dupNote && !notes.includes(dupNote)) notes.push(dupNote);
      }

      const mergedHistory = dedupeHistoryEntries(allHistory);
      if (group.length > 1 && !promoteLegacyStage) {
        const attempts = group.flatMap((problem) => (problem.reviewHistory || [])
          .filter((entry) => isProperGrade(entry?.grade) && historyDate(entry))
          .map((entry) => ({ problem, entry })));
        // Prefer the row with the latest graded attempt, keeping the survivor on ties.
        const newest = attempts.reduce((latest, attempt) =>
          !latest || compareHistoryEntries(attempt.entry, latest.entry) > 0 ? attempt : latest, null);
        if (newest && newest.problem !== survivor) {
          const scheduleFields = ["stage", "nextReview", "currentIntervalDays", "greenStreak", "lastGrade", "lastReviewedAt", "status"];
          for (const key of scheduleFields) {
            if (Object.hasOwn(newest.problem, key)) survivor[key] = newest.problem[key];
          }
        }
        const gradedCount = mergedHistory.filter((entry) => isProperGrade(entry.grade)).length;
        survivor.completionCount = Math.max(gradedCount, ...group.map((problem) => Number(problem.completionCount) || 0));
      }
      survivor.reviewHistory = mergedHistory;
      survivor.approaches = allApproaches.map((approach) => ({ ...approach, problemId: survivor.id }));
      survivor.listMemberships = [...listSet];
      if (topicSet.size > 0 && Array.isArray(survivor.topics)) {
        survivor.topics = [...topicSet];
      }
      if (notes.length > 0) survivor.notes = notes.join("\n\n");
      deduped.push(survivor);
    }
    return { problems: deduped, idRemap, ambiguousIds };
  }

  function migrateStateToV5(rawState = {}, options = {}) {
    const source = isPlainObject(rawState) ? cloneValue(rawState) : {};
    const promoteLegacyStage = needsMigration(source);
    const catalogLookup = buildCatalogLookup(options.catalog);
    const rawProblems = Array.isArray(source.problems) ? source.problems : [];
    const { problems: mergedProblems, idRemap, ambiguousIds } = mergeDuplicateProblems(rawProblems, catalogLookup, { promoteLegacyStage });
    const sessions = mergeSessionsIntoHistory(mergedProblems, source.sessions, idRemap);

    const rebuiltProblems = mergedProblems.map((problem) => {
      const match = findCatalogMatch(problem, catalogLookup);
      return rebuildProblemFromHistory(problem, match, { promoteLegacyStage });
    });

    const recoverySet = new Set();
    for (const rawId of Array.isArray(source.recoveryProblemIds) ? source.recoveryProblemIds : []) {
      const mapped = idRemap.get(String(rawId)) || String(rawId);
      if (mapped) recoverySet.add(mapped);
    }

    const practiceGoals = [];
    const seenGoalIds = new Set();
    const trackedIds = new Set(rebuiltProblems.map((problem) => String(problem.id)));
    const idBySlug = new Map(rebuiltProblems.filter((problem) => problem.titleSlug)
      .map((problem) => [problem.titleSlug, String(problem.id)]));
    const idByEvidence = new Map();
    if (ambiguousIds.size) {
      for (const problem of rebuiltProblems) {
        const evidence = [
          ...problem.reviewHistory.flatMap((entry) => [entry.id, entry.attemptId]).filter(Boolean).map((id) => `attempt:${id}`),
          ...problem.approaches.filter(({ id }) => id).map(({ id }) => `approach:${id}`),
        ];
        for (const key of evidence) {
          if (!idByEvidence.has(key)) idByEvidence.set(key, problem.id);
          else if (idByEvidence.get(key) !== problem.id) idByEvidence.set(key, null);
        }
      }
    }
    for (const rawGoal of Array.isArray(source.practiceGoals) ? source.practiceGoals : []) {
      const storedId = String(rawGoal?.problemId || "");
      const mappedId = idRemap.get(storedId) || storedId;
      const slug = canonicalizeSlug(mappedId.replace(/^planned-/, ""));
      const ambiguous = ambiguousIds.has(storedId);
      const recordedSlug = canonicalizeSlug(rawGoal?.titleSlug, rawGoal?.problemTitle || rawGoal?.title);
      const linked = ambiguous ? idByEvidence.get(`attempt:${rawGoal.sourceAttemptId}`) ||
        idByEvidence.get(`approach:${rawGoal.sourceApproachId}`) || idBySlug.get(recordedSlug) : null;
      const problemId = ambiguous ? linked || `unlinked:${storedId}`
        : trackedIds.has(mappedId) || mappedId.startsWith("unlinked:") ? mappedId : idBySlug.get(slug) || mappedId;
      const goal = normalizePracticeGoal({ ...rawGoal, problemId, ...(ambiguous && !linked ? { status: "paused" } : {}) });
      if (!goal || seenGoalIds.has(goal.id)) continue;
      seenGoalIds.add(goal.id);
      practiceGoals.push(goal);
    }

    const rawTelemetry = Array.isArray(source.practiceTelemetry) ? source.practiceTelemetry : [];
    const practiceTelemetry = rawTelemetry
      .map((ev) => {
        if (!isPlainObject(ev)) return ev;
        const copy = cloneValue(ev);
        if (copy.problemId && idRemap.has(String(copy.problemId))) copy.problemId = idRemap.get(String(copy.problemId));
        if (copy.nextProblemId && idRemap.has(String(copy.nextProblemId))) copy.nextProblemId = idRemap.get(String(copy.nextProblemId));
        return copy;
      })
      .slice(-500);

    let practiceV2Queue = null;
    if (isPlainObject(source.practiceV2Queue) && isPlainObject(source.practiceV2Queue.recommendation)) {
      practiceV2Queue = cloneValue(source.practiceV2Queue);
      const qPid = practiceV2Queue.recommendation.problemId;
      if (qPid && idRemap.has(String(qPid))) {
        practiceV2Queue.recommendation.problemId = idRemap.get(String(qPid));
      }
      if (ambiguousIds.has(String(qPid))) {
        const qSlug = canonicalizeSlug("", practiceV2Queue.recommendation.title, practiceV2Queue.recommendation.url);
        const resolved = idBySlug.get(qSlug);
        if (resolved) practiceV2Queue.recommendation.problemId = resolved;
        else practiceV2Queue = null;
      }
    }
    if (practiceV2Queue) {
      if (Array.isArray(practiceV2Queue.skippedProblemIds)) {
        practiceV2Queue.skippedProblemIds = [...new Set(practiceV2Queue.skippedProblemIds.map((id) => idRemap.get(String(id)) || String(id)))];
      }
      if (Array.isArray(practiceV2Queue.rotationHistory)) {
        practiceV2Queue.rotationHistory = practiceV2Queue.rotationHistory.map((item) => {
          if (!isPlainObject(item)) return item;
          return {
            ...item,
            problemId: item.problemId && idRemap.has(String(item.problemId)) ? idRemap.get(String(item.problemId)) : item.problemId,
          };
        });
      }
      if (practiceV2Queue.familiarOverrideProblemId && idRemap.has(String(practiceV2Queue.familiarOverrideProblemId))) {
        practiceV2Queue.familiarOverrideProblemId = idRemap.get(String(practiceV2Queue.familiarOverrideProblemId));
      }
    }

    const rawProfile = isPlainObject(source.trainingProfile) ? source.trainingProfile : {};
    const rawPlan = isPlainObject(source.practicePlan) ? source.practicePlan : {};
    const scope = [rawPlan.studyListScope, rawProfile.studyListScope].find((value) => STUDY_LIST_SCOPES.includes(value))
      || DEFAULT_PRACTICE_PLAN.studyListScope;
    const trainingProfile = {
      ...DEFAULT_TRAINING_PROFILE,
      ...rawProfile,
      studyListScope: scope,
      timezone: String(rawProfile.timezone || options.timezone || DEFAULT_TRAINING_PROFILE.timezone).trim() || DEFAULT_TRAINING_PROFILE.timezone,
    };

    const practicePlan = {
      ...DEFAULT_PRACTICE_PLAN,
      ...rawPlan,
      studyListScope: scope,
      problemPreference: PROBLEM_PREFERENCES.includes(rawPlan.problemPreference)
        ? rawPlan.problemPreference
        : DEFAULT_PRACTICE_PLAN.problemPreference,
    };

    return {
      ...source,
      version: STATE_VERSION,
      revision: Number.isFinite(Number(source.revision)) ? Number(source.revision) : 0,
      algorithmVersion: !promoteLegacyStage && typeof source.algorithmVersion === "string" && source.algorithmVersion.trim()
        ? source.algorithmVersion
        : ALGORITHM_VERSION,
      trainingProfile,
      practicePlan,
      practiceV2Queue,
      problems: rebuiltProblems,
      sessions,
      practiceGoals,
      practiceTelemetry,
      recoveryProblemIds: [...recoverySet],
      importMeta: source.importMeta ?? null,
    };
  }

  function createEmptyState(options = {}) {
    return migrateStateToV5(
      {
        version: STATE_VERSION,
        algorithmVersion: ALGORITHM_VERSION,
        trainingProfile: {
          ...DEFAULT_TRAINING_PROFILE,
          timezone: options.timezone || DEFAULT_TRAINING_PROFILE.timezone,
        },
        practicePlan: { ...DEFAULT_PRACTICE_PLAN },
        practiceV2Queue: null,
        problems: [],
        sessions: [],
        practiceGoals: [],
        practiceTelemetry: [],
        recoveryProblemIds: [],
        importMeta: null,
      },
      options,
    );
  }

  function needsMigration(state) {
    return !isPlainObject(state) || Number(state.version || 0) < STATE_VERSION;
  }

  function projectActivitySessions({ problems = [], sessions = [] } = {}) {
    const activity = [];
    const byId = new Map();
    const byDay = new Map();
    const idKey = (problemId, id) => JSON.stringify([problemId, id]);
    const dayKey = (row) => JSON.stringify([row.problemId, row.date, row.grade]);

    for (const problem of problems) {
      for (const entry of problem.reviewHistory || []) {
        if (!isProperGrade(entry.grade)) continue;
        const { id, ...metadata } = entry;
        const row = {
          ...metadata,
          date: normalizeIsoDate(entry.date || entry.occurredAt || entry.completedAt || entry.createdAt),
          problemId: problem.id,
          historyEntryId: id || "",
          title: problem.title,
          topic: problem.topic,
          stage: entry.newStage ?? problem.stage,
          status: problem.status,
        };
        const index = activity.length;
        if (id) {
          const key = idKey(problem.id, id);
          if (byId.has(key)) continue;
          byId.set(key, index);
        }
        activity.push(row);
        const key = dayKey(row);
        if (!byDay.has(key)) byDay.set(key, { all: [], withoutId: [] });
        const bucket = byDay.get(key);
        bucket.all.push(index);
        if (!id) bucket.withoutId.push(index);
      }
    }

    const claimed = new Set();
    // Reserve exact matches before matching older exports which only identify a day and grade.
    const ordered = [...sessions].sort((a, b) => Boolean(b.historyEntryId) - Boolean(a.historyEntryId));
    for (const session of ordered) {
      const date = historyDate(session);
      const row = { ...session, date };
      const id = row.historyEntryId;
      const key = id && idKey(row.problemId, id);
      const bucket = byDay.get(dayKey(row));
      let index = key ? byId.get(key) : undefined;
      if (index === undefined && bucket) {
        const candidates = id ? bucket.withoutId : bucket.all;
        while (candidates.length && claimed.has(candidates.at(-1))) candidates.pop();
        index = candidates.pop();
        // Once every same-day history entry is accounted for, an ID-less copy adds no distinct rep.
        if (index === undefined && !id) continue;
      }
      if (index === undefined) {
        index = activity.length;
        activity.push(row);
      } else {
        const history = activity[index];
        activity[index] = { ...history, ...row, date: history.date || date, historyEntryId: history.historyEntryId || id || "" };
      }
      if (key) byId.set(key, index);
      claimed.add(index);
    }
    return activity;
  }

  return {
    STATE_VERSION,
    ALGORITHM_VERSION,
    STUDY_LIST_SCOPES,
    PROBLEM_PREFERENCES,
    APPROACH_TIERS,
    GOAL_TYPES,
    GOAL_STATUSES,
    GOAL_OUTCOMES,
    STAGES,
    DEFAULT_TRAINING_PROFILE,
    DEFAULT_PRACTICE_PLAN,
    SLUG_ALIASES,
    canonicalizeSlug,
    normalizeTitle,
    normalizeIsoDate,
    addDaysIso,
    dateDiffDays,
    clampStage,
    isExtremelyOverdue,
    GRADING_VERSION,
    isSoloYellow,
    isIndependentAttempt,
    nextStageForGrade,
    getGradeTransition,
    isProperGrade,
    projectActivitySessions,
    deriveMasteryEligibility,
    rebuildProblemFromHistory,
    normalizeProblemApproach,
    normalizePracticeGoal,
    findCatalogMatch,
    migrateStateToV5,
    createEmptyState,
    needsMigration,
  };
});
