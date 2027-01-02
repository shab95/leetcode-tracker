const assert = require("node:assert/strict");
const test = require("node:test");

const engine = require("../recommendation-engine.js");
const ProblemKinds = require("../data/problem-kinds.js");
const { loadStudyCatalog } = require("../study-catalog.js");

const CATALOG = loadStudyCatalog().catalog;
const TODAY = "2026-12-03";
const NOW = `${TODAY}T18:00:00.000Z`;

function planned(slug) {
  const entry = CATALOG.find((item) => item.slug === slug);
  assert.ok(entry, `catalog has ${slug}`);
  return entry;
}

function problem(slug, reviewHistory, overrides = {}) {
  const plan = planned(slug);
  return {
    id: slug,
    title: plan.title,
    titleSlug: slug,
    url: `https://leetcode.com/problems/${slug}/`,
    difficulty: plan.difficulty,
    topic: plan.topic,
    listMemberships: plan.listMemberships,
    stage: 1,
    nextReview: "",
    reviewHistory,
    ...overrides,
  };
}

function grade(date, gradeValue, extra = {}) {
  return {
    id: extra.id || `${date}-${gradeValue}-${Math.random().toString(36).slice(2, 7)}`,
    date,
    occurredAt: `${date}T15:00:00.000Z`,
    grade: gradeValue,
    assistance: gradeValue === "green" ? "none" : "hint",
    solutionQuality: gradeValue === "green" ? "expected" : "suboptimal",
    ...extra,
  };
}

function recommend(problems) {
  return engine.recommendNextRepV4({
    today: TODAY,
    now: NOW,
    state: { version: 5, trainingProfile: { studyListScope: "neetcode250" }, problems },
    catalog: CATALOG,
    studyListScope: "neetcode250",
    v4LaunchDate: "",
  });
}

test("problem kinds cover the NeetCode 250 with the four kinds", () => {
  const kinds = Object.values(ProblemKinds.BY_SLUG);
  for (const plan of CATALOG.filter((item) => !item.extended)) assert.ok(ProblemKinds.BY_SLUG[plan.slug], plan.slug);
  assert.ok(kinds.every((kind) => ProblemKinds.KINDS.includes(kind)));
  assert.equal(ProblemKinds.kindFor("reverse-linked-list"), "drill");
  assert.equal(ProblemKinds.kindFor("not-a-catalog-problem"), "pattern");
});

test("a solved pattern problem is not re-served on a timer", () => {
  const result = recommend([
    problem("group-anagrams", [grade("2026-11-01", "green")], { stage: 2, nextReview: "2026-11-08" }),
  ]);
  assert.equal(result.algorithmVersion, engine.V4_ALGORITHM_VERSION);
  assert.notEqual(result.public.problemId, "group-anagrams");
  assert.equal(result.private.v4Lane, "fresh");
});

test("an overdue topic is served through an unseen problem in that topic", () => {
  const result = recommend([
    problem("group-anagrams", [grade("2026-11-01", "green")], { stage: 2, nextReview: "2026-11-08" }),
  ]);
  assert.equal(result.private.topic.id, "arrays-and-hashing");
  assert.ok(result.private.reasonCodes.includes("topic-due"));
  assert.notEqual(ProblemKinds.kindFor(planned(result.public.problemId.replace(/^planned-/, "")).slug), "basic");
});

test("a drill that has gone wrong before comes back when due", () => {
  const result = recommend([
    problem("reverse-linked-list", [grade("2026-11-17", "red"), grade("2026-11-20", "green")], { stage: 1, nextReview: "2026-11-23" }),
  ]);
  assert.equal(result.public.problemId, "reverse-linked-list");
  assert.equal(result.private.v4Lane, "drill");
});

test("a clean drill solve a week or more after the miss moves it to long check-ins", () => {
  const drill = problem("reverse-linked-list", [grade("2026-09-07", "red"), grade("2026-12-01", "green")], { stage: 1, nextReview: "2026-12-04" });
  const input = { today: TODAY, now: NOW, catalog: CATALOG, studyListScope: "auto", state: { problems: [drill] } };
  const entry = engine.v4DueDates(input)[drill.id];
  assert.equal(entry.lane, "long");
  assert.equal(entry.dueDate, "2027-01-30");
  // A redo inside the week keeps the short drill schedule.
  const early = problem("reverse-linked-list", [grade("2026-11-28", "red"), grade("2026-12-01", "green")], { stage: 1, nextReview: "2026-12-04" });
  const earlyEntry = engine.v4DueDates({ ...input, state: { problems: [early] } })[early.id];
  assert.equal(earlyEntry.lane, "drill");
  assert.equal(earlyEntry.dueDate, "2026-12-04");
});

test("an early drill redo cannot count as the first long check, even after a long break", () => {
  const drill = problem("serialize-and-deserialize-binary-tree", [
    grade("2026-08-19", "red"), grade("2026-08-23", "green"), grade("2026-10-21", "green"),
  ], { nextReview: "2026-10-28" });
  const input = { catalog: CATALOG, studyListScope: "auto", state: { problems: [drill] } };
  const on = (today) => ({ ...input, today, now: today + "T18:00:00Z" });
  const due = (date) => engine.v4DueDates(on(date))[drill.id].dueDate;
  assert.equal(due("2026-12-14"), "2026-12-20");
  assert.notEqual(engine.recommendNextRepV4(on("2026-12-19")).public.problemId, drill.id);
  assert.equal(engine.recommendNextRepV4(on("2026-12-20")).public.problemId, drill.id);
  drill.reviewHistory.push(grade("2026-12-20", "green"));
  assert.equal(due("2026-12-20"), "2027-04-19");
  drill.reviewHistory.push(grade("2027-04-19", "green"));
  assert.equal(due("2027-04-19"), "2027-12-15");
});

test("drill recovery needs a clean solve seven days from the latest red or yellow", () => {
  for (const miss of ["red", "yellow"]) {
    const drill = problem("redundant-connection", [
      grade("2026-10-21", miss), grade("2026-10-22", "green"),
      grade("2026-12-07", miss), grade("2026-12-13", "green"),
    ], { nextReview: "2026-12-17" });
    const entry = () => engine.v4DueDates({
      today: "2026-12-14", now: "2026-12-14T18:00:00Z",
      catalog: CATALOG, studyListScope: "auto", state: { problems: [drill] },
    })[drill.id];
    assert.equal(entry().lane, "stubborn");
    for (const extra of [{ assistance: "hint" }, { solutionQuality: "brute-force" }]) {
      drill.reviewHistory.push(grade("2026-12-14", "green", extra));
      assert.equal(entry().lane, "stubborn");
      drill.reviewHistory.pop();
    }
    drill.reviewHistory.push(grade("2026-12-14", "green"));
    assert.equal(entry().lane, "long");
    assert.equal(entry().dueDate, "2027-02-12");
  }
});

test("a clean drill is not due on its old three-day schedule", () => {
  const result = recommend([
    problem("reverse-linked-list", [grade("2026-11-20", "green")], { stage: 1, nextReview: "2026-11-23" }),
  ]);
  assert.notEqual(result.public.problemId, "reverse-linked-list");
});

test("a missed problem is redone once due", () => {
  const result = recommend([
    problem("group-anagrams", [grade("2026-11-30", "red", { blocker: "implementation" })], { stage: 0, nextReview: "2026-12-01" }),
  ]);
  assert.equal(result.public.problemId, "group-anagrams");
  assert.equal(result.private.v4Lane, "repair");
});

test("after a check, the next rep is a fresh problem", () => {
  const result = recommend([
    problem("group-anagrams", [grade("2026-11-28", "red"), grade("2026-12-02", "yellow")], { stage: 0, nextReview: "2026-12-02" }),
    problem("top-k-frequent-elements", [grade("2026-11-30", "red")], { stage: 0, nextReview: "2026-12-01" }),
  ]);
  assert.equal(result.private.v4Lane, "fresh");
});

test("the most overdue topic wins the fresh pick", () => {
  const result = recommend([
    problem("valid-palindrome", [grade("2026-10-01", "green")], { stage: 2, nextReview: "2026-10-08" }),
    problem("group-anagrams", [grade("2026-12-02", "green")], { stage: 2, nextReview: "2026-12-09" }),
  ]);
  assert.equal(result.private.topic.id, "two-pointers");
});

test("a pattern problem missed twice keeps coming back until a clean solve a week after the last miss", () => {
  const stubborn = recommend([
    problem("group-anagrams", [grade("2026-10-01", "red"), grade("2026-10-10", "yellow"), grade("2026-10-12", "green")], { stage: 1, nextReview: "2026-10-15" }),
    problem("valid-palindrome", [grade(daysBefore(1), "green")]),
  ]);
  assert.equal(stubborn.public.problemId, "group-anagrams");
  assert.equal(stubborn.private.v4Lane, "stubborn");
  assert.doesNotMatch(stubborn.public.publicReason, /key idea/);

  const settled = recommend([
    problem("group-anagrams", [grade("2026-10-01", "red"), grade("2026-10-10", "yellow"), grade("2026-11-20", "green")], { stage: 3, nextReview: "2026-11-30" }),
  ]);
  assert.notEqual(settled.public.problemId, "group-anagrams");
});

test("a missed approach is followed by a sibling problem in the same topic, not a redo", () => {
  const result = recommend([
    problem("group-anagrams", [grade("2026-12-01", "red", { blocker: "wrong-approach" })], { stage: 0, nextReview: "2026-12-02" }),
  ]);
  assert.notEqual(result.public.problemId, "group-anagrams");
  assert.equal(result.private.v4Lane, "fresh");
  assert.equal(result.private.topic.id, "arrays-and-hashing");
  assert.ok(result.private.reasonCodes.includes("sibling-after-miss"));
  assert.equal(result.public.difficulty, "Medium");
});

test("code that would not work is redone on the same problem", () => {
  const result = recommend([
    problem("group-anagrams", [grade("2026-12-02", "red", { blocker: "implementation" })], { stage: 0, nextReview: "2026-12-03" }),
  ]);
  assert.equal(result.public.problemId, "group-anagrams");
  assert.equal(result.private.v4Lane, "repair");
  const yellowTooSoon = recommend([
    problem("group-anagrams", [grade("2026-12-01", "yellow", { blocker: "implementation" })], { stage: 0, nextReview: "2026-12-02" }),
  ]);
  assert.notEqual(yellowTooSoon.public.problemId, "group-anagrams");
});

test("old blocker answers are routed like their new equivalents", () => {
  const strategy = recommend([
    problem("group-anagrams", [grade("2026-12-01", "red", { blocker: "strategy" })], { stage: 0, nextReview: "2026-12-02" }),
  ]);
  assert.notEqual(strategy.public.problemId, "group-anagrams");
  const syntax = recommend([
    problem("group-anagrams", [grade("2026-12-01", "red", { blocker: "syntax-api" })], { stage: 0, nextReview: "2026-12-02" }),
  ]);
  assert.equal(syntax.public.problemId, "group-anagrams");
});

test("a second missed approach makes the problem stubborn, so it comes back", () => {
  const result = recommend([
    problem("group-anagrams", [
      grade("2026-11-01", "red", { blocker: "no-start" }),
      grade("2026-11-20", "red", { blocker: "wrong-approach" }),
    ], { stage: 0, nextReview: "2026-11-21" }),
  ]);
  // The last rep was a check, so a fresh problem comes first; the stubborn problem waits in the review queue.
  assert.equal(result.private.v4Lane, "fresh");
  assert.ok(result.private.rankedCandidates.some((candidate) => candidate.problemId === "group-anagrams" || candidate.id === "group-anagrams"));
});

function isServedOrQueued(history) {
  const schedule = engine.v4ProblemSchedule({ reviewHistory: history }, TODAY, { launchDate: "" });
  return Boolean(schedule && schedule.dueDate <= TODAY);
}

function daysBefore(days) {
  const date = new Date(`${TODAY}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

test("a clean first solve comes back as a check-in after about 2 months", () => {
  assert.equal(isServedOrQueued([grade(daysBefore(59), "green")]), false);
  const due = recommend([problem("group-anagrams", [grade(daysBefore(60), "green")])]);
  assert.equal(due.public.problemId, "group-anagrams");
  assert.equal(due.private.v4Lane, "long");
});

test("check-ins move from 2 months to 4 months to 8 months, then keep doubling", () => {
  const first = daysBefore(60 + 119);
  assert.equal(isServedOrQueued([grade(first, "green"), grade(daysBefore(119), "green")]), false);
  assert.equal(isServedOrQueued([grade(first, "green"), grade(daysBefore(120), "green")]), true);
  const third = [grade(daysBefore(60 + 120 + 240), "green"), grade(daysBefore(120 + 240), "green"), grade(daysBefore(240), "green")];
  assert.equal(isServedOrQueued(third), true);
  const fourth = [grade(daysBefore(60 + 120 + 240 + 479), "green"), grade(daysBefore(120 + 240 + 479), "green"), grade(daysBefore(240 + 479), "green"), grade(daysBefore(479), "green")];
  assert.equal(isServedOrQueued(fourth), false);
  fourth[3] = grade(daysBefore(480), "green");
  assert.equal(isServedOrQueued(fourth), true);
});

test("every non-code miss brings the original back once, about 21 days later", () => {
  for (const blocker of ["no-start", "wrong-approach", "missing-trick", "time", "other"]) {
    assert.equal(isServedOrQueued([grade(daysBefore(20), "red", { blocker })]), false, `${blocker} waits`);
    const due = recommend([problem("group-anagrams", [grade(daysBefore(21), "red", { blocker })])]);
    assert.equal(due.public.problemId, "group-anagrams", `${blocker} returns`);
    assert.equal(due.private.v4Lane, "repair");
  }
});

test("not working out the exact steps repeats the problem soon only if it was never solved without a solution", () => {
  const miss = (days, result, assistance = "none") => grade(daysBefore(days), result, { blocker: "plan-steps", assistance });
  const pick = (history) => recommend([problem("group-anagrams", history)]);
  for (const assistance of ["none", "hint", "ai"]) {
    // Solved: a new problem in the topic first, the original after about 3 weeks.
    assert.ok(pick([miss(2, "yellow", assistance)]).private.reasonCodes.includes("sibling-after-miss"));
    assert.equal(isServedOrQueued([miss(20, "yellow", assistance)]), false);
    assert.equal(pick([miss(21, "yellow", assistance)]).public.problemId, "group-anagrams");
  }
  assert.equal(pick([miss(1, "red")]).public.problemId, "group-anagrams");
  for (const assistance of ["solution", "editorial"]) {
    assert.equal(isServedOrQueued([miss(2, "yellow", assistance)]), false);
    assert.equal(pick([miss(3, "yellow", assistance)]).public.problemId, "group-anagrams");
  }
});

test("a fixed code bug joins the check-ins after one clean redo", () => {
  const schedule = engine.v4ProblemSchedule({ reviewHistory: [grade(daysBefore(16), "red", { blocker: "implementation" }), grade(daysBefore(14), "green")] }, TODAY, { launchDate: "" });
  assert.equal(schedule.lane, "long");
  assert.equal(schedule.dueDate, daysBefore(14 - 60));
});

test("missing a 4-month check drops the next check-in back to 2 months", () => {
  const history = [
    grade(daysBefore(60 + 120 + 21 + 60), "green"),
    grade(daysBefore(120 + 21 + 60), "green"),
    grade(daysBefore(21 + 60), "red", { blocker: "wrong-approach" }),
    grade(daysBefore(60), "green"),
  ];
  const schedule = engine.v4ProblemSchedule({ reviewHistory: history }, TODAY, { launchDate: "" });
  assert.equal(schedule.lane, "long");
  assert.equal(schedule.dueDate, TODAY);
});

test("misses go ahead of check-ins unless a check-in is 2+ months later", () => {
  const missFirst = recommend([
    problem("group-anagrams", [grade(daysBefore(78), "green")]),
    problem("top-k-frequent-elements", [grade(daysBefore(21), "red", { blocker: "wrong-approach" })]),
  ]);
  assert.equal(missFirst.public.problemId, "top-k-frequent-elements");
  const veryLateCheckIn = recommend([
    problem("group-anagrams", [grade(daysBefore(122), "green")]),
    problem("top-k-frequent-elements", [grade(daysBefore(21), "red", { blocker: "wrong-approach" })]),
  ]);
  assert.equal(veryLateCheckIn.public.problemId, "group-anagrams");
});

test("the Ready card gives no hints for drills or stubborn problems", () => {
  const result = recommend([
    problem("binary-search", [grade("2026-11-20", "red", { blocker: "implementation" })], { stage: 0, nextReview: "2026-11-21" }),
  ]);
  assert.equal(result.public.problemId, "binary-search");
  assert.doesNotMatch(result.public.publicReason, /key idea|boundary|from memory/);
});

test("a topic with no new problems left brings back its longest-untouched solved problem", () => {
  // Without the full LeetCode catalog (no overflow problems), as before December 2026.
  const listOnly = CATALOG.filter((item) => !item.extended);
  const recommend = (problems) => engine.recommendNextRepV4({
    today: TODAY, now: NOW, catalog: listOnly, studyListScope: "neetcode250", v4LaunchDate: "",
    state: { version: 5, trainingProfile: { studyListScope: "neetcode250" }, problems },
  });
  const slugs = ["implement-trie-prefix-tree", "design-add-and-search-words-data-structure", "word-search-ii", "extra-characters-in-a-string"];
  const problems = slugs.map((slug, index) => problem(slug, [grade(daysBefore(40 - index), "green")]));
  // With room to open topics, a new topic comes before going back over a finished one.
  const breadthFirst = recommend(problems);
  assert.ok(breadthFirst.private.reasonCodes.includes("open-new-topic"));
  // Three shaky topics in progress: no new topic opens, so the finished topic recycles.
  const shaky = ["valid-palindrome", "best-time-to-buy-and-sell-stock", "search-a-2d-matrix"]
    .map((slug) => problem(slug, [grade(daysBefore(1), "yellow", { blocker: "implementation" })]));
  const result = recommend([...problems, ...shaky]);
  assert.equal(result.public.problemId, "implement-trie-prefix-tree");
  assert.ok(result.private.reasonCodes.includes("topic-due"));
});

test("a drill solved cleanly gets the same check-ins, and a clean Easy is retired", () => {
  const notYet = recommend([problem("reorder-list", [grade(daysBefore(59), "green")])]);
  assert.notEqual(notYet.public.problemId, "reorder-list");
  const due = recommend([problem("reorder-list", [grade(daysBefore(60), "green")])]);
  assert.equal(due.public.problemId, "reorder-list");
  const easy = recommend([problem("valid-palindrome", [grade(daysBefore(90), "green")])]);
  assert.notEqual(easy.public.problemId, "valid-palindrome");
  // Easy drills keep their check-ins.
  const easyDrill = recommend([problem("binary-search", [grade(daysBefore(60), "green")])]);
  assert.equal(easyDrill.public.problemId, "binary-search");
  assert.equal(due.private.v4Lane, "long");
});

test("old or missing miss reasons go to a similar problem first, then the deep redo", () => {
  for (const blocker of [undefined, "recognition", "explanation", "none"]) {
    const schedule = engine.v4ProblemSchedule({ reviewHistory: [grade(daysBefore(5), "red", { blocker })] }, TODAY);
    assert.equal(schedule.dueDate, daysBefore(5 - 21), String(blocker));
  }
});

test("a code-bug miss is not redone within 24 hours", () => {
  const result = engine.recommendNextRepV4({
    today: TODAY,
    now: `${TODAY}T07:00:00.000Z`,
    state: { version: 5, trainingProfile: { studyListScope: "neetcode250" }, problems: [
      problem("group-anagrams", [{ ...grade("2026-12-02", "red", { blocker: "implementation" }), occurredAt: "2026-12-02T23:00:00.000Z" }]),
    ] },
    catalog: CATALOG,
    studyListScope: "neetcode250",
  });
  assert.notEqual(result.public.problemId, "group-anagrams");
});

test("a solve with help is scheduled like a miss, not left due every day", () => {
  const schedule = engine.v4ProblemSchedule({ reviewHistory: [
    grade(daysBefore(10), "red", { blocker: "implementation" }),
    grade(daysBefore(9), "green", { assistance: "hint" }),
  ] }, TODAY);
  assert.ok(schedule.dueDate > TODAY);
  const helpOnly = engine.v4ProblemSchedule({ reviewHistory: [grade(daysBefore(30), "green", { assistance: "hint" })] }, TODAY);
  assert.ok(helpOnly && helpOnly.lane === "repair");
});

test("long checks already overdue at launch are spread over the next 8 weeks", () => {
  const offsets = new Set();
  for (const plan of CATALOG.slice(0, 60)) {
    const schedule = engine.v4ProblemSchedule({ titleSlug: plan.slug, reviewHistory: [grade("2026-01-05", "green")] }, "2026-12-20", { launchDate: "2026-12-11" });
    assert.ok(schedule.dueDate >= "2026-12-11" && schedule.dueDate < "2027-02-05", schedule.dueDate);
    offsets.add(schedule.dueDate);
  }
  assert.ok(offsets.size > 30);
  const recentMiss = engine.v4ProblemSchedule({ titleSlug: "x", reviewHistory: [grade("2026-11-01", "red", { blocker: "wrong-approach" })] }, "2026-12-20", { launchDate: "2026-12-11" });
  assert.equal(recentMiss.dueDate, "2026-11-22");
});

test("a brute-force solve counts as too slow: similar problem soon, original about 3 weeks later", () => {
  const history = [grade(daysBefore(2), "green", { solutionQuality: "brute-force" })];
  const schedule = engine.v4ProblemSchedule({ reviewHistory: history }, TODAY, { launchDate: "" });
  assert.equal(schedule.lane, "repair");
  assert.equal(schedule.dueDate, daysBefore(2 - 21));
  const result = recommend([problem("group-anagrams", history)]);
  assert.notEqual(result.public.problemId, "group-anagrams");
  assert.equal(result.private.topic.id, "arrays-and-hashing");
  assert.ok(result.private.reasonCodes.includes("sibling-after-miss"));
});

test("Too easy on Choose another leans the next new problem in that topic harder", () => {
  const plain = recommend([]);
  assert.equal(plain.public.difficulty, "Easy");
  const harder = engine.recommendNextRepV4({
    today: TODAY, now: NOW,
    state: { version: 5, trainingProfile: { studyListScope: "neetcode250" }, problems: [] },
    catalog: CATALOG, studyListScope: "neetcode250", v4LaunchDate: "",
    skippedProblemIds: [plain.public.problemId], tooEasyProblemId: plain.public.problemId,
  });
  assert.equal(harder.private.topic.id, plain.private.topic.id);
  assert.equal(harder.public.difficulty, "Medium");
});

test("a 1-day code redo is served ahead of a long check that is more days late but on a longer gap", () => {
  const result = recommend([
    problem("valid-palindrome", [grade(daysBefore(1), "green")]),
    problem("group-anagrams", [grade(daysBefore(62), "green")]),
    problem("top-k-frequent-elements", [grade(daysBefore(3), "red", { blocker: "implementation" })]),
  ]);
  assert.equal(result.public.problemId, "top-k-frequent-elements");
});

test("solving the missed problem itself cleanly clears the pending similar-problem follow-up", () => {
  const result = recommend([
    problem("valid-palindrome", [grade(daysBefore(1), "green")]),
    problem("group-anagrams", [grade(daysBefore(30), "red", { blocker: "wrong-approach" }), grade(daysBefore(8), "green")]),
  ]);
  assert.ok(!result.private.reasonCodes.includes("sibling-after-miss"));
});

test("a hint-assisted green twice in a row moves on to long checks instead of looping", () => {
  const schedule = engine.v4ProblemSchedule({ reviewHistory: [
    grade(daysBefore(60), "green", { assistance: "hint" }),
    grade(daysBefore(30), "green", { assistance: "hint" }),
  ] }, TODAY, { launchDate: "" });
  assert.equal(schedule.lane, "long");
});

test("a shaky topic stops holding back new topics after four new problems", () => {
  const arrays = [
    problem("contains-duplicate", [grade(daysBefore(30), "yellow", { blocker: "implementation" }), grade(daysBefore(27), "green"), grade(daysBefore(2), "green")]),
    problem("valid-anagram", [grade(daysBefore(29), "green")]),
    problem("two-sum", [grade(daysBefore(28), "yellow", { blocker: "implementation" }), grade(daysBefore(25), "green"), grade(daysBefore(3), "green")]),
    problem("group-anagrams", [grade(daysBefore(27), "green")]),
  ];
  const others = ["valid-palindrome", "best-time-to-buy-and-sell-stock"]
    .map((slug) => problem(slug, [grade(daysBefore(1), "yellow", { blocker: "implementation" })]));
  const result = recommend([...arrays, ...others]);
  assert.ok(result.private.reasonCodes.includes("open-new-topic"), result.private.reasonCodes.join(","));
});

test("long checks overdue at launch spread wider when there are many of them", () => {
  const slugs = CATALOG.filter((item) => ProblemKinds.kindFor(item.slug) === "pattern").slice(0, 120).map((item) => item.slug);
  const problems = slugs.map((slug) => problem(slug, [grade("2026-01-05", "green")]));
  const result = engine.recommendNextRepV4({
    today: "2026-12-11", now: "2026-12-11T18:00:00.000Z",
    state: { version: 5, trainingProfile: { studyListScope: "neetcode250" }, problems },
    catalog: CATALOG, studyListScope: "neetcode250", v4LaunchDate: "2026-12-11",
  });
  assert.ok(result.public.problemId);
  const offsets = slugs.map((slug) => engine.v4ProblemSchedule({ titleSlug: slug, reviewHistory: [grade("2026-01-05", "green")] }, "2026-12-11", { launchDate: "2026-12-11", spreadDays: 80 }).dueDate);
  assert.ok(offsets.some((date) => date > "2027-02-05"), "some checks land past 8 weeks");
});

test("the plan summary compares the old and new queues and projects the pile", () => {
  const history = [
    problem("top-k-frequent-elements", [grade(daysBefore(90), "green")], { nextReview: daysBefore(60) }),
    problem("group-anagrams", [grade(daysBefore(5), "red", { blocker: "implementation" })], { nextReview: daysBefore(4) }),
    problem("valid-palindrome", [grade(daysBefore(2), "green")], { nextReview: "2026-12-20" }),
  ];
  const plan = engine.v4PlanSummary({
    today: TODAY, now: NOW, catalog: CATALOG, studyListScope: "neetcode250", v4LaunchDate: "", minProblems: 0,
    state: { version: 5, trainingProfile: { studyListScope: "neetcode250" }, problems: history },
  });
  assert.equal(plan.oldDue, 2);
  assert.equal(plan.byLane.repair, 1);
  assert.equal(plan.byLane.long, 1);
  assert.equal(plan.projections[0].weekly[0].waiting, plan.dueToday);
  assert.equal(plan.projections[0].oldWeekly[0].waiting, plan.oldDue);
  assert.equal(engine.v4PlanSummary({ today: TODAY, catalog: CATALOG, state: { version: 5, problems: [] } }), null);
  // A short history (under 15 problems) falls back to the general example.
  assert.equal(engine.v4PlanSummary({ today: TODAY, now: NOW, catalog: CATALOG, studyListScope: "neetcode250",
    state: { version: 5, trainingProfile: { studyListScope: "neetcode250" }, problems: history } }), null);
});

test("a pile of check-ins alone never makes two reviews in a row", () => {
  const slugs = CATALOG.filter((item) => ProblemKinds.kindFor(item.slug) === "pattern" && item.difficulty === "Medium").slice(0, 12).map((item) => item.slug);
  const checks = slugs.map((slug) => problem(slug, [grade(daysBefore(70), "green")]));
  const lastWasReview = problem(slugs[0], [grade(daysBefore(70), "green"), grade(daysBefore(1), "green")]);
  const result = recommend([lastWasReview, ...checks.slice(1)]);
  assert.equal(result.private.v4Lane, "fresh");
});

test("stubborn drills count as misses for two reviews in a row", () => {
  const drills = CATALOG.filter((item) => ProblemKinds.kindFor(item.slug) === "drill").slice(0, 12).map((item) => item.slug);
  const stuck = drills.map((slug) => problem(slug, [grade(daysBefore(20), "red"), grade(daysBefore(15), "red"), grade(daysBefore(10), "green")], { stage: 0, nextReview: daysBefore(5) }));
  stuck[0] = problem(drills[0], [grade(daysBefore(20), "red"), grade(daysBefore(15), "red"), grade(daysBefore(1), "green")], { stage: 0, nextReview: daysBefore(0) });
  // Last reps: a new problem two days ago, then one review yesterday.
  const result = recommend([...stuck, problem("two-sum", [grade(daysBefore(2), "green")])]);
  assert.notEqual(result.private.v4Lane, "fresh");
});

test("ten check-ins two weeks late allow two reviews in a row", () => {
  const slugs = CATALOG.filter((item) => ProblemKinds.kindFor(item.slug) === "pattern" && item.difficulty === "Medium").slice(0, 12).map((item) => item.slug);
  const checks = slugs.map((slug) => problem(slug, [grade(daysBefore(80), "green")]));
  checks[0] = problem(slugs[0], [grade(daysBefore(80), "green"), grade(daysBefore(1), "green")]);
  const result = recommend(checks);
  assert.equal(result.private.v4Lane, "long");
});

test("v4DueDates gives each started problem the date Auto uses", () => {
  const dates = engine.v4DueDates({
    today: TODAY,
    now: NOW,
    state: { version: 5, trainingProfile: { studyListScope: "neetcode250" }, problems: [
      problem("reorder-list", [grade(daysBefore(60), "green")]),
      problem("valid-palindrome", [grade(daysBefore(90), "green")]),
      problem("two-sum", []),
    ] },
    catalog: CATALOG,
    studyListScope: "neetcode250",
    v4LaunchDate: "",
  });
  assert.equal(dates["reorder-list"].dueDate, TODAY);
  assert.equal(dates["reorder-list"].lane, "long");
  assert.equal(dates["valid-palindrome"].retired, true);
  assert.equal(dates["two-sum"], undefined);
});

test("requesting a new topic with one available topic falls back, and two repair skips escape to fresh practice", () => {
  const input = {
    catalog: CATALOG.filter((plan) => ["two-sum", "group-anagrams"].includes(plan.slug)),
    today: TODAY, now: NOW, studyListScope: "auto", state: { problems: [] },
    skippedProblemIds: ["planned-two-sum"], rotateAwayFromProblemId: "planned-two-sum",
  };
  const fallback = engine.recommendNextRepV4(input);
  assert.equal(fallback.public.problemId, "planned-group-anagrams");
  assert.ok(fallback.private.reasonCodes.includes("only-topic-available"));
  const missed = problem("group-anagrams", [grade(daysBefore(3), "red", { blocker: "implementation" })]);
  const rotation = { ...input, catalog: CATALOG, state: { problems: [missed] }, rotateAwayFromProblemId: "" };
  assert.equal(engine.recommendNextRepV4(rotation).private.v4Lane, "repair");
  assert.equal(engine.recommendNextRepV4({ ...rotation, afterConsecutiveRepairSkips: true }).private.v4Lane, "fresh");
});

test("v4 excludes an active familiar deferral from due dates and workload, and revocation restores both", () => {
  const deferred = { kind: "familiarity", date: daysBefore(1), eligibleAgainAt: "2026-12-09" };
  const missed = problem("group-anagrams", [grade(daysBefore(5), "red", { blocker: "implementation" }), deferred]);
  const input = { today: TODAY, now: NOW, catalog: CATALOG, studyListScope: "auto", minProblems: 0, state: { problems: [missed] } };
  assert.equal(engine.v4DueDates(input)[missed.id].dueDate, "2026-12-09");
  assert.equal(engine.v4PlanSummary(input).dueToday, 0);
  assert.notEqual(engine.recommendNextRepV4(input).public.problemId, missed.id);
  deferred.revokedAt = NOW;
  assert.equal(engine.v4DueDates(input)[missed.id].dueDate, daysBefore(4));
  assert.equal(engine.v4PlanSummary(input).dueToday, 1);
  assert.equal(engine.recommendNextRepV4(input).public.problemId, missed.id);
});

test("a drill with a missing baseline date uses the same fallback in Library and Auto", () => {
  const drill = problem("reverse-linked-list", [grade(daysBefore(5), "red")]);
  const input = { today: TODAY, now: NOW, catalog: CATALOG, studyListScope: "auto", state: { problems: [drill] } };
  assert.equal(engine.v4DueDates(input)[drill.id].dueDate, daysBefore(5));
  assert.equal(engine.recommendNextRepV4(input).public.problemId, drill.id);
  drill.reviewHistory[0].nextReview = "2026-12-09";
  assert.equal(engine.v4DueDates(input)[drill.id].dueDate, "2026-12-09");
  assert.notEqual(engine.recommendNextRepV4(input).public.problemId, drill.id);
});

test("saved approach goal appears on the due date even for an otherwise retired Easy", () => {
  const solved = problem("two-sum", [grade(daysBefore(8), "green")]);
  const goal = { id: "goal", problemId: solved.id, status: "active", goalType: "optimize", dueDate: TODAY };
  const input = { today: TODAY, now: NOW, catalog: CATALOG, studyListScope: "auto", state: { problems: [solved], practiceGoals: [goal] } };
  assert.equal(engine.v4DueDates(input)[solved.id].lane, "goal");
  assert.equal(engine.recommendNextRepV4(input).public.goalTarget.id, goal.id);
});

test("v4 favors matching techniques and never exposes them on Ready", () => {
  for (const [slug, pattern] of [["accounts-merge", "union-find"], ["jump-game", "reachability"], ["search-in-rotated-sorted-array-ii", "rotated-search"]]) {
    const result = recommend([problem(slug, [grade(daysBefore(2), "red", { blocker: "wrong-approach" })])]);
    assert.equal(result.private.transferPattern.id, pattern);
    assert.ok(result.private.reasonCodes.includes("matched-technique"));
    assert.equal(result.public.transferPattern, undefined);
    assert.notEqual(result.public.problemId, slug);
  }
});

test("an outside Hard stays out even after matching Mediums", () => {
  const plans = ["accounts-merge", "redundant-connection", "making-a-large-island"].map(planned);
  assert.equal(plans[2].extended, true);
  const result = engine.recommendNextRepV4({
    today: TODAY, now: NOW, catalog: plans, studyListScope: "auto",
    state: { problems: [
      problem("accounts-merge", [grade(daysBefore(5), "green"), grade(daysBefore(4), "green")]),
      problem("redundant-connection", [grade(daysBefore(3), "green")]),
    ] },
  });
  assert.notEqual(result.public?.problemId, "planned-making-a-large-island");
});

const RANK = { Easy: 0, Medium: 1, Hard: 2 };
const SCOPE = "neetcode250";

function next(problems, extra = {}) {
  const { practiceTelemetry = [], today = TODAY, ...input } = extra;
  return engine.recommendNextRepV4({
    today, now: `${today}T18:00:00.000Z`,
    state: { version: 5, trainingProfile: { studyListScope: SCOPE }, problems, practiceTelemetry },
    catalog: CATALOG, studyListScope: SCOPE, v4LaunchDate: "", ...input,
  });
}

function skip(problemId, skipReasons, extra = {}) {
  return { id: `skip-${problemId}`, kind: "choose-another", date: TODAY, occurredAt: `${TODAY}T17:00:00.000Z`, problemId, skipReasons, restoredAt: "", ...extra };
}

// One clean solve makes the topic due with Mediums first.
const STARTED = () => [problem("contains-duplicate", [grade("2026-11-01", "green")])];
// Only one topic, so a steady one isn't put off to open another.
const ARRAYS = { catalog: CATALOG.filter((item) => item.topic === "Arrays and Hashing") };
const slugOf = (result) => result.public.problemId.replace(/^planned-/, "");

test("Too hard on Choose another gives an easier problem in the same topic", () => {
  const plain = next(STARTED());
  assert.equal(plain.public.difficulty, "Medium");
  const id = plain.public.problemId;
  const easier = next(STARTED(), { skippedProblemIds: [id], tooHardProblemId: id });
  assert.equal(easier.public.difficulty, "Easy");
  assert.equal(easier.private.topic.id, plain.private.topic.id);
  assert.ok(easier.private.reasonCodes.includes("easier-after-too-hard"));
  // Without the reason, the skip still moves on at the same level.
  assert.equal(next(STARTED(), { skippedProblemIds: [id] }).public.difficulty, "Medium");
});

test("Too hard leaves the topic when it has nothing easier, and never goes harder", () => {
  const tries = CATALOG.filter((item) => item.topic === "Tries" && !item.extended && item.difficulty === "Medium");
  const id = `planned-${tries[0].slug}`;
  const other = next(STARTED(), { skippedProblemIds: [id], tooHardProblemId: id });
  assert.equal(other.public.difficulty, "Easy");
  const easy = next([]);
  const after = next([], { skippedProblemIds: [easy.public.problemId], tooHardProblemId: easy.public.problemId });
  assert.equal(after.public.difficulty, "Easy");
  assert.notEqual(after.public.problemId, easy.public.problemId);
  assert.equal(after.private.topic.id, easy.private.topic.id);
  assert.ok(after.private.reasonCodes.includes("no-easier-available"));
});

test("Too hard on a Hard looks for an Easy in the topic before a Medium", () => {
  const id = "planned-trapping-rain-water";
  const result = next([problem("valid-palindrome", [grade("2026-11-01", "green")])], { skippedProblemIds: [id], tooHardProblemId: id });
  assert.equal(result.private.topic.id, "two-pointers");
  assert.equal(result.public.difficulty, "Easy");
});

test("Too hard with a different topic wanted changes both", () => {
  const plain = next(STARTED());
  const id = plain.public.problemId;
  const result = next(STARTED(), { skippedProblemIds: [id], tooHardProblemId: id, rotateAwayFromProblemId: id });
  assert.equal(result.public.difficulty, "Easy");
  assert.notEqual(result.private.topic.id, plain.private.topic.id);
});

test("Too hard on a redo doesn't bring another redo that is just as hard", () => {
  const missed = (slug, days) => problem(slug, [grade(daysBefore(days), "red", { blocker: "wrong-approach" })]);
  const problems = [missed("group-anagrams", 40), missed("3sum", 35), missed("valid-palindrome", 30)];
  const plain = next(problems);
  assert.equal(plain.private.v4Lane, "repair");
  assert.equal(plain.public.difficulty, "Medium");
  const id = plain.public.problemId;
  assert.equal(next(problems, { skippedProblemIds: [id] }).public.difficulty, "Medium");
  assert.equal(next(problems, { skippedProblemIds: [id], tooHardProblemId: id }).public.difficulty, "Easy");
});

test("Too time-consuming gives a smaller time box: an easier problem or a review", () => {
  const plain = next(STARTED());
  const id = plain.public.problemId;
  const shorter = next(STARTED(), { skippedProblemIds: [id], tooLongProblemId: id });
  assert.equal(shorter.public.difficulty, "Easy");
  assert.ok(shorter.private.reasonCodes.includes("shorter-after-too-long"));
  // A Medium review is shorter than a new Medium, so a waiting one can be offered.
  const waiting = [
    problem("group-anagrams", [grade(daysBefore(30), "red", { blocker: "wrong-approach" })]),
    problem("valid-palindrome", [grade(daysBefore(1), "green")]),
  ];
  const skippedNew = "planned-3sum";
  const review = next(waiting, { skippedProblemIds: [skippedNew], tooLongProblemId: skippedNew });
  assert.equal(slugOf(review), "group-anagrams");
  // A review skipped for time isn't followed by a longer new problem while a shorter review waits.
  const reviews = [...waiting, problem("two-sum", [grade(daysBefore(30), "red", { blocker: "wrong-approach" })])];
  assert.equal(slugOf(next(reviews, { skippedProblemIds: ["group-anagrams"], tooLongProblemId: "group-anagrams" })), "two-sum");
});

test("a new problem skipped as too hard rests for 24 hours, unless it was restored", () => {
  const id = next(STARTED()).public.problemId;
  const on = (days, event) => next(STARTED(), { today: daysBefore(-days), practiceTelemetry: [event] });
  const late = { occurredAt: `${TODAY}T19:00:00.000Z` };
  assert.notEqual(on(0, skip(id, ["too-hard"])).public.problemId, id);
  assert.notEqual(on(1, skip(id, ["too-hard"], late)).public.problemId, id, "23 hours later");
  assert.equal(on(1, skip(id, ["too-hard"])).public.problemId, id, "25 hours later");
  assert.equal(on(0, skip(id, ["too-hard"], { restoredAt: NOW })).public.problemId, id);
  assert.equal(on(1, skip(id, ["too-time-consuming"])).public.problemId, id);
  assert.equal(on(1, skip(id, ["too-hard", "too-easy"])).public.problemId, id);
  // Restoring or resuming the pick itself is never blocked by the rest.
  assert.equal(next(STARTED(), { practiceTelemetry: [skip(id, ["too-hard"])], pinnedProblemId: id }).public.problemId, id);
});

test("a review skipped as too hard also rests for 24 hours, and its due date stays", () => {
  const problems = [problem("group-anagrams", [grade(daysBefore(40), "red", { blocker: "wrong-approach" })])];
  const event = skip("group-anagrams", ["too-hard"], { occurredAt: `${TODAY}T19:00:00.000Z` });
  const on = (days) => next(problems, { today: daysBefore(-days), practiceTelemetry: [event] }).public.problemId;
  assert.equal(next(problems).public.problemId, "group-anagrams");
  assert.notEqual(on(1), "group-anagrams", "23 hours later");
  assert.equal(on(2), "group-anagrams", "47 hours later");
});

test("a too-hard skip keeps the topic easier for 24 hours or until a new problem there is logged", () => {
  const id = next(STARTED()).public.problemId;
  const events = [skip(id, ["too-hard"], { occurredAt: `${TODAY}T19:00:00.000Z` })];
  const tomorrow = { today: daysBefore(-1), practiceTelemetry: events };
  const eased = next(STARTED(), tomorrow);
  assert.equal(eased.public.difficulty, "Easy");
  assert.ok(eased.private.reasonCodes.includes("topic-eased"));
  assert.equal(next(STARTED(), { ...tomorrow, today: daysBefore(-2) }).public.difficulty, "Medium");
  const done = [...STARTED(), problem(slugOf(eased), [grade(TODAY, "green", { occurredAt: `${TODAY}T20:00:00.000Z` })])];
  const after = next(done, { ...ARRAYS, ...tomorrow });
  assert.equal(after.public.difficulty, "Medium");
});

test("rating a saved rep too hard or too time-consuming makes the topic's next new problem easier once", () => {
  const rated = (reasons, rating = "bad") => [
    problem("contains-duplicate", [grade("2026-10-20", "green")]),
    problem("group-anagrams", [grade("2026-11-01", "green", { pickFeedback: { rating, reasons } })]),
  ];
  assert.equal(next(rated([]), ARRAYS).public.difficulty, "Medium");
  for (const reason of ["too-hard", "too-time-consuming"]) {
    const result = next(rated([reason]), ARRAYS);
    assert.equal(result.public.difficulty, "Easy", reason);
    const later = [...rated([reason]), problem(slugOf(result), [grade("2026-11-10", "green")])];
    assert.equal(next(later, ARRAYS).public.difficulty, "Medium", `${reason} applies once`);
  }
  assert.equal(next(rated(["too-hard", "too-easy"]), ARRAYS).public.difficulty, "Medium");
});

test("a too-hard rating also makes the follow-up after a miss easier", () => {
  const missed = (extra) => [problem("group-anagrams", [grade(daysBefore(3), "red", { blocker: "wrong-approach", ...extra })])];
  assert.equal(next(missed({})).public.difficulty, "Medium");
  const eased = next(missed({ pickFeedback: { rating: "bad", reasons: ["too-hard"] } }));
  assert.equal(eased.public.difficulty, "Easy");
  assert.ok(eased.private.reasonCodes.includes("sibling-after-miss"));
});

test("feedback never offers a harder problem than the one skipped, for any new problem in the lists", () => {
  for (const plan of CATALOG.filter((item) => !item.extended && !item.premium)) {
    const id = `planned-${plan.slug}`;
    for (const input of [{ tooHardProblemId: id }, { tooLongProblemId: id }]) {
      const result = next(STARTED(), { skippedProblemIds: [id], ...input });
      assert.ok(RANK[result.public.difficulty] <= RANK[plan.difficulty], `${plan.slug} -> ${result.public.title}`);
    }
  }
});

const slow = (date, extra) => grade(date, "yellow", { assistance: "none", gradingVersion: 2, elapsedMinutes: 45, blocker: "time", ...extra });
const schedule = (slug, history, today = TODAY) => engine.v4ProblemSchedule(problem(slug, history), today, { launchDate: "" });

test("solved alone but slowly: the same review gap again, never longer or shorter", () => {
  const due = (...history) => schedule("group-anagrams", history, "2027-06-01").dueDate;
  assert.equal(due(slow("2026-01-01")), "2026-03-02", "first solve: 2 months");
  const clean = [grade("2026-01-01", "green"), grade("2026-03-02", "green")];
  assert.equal(due(...clean), "2026-06-30", "the second clean solve moves to 4 months");
  assert.equal(due(clean[0], slow("2026-03-02")), "2026-05-01", "a slow one stays at 2 months");
  assert.equal(due(...clean, slow("2026-06-30")), "2026-10-28", "and at 4 months");
  assert.equal(due(...clean, grade("2026-06-30", "green")), "2027-02-25");
});

test("a slow solve keeps solo credit; help and older yellows don't change", () => {
  const history = (entry) => ({ today: TODAY, now: NOW, catalog: CATALOG, entry });
  const independent = (entry) => engine.summarizeStudyListEvidence({ ...history(), problems: [problem("group-anagrams", [entry])] }).independent;
  assert.equal(independent(slow("2026-12-01")), 1);
  assert.equal(independent(slow("2026-12-01", { assistance: "hint" })), 0);
  assert.equal(independent(slow("2026-12-01", { gradingVersion: undefined })), 0);
  assert.equal(schedule("group-anagrams", [slow("2026-12-01", { gradingVersion: undefined })]).dueDate, "2026-12-22");
  assert.equal(schedule("group-anagrams", [slow("2026-12-01", { assistance: "hint" })]).dueDate, "2026-12-22");
});

test("a slow Easy stays in review, and a slow solve with brute force is still a miss", () => {
  assert.equal(schedule("valid-anagram", [grade("2026-12-01", "green")]).retired, true);
  assert.equal(schedule("valid-anagram", [slow("2026-12-01")]).dueDate, "2027-01-30");
  assert.equal(schedule("group-anagrams", [slow("2026-12-01", { solutionQuality: "brute-force" })]).dueDate, "2026-12-22");
});

test("a slow solve or a repeated hard part brings a similar new problem; a small slip doesn't", () => {
  const next = (entry, earlier = []) => recommend([...earlier, problem("group-anagrams", [entry])]).private;
  const followsUp = (...args) => next(...args).reasonCodes.includes("sibling-after-miss");
  const before = [problem("valid-anagram", [grade("2026-11-20", "green", { friction: "hard-steps" })])];
  assert.equal(followsUp(slow("2026-12-01")), true);
  assert.equal(next(slow("2026-12-01")).topic.id, "arrays-and-hashing");
  for (const friction of ["hard-approach", "hard-steps", "hard-code"]) {
    const hard = grade("2026-12-01", "green", { friction });
    assert.equal(followsUp(hard), false, `${friction} once`);
    assert.equal(followsUp(hard, before), true, `${friction} again`);
  }
  for (const friction of ["none", "implementation", "syntax-api"]) {
    assert.equal(followsUp(grade("2026-12-01", "green", { friction }), before), false, friction);
  }
  assert.equal(schedule("group-anagrams", [grade("2026-12-01", "green", { friction: "hard-steps" })]).dueDate, "2027-01-30", "the review date is a clean solve's");
});

test("the new-Medium score leaves out anything seen before", () => {
  const slugs = ["group-anagrams", "top-k-frequent-elements", "3sum", "product-of-array-except-self", "longest-consecutive-sequence", "number-of-islands"];
  const entry = (extra) => grade("2026-12-01", "green", { elapsedMinutes: 20, startedAt: "2026-12-01T14:30:00.000Z", ...extra });
  const problems = [
    problem(slugs[0], [entry()]),
    problem(slugs[1], [{ grade: "imported", date: "2026-11-01" }, entry()]),
    problem(slugs[2], [entry()]),
    problem(slugs[3], [{ kind: "familiarity", date: "2026-11-20" }, entry()]),
    problem(slugs[4], [slow("2026-12-01", { elapsedMinutes: undefined })]),
    problem(slugs[5], [grade("2026-12-01", "red", { assistance: "solution" })]),
  ];
  const importHistory = [
    // Its own accepted submission doesn't count as an earlier one; a failed one from before does.
    { slug: slugs[0], lastSubmitted: "2026-12-01", submissions: [{ date: "2026-12-01", at: "2026-12-01T14:55:00.000Z", accepted: true }] },
    { slug: slugs[2], lastSubmitted: "2026-12-01", submissions: [{ date: "2026-10-01", at: "2026-10-01T10:00:00.000Z", accepted: false }] },
  ];
  assert.deepEqual(engine.unfamiliarMediums({ problems, importHistory, today: TODAY, now: NOW }), { tries: 3, alone: 2, timed: 1, within: 1, noHelpAnswer: 0, unclear: 0, unchecked: 3 });
});

test("the new-Medium score says what it couldn't count or check", () => {
  const entry = (date, extra) => grade(date, "green", { elapsedMinutes: 20, startedAt: `${date}T14:30:00.000Z`, ...extra });
  const problems = [
    problem("group-anagrams", [entry("2026-11-01")]),
    problem("3sum", [entry("2026-12-01")]),
    problem("top-k-frequent-elements", [entry("2026-12-01", { assistance: "unknown" })]),
    problem("number-of-islands", [entry("2026-11-01")]),
  ];
  const importHistory = [
    // A later scan that didn't reach 3Sum says nothing about it.
    { slug: "two-sum", capturedAt: "2026-12-04T12:00:00.000Z", coverage: "complete", lastSubmitted: "2026-10-01" },
    { slug: "group-anagrams", capturedAt: "2026-11-15T12:00:00.000Z", coverage: "complete", lastSubmitted: "2026-11-01", submissions: [{ date: "2026-11-01", at: "2026-11-01T14:50:00.000Z", accepted: true }] },
    // LeetCode reported more submissions than it listed, so an earlier try can't be ruled out.
    { slug: "number-of-islands", capturedAt: "2026-11-15T12:00:00.000Z", coverage: "partial", reportedSubmissions: 4, lastSubmitted: "2026-11-01", submissions: [] },
  ];
  assert.deepEqual(engine.unfamiliarMediums({ problems, importHistory, today: TODAY, now: NOW }),
    { tries: 2, alone: 2, timed: 2, within: 2, noHelpAnswer: 1, unclear: 1, unchecked: 1 });
});

test("a first try that ran past midnight still counts, and a day without a time stays unclear", () => {
  const tried = problem("group-anagrams", [grade("2026-12-02", "green", { elapsedMinutes: 25, startedAt: "2026-12-01T23:35:00.000Z" })]);
  const record = (submissions) => [{ slug: "group-anagrams", capturedAt: "2026-12-03T12:00:00.000Z", coverage: "complete", lastSubmitted: "2026-12-01", submissions }];
  const score = (submissions) => {
    const { tries, unclear, unchecked } = engine.unfamiliarMediums({ problems: [tried], importHistory: record(submissions), today: TODAY, now: NOW });
    return [tries, unclear, unchecked];
  };
  assert.deepEqual(score([{ date: "2026-12-01", at: "2026-12-01T23:58:00.000Z", accepted: true }]), [1, 0, 0]);
  assert.deepEqual(score([{ date: "2026-12-01", accepted: true }]), [0, 1, 0]);
  assert.deepEqual(score([{ date: "2026-11-20", accepted: true }]), [0, 0, 0]);
});

function recommendWith(problems, v4FollowUps, catalog = CATALOG) {
  return engine.recommendNextRepV4({
    today: TODAY,
    now: NOW,
    state: { version: 5, trainingProfile: { studyListScope: "neetcode250" }, problems },
    catalog,
    studyListScope: "neetcode250",
    v4LaunchDate: "",
    v4FollowUps,
  }).private;
}

test("the released follow-up rules stay available until the new ones are approved", () => {
  const pick = (problems, more) => engine.recommendNextRepV4({ today: TODAY, now: NOW, catalog: CATALOG, studyListScope: "neetcode250", v4LaunchDate: "",
    state: { version: 5, trainingProfile: { studyListScope: "neetcode250" }, problems }, ...more }).private.reasonCodes.includes("sibling-after-miss");
  const hard = [problem("valid-anagram", [grade("2026-11-28", "green", { friction: "hard-steps" })]), problem("group-anagrams", [grade("2026-12-01", "green", { friction: "hard-steps" })])];
  assert.equal(pick(hard), true);
  assert.equal(pick(hard, { releasedFollowUps: true }), false, "a hard solve brings nothing");
  const missed = ["group-anagrams", "top-k-frequent-elements", "product-of-array-except-self"].map((slug, index) =>
    problem(slug, [grade(`2026-11-${28 + index}`, "red", { blocker: "no-start" })]));
  assert.equal(pick(missed), false);
  assert.equal(pick(missed, { releasedFollowUps: true }), true, "no limit");
});

test("follow-ups need recent trouble and take at most two of six new problems", () => {
  const hard = (date) => grade(date, "green", { friction: "hard-steps" });
  const followsUp = (problems, rules) => recommendWith(problems, rules).reasonCodes.includes("sibling-after-miss");
  const last = problem("group-anagrams", [hard("2026-12-01")]);
  assert.equal(followsUp([problem("valid-anagram", [hard("2026-08-20")]), last]), false, "long ago doesn't count");
  assert.equal(followsUp([last], { hard: "always" }), true, "the rule can be changed");

  // Three misses in a row in one topic: the second and third were follow-ups, so the next one waits.
  const missed = ["group-anagrams", "top-k-frequent-elements", "product-of-array-except-self"].map((slug, index) =>
    problem(slug, [grade(`2026-11-${28 + index}`, "red", { assistance: "solution", blocker: "no-start" })]));
  assert.equal(followsUp(missed.slice(0, 2)), true);
  assert.equal(followsUp(missed), false);
  assert.equal(followsUp(missed, { share: null }), true);
  assert.ok(recommendWith(missed).outstandingFollowUps >= 1, "it still waits");
});

test("a follow-up held back by the limit still shapes the next problem in that topic", () => {
  const arrays = CATALOG.filter((item) => item.topic === planned("group-anagrams").topic);
  const missed = [problem("group-anagrams", [grade("2026-12-01", "red", { assistance: "solution", blocker: "no-start" })])];
  const open = recommendWith(missed, {}, arrays);
  const held = recommendWith(missed, { share: 0 }, arrays);
  assert.ok(open.reasonCodes.includes("sibling-after-miss"));
  assert.ok(!held.reasonCodes.includes("sibling-after-miss"));
  assert.equal(held.followUp?.held, true);
  assert.equal(held.outstandingFollowUps, 1);
  const after = (slug) => recommendWith([...missed, problem(slug, [grade("2026-12-02", "green")])], { share: 0 }, arrays);
  assert.equal(after("product-of-array-except-self").outstandingFollowUps, 1, "another technique doesn't use it up");
  assert.equal(after("valid-anagram").outstandingFollowUps, 0, "the same technique does");
});

test("stepping down after repeated misses never empties a topic", () => {
  const arrays = CATALOG.filter((item) => item.topic === planned("group-anagrams").topic);
  const mediums = (list) => list.filter((item) => item.difficulty === "Medium" && !item.extended && ProblemKinds.kindFor(item.slug) === "pattern");
  const missed = mediums(arrays).slice(0, 2);
  const solved = mediums(CATALOG).filter((item) => item.topic === "Two Pointers" || item.topic === "Sliding Window").slice(0, 6);
  const problems = [
    ...missed.map(({ slug }, index) => problem(slug, [grade(`2026-12-0${index + 1}`, "red", { assistance: "solution", blocker: "no-start" })])),
    ...solved.map(({ slug }, index) => problem(slug, [grade(`2026-11-2${index}`, "green")])),
  ];
  const onlyHards = [...solved, ...arrays.filter((item) => item.difficulty === "Hard" || missed.includes(item))];
  const pick = (catalog) => engine.recommendNextRepV4({
    today: TODAY, now: NOW, catalog, studyListScope: "neetcode250", v4LaunchDate: "", v4FollowUps: { stepDown: 2 },
    state: { version: 5, trainingProfile: { studyListScope: "neetcode250" }, problems },
  }).public;
  assert.equal(pick(arrays).difficulty, "Easy");
  assert.equal(pick(onlyHards)?.difficulty, "Hard", "a Hard is better than nothing");
});

// Two clean new Mediums in Arrays and Hashing, then whatever the test adds.
const topicLevel = (problems, extra = {}) => next(problems, { ...ARRAYS, ...extra }).private.topic;
const TWO_CLEAN = () => [
  problem("group-anagrams", [grade("2026-10-20", "green")]),
  problem("top-k-frequent-elements", [grade("2026-10-25", "green")]),
];

test("only a missed new Easy or Medium lowers a topic's difficulty; every miss still brings the topic back sooner", () => {
  const before = topicLevel(TWO_CLEAN());
  assert.deepEqual([before.stage, before.level], [2, 2]);

  const review = TWO_CLEAN();
  review[0].reviewHistory.push(grade("2026-11-10", "red", { blocker: "implementation" }));
  const hard = [...TWO_CLEAN(), problem("first-missing-positive", [grade("2026-11-10", "red", { blocker: "implementation" })])];
  const check = [...TWO_CLEAN(), problem("sort-colors", [grade("2026-11-10", "red", { blocker: "implementation", taskType: "memory-check" })])];
  for (const [name, problems] of Object.entries({ review, hard, check })) {
    const after = topicLevel(problems);
    assert.deepEqual([after.stage, after.level], [1, 2], name);
  }
  const medium = [...TWO_CLEAN(), problem("sort-colors", [grade("2026-11-10", "red", { blocker: "implementation" })])];
  const after = topicLevel(medium);
  assert.deepEqual([after.stage, after.level], [1, 1]);
});

test("after a solved Medium, it takes two missed new problems in a row to go back to Easies", () => {
  const miss = (slug, date) => problem(slug, [grade(date, "red", { blocker: "implementation" })]);
  const solved = problem("group-anagrams", [grade("2026-10-20", "green")]);
  assert.equal(topicLevel([solved, miss("sort-colors", "2026-10-25")]).level, 1);
  assert.equal(topicLevel([solved, miss("sort-colors", "2026-10-25"), miss("encode-and-decode-strings", "2026-10-29")]).level, 0);
  // A missed Hard in between neither counts nor resets the run.
  assert.equal(topicLevel([solved, miss("sort-colors", "2026-10-25"), miss("first-missing-positive", "2026-10-27"), miss("encode-and-decode-strings", "2026-10-29")]).level, 0);
  // Without a solved Medium, one miss is enough.
  assert.equal(topicLevel([problem("contains-duplicate", [grade("2026-10-20", "green")]), miss("sort-colors", "2026-10-25")]).level, 0);
});

test("a missed review doesn't send the topic's next new problem back to an Easy", () => {
  const problems = [problem("group-anagrams", [grade("2026-10-20", "green"), grade("2026-11-20", "red", { blocker: "implementation" }), grade("2026-11-22", "green")])];
  const result = next(problems, ARRAYS);
  assert.equal(result.private.v4Lane, "fresh");
  assert.deepEqual([result.private.topic.stage, result.private.topic.level], [0, 1]);
  assert.equal(result.public.difficulty, "Medium");
});

test("after a missed Hard with no other Hard left, a Medium comes before an Easy", () => {
  const catalog = ["first-missing-positive", "contains-duplicate", "sort-colors", "design-hashset"].map(planned);
  const result = next([problem("first-missing-positive", [grade("2026-12-01", "red", { blocker: "wrong-approach" })])], { catalog });
  assert.equal(result.private.v4Lane, "fresh");
  assert.equal(result.public.difficulty, "Medium");
});

const outsideOf = (topic, difficulty) => CATALOG.filter((item) => item.extended && !item.premium && item.topic === topic && item.difficulty === difficulty).slice(0, 5);
const openPick = (problems, catalog, extra = {}) => engine.recommendNextRepV4({
  today: TODAY, now: NOW, catalog, studyListScope: "auto", openOutsidePicks: true, v4LaunchDate: "",
  state: { version: 5, problems, practiceTelemetry: [] }, ...extra,
});
const missedGraph = () => [problem("rotting-oranges", [grade("2026-11-20", "red", { blocker: "implementation" }), grade("2026-11-24", "green")])];

test("one unseen Hard, or unused warm-ups, no longer keep out easier problems from outside the list", () => {
  const easies = outsideOf("Graphs", "Easy");
  const hard = planned("word-ladder");
  const warmUp = CATALOG.find((item) => !item.extended && item.topic === "Graphs" && item.difficulty === "Easy");
  assert.equal(ProblemKinds.kindFor(warmUp.slug), "basic");
  const medium = planned("number-of-islands");
  for (const rest of [[hard], [hard, warmUp, medium]]) {
    const result = openPick(missedGraph(), [planned("rotting-oranges"), ...rest, ...easies]);
    assert.equal(result.public.difficulty, "Easy");
    assert.ok(result.private.reasonCodes.includes("v4-overflow"));
  }
});

test("the study list still comes first when a topic opens, has an Easy left or isn't at the Easy level", () => {
  const easies = outsideOf("Graphs", "Easy");
  const medium = planned("number-of-islands");
  const opening = openPick([], [medium, ...easies]);
  assert.equal(opening.public.problemId, "planned-number-of-islands");
  const steady = openPick([problem("rotting-oranges", [grade("2026-11-20", "green")])], [planned("rotting-oranges"), medium, ...easies]);
  assert.equal(steady.public.problemId, "planned-number-of-islands");

  const trees = ["diameter-of-binary-tree", "balanced-binary-tree"].map(planned);
  const listEasy = openPick([problem(trees[0].slug, [grade("2026-11-20", "red", { blocker: "implementation" }), grade("2026-11-24", "green")])],
    [...trees, ...outsideOf("Trees", "Easy")]);
  assert.equal(listEasy.public.problemId, `planned-${trees[1].slug}`);
});

test("a topic at the Hard level still gets the list's last Hard before outside problems", () => {
  const solved = ["rotting-oranges", "number-of-islands", "clone-graph"];
  const problems = solved.map((slug, index) => problem(slug, [grade(`2026-10-${10 + index}`, "green")]));
  const catalog = [...solved, "word-ladder"].map(planned).concat(outsideOf("Graphs", "Medium"));
  const result = openPick(problems, catalog);
  assert.equal(result.private.topic.level, 3);
  assert.equal(result.public.problemId, "planned-word-ladder");
});

test("Too hard brings an Easy from outside the list when the topic has none", () => {
  const catalog = ["rotting-oranges", "number-of-islands"].map(planned).concat(outsideOf("Graphs", "Easy"));
  const problems = [problem("rotting-oranges", [grade("2026-11-20", "green")])];
  const id = openPick(problems, catalog).public.problemId;
  const easier = openPick(problems, catalog, { skippedProblemIds: [id], tooHardProblemId: id });
  assert.equal(easier.public.difficulty, "Easy");
});

test("several reasons for one miss lower a topic's level once, and the first one listed picks the follow-up", () => {
  const workflow = require("../practice-v2-workflow.js");
  const saved = (reasons) => {
    const { ok, metadata } = workflow.validateReflection({
      grade: "red",
      draft: { shared: {}, independent: {}, nonIndependent: { assistance: "solution", ...workflow.multiChoiceFields("blocker", reasons) } },
    });
    assert.equal(ok, true);
    return metadata;
  };
  const several = saved(["implementation", "plan-steps", "wrong-approach"]);
  assert.deepEqual([several.blocker, several.blockerTypes.length], ["wrong-approach", 3]);

  const missed = (reasons, slug = "sort-colors", first = TWO_CLEAN()) =>
    next([...first, problem(slug, [grade("2026-12-01", "red", saved(reasons))])], ARRAYS);
  for (const reasons of [["wrong-approach"], ["implementation", "plan-steps", "wrong-approach"], ["plan-steps", "no-start"]]) {
    const { stage, level } = missed(reasons).private.topic;
    assert.deepEqual([stage, level], [1, 1], reasons.join());
    // A missed Hard keeps the level however many reasons it has.
    assert.equal(missed(reasons, "first-missing-positive").private.topic.level, 2, reasons.join());
  }
  assert.equal(slugOf(missed(["implementation", "wrong-approach"])), slugOf(missed(["wrong-approach"])));
  assert.equal(slugOf(missed(["implementation"])), "sort-colors");
});

test("a problem the user chose is returned whether or not it is due, premium or on the study list", () => {
  const recent = problem("3sum", [grade("2026-12-02", "green")]);
  const run = (extra) => engine.recommendNextRepV4({
    state: { problems: [recent] }, catalog: CATALOG, today: TODAY, now: NOW, studyListScope: "blind75", ...extra,
  });
  assert.notEqual(run({ pinnedProblemId: "3sum" }).public?.problemId, "3sum");
  const again = run({ pinnedProblemId: "3sum", chosenByUser: true });
  assert.equal(again.public.problemId, "3sum");
  assert.equal(again.private.taskType, "retention");
  for (const slug of ["fizz-buzz", "alien-dictionary"]) {
    assert.match(run({ pinnedProblemId: slug, chosenByUser: true }).public.url, new RegExp(`/${slug}/`));
  }
});
