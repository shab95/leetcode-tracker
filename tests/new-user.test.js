const assert = require("node:assert/strict");
const test = require("node:test");

const setup = require("../new-user.js");
const engine = require("../recommendation-engine.js");
const { loadStudyCatalog } = require("../study-catalog.js");

const TODAY = "2026-12-30";

test("a dated plan counts to the interview and an undated one runs eight weeks", () => {
  const dated = setup.plan({ goal: "dated", targetDate: "2027-02-24", weeklyTarget: 5 }, TODAY);
  assert.deepEqual([dated.total, dated.daysLeft, dated.low, dated.high, dated.hours], [40, 56, 22, 32, 2.5]);
  assert.equal(dated.studyList, "");
  const undated = setup.plan({ goal: "sharp", targetDate: "2027-01-05", weeklyTarget: 3 }, TODAY);
  assert.deepEqual([undated.total, undated.daysLeft, undated.days], [24, null, 56]);
});

test("a short runway uses Blind 75, a long one stops at twelve weeks", () => {
  assert.equal(setup.plan({ goal: "dated", targetDate: "2027-02-09" }, TODAY).studyList, "blind75");
  assert.equal(setup.plan({ goal: "dated", targetDate: "2027-02-10" }, TODAY).studyList, "");
  const long = setup.plan({ goal: "dated", targetDate: "2027-12-30", weeklyTarget: 10 }, TODAY);
  assert.deepEqual([long.total, long.capped], [120, true]);
  assert.equal(setup.plan({ goal: "dated", targetDate: "2026-12-31", weeklyTarget: 1 }, TODAY).total, 1);
});

test("missing answers and damaged saved answers never invent numbers", () => {
  assert.equal(setup.plan({}, TODAY).total, 0);
  assert.equal(setup.normalize(null), null);
  assert.deepEqual(setup.normalize({ goal: "dated", targetDate: "2027-02-31", weeklyTarget: 900, mediumTopics: "x", experience: 4 }),
    { experience: "", goal: "dated", targetDate: "", weeklyTarget: 0, mediumTopics: [], completedAt: "" });
});

test("the countdown disappears after the interview", () => {
  const on = (targetDate) => setup.countdown({ goal: "dated", targetDate }, TODAY);
  assert.deepEqual([on("2027-01-22"), on("2026-12-31"), on(TODAY), on("2026-12-29")],
    ["Interview in 23 days", "Interview tomorrow", "Interview today", ""]);
  assert.match(setup.summary({ goal: "dated", targetDate: "2027-02-22", weeklyTarget: 1 }, TODAY), /^Interview on .+ · 1 problem a week$/);
});

const CATALOG = loadStudyCatalog().catalog;
const pick = (mediumTopics, problems = []) => engine.recommendNextRepV4({
  today: TODAY, now: `${TODAY}T18:00:00.000Z`, catalog: CATALOG, useImportExposure: false, studyListScope: "auto", v4LaunchDate: "",
  state: { version: 5, problems, trainingProfile: { setup: { mediumTopics } } },
});

test("a topic someone can solve a Medium in starts there, until the first grade", () => {
  assert.equal(pick([]).public.difficulty, "Easy");
  assert.equal(pick(["trees"]).public.difficulty, "Easy");
  const medium = pick(["arrays-and-hashing"]);
  assert.equal(medium.public.difficulty, "Medium");
  assert.ok(medium.private.reasonCodes.includes("self-rated-medium"));
  const plan = CATALOG.find((item) => item.slug === "two-sum");
  const graded = pick(["arrays-and-hashing"], [{ ...plan, id: "p", titleSlug: plan.slug,
    reviewHistory: [{ date: TODAY, occurredAt: `${TODAY}T15:00:00.000Z`, grade: "red", blocker: "implementation" }] }]);
  assert.ok(!graded.private.reasonCodes.includes("self-rated-medium"));
});
