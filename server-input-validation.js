"use strict";

// These limits deliberately exceed the bundled study catalog (4,000+ titles)
// while bounding the amount of work a single state write can trigger.
const LIMITS = Object.freeze({
  maxProblems: 10_000,
  maxSessions: 100_000,
  maxReviewHistoryPerProblem: 5_000,
  maxTotalReviewHistory: 100_000,
  maxApproachesPerProblem: 100,
  maxTotalApproaches: 25_000,
  maxPracticeGoals: 25_000,
  maxPracticeTelemetry: 500,
  maxRecoveryProblemIds: 10_000,
  maxQueueSkippedProblemIds: 10_000,
  maxQueueRotationHistory: 10_000,
  maxDepth: 32,
  maxNodes: 500_000,
  maxArrayItems: 250_000,
  maxStringLength: 100_000,
  maxFieldNameLength: 256,
});

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function scanJsonTree(value, name = "state") {
  const stack = [{ value, path: name, depth: 0 }];
  const seen = new WeakSet();
  let nodes = 0;
  let arrayItems = 0;

  while (stack.length > 0) {
    const current = stack.pop();
    const item = current.value;
    nodes += 1;
    if (nodes > LIMITS.maxNodes) return `${name} contains too many values`;
    if (current.depth > LIMITS.maxDepth) return `${current.path} is nested too deeply`;

    if (typeof item === "string") {
      if (item.length > LIMITS.maxStringLength) return `${current.path} is too long`;
      continue;
    }
    if (item === null || typeof item === "boolean") continue;
    if (typeof item === "number") {
      if (!Number.isFinite(item)) return `${current.path} must be a finite number`;
      continue;
    }
    if (typeof item !== "object") return `${current.path} has an unsupported value`;
    if (!Array.isArray(item) && !isPlainObject(item)) return `${current.path} must contain plain JSON objects`;
    if (seen.has(item)) return `${name} must not contain circular references`;
    seen.add(item);

    if (Array.isArray(item)) {
      arrayItems += item.length;
      if (item.length > LIMITS.maxArrayItems || arrayItems > LIMITS.maxArrayItems) {
        return `${current.path} contains too many items`;
      }
      for (let index = item.length - 1; index >= 0; index -= 1) {
        stack.push({ value: item[index], path: `${current.path}[${index}]`, depth: current.depth + 1 });
      }
      continue;
    }

    const keys = Object.keys(item);
    for (let index = keys.length - 1; index >= 0; index -= 1) {
      const key = keys[index];
      if (key.length > LIMITS.maxFieldNameLength) return `${name} contains a field name that is too long`;
      stack.push({ value: item[key], path: `${current.path}.${key}`, depth: current.depth + 1 });
    }
  }
  return "";
}

function validateRevision(value, { required = false } = {}) {
  if (value === undefined && !required) return { ok: true, revision: 0 };
  if (!Number.isSafeInteger(value) || value < 0) {
    return { ok: false, error: "Revision must be a non-negative safe integer" };
  }
  return { ok: true, revision: value };
}

function validateOptionalArray(source, key, maxLength, label = key) {
  if (source[key] === undefined) return { ok: true, value: [] };
  if (!Array.isArray(source[key])) return { ok: false, error: `${label} must be an array` };
  if (source[key].length > maxLength) return { ok: false, error: `${label} contains too many items` };
  return { ok: true, value: source[key] };
}

function isCalendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.toISOString().slice(0, 10) === value;
}

function validateTrackerState(state, stateVersion) {
  if (!isPlainObject(state)) return { ok: false, error: "Invalid tracker state" };
  if (!Array.isArray(state.problems) || !Array.isArray(state.sessions)) {
    return { ok: false, error: "Problems and sessions must be arrays" };
  }
  const version = state.version === undefined ? 3 : state.version;
  if (!Number.isInteger(version) || version < 1 || version > stateVersion) {
    return { ok: false, error: `Unsupported tracker state version: ${state.version}` };
  }
  const revisionCheck = validateRevision(state.revision);
  if (!revisionCheck.ok) return revisionCheck;
  if (state.problems.length > LIMITS.maxProblems) return { ok: false, error: "Too many problems" };
  if (state.sessions.length > LIMITS.maxSessions) return { ok: false, error: "Too many sessions" };

  let totalHistory = 0;
  let totalApproaches = 0;
  for (let index = 0; index < state.problems.length; index += 1) {
    const problem = state.problems[index];
    if (!isPlainObject(problem)) return { ok: false, error: `Problem ${index + 1} must be an object` };
    for (const key of ["reviewHistory", "approaches", "topics", "listMemberships"]) {
      if (problem[key] !== undefined && !Array.isArray(problem[key])) {
        return { ok: false, error: `Problem ${index + 1} ${key} must be an array` };
      }
    }
    const history = problem.reviewHistory || [];
    const approaches = problem.approaches || [];
    if (history.length > LIMITS.maxReviewHistoryPerProblem) {
      return { ok: false, error: `Problem ${index + 1} has too much review history` };
    }
    if (approaches.length > LIMITS.maxApproachesPerProblem) {
      return { ok: false, error: `Problem ${index + 1} has too many approaches` };
    }
    if (history.some((entry) => !isPlainObject(entry))) {
      return { ok: false, error: `Problem ${index + 1} review history entries must be objects` };
    }
    if (approaches.some((entry) => !isPlainObject(entry))) {
      return { ok: false, error: `Problem ${index + 1} approaches must be objects` };
    }
    totalHistory += history.length;
    totalApproaches += approaches.length;
    if (totalHistory > LIMITS.maxTotalReviewHistory) return { ok: false, error: "Too much total review history" };
    if (totalApproaches > LIMITS.maxTotalApproaches) return { ok: false, error: "Too many total approaches" };
  }
  if (state.sessions.some((session) => !isPlainObject(session))) {
    return { ok: false, error: "Session entries must be objects" };
  }

  const arrayLimits = [
    ["practiceGoals", LIMITS.maxPracticeGoals],
    ["practiceTelemetry", LIMITS.maxPracticeTelemetry],
    ["recoveryProblemIds", LIMITS.maxRecoveryProblemIds],
  ];
  for (const [key, maxLength] of arrayLimits) {
    const check = validateOptionalArray(state, key, maxLength);
    if (!check.ok) return check;
  }
  const importsCheck = validateOptionalArray(state, "leetcodeImportHistory", 5_000, "LeetCode import history");
  if (!importsCheck.ok) return importsCheck;
  if ((state.practiceGoals || []).some((goal) => !isPlainObject(goal))) {
    return { ok: false, error: "Practice goals must be objects" };
  }
  const treeError = scanJsonTree(state);
  if (treeError) return { ok: false, error: treeError };
  if (state.practiceV2Queue !== undefined) {
    const queueCheck = validatePracticeQueue(state.practiceV2Queue);
    if (!queueCheck.ok) return queueCheck;
  }
  return { ok: true };
}

function validatePracticeQueue(queue) {
  if (queue === null || queue === undefined) return { ok: true };
  if (!isPlainObject(queue)) return { ok: false, error: "Practice queue must be an object or null" };
  if (!isPlainObject(queue.recommendation)) {
    return { ok: false, error: "Practice queue recommendation must be an object" };
  }
  // A legacy runtime snapshot may store the recommendation envelope; the app
  // has always normalized either that envelope's `public` object or a direct
  // public recommendation.
  const publicRecommendation = isPlainObject(queue.recommendation.public)
    ? queue.recommendation.public
    : queue.recommendation;
  if (typeof publicRecommendation.problemId !== "string" || !publicRecommendation.problemId.trim() ||
      typeof publicRecommendation.title !== "string" || !publicRecommendation.title.trim()) {
    return { ok: false, error: "Practice queue recommendation needs a problem ID and title" };
  }
  if (!isCalendarDate(queue.recommendationDate)) {
    return { ok: false, error: "Practice queue needs a recommendation date in YYYY-MM-DD format" };
  }
  if (queue.algorithmVersion !== undefined && typeof queue.algorithmVersion !== "string") {
    return { ok: false, error: "Practice queue algorithm version must be text" };
  }
  const skipped = validateOptionalArray(queue, "skippedProblemIds", LIMITS.maxQueueSkippedProblemIds, "Skipped problem IDs");
  if (!skipped.ok) return skipped;
  const rotations = validateOptionalArray(queue, "rotationHistory", LIMITS.maxQueueRotationHistory, "Rotation history");
  if (!rotations.ok) return rotations;
  if (skipped.value.some((id) => typeof id !== "string" || !id.trim()) || rotations.value.some((item) =>
    !isPlainObject(item) || typeof item.problemId !== "string" || !item.problemId.trim())) {
    return { ok: false, error: "Practice queue history has an invalid item" };
  }
  const treeError = scanJsonTree(queue, "practiceV2Queue");
  if (treeError) return { ok: false, error: treeError };
  return { ok: true };
}

module.exports = { LIMITS, isPlainObject, validateRevision, validateTrackerState, validatePracticeQueue };
