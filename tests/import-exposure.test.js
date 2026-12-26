const assert = require("node:assert/strict");
const test = require("node:test");

const engine = require("../recommendation-engine.js");
const history = require("../extension/leetcode-history/session-history.js");
const { loadStudyCatalog } = require("../study-catalog.js");

const CATALOG = loadStudyCatalog().catalog;
const TODAY = "2026-12-03";
const NOW = `${TODAY}T18:00:00.000Z`;

function input(problems = [], leetcodeImportHistory = []) {
  return {
    today: TODAY, now: NOW, catalog: CATALOG, useImportExposure: true, studyListScope: "neetcode250", v4LaunchDate: "",
    state: { version: 5, problems, leetcodeImportHistory },
  };
}

function problem(slug, reviewHistory) {
  const plan = CATALOG.find((item) => item.slug === slug);
  assert.ok(plan, `catalog has ${slug}`);
  return { ...plan, id: `tracked-${slug}`, titleSlug: slug, reviewHistory };
}

function grade(date, value) {
  return { date, grade: value, occurredAt: `${date}T15:00:00.000Z`, ...(value === "red" ? { blocker: "implementation" } : {}) };
}

test("import exposure compares the latest days once per canonical slug, counting only tracker grades", () => {
  const problems = [
    problem("valid-sudoku", [grade("2026-12-02", "green"), grade("2026-11-30", "yellow")]),
    problem("group-anagrams", [grade("2026-11-30", "red"), grade(TODAY, "imported")]),
    problem("two-sum", [{ kind: "familiarity", date: TODAY }]),
  ];
  const { profiles, summary } = engine.v4ImportExposure(input(problems, [
    { slug: "valid-soduku", submissions: [
      { id: "11", date: "2026-12-02", at: "2026-12-02T14:00:00Z", accepted: false },
      { id: "12", date: "2026-12-02", at: "2026-12-02T19:00:00Z", accepted: true },
    ] },
    { slug: "valid-sudoku", lastSubmitted: "2026-12-01", lastAccepted: false },
    { slug: "group-anagrams", submissions: [
      { date: "2026-11-29", accepted: true },
      { id: "14", at: "2026-12-01T15:00:00Z", date: "2026-12-01", accepted: false },
    ] },
    { slug: "two-sum", lastSubmitted: "2026-12-02" },
  ]));
  assert.deepEqual(summary, { covered: 1, unclear: 0, newer: 1, external: 1 });
  assert.deepEqual(profiles["valid-sudoku"], { status: "covered", lastDate: "2026-12-02", accepted: true });
  assert.deepEqual(profiles["group-anagrams"], { status: "newer", lastDate: "2026-12-01", accepted: false });
  assert.deepEqual(profiles["two-sum"], { status: "external", lastDate: "2026-12-02", accepted: null });
});

test("missing, invalid and future submission days cannot obscure an earlier valid import", () => {
  const { profiles, summary } = engine.v4ImportExposure(input([], [
    { slug: "two-sum", submissions: [{ accepted: true }] },
    { slug: "valid-sudoku", lastSubmitted: "2026-02-30" },
    { slug: "group-anagrams", lastSubmitted: "2026-12-04" },
    { slug: "valid-anagram", lastSubmitted: TODAY, lastAccepted: true, submissions: [
      { id: "13", date: TODAY, at: `${TODAY}T20:00:00Z`, accepted: true },
    ] },
    { slug: "reorder-list", submissions: [
      { date: "2026-12-04", accepted: true }, { date: "invalid", accepted: true },
      { date: "2026-12-01", accepted: false },
    ] },
  ]));
  assert.deepEqual(summary, { covered: 0, unclear: 0, newer: 0, external: 1 });
  assert.deepEqual(Object.keys(profiles), ["reorder-list"]);
  assert.deepEqual(profiles["reorder-list"], { status: "external", lastDate: "2026-12-01", accepted: false });
});

test("overlapping submissions leave the graded schedule and Auto pick unchanged", () => {
  const problems = [
    problem("group-anagrams", [grade("2026-11-30", "red")]),
    problem("reorder-list", [grade("2026-12-01", "green")]),
  ];
  const dates = engine.v4DueDates(input(problems));
  const pick = engine.recommendNextRepV4(input(problems));
  assert.equal(pick.public.problemId, problems[0].id);
  const imported = input(problems, [
    { slug: "group-anagrams", submissions: [
      { date: "2026-11-30", accepted: false }, { date: "2026-11-30", accepted: true },
    ] },
    { slug: "reorder-list", lastSubmitted: "2026-11-28", lastAccepted: false },
  ]);
  assert.deepEqual(engine.v4DueDates(imported), dates);
  assert.deepEqual(engine.recommendNextRepV4(imported).public, pick.public);
  assert.deepEqual(engine.v4ImportExposure(imported).summary, { covered: 2, unclear: 0, newer: 0, external: 0 });
});

test("a recent acceptance steers a new learner to another fresh title and rescanning is stable", () => {
  const first = engine.recommendNextRepV4(input()).public;
  const slug = first.problemId.replace(/^planned-/, "");
  const scan = history.fromDetails({ slug, title: first.title, reportedSubmissions: 1 }, [
    { id: "123", date: TODAY, at: `${TODAY}T15:00:00Z`, result: "Accepted" },
  ], { complete: true, capturedAt: `${TODAY}T16:00:00Z` });
  const imported = input([], [scan]);
  assert.deepEqual(engine.recommendNextRepV4({ ...imported, useImportExposure: undefined }).public, first);
  const next = engine.recommendNextRepV4(imported);
  assert.equal(next.private.v4Lane, "fresh");
  assert.notEqual(next.public.problemId, first.problemId);
  assert.deepEqual(engine.v4DueDates(imported), {});
  const rescan = input([], history.mergeEntries([scan], [{ ...scan, capturedAt: NOW }]));
  assert.deepEqual(engine.v4ImportExposure(rescan), engine.v4ImportExposure(imported));
  assert.deepEqual(engine.recommendNextRepV4(rescan).public, next.public);
  assert.deepEqual(engine.v4DueDates(rescan), {});
  const onlyChoice = { ...rescan, catalog: CATALOG.filter((plan) => plan.slug === slug) };
  assert.equal(engine.recommendNextRepV4(onlyChoice).public.problemId, first.problemId);
});

test("a later independent acceptance cannot clear a red or delay its due repair", () => {
  const missed = problem("group-anagrams", [grade("2026-11-30", "red")]);
  const dates = engine.v4DueDates(input([missed]));
  assert.equal(dates[missed.id].dueDate, "2026-12-01");
  const imported = input([missed], [{ slug: missed.titleSlug, submissions: [{ date: TODAY, accepted: true }] }]);
  const pick = engine.recommendNextRepV4(imported);
  assert.equal(pick.public.problemId, missed.id);
  assert.equal(pick.private.v4Lane, "repair");
  assert.deepEqual(engine.v4DueDates(imported), dates);
  assert.deepEqual(missed.reviewHistory, [grade("2026-11-30", "red")]);
  assert.equal(engine.v4ImportExposure(imported).profiles[missed.titleSlug].status, "newer");
});

test("a future submission cannot leak back through an aggregate on its day", () => {
  const { profiles } = engine.v4ImportExposure(input([], [{
    slug: "two-sum", lastSubmitted: TODAY, lastAccepted: true,
    activity: [{ date: TODAY, accepted: true }],
    submissions: [
      { date: TODAY, at: TODAY + "T13:00:00Z", accepted: false },
      { date: TODAY, at: TODAY + "T20:00:00Z", accepted: true },
    ],
  }]));
  assert.equal(profiles["two-sum"].accepted, false);
});

test("recent activity alone never pushes the last remaining Easy up to Medium or Medium up to Hard", () => {
  const recent = (slug) => ({ slug, lastSubmitted: TODAY, lastAccepted: false });
  const first = engine.recommendNextRepV4({ ...input([], [recent("two-sum")]), studyListScope: "blind75" });
  assert.equal(first.public.difficulty, "Easy");
  assert.notEqual(first.public.title, "Two Sum");
  const problems = ["reorder-list", "remove-nth-node-from-end-of-list", "copy-list-with-random-pointer"]
    .map((slug, index) => problem(slug, [{
      ...grade("2026-11-" + (23 + index), "green"), solutionQuality: "expected",
      assistance: index === 2 ? "hint" : "none",
    }]));
  const scans = CATALOG.filter((plan) => plan.topic === "Linked List" && plan.difficulty !== "Hard")
    .map((plan) => recent(plan.slug));
  const pick = (rows) => engine.recommendNextRepV4({ ...input(problems, rows), studyListScope: "neetcode150" }).public;
  assert.ok(scans.length > 3);
  assert.equal(pick([]).difficulty, "Medium");
  assert.equal(pick(scans).difficulty, "Medium");
});

// The first pick's difficulty and reasons when only one topic is in the catalog.
function topicStart(topic, imports, { problems = [], scope = "auto", edit = (plans) => plans, extra = {} } = {}) {
  const catalog = edit(CATALOG.filter((plan) => plan.topic === topic));
  const result = engine.recommendNextRepV4({ ...input(problems, imports), catalog, studyListScope: scope, ...extra });
  return { difficulty: result.public.difficulty, slug: result.public.problemId.replace(/^planned-/, ""), reasons: result.private.reasonCodes };
}
const titles = (topic, difficulty) => CATALOG.filter((plan) =>
  plan.topic === topic && plan.difficulty === difficulty && !plan.extended && !plan.premium).map((plan) => plan.slug);
const accepted = (slug, date = "2026-11-20", more = {}) => ({ slug, lastSubmitted: date, lastAccepted: true, ...more });

test("two distinct accepted Mediums start an ungraded topic on a Medium at any age", () => {
  const [first, second] = titles("Trees", "Medium");
  const start = (rows) => topicStart("Trees", rows);
  const old = start([accepted(first, "2019-03-02"), accepted(second, "2021-08-14")]);
  assert.equal(old.difficulty, "Medium");
  assert.ok(old.reasons.includes("import-medium-assessment"));
  assert.ok(old.reasons.includes("import-start-accepted-mediums"));
  assert.ok(![first, second].includes(old.slug));
  assert.equal(start([accepted(first)]).difficulty, "Easy");
  // Twenty submissions on one problem are still one problem.
  const many = Array.from({ length: 20 }, (_, index) => ({ id: String(index + 1), date: "2026-11-20", accepted: true }));
  assert.equal(start([accepted(first, "2026-11-20", { submissions: many })]).difficulty, "Easy");
  // Hards count as Medium or harder but never unlock a Hard.
  const hards = [accepted(titles("Trees", "Hard")[0]), accepted(first)];
  assert.equal(start(hards).difficulty, "Medium");
  // Two Mediums that were never accepted are not evidence.
  assert.equal(start([first, second].map((slug) => accepted(slug, "2026-11-20", { lastAccepted: false }))).difficulty, "Easy");
});

test("wrong submissions before or after an acceptance do not cancel it", () => {
  const rows = titles("Trees", "Medium").slice(0, 2).map((slug) => ({ slug, submissions: [
    { date: "2026-11-25", accepted: false }, { date: "2025-02-10", accepted: true },
    { date: "2025-02-09", accepted: false }, { date: "2025-02-08", accepted: false },
  ] }));
  assert.ok(topicStart("Trees", rows).reasons.includes("import-start-accepted-mediums"));
});

test("three distinct acceptances within 180 days need a Medium, and one day later they do not count", () => {
  const easies = titles("Arrays and Hashing", "Easy");
  const medium = titles("Arrays and Hashing", "Medium")[0];
  const start = (slugs, date) => topicStart("Arrays and Hashing", slugs.map((slug) => accepted(slug, date)));
  const recent = start([easies[0], easies[1], medium], "2026-06-06"); // 180 days before TODAY
  assert.equal(recent.difficulty, "Medium");
  assert.ok(recent.reasons.includes("import-start-recent-acceptances"));
  assert.equal(start([easies[0], easies[1], medium], "2026-06-05").difficulty, "Easy");
  assert.equal(start(easies.slice(0, 3), "2026-11-20").difficulty, "Easy");
  assert.equal(start([easies[0], medium], "2026-11-20").difficulty, "Easy");
});

test("accepting every available Easy starts on a Medium only when the topic has at least two", () => {
  const easies = titles("Arrays and Hashing", "Easy");
  const start = (topic, slugs, options) => topicStart(topic, slugs.map((slug) => accepted(slug, "2024-01-05")), options);
  const all = start("Arrays and Hashing", easies);
  assert.equal(all.difficulty, "Medium");
  assert.ok(all.reasons.includes("import-start-easies-accepted"));
  const missingOne = start("Arrays and Hashing", easies.slice(1));
  assert.equal(missingOne.slug, easies[0]);
  // Backtracking has one Easy, so it follows normal progression.
  assert.equal(titles("Backtracking", "Easy").length, 1);
  assert.equal(start("Backtracking", titles("Backtracking", "Easy")).difficulty, "Easy");
  // An Easy behind Premium isn't available unless the learner has Premium.
  const lock = (plans) => plans.map((plan) => plan.slug === easies[0] ? { ...plan, premium: true } : plan);
  assert.equal(start("Arrays and Hashing", easies.slice(1), { edit: lock }).difficulty, "Medium");
  // Blind 75 has fewer Arrays Easies than NeetCode 250.
  const blind = CATALOG.filter((plan) => easies.includes(plan.slug) && plan.listMemberships.includes("blind75")).map((plan) => plan.slug);
  assert.ok(blind.length >= 2 && blind.length < easies.length);
  assert.equal(start("Arrays and Hashing", blind, { scope: "blind75" }).difficulty, "Medium");
  assert.equal(start("Arrays and Hashing", blind).difficulty, "Easy");
});

test("extended titles do not set the starting difficulty", () => {
  const rows = CATALOG.filter((plan) => plan.topic === "Arrays and Hashing" && plan.extended && plan.difficulty === "Medium" && !plan.premium)
    .slice(0, 5).map((plan) => accepted(plan.slug));
  assert.equal(rows.length, 5);
  assert.equal(topicStart("Arrays and Hashing", rows).difficulty, "Easy");
});

test("a tracker grade outside the study list still hands its topic to the tracker", () => {
  const outside = CATALOG.find((plan) => plan.topic === "Arrays and Hashing" && plan.difficulty === "Easy" &&
    !plan.extended && !plan.listMemberships.includes("blind75"));
  const rows = titles("Arrays and Hashing", "Medium").slice(0, 3).map((slug) => accepted(slug));
  const missed = problem(outside.slug, [{ ...grade("2026-11-01", "red"), blocker: "wrong-approach" }]);
  assert.equal(topicStart("Arrays and Hashing", rows, { scope: "blind75" }).difficulty, "Medium");
  assert.equal(topicStart("Arrays and Hashing", rows, { scope: "blind75", problems: [missed] }).difficulty, "Easy");
});

test("unseen titles come before accepted ones at any age, and a repeat is labelled internally", () => {
  const easies = titles("Arrays and Hashing", "Easy");
  const seen = easies.slice(0, -1).map((slug) => accepted(slug, "2016-05-01"));
  const fresh = topicStart("Arrays and Hashing", seen);
  assert.equal(fresh.slug, easies.at(-1));
  assert.ok(fresh.reasons.includes("import-accepted-avoided"));
  // With every Medium accepted, the oldest group returns before a title solved this week.
  const mediums = titles("Arrays and Hashing", "Medium");
  const rows = mediums.map((slug, index) => accepted(slug, index === mediums.length - 1 ? "2022-05-01" : TODAY));
  const core = (plans) => plans.filter((plan) => !plan.extended);
  const repeat = topicStart("Arrays and Hashing", rows, { edit: core });
  assert.equal(repeat.slug, mediums.at(-1));
  assert.ok(repeat.reasons.includes("import-accepted-repeat"));
});

test("a fully accepted history never creates a review, a Hard pick or a grade", () => {
  const rows = CATALOG.filter((plan) => !plan.extended).map((plan) => accepted(plan.slug, "2025-11-07"));
  const request = { ...input([], rows), studyListScope: "auto" };
  assert.deepEqual(engine.v4DueDates(request), {});
  const skipped = [];
  for (let index = 0; index < 60; index += 1) {
    const pick = engine.recommendNextRepV4({ ...request, skippedProblemIds: skipped });
    assert.equal(pick.private.v4Lane, "fresh");
    assert.notEqual(pick.public.difficulty, "Hard");
    skipped.push(pick.public.problemId);
  }
});

test("Auto keeps the imported Arrays starting level after a Trees grade", () => {
  const rows = ["two-sum", "valid-anagram", "group-anagrams"].map((slug) => ({
    slug, lastSubmitted: TODAY, lastAccepted: true,
  }));
  const pick = (problems, history) => engine.recommendNextRepV4({
    ...input(problems, history), studyListScope: "auto",
  });
  const prior = [problem("invert-binary-tree", [{ ...grade("2026-12-02", "green"), assistance: "none", solutionQuality: "expected" }])];
  assert.equal(pick([], rows).public.title, "Top K Frequent Elements");
  assert.equal(pick(prior, []).public.title, "Two Sum");
  const established = pick(prior, rows);
  assert.equal(established.public.title, "Top K Frequent Elements");
  assert.equal(established.public.difficulty, "Medium");
  assert.ok(established.private.reasonCodes.includes("import-medium-assessment"));
  assert.deepEqual(engine.v4DueDates(input(prior, rows)), engine.v4DueDates(input(prior)));
});

test("a first grade in Arrays takes over from imports even with three other accepted titles", () => {
  const rows = ["two-sum", "valid-anagram", "group-anagrams"]
    .map((slug) => ({ slug, lastSubmitted: "2026-12-01", lastAccepted: true }));
  const pick = (entries) => engine.recommendNextRepV4({
    ...input([problem("contains-duplicate", entries)], rows),
    catalog: CATALOG.filter((plan) => plan.topic === "Arrays and Hashing" && !plan.extended),
  });
  assert.ok(pick([{ kind: "familiarity", date: TODAY }]).private.reasonCodes.includes("import-medium-assessment"));
  for (const value of ["red", "yellow", "green"]) {
    const result = pick([{ ...grade(TODAY, value), assistance: "none", solutionQuality: "expected" }]);
    assert.ok(!result.private.reasonCodes.includes("import-medium-assessment"));
    assert.equal(result.public.difficulty, value === "green" ? "Medium" : "Easy");
  }
});

test("an Arrays green leaves Graphs eligible for an imported starting level until its own first grade", () => {
  const rows = ["number-of-islands", "clone-graph", "max-area-of-island"]
    .map((slug) => ({ slug, lastSubmitted: "2026-12-02", lastAccepted: true }));
  const arrays = problem("two-sum", [{ ...grade("2026-12-02", "green"), assistance: "none", solutionQuality: "expected" }]);
  // Limit fresh choices to Graphs to isolate the difficulty decision from topic selection.
  const request = (extra, history) => ({
    ...input([arrays, ...extra], history), studyListScope: "auto",
    catalog: CATALOG.filter((plan) => !plan.extended && (plan.topic === "Graphs" || plan.slug === "two-sum")),
  });
  const next = engine.recommendNextRepV4(request([], rows));
  assert.equal(next.public.difficulty, "Medium");
  assert.ok(next.private.reasonCodes.includes("import-medium-assessment"));
  const missed = problem("island-perimeter", [grade("2026-11-30", "red")]);
  const withImports = request([missed], rows);
  const baseline = request([missed], []);
  const repair = engine.recommendNextRepV4(withImports);
  assert.equal(repair.public.problemId, missed.id);
  assert.equal(repair.private.v4Lane, "repair");
  assert.deepEqual(repair.public, engine.recommendNextRepV4(baseline).public);
  assert.deepEqual(engine.v4DueDates(withImports), engine.v4DueDates(baseline));
});

test("old Easy acceptances move to a Medium in the same topic without changing locked picks", () => {
  const rows = titles("Arrays and Hashing", "Easy").map((slug) => accepted(slug, "2025-11-07"));
  const request = { ...input([], rows), studyListScope: "auto" };
  const pick = engine.recommendNextRepV4(request);
  assert.equal(pick.public.title, "Group Anagrams");
  assert.deepEqual(engine.v4DueDates(request), {});
  assert.equal(engine.recommendNextRepV4({ ...request, pinnedProblemId: "planned-two-sum" }).public.title, "Two Sum");
});

test("activity that may be an already graded rep is unclear, never newer", () => {
  const graded = problem("two-sum", [{ ...grade("2026-11-28", "green"), occurredAt: "2026-11-29T02:00:00Z" }]);
  const profile = (entry) => engine.v4ImportExposure(input([graded], [{ slug: "two-sum", ...entry }])).profiles["two-sum"];
  // A date without a time can be a time zone or a rounded "days ago" away from the graded rep.
  assert.equal(profile({ submissions: [{ date: "2026-11-29", accepted: true }] }).status, "unclear");
  assert.equal(profile({ lastSubmitted: "2026-11-30", lastAccepted: true }).status, "unclear");
  assert.equal(profile({ submissions: [{ date: "2026-12-01", accepted: true }] }).status, "newer");
  // The exact time shows this submission came before the grade, whatever its local date says.
  assert.equal(profile({ submissions: [{ id: "1", at: "2026-11-29T01:50:00Z", date: "2026-11-29", accepted: true }] }).status, "covered");
  const next = { id: "2", at: "2026-11-29T18:00:00Z", date: "2026-11-29", accepted: true };
  assert.equal(profile({ submissions: [next] }).status, "newer");
  // A vague later date neither hides nor moves activity known to follow the grade.
  assert.deepEqual(profile({ submissions: [next, { date: "2026-11-30", accepted: null }] }),
    { status: "newer", lastDate: "2026-11-29", accepted: true });
});

const NC250 = CATALOG.filter((plan) => plan.listMemberships.includes("neetcode250") && !plan.premium);
const plansBySlug = new Map(CATALOG.map((plan) => [plan.slug, plan]));
const picked = (result) => plansBySlug.get(result.public.problemId.replace(/^planned-/, ""));
const finished = (more = [], extra = {}) => ({
  ...input([], [...NC250, ...more].map((plan) => accepted(plan.slug, "2025-11-07"))),
  studyListScope: "auto", openOutsidePicks: true, ...extra,
});
// The first picks as the learner skips through them.
function picks(request, count) {
  const skipped = [];
  const out = [];
  for (let index = 0; index < count; index += 1) {
    const result = engine.recommendNextRepV4({ ...request, skippedProblemIds: skipped });
    out.push(picked(result));
    skipped.push(result.public.problemId);
  }
  assert.equal(new Set(out).size, count);
  return out;
}

test("a finished NeetCode 250 history gets unseen problems, never a Hard", () => {
  const solved = new Set(NC250.map((plan) => plan.slug));
  for (const scope of ["auto", "neetcode250"]) {
    const out = picks(finished([], { studyListScope: scope }), 60);
    assert.ok(out.every((plan) => !solved.has(plan.slug) && plan.difficulty !== "Hard" && !plan.premium));
  }
});

test("an unseen study-list problem comes before outside problems in its topic", () => {
  const core = CATALOG.filter((plan) => plan.topic === "Trees" && !plan.extended && !plan.premium);
  const left = core.find((plan) => plan.difficulty === "Medium");
  const request = finished([], {
    catalog: CATALOG.filter((plan) => plan.topic === "Trees"),
    state: { version: 5, problems: [], leetcodeImportHistory: core.filter((plan) => plan !== left).map((plan) => accepted(plan.slug)) },
  });
  assert.equal(picked(engine.recommendNextRepV4(request)).slug, left.slug);
  assert.ok(!picks(request, 5).slice(1).some((plan) => plan.slug === left.slug));
});

test("accepted outside problems do not use up the outside pool", () => {
  const trees = CATALOG.filter((plan) => plan.topic === "Trees" && !plan.premium);
  const popular = ["Easy", "Medium"].flatMap((level) => trees.filter((plan) => plan.extended && plan.difficulty === level)
    .sort((a, b) => a.popularityRank - b.popularityRank).slice(0, 12));
  const solved = [...trees.filter((plan) => !plan.extended), ...popular];
  const pick = picked(engine.recommendNextRepV4(finished([], {
    catalog: trees, state: { version: 5, problems: [], leetcodeImportHistory: solved.map((plan) => accepted(plan.slug)) },
  })));
  assert.ok(pick.extended && !solved.includes(pick));
  assert.notEqual(pick.difficulty, "Hard");
});

test("recent unsuccessful outside attempts do not hide an unseen thirteenth title", () => {
  const arrays = CATALOG.filter((plan) => plan.topic === "Arrays and Hashing" && !plan.premium);
  const outside = arrays.filter((plan) => plan.extended && plan.difficulty === "Medium")
    .sort((a, b) => a.popularityRank - b.popularityRank);
  assert.ok(outside.length > 12);
  const history = [
    ...arrays.filter((plan) => !plan.extended).map((plan) => accepted(plan.slug, "2025-01-01")),
    ...outside.slice(0, 12).map((plan) => ({ slug: plan.slug, lastSubmitted: "2026-12-02", lastAccepted: false })),
  ];
  const request = finished([], {
    catalog: arrays, studyListScope: "neetcode250",
    state: { version: 5, problems: [], leetcodeImportHistory: history },
  });
  assert.equal(picked(engine.recommendNextRepV4(request)).slug, outside[12].slug);
  // Turning import exposure off must have the same result as having no import history.
  assert.deepEqual(engine.recommendNextRepV4({ ...request, useImportExposure: false }),
    engine.recommendNextRepV4({ ...request, state: { ...request.state, leetcodeImportHistory: [] } }));
});

test("recent accepted outside titles do not hide an older accepted title", () => {
  const arrays = CATALOG.filter((plan) => plan.topic === "Arrays and Hashing" && !plan.premium);
  const outside = arrays.filter((plan) => plan.extended && plan.difficulty === "Medium")
    .sort((a, b) => a.popularityRank - b.popularityRank);
  assert.ok(outside.length > 12);
  const history = arrays.map((plan) => accepted(plan.slug, plan.slug === outside[12].slug ? "2025-01-01" : TODAY));
  const request = finished([], {
    catalog: arrays, studyListScope: "neetcode250",
    state: { version: 5, problems: [], leetcodeImportHistory: history },
  });
  const result = engine.recommendNextRepV4(request);
  assert.equal(picked(result).slug, outside[12].slug);
  assert.ok(result.private.reasonCodes.includes("import-accepted-repeat"));
});

test("with every problem accepted a repeat is still returned, and a pinned pick stays", () => {
  const all = finished(CATALOG.filter((plan) => !plan.listMemberships.includes("neetcode250")));
  const result = engine.recommendNextRepV4(all);
  assert.ok(result.public);
  assert.notEqual(result.public.difficulty, "Hard");
  const request = finished();
  const first = engine.recommendNextRepV4(request).public;
  assert.deepEqual(engine.recommendNextRepV4({ ...request, pinnedProblemId: first.problemId }).public, first);
  assert.equal(engine.recommendNextRepV4({ ...request, pinnedProblemId: "planned-two-sum" }).public.title, "Two Sum");
});

test("a topic the import has used up opens after topics with unseen problems", () => {
  const request = finished([], {
    studyListScope: "neetcode250", openOutsidePicks: false,
    state: { version: 5, problems: [], leetcodeImportHistory: titles("Arrays and Hashing", "Easy")
      .concat(titles("Arrays and Hashing", "Medium"), titles("Arrays and Hashing", "Hard")).map((slug) => accepted(slug)) },
  });
  assert.notEqual(picked(engine.recommendNextRepV4(request)).topic, "Arrays and Hashing");
});

test("an empty import history changes nothing", () => {
  const request = { ...input([problem("two-sum", [grade("2026-11-20", "green")])]), studyListScope: "auto", openOutsidePicks: true };
  assert.deepEqual(engine.recommendNextRepV4(request), engine.recommendNextRepV4({ ...request, useImportExposure: false }));
});

test("reps outside the study lists count toward the balance of reviews and new problems", () => {
  const outside = CATALOG.filter((plan) => plan.extended && !plan.premium && plan.difficulty === "Medium" && plan.topic === "Trees").slice(0, 2);
  // Two reviews are due. The last rep decides whether a new problem comes next.
  const due = NC250.slice(0, 2).map((plan) => problem(plan.slug, [grade("2026-11-20", "red")]));
  const lane = (lastRep) => engine.recommendNextRepV4(finished([], {
    state: { version: 5, problems: [...due, lastRep], leetcodeImportHistory: finished().state.leetcodeImportHistory },
  })).private.v4Lane;
  const fresh = problem(outside[0].slug, [grade("2026-12-02", "green")]);
  const review = problem(outside[1].slug, [grade("2026-11-25", "red"), grade("2026-12-02", "green")]);
  assert.notEqual(lane(fresh), "fresh");
  assert.equal(lane(review), "fresh");
});

test("a follow-up after a miss skips a match solved on LeetCode in the last week", () => {
  const missed = problem("4sum", [{ ...grade("2026-12-01", "yellow"), blocker: "wrong-approach" }]);
  const matches = ["3sum", "two-sum-ii-input-array-is-sorted"];
  const pick = (date) => picked(engine.recommendNextRepV4(finished([], {
    state: { version: 5, problems: [missed], leetcodeImportHistory: matches.map((slug) => accepted(slug, date)) },
  })));
  assert.ok(matches.includes(pick("2026-10-01").slug));
  const next = pick("2026-12-02");
  assert.ok(!matches.includes(next.slug));
  assert.equal(next.topic, "Two Pointers");
  assert.notEqual(next.difficulty, "Hard");
});
