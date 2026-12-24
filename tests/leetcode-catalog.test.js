const assert = require("node:assert/strict");
const test = require("node:test");

const engine = require("../recommendation-engine.js");
const { loadStudyCatalog } = require("../study-catalog.js");

const STUDY = loadStudyCatalog();
const CATALOG = STUDY.catalog;
const TODAY = "2026-12-03";
const NOW = `${TODAY}T18:00:00.000Z`;
const TOPICS = new Set(CATALOG.filter((item) => item.listMemberships.includes("neetcode250")).map((item) => item.topic));

function daysBefore(days) {
  const date = new Date(`${TODAY}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

function grade(date, value, extra = {}) {
  return {
    id: `${date}-${value}-${Math.random().toString(36).slice(2, 7)}`,
    date, occurredAt: `${date}T15:00:00.000Z`, grade: value,
    assistance: value === "green" ? "none" : "hint",
    solutionQuality: value === "green" ? "expected" : "suboptimal",
    ...extra,
  };
}

function problem(slug, reviewHistory, overrides = {}) {
  const plan = STUDY.match({ titleSlug: slug });
  assert.ok(plan, `catalog has ${slug}`);
  return {
    id: slug, title: plan.title, titleSlug: slug, url: plan.url, difficulty: plan.difficulty, topic: plan.topic,
    listMemberships: plan.listMemberships, stage: 1, nextReview: "", reviewHistory, ...overrides,
  };
}

function recommend(problems, scope = "neetcode250") {
  return engine.recommendNextRepV4({
    today: TODAY, now: NOW, catalog: CATALOG, studyListScope: scope, v4LaunchDate: "",
    state: { version: 5, trainingProfile: { studyListScope: scope }, problems },
  });
}

test("the full catalog adds the LeetCode problems with only public metadata", () => {
  const extended = CATALOG.filter((item) => item.extended);
  assert.ok(extended.length > 3300, `${extended.length} extra problems`);
  assert.ok(extended.filter((item) => item.premium).length > 400, "premium problems are included and marked");
  assert.equal(CATALOG.filter((item) => !item.extended).length, 250);
  const allowed = new Set(["number", "title", "slug", "difficulty", "topic", "tags", "likes", "popularityRank", "url", "listMemberships", "listOrders", "extended", "premium"]);
  for (const item of extended) {
    assert.deepEqual(Object.keys(item).filter((key) => !allowed.has(key)), [], item.slug);
    assert.ok(["Easy", "Medium", "Hard"].includes(item.difficulty), item.slug);
    assert.ok(TOPICS.has(item.topic), `${item.slug} topic ${item.topic}`);
    assert.deepEqual(item.listMemberships, []);
    assert.match(item.url, /^https:\/\/leetcode\.com\/problems\/[a-z0-9-]+\/$/);
  }
  // Slugs are unique, so imported submissions attach by slug.
  assert.equal(new Set(CATALOG.map((item) => item.slug)).size, CATALOG.length);
});

test("study-list problems keep their own topic and difficulty and gain LeetCode metadata", () => {
  const twoSum = STUDY.match({ titleSlug: "two-sum" });
  assert.equal(twoSum.topic, "Arrays and Hashing");
  assert.deepEqual(twoSum.listMemberships, ["blind75", "neetcode150", "neetcode250"]);
  assert.equal(twoSum.number, 1);
  assert.ok(twoSum.likes > 0 && twoSum.popularityRank > 0);
  assert.ok(!twoSum.extended);
  // Full-catalog problems are not in a study list, so they still count as "Other" for list stats.
  assert.deepEqual(STUDY.membershipsFor({ titleSlug: "fizz-buzz" }), []);
  assert.equal(STUDY.match({ titleSlug: "fizz-buzz" })?.extended, true);
});

test("v4 keeps the study list as the core path while it has new problems", () => {
  const result = recommend([]);
  assert.ok(STUDY.match({ titleSlug: result.public.problemId.replace(/^planned-/, "") }).listMemberships.includes("neetcode250"));
  assert.ok(!result.private.reasonCodes.includes("v4-overflow"));
  for (const scope of ["auto", "all", "blind75"]) {
    const pick = recommend([], scope);
    assert.ok(!pick.private.reasonCodes.includes("v4-overflow"), scope);
  }
});

const REVIEW = require("../data/catalog-review.js");
const pickOf = (result) => STUDY.match({ titleSlug: result.public.problemId.replace(/^planned-/, "") });
// Every study-list title in a topic is graded; three shaky topics keep new topics closed.
function finishTopic(topic) {
  const shaky = { "valid-palindrome": "Two Pointers", "best-time-to-buy-and-sell-stock": "Sliding Window",
    "search-a-2d-matrix": "Binary Search", "min-stack": "Stack" };
  const finished = CATALOG.filter((item) => !item.extended && item.topic === topic)
    .map((item, index) => problem(item.slug, [grade(daysBefore(58 - index), "green")]));
  return [...finished, ...Object.keys(shaky).filter((slug) => shaky[slug] !== topic).slice(0, 3)
    .map((slug) => problem(slug, [grade(daysBefore(1), "yellow", { blocker: "implementation" })]))];
}

test("a finished topic gets the most liked reviewed outside problem", () => {
  const result = recommend(finishTopic("Trees"), "auto");
  const pick = pickOf(result);
  assert.equal(pick.extended, true);
  assert.equal(pick.topic, "Trees");
  assert.ok(result.private.reasonCodes.includes("v4-overflow"));
  assert.equal(result.public.curriculumList, undefined);
  const reviewed = CATALOG.filter((item) => item.extended && REVIEW.canRecommend(item) && item.topic === "Trees" && item.difficulty === pick.difficulty);
  assert.equal(pick.slug, reviewed.sort((a, b) => a.popularityRank - b.popularityRank)[0].slug);
});

test("a finished topic without reviewed outside problems brings back a solved one", () => {
  assert.ok(!CATALOG.some((item) => item.topic === "Tries" && REVIEW.canRecommend(item)));
  const result = recommend(finishTopic("Tries"), "auto");
  assert.ok(!pickOf(result).extended);
  assert.ok(!result.private.rankedCandidates.some((item) => STUDY.match({ titleSlug: String(item.problemId || item.id || "").replace(/^(planned|tracked)-/, "") })?.extended));
});

test("with open outside picks, a finished topic still gets any popular outside problem", () => {
  const input = { today: TODAY, now: NOW, catalog: CATALOG, v4LaunchDate: "", state: { version: 5, problems: finishTopic("Tries") } };
  const open = engine.recommendNextRepV4({ ...input, studyListScope: "auto", openOutsidePicks: true });
  assert.ok(open.private.reasonCodes.includes("v4-overflow"));
  assert.ok(!engine.recommendNextRepV4({ ...input, studyListScope: "auto" }).private.reasonCodes.includes("v4-overflow"));
});

test("a fixed study list never pulls in outside problems", () => {
  for (const scope of ["blind75", "neetcode150", "neetcode250"]) {
    assert.ok(!recommend(finishTopic("Trees"), scope).private.reasonCodes.includes("v4-overflow"), scope);
  }
});

test("an outside pick already on screen survives, even if it isn't reviewed", () => {
  const plan = CATALOG.find((item) => item.extended && item.topic === "Tries" && !item.premium && !REVIEW.canRecommend(item));
  const result = engine.recommendNextRepV4({
    today: TODAY, now: NOW, catalog: CATALOG, studyListScope: "auto", v4LaunchDate: "", pinnedProblemId: `planned-${plan.slug}`,
    state: { version: 5, problems: finishTopic("Tries") },
  });
  assert.equal(result.public.problemId, `planned-${plan.slug}`);
});

test("finishing every study-list problem never leaves Practice empty or offers an unreviewed problem", () => {
  const problems = CATALOG.filter((item) => !item.extended)
    .map((item, index) => problem(item.slug, [grade(daysBefore(55 - (index % 10)), "green")]));
  const seen = new Set();
  for (let index = 0; index < 40; index += 1) {
    const result = engine.recommendNextRepV4({
      today: TODAY, now: NOW, catalog: CATALOG, studyListScope: "auto", v4LaunchDate: "",
      excludedProblemIds: [...seen], state: { version: 5, problems },
    });
    if (index < 24) assert.ok(result.public, `pick ${index}`);
    if (!result.public) break;
    const plan = STUDY.match({ titleSlug: result.public.problemId.replace(/^(planned|tracked)-/, ""), title: result.public.title });
    if (plan.extended) assert.ok(REVIEW.canRecommend(plan), plan.slug);
    seen.add(result.public.problemId);
  }
});

test("review records match the catalog and carry the labels a recommendation needs", () => {
  const patterns = require("../data/practice-patterns");
  const kinds = require("../data/problem-kinds");
  const { getApproachLadder } = require("../data/approach-ladders");
  for (const slug of Object.keys(REVIEW.RECORDS)) {
    const plan = CATALOG.find((item) => item.slug === slug);
    const review = REVIEW.reviewFor(slug);
    assert.equal(plan?.extended, true, slug);
    assert.equal(review.topic, plan.topic, slug);
    assert.equal(patterns.describe(plan).source, "curated", slug);
    assert.ok(kinds.BY_SLUG[slug], slug);
    assert.ok(getApproachLadder(slug).some((row) => row.isExpected && row.timeComplexity && row.spaceComplexity), slug);
    assert.ok(review.batch && /^\d{4}-\d{2}-\d{2}$/.test(review.reviewedOn), slug);
    if (review.relation) {
      assert.ok(REVIEW.RELATIONS.includes(review.relation.type), slug);
      assert.equal(CATALOG.find((item) => item.slug === review.relation.to)?.extended, undefined, slug);
    }
  }
  assert.equal(REVIEW.canRecommend({ slug: "toString", difficulty: "Easy", topic: "Trees" }), false);
});

test("premium problems are only picked as new ones with the LeetCode Premium setting on", () => {
  // NeetCode 250's premium problems are marked too.
  assert.equal(STUDY.match({ titleSlug: "meeting-rooms" }).premium, true);
  assert.equal(STUDY.match({ titleSlug: "two-sum" }).premium, false);
  const finished = CATALOG.filter((item) => item.listMemberships.includes("neetcode250") && !item.premium)
    .map((item, index) => problem(item.slug, [grade(daysBefore(300 - (index % 200)), "green")]));
  const run = (leetcodePremium) => engine.recommendNextRepV4({
    today: TODAY, now: NOW, catalog: CATALOG, studyListScope: "neetcode250", v4LaunchDate: "",
    state: { version: 5, trainingProfile: { studyListScope: "neetcode250", leetcodePremium }, problems: finished },
  });
  const isPremium = (result) => Boolean(STUDY.match({ titleSlug: result.public.problemId.replace(/^planned-/, "") })?.premium);
  const premiumIds = (result) => result.private.rankedCandidates.filter((item) => STUDY.match({ titleSlug: String(item.problemId || item.id || "").replace(/^planned-/, "") })?.premium);
  const off = run(false);
  assert.ok(!isPremium(off), "no premium pick without Premium");
  assert.equal(premiumIds(off).length, 0);
  const on = run(true);
  assert.ok(premiumIds(on).length > 0 || isPremium(on), "premium problems are candidates with Premium");
  // Without Premium, a premium problem you've practiced is left out too, reviews included; its
  // history is kept and the review comes back when the setting is turned on.
  const missed = problem("meeting-rooms", [grade(daysBefore(30), "red", { blocker: "wrong-approach" })], { stage: 0 });
  const input = (leetcodePremium) => ({
    today: TODAY, now: NOW, catalog: CATALOG, studyListScope: "neetcode250", v4LaunchDate: "",
    state: { version: 5, trainingProfile: { studyListScope: "neetcode250", leetcodePremium }, problems: [missed] },
  });
  assert.notEqual(engine.recommendNextRepV4(input(false)).public.problemId, "meeting-rooms");
  assert.equal(engine.v4DueDates(input(false))["meeting-rooms"], undefined);
  assert.equal(engine.recommendNextRepV4(input(true)).public.problemId, "meeting-rooms");
  assert.ok(engine.v4DueDates(input(true))["meeting-rooms"]?.dueDate);
});

test("a started full-catalog problem is reviewed like any other, even in a study-list scope", () => {
  const missed = problem("fizz-buzz", [grade(daysBefore(30), "red", { blocker: "wrong-approach" })], { stage: 0 });
  const dates = engine.v4DueDates({ today: TODAY, now: NOW, catalog: CATALOG, studyListScope: "neetcode250", v4LaunchDate: "",
    state: { version: 5, trainingProfile: { studyListScope: "neetcode250" }, problems: [missed] } });
  assert.ok(dates["fizz-buzz"]?.dueDate, "fizz-buzz is scheduled");
  const result = recommend([missed]);
  assert.equal(result.public.problemId, "fizz-buzz");
});

test("a recommendation over the full catalog stays fast", () => {
  const history = CATALOG.filter((item) => item.listMemberships.includes("neetcode250")).slice(0, 120)
    .map((item, index) => problem(item.slug, [grade(daysBefore(200 - index), index % 5 ? "green" : "yellow", { blocker: "implementation" })]));
  const started = Date.now();
  recommend(history, "auto");
  engine.v4DueDates({ today: TODAY, now: NOW, catalog: CATALOG, studyListScope: "auto", v4LaunchDate: "",
    state: { version: 5, trainingProfile: { studyListScope: "auto" }, problems: history } });
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 1500, `took ${elapsed} ms`);
});

test("every title has a traceable pattern classification and NC250 never uses a tag fallback", () => {
  const patterns = require("../data/practice-patterns");
  for (const plan of CATALOG) {
    const pattern = patterns.describe(plan);
    assert.ok(pattern.id && ["curated", "tag", "topic"].includes(pattern.source));
    if (!plan.extended) assert.equal(pattern.source, "curated", plan.slug);
    if (pattern.source === "topic") assert.equal(pattern.canUnlock, false);
  }
});
