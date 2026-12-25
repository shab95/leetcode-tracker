const assert = require("node:assert/strict");
const test = require("node:test");

const engine = require("../recommendation-engine.js");
const kinds = require("../data/problem-kinds.js");
const { loadStudyCatalog } = require("../study-catalog.js");

const CATALOG = loadStudyCatalog().catalog;
const TODAY = "2026-12-03";
const NOW = `${TODAY}T18:00:00.000Z`;
const free = CATALOG.filter((plan) => !plan.premium);
const core = free.filter((plan) => !plan.extended);
const day = (offset, from = TODAY) => new Date(Date.parse(`${from}T12:00:00Z`) + offset * 86400000).toISOString().slice(0, 10);

function input(problems, imports, extra = {}) {
  return {
    today: TODAY, now: NOW, catalog: CATALOG, useImportExposure: true, memoryChecks: true, openOutsidePicks: true,
    studyListScope: "auto", v4LaunchDate: "",
    state: { version: 5, problems, leetcodeImportHistory: imports }, ...extra,
  };
}
const accepted = (slug, date, wasAccepted = true) => ({ slug, submissions: [{ date, accepted: wasAccepted }] });
function graded(plan, date, grade = "green", more = {}) {
  return {
    ...plan, id: `tracked-${plan.slug}`, titleSlug: plan.slug,
    reviewHistory: [{
      date, grade, occurredAt: `${date}T15:00:00.000Z`, solutionQuality: grade === "green" ? "expected" : "not-applicable",
      assistance: "none", ...(grade === "green" ? {} : { blocker: "implementation" }), ...more,
    }],
  };
}
// Clean Easies: they retire, so they never leave a review waiting.
const easies = core.filter((plan) => plan.difficulty === "Easy" && kinds.kindFor(plan.slug) !== "drill");
const reps = (count, more = () => ({})) => easies.slice(0, count).map((plan, index) => graded(plan, day(index - count), "green", more(index)));
const mediums = (topic) => core.filter((plan) => plan.topic === topic && plan.difficulty === "Medium" && kinds.kindFor(plan.slug) !== "basic").map((plan) => plan.slug);
const pick = (...args) => engine.recommendNextRepV4(input(...args));
const slugOf = (result) => result.public.problemId.replace(/^planned-/, "");
const isCheck = (result) => result.private.taskType === "memory-check";
const tree = mediums("Trees")[0];

test("a check waits for nine other reps and is off unless asked for", () => {
  const imports = [accepted(tree, "2024-05-01")];
  assert.equal(isCheck(pick([], imports)), false);
  assert.equal(isCheck(pick(reps(8), imports)), false);
  const check = pick(reps(9), imports);
  assert.equal(slugOf(check), tree);
  assert.equal(check.private.taskType, "memory-check");
  assert.equal(check.private.v4Lane, "memory");
  assert.equal(isCheck(pick(reps(9), imports, { memoryChecks: false })), false);
  assert.equal(isCheck(pick(reps(9), imports, { useImportExposure: false })), false);
  const last = (index) => index === 0 ? { taskType: "memory-check" } : {};
  assert.equal(isCheck(pick(reps(9, last), imports)), false);
  assert.equal(isCheck(pick(reps(10, last), imports)), true);
});

test("only old accepted Mediums and Easy drills with no grade qualify", () => {
  const check = (rows, problems = reps(9)) => isCheck(pick(problems, rows));
  assert.equal(check([accepted(tree, day(-60))]), true);
  assert.equal(check([accepted(tree, day(-59))]), false);
  assert.equal(check([accepted(tree, "2024-05-01", false)]), false);
  // A recent failed try means it isn't an old memory any more.
  assert.equal(check([{ slug: tree, submissions: [{ date: "2024-05-01", accepted: true }, { date: day(-5), accepted: false }] }]), false);
  const hard = core.find((plan) => plan.difficulty === "Hard").slug;
  assert.equal(check([accepted(hard, "2024-05-01")]), false);
  assert.equal(check([accepted(easies[20].slug, "2024-05-01")]), false);
  const easyDrill = core.find((plan) => plan.difficulty === "Easy" && kinds.kindFor(plan.slug) === "drill").slug;
  assert.equal(check([accepted(easyDrill, "2024-05-01")]), true);
  const premium = CATALOG.find((plan) => plan.premium && plan.difficulty === "Medium").slug;
  assert.equal(check([accepted(premium, "2024-05-01")]), false);
  const gradedTree = graded(CATALOG.find((plan) => plan.slug === tree), day(-30));
  assert.equal(check([accepted(tree, "2024-05-01")], [...reps(9), gradedTree]), false);
});

test("a problem outside the study lists can be checked, but not past the reviewed-only switch or a fixed list", () => {
  const outside = free.filter((plan) => plan.extended && plan.difficulty === "Medium").at(-1).slug;
  const rows = [accepted(outside, "2024-05-01")];
  assert.equal(slugOf(pick(reps(9), rows)), outside);
  assert.equal(isCheck(pick(reps(9), rows, { openOutsidePicks: false })), false);
  const notBlind = core.find((plan) => plan.difficulty === "Medium" && !plan.listMemberships.includes("blind75") && kinds.kindFor(plan.slug) === "pattern").slug;
  assert.equal(isCheck(pick(reps(9), [accepted(notBlind, "2024-05-01")], { studyListScope: "blind75" })), false);
});

test("the oldest solve comes first, then other topics take turns, and two clean checks rest a topic", () => {
  const trees = mediums("Trees");
  const [graph] = mediums("Graphs");
  const rows = [accepted(trees[1], "2023-01-01"), accepted(trees[0], "2022-01-01"), accepted(trees[2], "2023-06-01"), accepted(graph, "2025-01-01")];
  assert.equal(slugOf(pick(reps(9), rows)), trees[0]);
  const plan = (slug) => CATALOG.find((item) => item.slug === slug);
  const first = graded(plan(trees[0]), day(-40), "green", { taskType: "memory-check" });
  assert.equal(slugOf(pick([first, ...reps(9)], rows)), graph);
  const treesOnly = rows.slice(0, 3);
  assert.equal(slugOf(pick([first, ...reps(9)], treesOnly)), trees[1]);
  const second = graded(plan(trees[1]), day(-30), "green", { taskType: "memory-check" });
  assert.equal(isCheck(pick([first, second, ...reps(9)], treesOnly)), false);
  const missed = graded(plan(trees[1]), day(-30), "yellow", { taskType: "memory-check", assistance: "hint", blocker: "wrong-approach" });
  assert.equal(slugOf(pick([first, missed, ...reps(19)], treesOnly)), trees[2]);
});

test("a check never follows another review, and a due miss goes first until twenty reps have passed", () => {
  const rows = [accepted(tree, "2024-05-01")];
  const redone = reps(9);
  redone[0].reviewHistory.push({ ...redone[0].reviewHistory[0], date: TODAY, occurredAt: `${TODAY}T10:00:00.000Z` });
  assert.equal(isCheck(pick(redone, rows)), false);
  const miss = graded(core.find((plan) => plan.topic === "Graphs" && plan.difficulty === "Medium"), day(-60), "red");
  assert.equal(pick([miss, ...reps(9)], rows).private.v4Lane === "memory", false);
  assert.equal(isCheck(pick([miss, ...reps(17)], rows)), false);
  assert.equal(isCheck(pick([miss, ...reps(18)], rows)), true);
});

test("a long list of due misses slows checks down but does not shut them out", () => {
  const rows = [accepted(tree, "2024-05-01")];
  const others = core.filter((plan) => plan.difficulty === "Medium" && plan.slug !== tree);
  const misses = others.slice(0, 30).map((plan) => graded(plan, day(-90), "red"));
  const last = (index) => index === 0 ? { taskType: "memory-check" } : {};
  assert.equal(isCheck(pick([...misses, ...reps(19, last)], rows)), false);
  assert.equal(isCheck(pick([...misses, ...reps(20, last)], rows)), true);
});

test("skipping a check or asking for something else does not bring another old problem", () => {
  const rows = mediums("Trees").slice(0, 3).map((slug) => accepted(slug, "2024-05-01"));
  const check = pick(reps(9), rows);
  assert.ok(isCheck(check));
  const id = check.public.problemId;
  for (const extra of [{ skippedProblemIds: [id] }, { tooEasyProblemId: id }, { rotateAwayFromProblemId: id }]) {
    assert.equal(isCheck(pick(reps(9), rows, extra)), false);
  }
});

test("a check on screen or started stays a check after a reload", () => {
  const outside = free.filter((plan) => plan.extended && plan.difficulty === "Medium").at(-1).slug;
  for (const slug of [tree, outside]) {
    const rows = [accepted(slug, "2024-05-01"), accepted(mediums("Graphs")[0], "2023-05-01")];
    for (const resumingAttempt of [false, true]) {
      const kept = pick(reps(9), rows, { pinnedProblemId: `planned-${slug}`, resumingAttempt });
      assert.equal(slugOf(kept), slug);
      assert.ok(isCheck(kept));
    }
  }
  const other = pick(reps(9), [accepted(tree, "2024-05-01")], { pinnedProblemId: "planned-two-sum-ii-input-array-is-sorted" });
  assert.notEqual(slugOf(other), tree);
});

test("a clean check returns in four months, a miss follows the normal redo, and neither happens before a grade", () => {
  const plan = CATALOG.find((item) => item.slug === tree);
  const rows = [accepted(tree, "2024-05-01")];
  const dueAfter = (...args) => engine.v4DueDates(input([graded(plan, ...args)], rows))[`tracked-${tree}`].dueDate;
  assert.equal(dueAfter("2026-12-01", "green", { taskType: "memory-check" }), day(120, "2026-12-01"));
  assert.equal(dueAfter("2026-12-01", "green"), day(60, "2026-12-01"));
  assert.equal(dueAfter("2026-12-01", "red", { taskType: "memory-check" }), dueAfter("2026-12-01", "red"));
  assert.deepEqual(engine.v4DueDates(input([], rows)), {});
});

test("a clean check does not clear the follow-up another miss in the topic is waiting for", () => {
  const [missSlug, checkSlug] = mediums("Trees");
  const plan = (slug) => CATALOG.find((item) => item.slug === slug);
  const miss = graded(plan(missSlug), day(-3), "red", { blocker: "wrong-approach" });
  const after = (more) => pick([miss, graded(plan(checkSlug), day(-1), "green", more)], [accepted(checkSlug, "2024-05-01")], { memoryChecks: false });
  assert.ok(after({ taskType: "memory-check" }).private.reasonCodes.includes("sibling-after-miss"));
  assert.ok(!after({ taskType: "learn" }).private.reasonCodes.includes("sibling-after-miss"));
});
