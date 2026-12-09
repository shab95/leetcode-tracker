const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const { isReady } = require("../hard-learning-paths.js");
const { loadStudyCatalog } = require("../study-catalog.js");

const catalog = loadStudyCatalog().catalog;
const nc150 = new Map(catalog.filter((item) => item.listMemberships.includes("neetcode150"))
  .map((item) => [item.slug, item]));

// Pin the pedagogical choices independently of the selector. Trying every NC150 pair
// checks same-group pairs, repeated titles, irrelevant titles, and all difficulty levels.
const routes = [
  ["reverse-nodes-in-k-group", ["reorder-list"], ["remove-nth-node-from-end-of-list"]],
  ["swim-in-rising-water", ["network-delay-time", "min-cost-to-connect-all-points"], ["pacific-atlantic-water-flow", "walls-and-gates"]],
  ["longest-increasing-path-in-a-matrix", ["max-area-of-island", "pacific-atlantic-water-flow"], ["course-schedule", "course-schedule-ii"]],
  ["distinct-subsequences", ["longest-common-subsequence", "edit-distance"], ["target-sum", "coin-change-ii"]],
  ["minimum-interval-to-include-each-query", ["merge-intervals", "non-overlapping-intervals"], ["meeting-rooms-ii"]],
  ["reconstruct-itinerary", ["course-schedule", "course-schedule-ii"], ["clone-graph"]],
  ["burst-balloons", ["edit-distance", "longest-common-subsequence"], ["palindrome-partitioning"]],
];

for (const [hard, firstGroup, secondGroup] of routes) {
  test(`${hard} accepts exactly its cross-group Medium pairs in NeetCode 150`, () => {
    assert.equal(nc150.get(hard)?.difficulty, "Hard");
    for (const slug of [...firstGroup, ...secondGroup]) assert.equal(nc150.get(slug)?.difficulty, "Medium", slug);
    assert.ok(firstGroup.every((slug) => !secondGroup.includes(slug)));

    const slugs = [...nc150.keys()];
    for (let index = 0; index < slugs.length; index++) {
      const a = slugs[index];
      for (let other = index; other < slugs.length; other++) {
        const b = slugs[other];
        const expected = (firstGroup.includes(a) && secondGroup.includes(b)) ||
          (firstGroup.includes(b) && secondGroup.includes(a));
        assert.equal(isReady(hard, new Set([a, b])), expected, `${a} + ${b}`);
      }
    }
  });
}

test("catalog titles outside the seven paths and custom slugs have no foundation override", () => {
  const targets = new Set(routes.map(([hard]) => hard));
  const allMediums = new Set(catalog.filter((item) => item.difficulty === "Medium").map((item) => item.slug));
  for (const { slug } of catalog) assert.equal(isReady(slug, allMediums), targets.has(slug), slug);
  for (const slug of ["my-custom-hard", "toString", "__proto__", null]) assert.equal(isReady(slug, allMediums), false);
});

test("missing evidence and out-of-scope lookalikes leave a route closed", () => {
  const hard = "reverse-nodes-in-k-group";
  for (const value of [undefined, null, [], new Set(), new Set(["linked-list"]), new Set(["reverse-linked-list-ii", "reorder-list"])]) {
    assert.equal(isReady(hard, value), false);
  }
  const sufficient = new Set(["extra-title", "remove-nth-node-from-end-of-list", "reorder-list"]);
  const before = [...sufficient];
  assert.equal(isReady(hard, sufficient), true);
  assert.deepEqual([...sufficient], before);
});

test("the browser script provides the same selector with no module loader", () => {
  const context = { window: {} };
  vm.runInNewContext(readFileSync(require.resolve("../hard-learning-paths.js"), "utf8"), context);
  const evidence = new Set(["clone-graph", "course-schedule-ii"]);
  assert.equal(context.window.HardLearningPaths.isReady("reconstruct-itinerary", evidence), true);
  assert.equal(context.window.HardLearningPaths.isReady("burst-balloons", evidence), false);
});
