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

test("a free overflow Hard requires two distinct recent independent matching Mediums", () => {
  const plans = ["accounts-merge", "redundant-connection", "making-a-large-island"].map(planned);
  const run = (second) => engine.recommendNextRepV4({
    today: TODAY, now: NOW, catalog: plans, studyListScope: "auto",
    state: { problems: [
      problem("accounts-merge", [grade(daysBefore(5), "green"), grade(daysBefore(4), "green")]),
      problem("redundant-connection", [second]),
    ] },
  });
  assert.equal(run(grade(daysBefore(3), "green")).public.problemId, "planned-making-a-large-island");
  for (const attempt of [grade(daysBefore(3), "green", { assistance: "hint" }), grade(daysBefore(3), "green", { solutionQuality: "brute-force" }), grade(daysBefore(181), "green")]) {
    assert.notEqual(run(attempt).public?.problemId, "planned-making-a-large-island");
  }
});
