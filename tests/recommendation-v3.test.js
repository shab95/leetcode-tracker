const assert = require("node:assert/strict");
const test = require("node:test");

const engine = require("../recommendation-engine.js");
const StateV5 = require("../state-v5.js");
const { loadStudyCatalog } = require("../study-catalog.js");

const CATALOG = loadStudyCatalog().catalog;
const TODAY = "2026-12-03";
const NOW = `${TODAY}T18:00:00.000Z`;

function problem(overrides = {}) {
  const id = overrides.id || overrides.titleSlug || "problem-1";
  return {
    id,
    title: overrides.title || id,
    titleSlug: overrides.titleSlug || id,
    url: overrides.url || `https://leetcode.com/problems/${overrides.titleSlug || id}/`,
    difficulty: overrides.difficulty || "Medium",
    topic: overrides.topic || "Arrays and Hashing",
    listMemberships: overrides.listMemberships || ["neetcode150"],
    stage: overrides.stage ?? 0,
    nextReview: overrides.nextReview ?? "",
    reviewHistory: overrides.reviewHistory || [],
    ...overrides,
  };
}

function grade(date, gradeValue, extra = {}) {
  return {
    id: extra.id || `${date}-${gradeValue}-${Math.random().toString(36).slice(2, 7)}`,
    date,
    occurredAt: `${date}T15:00:00.000Z`,
    grade: gradeValue,
    assistance: extra.assistance ?? (gradeValue === "green" ? "none" : "hint"),
    solutionQuality: extra.solutionQuality ?? (gradeValue === "green" ? "expected" : "suboptimal"),
    ...extra,
  };
}

test("V3 recommendations and IDs are 100% invariant to legacy defaultSessionMinutes and capacityMinutes", () => {
  const baseState = {
    version: 5,
    trainingProfile: { studyListScope: "neetcode150", defaultSessionMinutes: 15 },
    practicePlan: { problemPreference: "smart" },
    problems: [
      problem({ id: "two-sum", title: "Two Sum", difficulty: "Easy", reviewHistory: [grade("2026-11-01", "green")], nextReview: "2026-12-01" }),
      problem({ id: "3sum", title: "3Sum", difficulty: "Medium", topic: "Two Pointers" }),
    ],
  };

  const variants = [
    engine.recommendNextRepV3({ today: TODAY, now: NOW, state: baseState, catalog: CATALOG, capacityMinutes: 15 }),
    engine.recommendNextRepV3({
      today: TODAY,
      now: NOW,
      state: { ...baseState, trainingProfile: { studyListScope: "neetcode150", defaultSessionMinutes: 60 } },
      catalog: CATALOG,
      capacityMinutes: 60,
    }),
    engine.recommendNextRepV3({
      today: TODAY,
      now: NOW,
      state: { ...baseState, trainingProfile: { studyListScope: "neetcode150" } },
      catalog: CATALOG,
    }),
  ];

  const firstId = variants[0].public.recommendationId;
  const firstProblem = variants[0].public.problemId;
  assert.ok(firstProblem);
  assert.equal(variants[0].public.timeBoxMinutes, undefined);
  assert.equal(variants[0].public.independentCheckpointMinutes, undefined);
  for (const v of variants) {
    assert.equal(v.algorithmVersion, engine.V3_ALGORITHM_VERSION);
    assert.equal(v.public.recommendationId, firstId);
    assert.equal(v.public.problemId, firstProblem);
  }
});

test("cold start begins with fresh work rather than return-after-break", () => {
  const state = {
    version: 5,
    trainingProfile: { studyListScope: "blind75" },
    problems: [],
  };
  const rec = engine.recommendNextRepV3({ today: TODAY, now: NOW, state, catalog: CATALOG });
  assert.equal(rec.public.title, "Contains Duplicate");
  assert.equal(rec.private.lane, "learn");
  assert.ok(!rec.private.reasonCodes.includes("return-after-break"));
});

test("Auto moves from Blind 75 to NeetCode 150 and 250 while named lists stay strict", () => {
  const slugs = ["contains-duplicate", "two-sum-ii-input-array-is-sorted", "concatenation-of-array"];
  const catalog = slugs.map((slug) => CATALOG.find((entry) => entry.slug === slug));
  const history = catalog.map((entry) => problem({
    ...entry,
    id: entry.slug,
    nextReview: "2026-12-10",
    reviewHistory: [grade("2026-12-02", "green")],
  }));
  const recommend = (scope, completed) => engine.recommendNextRepV3({
    today: TODAY,
    now: NOW,
    catalog,
    state: {
      trainingProfile: { studyListScope: "all" },
      practicePlan: { studyListScope: scope },
      problems: history.slice(0, completed),
    },
  });

  for (const [index, source] of ["blind75", "neetcode150", "neetcode250"].entries()) {
    const pick = recommend("auto", index).public;
    assert.equal(pick.problemId, `planned-${slugs[index]}`);
    assert.equal(pick.curriculumList, source);
  }
  assert.equal(recommend("neetcode150", 2).public, null);
});

test("recall interleaving uses a comparable topic and preserves urgency and pinned work", () => {
  const recentTree = problem({
    id: "recent-tree",
    topic: "Trees",
    nextReview: "2026-12-10",
    reviewHistory: [grade("2026-12-02", "green")],
  });
  const tree = problem({
    id: "a-tree",
    topic: "Trees",
    difficulty: "Easy",
    nextReview: "2026-11-25",
    reviewHistory: [grade("2026-10-15", "green")],
  });
  const alternative = problem({
    id: "z-linked-list",
    topic: "Linked List",
    difficulty: "Easy",
    nextReview: "2026-11-25",
    reviewHistory: [grade("2026-10-15", "green")],
  });
  const input = {
    today: TODAY,
    now: NOW,
    studyListScope: "neetcode150",
    state: { problems: [recentTree, tree, alternative] },
  };
  const diverse = engine.recommendNextRepV3(input);
  assert.equal(diverse.public.problemId, alternative.id);
  assert.equal(diverse.private.lane, "retention");
  assert.ok(diverse.private.reasonCodes.includes("interleaved-topic"));

  assert.equal(engine.recommendNextRepV3({ ...input, pinnedProblemId: tree.id }).public.problemId, tree.id);
  assert.equal(engine.recommendNextRepV3({
    ...input,
    state: { problems: [recentTree, { ...tree, nextReview: "2026-10-20" }, alternative] },
  }).public.problemId, tree.id);
});

test("a repeated-topic skip can change the topic before the first completed rep", () => {
  const catalog = CATALOG.filter((entry) =>
    ["contains-duplicate", "valid-anagram", "valid-palindrome"].includes(entry.slug));
  const input = {
    today: TODAY,
    now: NOW,
    studyListScope: "auto",
    catalog,
    skippedProblemIds: ["planned-contains-duplicate"],
  };
  assert.equal(engine.recommendNextRepV3(input).public.title, "Valid Anagram");
  const rotated = engine.recommendNextRepV3({ ...input, rotateAwayFromProblemId: "planned-contains-duplicate" });
  assert.equal(rotated.public.title, "Valid Palindrome");
  assert.ok(rotated.private.reasonCodes.includes("interleaved-topic"));
});

test("Auto defers fresh Easies by category after independent solves and keeps them when Easy struggles remain", () => {
  const strong = ["a", "b", "c"].map((id, index) => problem({
    id: `proof-${id}`, topic: "Binary Search", difficulty: index === 0 ? "Easy" : "Medium",
    nextReview: "2026-12-20", reviewHistory: [grade("2026-11-01", "green", { id: `grade-${id}` })],
  }));
  const knownEasy = problem({ id: "a-binary-search", topic: "Binary Search", difficulty: "Easy" });
  const sameTopicMedium = problem({ id: "next-binary-medium", topic: "Binary Search", difficulty: "Medium" });
  const otherEasy = problem({ id: "z-other-easy", topic: "Trees", difficulty: "Easy" });
  const choose = (problems, options = {}) => engine.recommendNextRepV3({
    today: TODAY, now: NOW, studyListScope: "auto", state: { problems }, ...options,
  });

  const result = choose([...strong, knownEasy, otherEasy]);
  assert.equal(result.public.problemId, otherEasy.id);
  assert.ok(result.private.reasonCodes.includes("covered-easy-deferred"));
  assert.equal(choose([...strong, knownEasy, sameTopicMedium]).public.problemId, sameTopicMedium.id);
  assert.equal(choose([...strong, knownEasy, otherEasy], { pinnedProblemId: knownEasy.id }).public.problemId, knownEasy.id);
  assert.equal(choose([...strong, knownEasy]).public.problemId, knownEasy.id);
  assert.equal(choose([...strong, knownEasy, sameTopicMedium], { studyListScope: "neetcode150" }).public.problemId, knownEasy.id);

  const struggle = problem({ id: "needs-work", topic: "Binary Search", difficulty: "Easy", nextReview: "2026-12-20",
    reviewHistory: [grade("2026-11-02", "yellow")] });
  assert.equal(choose([...strong, struggle, knownEasy, sameTopicMedium]).public.problemId, knownEasy.id);
  const due = { ...strong[0], nextReview: TODAY };
  const recall = choose([due, ...strong.slice(1), knownEasy]);
  assert.equal(recall.public.problemId, due.id);
  assert.equal(recall.private.lane, "retention");
});

test("Auto requires recent independent evidence on distinct titles before deferring an Easy", () => {
  const sameTitle = problem({ id: "binary-single", topic: "Binary Search", difficulty: "Easy", nextReview: "2026-12-20",
    reviewHistory: [grade("2026-09-01", "green"), grade("2026-11-01", "green"), grade("2026-11-02", "green")] });
  const old = problem({ id: "binary-old", topic: "Binary Search", difficulty: "Easy", nextReview: "2026-12-20",
    reviewHistory: [grade("2026-08-01", "green", { nextReview: "2026-12-20" }), grade("2026-12-20", "green")] });
  const imported = problem({ id: "binary-import", topic: "Binary Search", difficulty: "Easy",
    reviewHistory: [grade("2026-11-03", "imported")] });
  const novel = problem({ id: "a-fresh-binary", topic: "Binary Search", difficulty: "Easy" });
  const next = engine.recommendNextRepV3({
    today: TODAY, now: NOW, studyListScope: "auto", state: {
      problems: [sameTitle, old, imported, novel, problem({ id: "next-binary-medium", topic: "Binary Search" })],
    },
  });
  assert.equal(next.public.problemId, novel.id);
  assert.ok(!next.private.reasonCodes.includes("covered-easy-deferred"));
});

test("Auto softly reranks fresh Easies after Easy streaks or Too easy feedback", () => {
  const easy = (id, topic = "Binary Search") => problem({ id, topic, difficulty: "Easy" });
  const prior = [easy("easy-a"), easy("easy-b")];
  const fresh = easy("easy-c");
  const medium = problem({ id: "medium", topic: "Binary Search" });
  const base = {
    today: TODAY, now: NOW, studyListScope: "auto",
    state: { problems: [...prior, fresh, medium] },
    skippedProblemIds: prior.map(({ id }) => id),
  };
  const rotate = (options = {}) => engine.recommendNextRepV3({ ...base, ...options });
  assert.equal(rotate({ recentRotationProblemIds: [prior[0].id] }).public.problemId, fresh.id);
  const streak = rotate({ recentRotationProblemIds: prior.map(({ id }) => id) });
  assert.equal(streak.public.problemId, medium.id);

  const feedback = rotate({ tooEasyProblemId: prior[0].id });
  assert.equal(feedback.public.problemId, medium.id);
  const weakTopicEasy = easy("new-tree-easy", "Trees");
  assert.equal(rotate({
    state: { problems: [...base.state.problems, weakTopicEasy] }, tooEasyProblemId: prior[0].id,
  }).public.problemId, weakTopicEasy.id);
  assert.equal(rotate({ tooEasyProblemId: prior[0].id, pinnedProblemId: fresh.id }).public.problemId, fresh.id);
  assert.equal(rotate({ tooEasyProblemId: prior[0].id, studyListScope: "neetcode150" }).public.problemId, fresh.id);
  assert.equal(rotate({ tooEasyProblemId: prior[0].id, skippedProblemIds: [...base.skippedProblemIds, medium.id] }).public.problemId, fresh.id);
  assert.equal(rotate({ recentRotationProblemIds: [medium.id, prior[0].id] }).public.problemId, fresh.id);

  const completed = prior.map((item) => ({ ...item, nextReview: "2026-12-10",
    reviewHistory: [grade(TODAY, "green", { id: `grade-${item.id}` })] }));
  const afterTwoCompleted = rotate({ state: { problems: [...completed, fresh, medium] } });
  assert.equal(afterTwoCompleted.public.problemId, medium.id);
  const afterCompletedAndSkipped = rotate({
    state: { problems: [completed[0], prior[1], fresh, medium] }, recentRotationProblemIds: [prior[1].id],
  });
  assert.equal(afterCompletedAndSkipped.public.problemId, medium.id);
});

test("topic rotation resolves a materialized planned problem by its stored ID", () => {
  const catalog = CATALOG.filter((entry) =>
    ["contains-duplicate", "valid-anagram", "valid-palindrome"].includes(entry.slug));
  const storedId = "planned-neetcode150-contains-duplicate";
  const materialized = problem({
    id: storedId,
    title: "Contains Duplicate",
    titleSlug: "contains-duplicate",
    topic: "Arrays and Hashing",
    difficulty: "Easy",
    listMemberships: ["neetcode150"],
  });
  const input = {
    today: TODAY,
    now: NOW,
    studyListScope: "neetcode150",
    catalog,
    state: { problems: [materialized] },
  };
  assert.equal(engine.recommendNextRepV3(input).public.title, "Contains Duplicate");
  const rotated = engine.recommendNextRepV3({ ...input, rotateAwayFromProblemId: storedId });
  assert.equal(rotated.public.title, "Valid Palindrome");
  assert.ok(rotated.private.reasonCodes.includes("interleaved-topic"));
});

test("requesting another topic keeps an equally due recall in the other topic", () => {
  const recall = (id, topic, date = "2026-11-01", nextReview = TODAY) => problem({
    id, topic, difficulty: "Easy", nextReview,
    reviewHistory: [grade(date, "green", { id: `grade-${id}` })],
  });
  const input = {
    today: TODAY, now: NOW, studyListScope: "all",
    state: { problems: [
      recall("a", "Arrays"), recall("b", "Trees"), recall("c", "Arrays"),
      recall("recent-tree", "Trees", TODAY, "2026-12-10"),
    ] },
  };
  assert.equal(engine.recommendNextRepV3(input).public.problemId, "a");
  const next = engine.recommendNextRepV3({
    ...input, skippedProblemIds: ["a"], rotateAwayFromProblemId: "a",
  });
  assert.equal(next.public.problemId, "b");
  assert.equal(next.private.lane, "retention");
});

test("only consecutive repair skips activate the escape, including in a review-only queue", () => {
  const done = ["first-green", "second-green"].map((id) => problem({
    id, nextReview: "2026-12-10", reviewHistory: [grade(TODAY, "green", { id: `grade-${id}` })],
  }));
  const repair = problem({
    id: "miss", nextReview: TODAY, reviewHistory: [grade("2026-12-02", "red", { id: "grade-miss" })],
  });
  const recall = problem({
    id: "recall", nextReview: TODAY, reviewHistory: [grade("2026-11-01", "green", { id: "grade-recall" })],
  });
  const fresh = problem({ id: "new" });
  const recommend = (other, afterConsecutiveRepairSkips) => engine.recommendNextRepV3({
    today: TODAY, now: NOW, studyListScope: "all", skippedProblemIds: done.map((p) => p.id),
    afterConsecutiveRepairSkips, state: { problems: [...done, repair, other] },
  });

  for (const other of [fresh, recall]) {
    assert.equal(recommend(other, false).public.problemId, "miss");
    const afterSkips = recommend(other, true);
    assert.equal(afterSkips.public.problemId, other.id);
    assert.ok(afterSkips.private.reasonCodes.includes("skip-escape-rotation"));
  }
});

test("deferred review is offered only when the override can select a title", () => {
  const familiar = {
    id: "familiar-mark", kind: "familiarity", date: TODAY,
    occurredAt: NOW, eligibleAgainAt: "2026-12-17",
  };
  const hard = problem({ id: "locked-hard", difficulty: "Hard" });
  const deferred = problem({ id: "deferred", difficulty: "Easy", reviewHistory: [familiar] });
  const graded = (date, nextReview) => ({
    ...deferred, nextReview,
    reviewHistory: [grade(date, "green", { id: "last-grade", occurredAt: `${date}T12:00:00Z` }), familiar],
  });
  for (const [candidate, expectedId] of [
    [deferred, "deferred"],
    [graded("2026-11-01", TODAY), "deferred"],
    [graded("2026-11-01", "2026-12-10"), undefined],
    [graded(TODAY, TODAY), undefined],
    [{ ...deferred, difficulty: "Hard" }, undefined],
  ]) {
    const input = { today: TODAY, now: NOW, studyListScope: "all", state: { problems: [candidate, hard] } };
    const empty = engine.recommendNextRepV3(input);
    assert.equal(empty.public, null);
    assert.equal(empty.private.reasonCodes.includes("familiar-review-available"), Boolean(expectedId));
    assert.equal(engine.recommendNextRepV3({ ...input, includeFamiliarDeferred: true }).public?.problemId, expectedId);
  }
});

test("familiarity override changes only familiarity eligibility and is stable at due boundaries", () => {
  const familiar = {
    id: "familiar-mark", kind: "familiarity", date: "2026-11-20",
    occurredAt: "2026-11-20T12:00:00.000Z", eligibleAgainAt: "2026-12-17",
  };
  const easy = problem({
    id: "deferred-easy", title: "Deferred Easy", difficulty: "Easy", topic: "Arrays",
    reviewHistory: [grade("2026-11-01", "green", { id: "prior-grade" }), familiar],
    nextReview: TODAY,
  });
  const gatedHard = problem({ id: "locked-hard", difficulty: "Hard", topic: "Graphs" });
  const base = { today: TODAY, now: NOW, studyListScope: "all", state: { problems: [easy, gatedHard] } };
  const noPick = engine.recommendNextRepV3(base);
  assert.equal(noPick.public, null);
  assert.ok(noPick.private.reasonCodes.includes("hard-acquisition-gated"));
  assert.ok(noPick.private.reasonCodes.includes("familiar-review-available"));
  const override = engine.recommendNextRepV3({ ...base, includeFamiliarDeferred: true });
  assert.equal(override.public.problemId, easy.id);
  assert.equal(override.private.taskType, "retention");
  assert.equal(engine.recommendNextRepV3({ ...base, includeFamiliarDeferred: true }).public.recommendationId,
    override.public.recommendationId);

  const futureScheduled = { ...easy, nextReview: "2026-12-10" };
  const futureState = { ...base, state: { problems: [futureScheduled, gatedHard] } };
  const blocked = engine.recommendNextRepV3(futureState);
  assert.equal(blocked.public, null);
  assert.ok(!blocked.private.reasonCodes.includes("familiar-review-available"));
  assert.equal(engine.recommendNextRepV3({ ...futureState, includeFamiliarDeferred: true }).public, null);

  const sameDay = {
    ...easy,
    reviewHistory: [grade(TODAY, "green", { id: "today-grade", occurredAt: "2026-12-03T12:00:00.000Z" }), familiar],
  };
  const cooldown = engine.recommendNextRepV3({
    ...base, state: { problems: [sameDay, gatedHard] },
  });
  assert.equal(cooldown.public, null);
  assert.ok(!cooldown.private.reasonCodes.includes("familiar-review-available"));
  assert.equal(engine.recommendNextRepV3({
    ...base, state: { problems: [sameDay, gatedHard] }, includeFamiliarDeferred: true,
  }).public, null);

  const outOfScope = { ...easy, listMemberships: ["blind75"] };
  const scoped = engine.recommendNextRepV3({
    today: TODAY, now: NOW, studyListScope: "neetcode150", catalog: [],
    state: { problems: [outOfScope] },
  });
  assert.equal(scoped.public, null);
  assert.ok(!scoped.private.reasonCodes.includes("familiar-review-available"));

  const exhausted = engine.recommendNextRepV3({
    ...base,
    skippedProblemIds: [easy.id],
  });
  assert.equal(exhausted.public, null);
  assert.ok(!exhausted.private.reasonCodes.includes("familiar-review-available"));
});

test("a review streak alone does not force an unseen Hard with a due recall available", () => {
  const catalog = CATALOG.filter((entry) => [
    "course-schedule", "clone-graph", "reconstruct-itinerary", "two-sum",
  ].includes(entry.slug));
  const problems = catalog
    .filter((entry) => entry.difficulty !== "Hard")
    .map((entry, index) => problem({
      ...entry,
      id: entry.slug,
      nextReview: entry.slug === "two-sum" ? "2026-12-01" : "2026-12-10",
      reviewHistory: entry.slug === "two-sum"
        ? [grade("2026-11-01", "green")]
        : [grade("2026-11-04", "green"), grade(index < 2 ? "2026-12-02" : "2026-12-01", "green")],
    }));
  const input = {
    today: TODAY,
    now: NOW,
    studyListScope: "neetcode150",
    state: { problems },
    catalog,
  };

  const bestNext = engine.recommendNextRepV3(input);
  assert.equal(bestNext.public.problemId, "two-sum");
  assert.ok(bestNext.private.reasonCodes.includes("review-before-stretch"));
  const availableHard = engine.recommendNextRepV3({ ...input, skippedProblemIds: ["two-sum"] });
  assert.equal(availableHard.public.title, "Reconstruct Itinerary");
});

test("V3 chooses the best rep even when an old preference requests another kind of practice", () => {
  const due = problem({
    id: "recent-miss",
    nextReview: TODAY,
    reviewHistory: [grade("2026-12-02", "red")],
  });
  const fresh = problem({ id: "unseen" });
  const input = { today: TODAY, now: NOW, studyListScope: "neetcode150" };
  const repair = engine.recommendNextRepV3({
    ...input,
    state: { practicePlan: { problemPreference: "new" }, problems: [due, fresh] },
    problemPreference: "new",
  });
  assert.equal(repair.public.problemId, due.id);
  assert.equal(repair.private.lane, "repair");
  const coldStart = engine.recommendNextRepV3({
    ...input,
    state: { practicePlan: { problemPreference: "review" }, problems: [fresh] },
  });
  assert.equal(coldStart.public.problemId, fresh.id);
});

test("return >= 7 days away serves a due check, and 34-day breaks retain Medium Hard-gate credits", () => {
  const state = {
    version: 5,
    trainingProfile: { studyListScope: "neetcode150" },
    problems: [
      problem({ id: "max-area-of-island", title: "Max Area of Island", topic: "Graphs", difficulty: "Medium", reviewHistory: [grade("2026-10-15", "green")], nextReview: "2026-11-30" }),
      problem({ id: "course-schedule", title: "Course Schedule", topic: "Graphs", difficulty: "Medium", reviewHistory: [grade("2026-10-18", "green")], nextReview: "2026-12-20" }),
      problem({ id: "contains-duplicate", title: "Contains Duplicate", topic: "Arrays and Hashing", difficulty: "Easy" }),
    ],
  };

  // Away > 34 days since last attempt ("2026-10-18" -> "2026-12-03" = 46d): still detects break and opens due retention check
  const comeback = engine.recommendNextRepV3({ today: TODAY, now: NOW, state, catalog: CATALOG });
  assert.equal(comeback.public.problemId, "max-area-of-island");
  assert.equal(comeback.private.taskType, "retention");
  assert.ok(comeback.private.reasonCodes.includes("return-after-break"));

  // With no due review, the two Medium foundations still unlock the Hard after the break.
  const unlockedHard = engine.recommendNextRepV3({
    today: TODAY,
    now: NOW,
    state: {
      ...state,
      problems: state.problems.slice(0, 2).map((item) => ({ ...item, nextReview: "2026-12-20" })),
    },
    catalog: CATALOG.filter((c) => ["max-area-of-island", "course-schedule", "longest-increasing-path-in-a-matrix"].includes(c.slug)),
  });
  assert.equal(unlockedHard.public.title, "Longest Increasing Path in a Matrix");
  assert.ok(unlockedHard.private.reasonCodes.includes("hard-learning-path-ready"));
});

test("brute-force and efficiency-unverified Medium solves cannot unlock Hard paths", () => {
  const scopedCatalog = CATALOG.filter((c) => ["max-area-of-island", "course-schedule", "longest-increasing-path-in-a-matrix"].includes(c.slug));
  const state = {
    version: 5,
    trainingProfile: { studyListScope: "neetcode150" },
    problems: [
      problem({
        id: "max-area-of-island",
        title: "Max Area of Island",
        difficulty: "Medium",
        reviewHistory: [grade("2026-11-28", "green", { solutionQuality: "brute-force", approachTier: "brute-force" })],
        nextReview: "2026-12-20",
      }),
      problem({
        id: "course-schedule",
        title: "Course Schedule",
        difficulty: "Medium",
        reviewHistory: [grade("2026-11-29", "green", { solutionQuality: "expected", approachTier: "interview-optimal" })],
        nextReview: "2026-12-20",
      }),
    ],
  };

  const blocked = engine.recommendNextRepV3({ today: TODAY, now: NOW, state, catalog: scopedCatalog });
  assert.equal(blocked.public, null);
  assert.ok(blocked.private.reasonCodes.includes("hard-acquisition-gated"));
  for (const fields of [
    { solutionQuality: "unknown" }, { solutionQuality: "" }, { solutionQuality: undefined },
    { solutionQuality: "unknown", approachTier: "interview-optimal" },
  ]) {
    state.problems[0].reviewHistory = [grade("2026-11-28", "green", fields)];
    const unverified = engine.recommendNextRepV3({ today: TODAY, now: NOW, state, catalog: scopedCatalog });
    assert.equal(unverified.public, null);
    assert.ok(unverified.private.reasonCodes.includes("hard-acquisition-gated"));
    const evidence = engine.deriveV3Evidence(state, { today: TODAY, now: NOW, catalog: scopedCatalog });
    assert.ok(evidence.skills.get("arrays-and-hashing").independentTitles.has("max-area-of-island"));
  }
  state.problems[0].reviewHistory = [grade("2026-11-28", "green", {
    solutionQuality: undefined, approachTier: "better-than-brute",
  })];
  const verifiedTier = engine.recommendNextRepV3({ today: TODAY, now: NOW, state, catalog: scopedCatalog });
  assert.equal(verifiedTier.public.title, "Longest Increasing Path in a Matrix");
});

test("saved 7-day approach goal enters ordinary recall slot after 7 days and conceals techniqueHint", () => {
  const scopedCatalog = CATALOG.filter((c) => ["longest-increasing-subsequence"].includes(c.slug));
  const state = {
    version: 5,
    trainingProfile: { studyListScope: "neetcode150" },
    problems: [
      problem({
        id: "lis",
        title: "Longest Increasing Subsequence",
        titleSlug: "longest-increasing-subsequence",
        topic: "1-D Dynamic Programming",
        difficulty: "Medium",
        stage: 3,
        nextReview: "2026-12-25",
        reviewHistory: [
          grade("2026-11-26", "green", {
            solutionQuality: "suboptimal",
            approachTier: "better-than-brute",
            approachTitle: "Quadratic DP",
            timeComplexity: "O(n^2)",
            spaceComplexity: "O(n)",
          }),
        ],
      }),
    ],
    practiceGoals: [
      {
        id: "goal-lis-nlogn",
        problemId: "lis",
        goalType: "optimize",
        targetTier: "stretch",
        targetComplexity: "O(n log n) time, O(n) space",
        techniqueHint: "Patience sorting tails array with binary search",
        dueDate: "2026-12-03",
        status: "active",
      },
    ],
  };

  // Before day 7: not eligible because nextReview is Dec 25 and goal due date Dec 3
  const tooEarly = engine.recommendNextRepV3({ today: "2026-12-02", now: "2026-12-02T12:00:00.000Z", state, catalog: scopedCatalog });
  assert.equal(tooEarly.public, null);

  const baselineDue = engine.recommendNextRepV3({
    today: "2026-12-02",
    now: "2026-12-02T12:00:00.000Z",
    state: { ...state, problems: [{ ...state.problems[0], nextReview: "2026-12-02" }] },
    catalog: scopedCatalog,
  });
  assert.equal(baselineDue.public.problemId, "lis");
  assert.equal(baselineDue.private.taskType, "retention");
  assert.equal(baselineDue.private.goalContext, null);
  assert.equal(baselineDue.public.goalTarget, undefined);

  // On Dec 3 (day 7): becomes eligible in retention recall slot despite SRS nextReview Dec 25
  const due = engine.recommendNextRepV3({ today: "2026-12-03", now: "2026-12-03T12:00:00.000Z", state, catalog: scopedCatalog });
  assert.equal(due.public.problemId, "lis");
  assert.equal(due.private.taskType, "retention");
  assert.equal(due.public.goalTarget.targetComplexity, "O(n log n) time, O(n) space");
  // Public payload must NEVER leak the concealed techniqueHint!
  assert.equal(JSON.stringify(due.public).includes("Patience"), false);
  assert.equal(due.private.goalContext.techniqueHint, "Patience sorting tails array with binary search");
});

test("Stage 0 and Stage 1 never stay stuck on overdue clean Green solves; Stage 2 allows up to 21d overdue", () => {
  const tr0 = StateV5.getGradeTransition("green", 0, "2026-11-27", "2026-08-02");
  assert.equal(tr0.newStage, 1);

  const tr1 = StateV5.getGradeTransition("green", 1, "2026-11-27", "2026-08-02");
  assert.equal(tr1.newStage, 2);

  // Stage 2 (7d interval): 18d overdue (< 21d) advances -> 3; 25d overdue (> 21d) holds -> 2
  const tr2Advance = StateV5.getGradeTransition("green", 2, "2026-11-20", "2026-11-02");
  assert.equal(tr2Advance.newStage, 3);
  const tr2Hold = StateV5.getGradeTransition("green", 2, "2026-11-27", "2026-11-02");
  assert.equal(tr2Hold.newStage, 2);
});

test("struggling users get Easy bias, repeat-skip snooze, and cold-start avoids topic lock-in", () => {
  const coldCatalog = CATALOG.filter((c) => c.listMemberships.includes("blind75"));
  const afterContainsDup = {
    version: 5,
    trainingProfile: { studyListScope: "blind75" },
    problems: [
      problem({
        id: "contains-duplicate",
        title: "Contains Duplicate",
        titleSlug: "contains-duplicate",
        topic: "Arrays and Hashing",
        difficulty: "Easy",
        listMemberships: ["blind75", "neetcode150"],
        reviewHistory: [grade("2026-12-01", "green")],
        nextReview: "2026-12-10",
      }),
    ],
  };

  // Next cold pick should avoid Arrays & Hashing consecutive Medium pile-on when other fresh Easy skills are unstarted
  const nextCold = engine.recommendNextRepV3({ today: TODAY, now: NOW, state: afterContainsDup, catalog: coldCatalog });
  assert.equal(nextCold.public.difficulty, "Easy");
  assert.notEqual(nextCold.private.primarySkillIds[0], "arrays-and-hashing");

  // Two repeated choose-another skips on a repair problem snoozes it behind next repair
  const skipState = {
    version: 5,
    trainingProfile: { studyListScope: "blind75" },
    problems: [
      problem({
        id: "p-red-1",
        title: "Two Sum",
        titleSlug: "two-sum",
        difficulty: "Easy",
        listMemberships: ["blind75"],
        reviewHistory: [grade("2026-11-29", "red", { nextReview: "2026-11-30" })],
        nextReview: "2026-11-30",
      }),
      problem({
        id: "p-red-2",
        title: "Valid Anagram",
        titleSlug: "valid-anagram",
        difficulty: "Easy",
        listMemberships: ["blind75"],
        reviewHistory: [grade("2026-11-29", "red", { nextReview: "2026-11-30" })],
        nextReview: "2026-11-30",
      }),
    ],
    practiceTelemetry: [
      { id: "s1", kind: "choose-another", date: "2026-12-01", problemId: "p-red-1" },
      { id: "s2", kind: "choose-another", date: "2026-12-02", problemId: "p-red-1" },
    ],
  };
  const snoozed = engine.recommendNextRepV3({
    today: TODAY,
    now: NOW,
    state: skipState,
    catalog: CATALOG.filter((c) => ["two-sum", "valid-anagram"].includes(c.slug)),
  });
  assert.equal(snoozed.public.problemId, "p-red-2");
});

test("a due repair stays hidden for 24 elapsed hours across midnight", () => {
  const state = { problems: [problem({
    id: "recent-miss",
    nextReview: TODAY,
    reviewHistory: [grade("2026-12-02", "red", { occurredAt: "2026-12-03T04:30:00Z" })],
  })] };
  const next = (today, now) => engine.recommendNextRepV3({ state, studyListScope: "all", today, now });
  assert.equal(next(TODAY, "2026-12-03T13:00:00Z").public, null);
  const eligible = next("2026-12-04", "2026-12-04T05:00:00Z");
  assert.equal(eligible.public.problemId, "recent-miss");
  assert.equal(eligible.private.taskType, "repair");
});

test("a date-only grade uses the calendar date for the title cooldown", () => {
  const state = { problems: [problem({
    id: "date-only-repair",
    nextReview: TODAY,
    reviewHistory: [{ date: TODAY, grade: "red" }],
  })] };
  const next = (today, now) => engine.recommendNextRepV3({ state, studyListScope: "all", today, now });
  assert.equal(next(TODAY, NOW).public, null);
  assert.equal(next("2026-12-04", "2026-12-04T06:00:00Z").public.problemId, "date-only-repair");
});

test("legacy manual backfills use their selected day while precise noon attempts retain their actual time", () => {
  const date = "2026-12-03";
  const now = `${date}T10:15:00.000Z`;
  const noon = `${date}T12:00:00.000Z`;
  const legacy = { date, grade: "red", backfilled: true, backfillSource: "manual", occurredAt: noon, createdAt: now };
  const logged = { date, grade: "red", occurredAt: noon };
  const yesterdayAtNoon = (entry) => engine.recommendNextRepV3({
    state: { problems: [problem({ id: "repair", reviewHistory: [entry], nextReview: "2026-12-04" })] },
    studyListScope: "all", today: "2026-12-04", now: "2026-12-04T10:15:00.000Z",
  });
  const beforeNoon = (entry) => engine.properAttempts({ reviewHistory: [entry] }, { throughDate: date, throughTimestamp: now });
  assert.equal(beforeNoon(legacy).length, 1);
  assert.equal(beforeNoon(logged).length, 0);
  assert.equal(beforeNoon({ ...legacy, occurredAt: `${date}T12:01:00.000Z` }).length, 0);
  assert.equal(yesterdayAtNoon(legacy).public.problemId, "repair");
  assert.equal(yesterdayAtNoon(logged).public, null);
});

test("repair snooze counts same-day skips after the latest attempt and ignores older skips", () => {
  const date = "2026-12-01";
  const event = (id, hour) => ({ id, kind: "choose-another", date, occurredAt: `${date}T${hour}:00:00Z`, problemId: "recent-repair" });
  const next = (events) => engine.recommendNextRepV3({
    today: TODAY,
    now: NOW,
    studyListScope: "all",
    state: {
      problems: [problem({ id: "recent-repair", nextReview: date, reviewHistory: [grade(date, "red")] })],
      practiceTelemetry: events,
    },
  }).private.rankedCandidates[0].score;
  const baseline = next([]);
  assert.equal(next([event("before", "13"), event("after", "16")]), baseline);
  assert.equal(next([event("before", "13"), event("after", "16"), event("later", "17")]), baseline - 30);
});

test("pinned planned-<slug> resolves to the materialized problem with the same titleSlug", () => {
  const twoSum = problem({
    id: "manual-two-sum",
    title: "Two Sum",
    titleSlug: "two-sum",
    difficulty: "Easy",
    topic: "Arrays & Hashing",
    listMemberships: ["blind75"],
    stage: 0,
  });
  const result = engine.recommendNextRepV3({
    today: TODAY,
    now: NOW,
    pinnedProblemId: "planned-two-sum",
    state: { problems: [twoSum], trainingProfile: { studyListScope: "blind75" } },
    catalog: CATALOG,
  });
  assert.equal(result.public?.problemId, "manual-two-sum");
});
