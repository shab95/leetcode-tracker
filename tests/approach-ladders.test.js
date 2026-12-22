const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const vm = require("node:vm");

const ApproachLadders = require("../data/approach-ladders.js");
const { loadStudyCatalog } = require("../study-catalog.js");
const { APPROACH_TIERS } = require("../state-v5.js");

const CATALOG = loadStudyCatalog().catalog;

test("all NC250 titles and curated extensions have named approaches, practice kinds and complexities", () => {
  const patterns = require("../data/practice-patterns");
  const kinds = require("../data/problem-kinds");
  const catalog = CATALOG.filter((item) => !item.extended || patterns.describe(item).source === "curated");
  assert.equal(catalog.filter((item) => !item.extended).length, 250);
  assert.ok(catalog.filter((item) => item.extended).length >= 27);
  assert.deepEqual(Object.keys(ApproachLadders.LADDERS).sort(), catalog.map((item) => item.slug).sort());
  assert.deepEqual(Object.keys(kinds.BY_SLUG).sort(), Object.keys(ApproachLadders.LADDERS).sort());

  for (const item of catalog) {
    const ladder = ApproachLadders.getApproachLadder(item.slug);
    assert.ok(Array.isArray(ladder) && ladder.length >= 1, `missing ladder for ${item.slug}`);
    assert.ok(ladder.some((entry) => entry.isExpected), `missing interview approach for ${item.slug}`);
    const seenKeys = new Set();
    for (const entry of ladder) {
      assert.ok(APPROACH_TIERS.includes(entry.tier), `invalid tier ${entry.tier} on ${item.slug}`);
      assert.ok(!seenKeys.has(entry.tierKey), `duplicate tierKey ${entry.tierKey} on ${item.slug}`);
      seenKeys.add(entry.tierKey);
      assert.ok(entry.label.trim(), `missing approach label for ${item.slug}/${entry.tierKey}`);
      assert.ok(entry.timeComplexity.trim(), `missing time complexity for ${item.slug}/${entry.tierKey}`);
      assert.ok(entry.spaceComplexity.trim(), `missing space complexity for ${item.slug}/${entry.tierKey}`);
    }
  }
});

test("Longest Increasing Subsequence quadratic DP suggests O(n log n) Patience Sorting follow-up goal", () => {
  const ladder = ApproachLadders.getApproachLadder("longest-increasing-subsequence");
  const quad = ladder.find((e) => e.tier === "interview-optimal");
  assert.equal(quad.timeComplexity, "O(n^2)");
  const target = ApproachLadders.getSuggestedGoalTarget("longest-increasing-subsequence", quad.tier, quad.tierKey);
  assert.equal(target.targetTier, "stretch");
  assert.match(target.targetComplexity, /O\(n log n\)/);
  assert.match(target.label, /Patience/i);
  assert.match(target.techniqueHint, /tail|bisect/i);
});

test("standard solutions earn expected credit and space-optimized versions stay as follow-up goals", () => {
  for (const slug of ["longest-common-subsequence", "edit-distance", "unique-paths", "climbing-stairs", "house-robber"]) {
    const ladder = ApproachLadders.getApproachLadder(slug);
    const table = ladder.find((e) => e.tier === "interview-alternative");
    assert.ok(table && table.isExpected, `${slug} standard table should earn expected credit`);
    const goal = ApproachLadders.getSuggestedGoalTarget(slug, table.tier, table.tierKey);
    assert.equal(goal.targetTier, "interview-optimal", `${slug} should still offer the space-optimized version`);
  }
  for (const item of ApproachLadders.listCuratedProblems?.() || Object.keys(ApproachLadders.LADDERS).map((slug) => ({ slug }))) {
    const ladder = ApproachLadders.getApproachLadder(item.slug) || [];
    assert.ok(ladder.some((e) => e.tier === "interview-optimal"), `${item.slug} needs a standard interview solution`);
    for (const entry of ladder) assert.doesNotMatch(entry.spaceComplexity, /output/i, `${item.slug}/${entry.tierKey} counts output space`);
  }
});

test("two optimal solutions are allowed only when they trade time against space", () => {
  const { timeRank } = require("../tools/catalog-pipeline");
  for (const slug of Object.keys(ApproachLadders.LADDERS)) {
    const optimal = ApproachLadders.getOptimalSolutions(slug);
    for (const a of optimal) for (const b of optimal) {
      if (a === b) continue;
      const dt = Math.sign(timeRank(a.timeComplexity) - timeRank(b.timeComplexity));
      const ds = Math.sign(timeRank(a.spaceComplexity) - timeRank(b.spaceComplexity));
      assert.ok(dt * ds < 0 || (!dt && !ds), `${slug}: ${a.tierKey} and ${b.tierKey} are both optimal but one is better`);
    }
  }
  const ladder = [
    { tierKey: "brute", tier: "brute-force", label: "Pairs", timeComplexity: "O(n^2)", spaceComplexity: "O(1)" },
    { tierKey: "hash", tier: "interview-optimal", label: "Hash set", timeComplexity: "O(n)", spaceComplexity: "O(n)", isExpected: true },
    { tierKey: "sort", tier: "interview-optimal", label: "Sort in place", timeComplexity: "O(n log n)", spaceComplexity: "O(1)", isExpected: true },
  ];
  for (const slug of ["contains-duplicate", "longest-consecutive-sequence"]) {
    assert.deepEqual(ApproachLadders.getOptimalSolutions(slug).map((e) => e.tierKey).sort(), slug === "contains-duplicate" ? ["hashset", "sort"] : ["hashset-starts", "sort"]);
  }
  // Reaching one optimal solution counts as done: the other stays in the ladder but is not offered as a goal.
  assert.equal(ApproachLadders.suggestGoalFromLadder(ladder, "interview-optimal", "hash"), null);
  assert.equal(ApproachLadders.suggestGoalFromLadder(ladder, "interview-optimal", "sort"), null);
  assert.equal(ApproachLadders.suggestGoalFromLadder([...ladder, { tierKey: "alt", tier: "interview-alternative", label: "Bitset", timeComplexity: "O(n)", spaceComplexity: "O(n)" }], "interview-optimal", "hash"), null);
  const withStretch = [...ladder, { tierKey: "s", tier: "stretch", label: "Stretch", timeComplexity: "O(n)", spaceComplexity: "O(1)" }];
  assert.equal(ApproachLadders.suggestGoalFromLadder(withStretch, "interview-optimal", "hash").goalType, "stretch");
  assert.equal(ApproachLadders.getSuggestedGoalTarget("contains-duplicate", "interview-optimal", "hashset"), null);
  assert.equal(ApproachLadders.suggestGoalFromLadder(ladder, "brute-force", "brute").targetTier, "interview-optimal");
});

test("unlisted custom problems fall back cleanly without fabricated complexity claims", () => {
  assert.equal(ApproachLadders.getApproachLadder("my-custom-unlisted-problem"), null);
  const fallback = ApproachLadders.getFallbackLadder();
  assert.equal(fallback.length, 5);
  assert.equal(fallback.every((x) => x.timeComplexity === ""), true);
});

test("browser script exposes identical ApproachLadders global", () => {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(require.resolve("../catalog-memberships.js"), "utf8"), context);
  context.CatalogMemberships = context.window.CatalogMemberships;
  vm.runInNewContext(fs.readFileSync(require.resolve("../data/approach-ladders.js"), "utf8"), context);
  assert.ok(context.window.ApproachLadders.LADDERS["two-sum"]);
});
