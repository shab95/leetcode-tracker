const assert = require("node:assert/strict");
const test = require("node:test");

const { LIMITS, validateRevision, validateTrackerState, validatePracticeQueue } = require("../server-input-validation.js");

test("accepts legacy export shapes and a catalog-sized state with no revision", () => {
  const problems = Array.from({ length: 4_001 }, (_, index) => ({
    id: `problem-${index}`,
    title: `Problem ${index}`,
    titleSlug: `problem-${index}`,
    reviewHistory: [],
  }));
  assert.deepEqual(validateTrackerState({ version: 3, problems, sessions: [] }, 5), { ok: true });
});

test("rejects unsupported top-level and nested state shapes before migration", () => {
  const cases = [
    [{ version: 5, problems: {}, sessions: [] }, "Problems and sessions must be arrays"],
    [{ version: 5, problems: [null], sessions: [] }, "Problem 1 must be an object"],
    [{ version: 5, problems: [{ reviewHistory: {} }], sessions: [] }, "Problem 1 reviewHistory must be an array"],
    [{ version: 5, problems: [], sessions: ["not-session"] }, "Session entries must be objects"],
    [{ version: 5, problems: [], sessions: [], practiceGoals: [{}], revision: 1.5 }, "Revision must be a non-negative safe integer"],
    [{ version: 5, problems: [], sessions: [], extra: JSON.parse('{"count":1e9999}') }, "state.extra.count must be a finite number"],
    [{ version: 5, problems: [], sessions: [], ["x".repeat(LIMITS.maxFieldNameLength + 1)]: true }, "state contains a field name that is too long"],
  ];
  for (const [state, message] of cases) {
    assert.equal(validateTrackerState(state, 5).error, message);
  }
});

test("caps problem, history, session, and nested depth volume", () => {
  assert.equal(validateTrackerState({ version: 5, problems: Array(LIMITS.maxProblems + 1).fill({}), sessions: [] }, 5).error, "Too many problems");
  assert.equal(validateTrackerState({ version: 5, problems: [], sessions: Array(LIMITS.maxSessions + 1).fill({}) }, 5).error, "Too many sessions");
  assert.equal(validateTrackerState({ version: 5, problems: [{ reviewHistory: Array(LIMITS.maxReviewHistoryPerProblem + 1).fill({}) }], sessions: [] }, 5).error, "Problem 1 has too much review history");

  let deeplyNested = {};
  let cursor = deeplyNested;
  for (let index = 0; index < LIMITS.maxDepth + 1; index += 1) {
    cursor.next = {};
    cursor = cursor.next;
  }
  assert.match(validateTrackerState({ version: 5, problems: [], sessions: [], extra: deeplyNested }, 5).error, /nested too deeply/);
});

test("revision validation accepts only non-negative safe integers", () => {
  for (const value of [0, 12, Number.MAX_SAFE_INTEGER]) assert.equal(validateRevision(value, { required: true }).ok, true);
  for (const value of ["1", -1, 1.25, Number.MAX_SAFE_INTEGER + 1, NaN, null]) {
    assert.equal(validateRevision(value, { required: true }).ok, false);
  }
});

test("validates practice queues and caps retained queue history", () => {
  assert.equal(validatePracticeQueue(null).ok, true);
  const validQueue = {
    version: 1,
    recommendation: { problemId: "two-sum", title: "Two Sum", futureMetadata: { rank: 1 } },
    recommendationDate: "2026-12-05",
    skippedProblemIds: [],
    rotationHistory: [{ type: "choose-another", problemId: "three-sum", telemetryEventId: "event-1" }],
  };
  assert.equal(validatePracticeQueue(validQueue).ok, true);
  assert.equal(validatePracticeQueue({ ...validQueue, recommendation: { public: { problemId: "two-sum", title: "Two Sum" }, private: { reasonCodes: [] } } }).ok, true);
  assert.equal(validateTrackerState({ version: 4, problems: [], sessions: [], practiceV2Queue: validQueue }, 5).ok, true);
  assert.equal(validateTrackerState({ version: 5, problems: [], sessions: [], practiceV2Queue: { recommendation: {} } }, 5).ok, false);
  assert.equal(validatePracticeQueue([]).error, "Practice queue must be an object or null");
  assert.equal(validatePracticeQueue({ recommendation: "bad" }).error, "Practice queue recommendation must be an object");
  assert.equal(validatePracticeQueue({ ...validQueue, recommendation: { problemId: "two-sum" } }).error, "Practice queue recommendation needs a problem ID and title");
  assert.equal(validatePracticeQueue({ ...validQueue, recommendationDate: "" }).error, "Practice queue needs a recommendation date in YYYY-MM-DD format");
  assert.equal(validatePracticeQueue({ ...validQueue, skippedProblemIds: Array(LIMITS.maxQueueSkippedProblemIds + 1).fill("p") }).error, "Skipped problem IDs contains too many items");
  assert.equal(validatePracticeQueue({ ...validQueue, rotationHistory: ["bad"] }).error, "Practice queue history has an invalid item");
});
