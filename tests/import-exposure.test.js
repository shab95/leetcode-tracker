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

test("only three distinct in-scope recent acceptances with a Medium can suggest a Medium start", () => {
  const rows = ["two-sum", "contains-duplicate", "group-anagrams"]
    .map((slug) => ({ slug, lastSubmitted: "2026-11-30", lastAccepted: true }));
  const pick = (history) => engine.recommendNextRepV4({ ...input([], history), studyListScope: "blind75" }).public;
  assert.equal(pick(rows).difficulty, "Medium");
  assert.equal(pick([rows[0], rows[0], rows[2]]).difficulty, "Easy");
  assert.equal(pick([...rows.slice(0, 2), { ...rows[2], slug: "valid-anagram" }]).difficulty, "Easy");
  assert.equal(pick(rows.map((row) => ({ ...row, lastSubmitted: "2026-05-01" }))).difficulty, "Easy");
  assert.equal(pick(["zigzag-conversion", "contiguous-array", "find-all-duplicates-in-an-array"]
    .map((slug) => ({ ...rows[0], slug }))).difficulty, "Easy");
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

test("old Easy acceptances steer fresh picks without manufacturing mastery or changing locked picks", () => {
  const rows = CATALOG.filter((plan) => plan.difficulty === "Easy" && plan.topic === "Arrays and Hashing" && !plan.extended)
    .map(({ slug }) => ({ slug, lastSubmitted: "2025-11-07", lastAccepted: true }));
  const request = { ...input([], rows), studyListScope: "auto" };
  const pick = engine.recommendNextRepV4(request);
  assert.equal(pick.public.difficulty, "Easy");
  assert.ok(pick.private.reasonCodes.includes("unseen-easy"));
  assert.ok(rows.every(({ slug }) => "planned-" + slug !== pick.public.problemId));
  assert.deepEqual(engine.v4DueDates(request), {});
  assert.equal(engine.recommendNextRepV4({ ...request, pinnedProblemId: "planned-two-sum" }).public.title, "Two Sum");
  const all = CATALOG.filter((plan) => plan.listMemberships?.includes("neetcode150"))
    .map(({ slug }) => ({ slug, lastSubmitted: "2025-11-07", lastAccepted: true }));
  assert.equal(all.length, 150);
  const next = engine.recommendNextRepV4({ ...input([], all), studyListScope: "auto" }).public;
  assert.equal(next.difficulty, "Easy");
  assert.ok(!all.some(({ slug }) => next.problemId === "planned-" + slug));
});

test("switching away from familiar Arrays Easies checks the newly selected topic's own imports", () => {
  const easies = CATALOG.filter((p) => p.topic === "Arrays and Hashing" && p.difficulty === "Easy" && !p.extended);
  const slugs = [...easies.map((p) => p.slug), "valid-palindrome", "3sum", "container-with-most-water"];
  const imports = slugs.map((slug) => ({ slug, lastSubmitted: TODAY, lastAccepted: true }));
  const trees = problem("invert-binary-tree", [{ ...grade("2026-12-02", "green"), assistance: "none", solutionQuality: "expected" }]);
  const next = engine.recommendNextRepV4({ ...input([trees], imports), studyListScope: "auto" });
  assert.equal(next.public.difficulty, "Medium");
  assert.ok(next.private.reasonCodes.includes("import-medium-assessment"));
  assert.ok(CATALOG.some((p) => p.topic === "Two Pointers" && "planned-" + p.slug === next.public.problemId));
  assert.ok(!slugs.includes(next.public.problemId.replace(/^planned-/, "")));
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
