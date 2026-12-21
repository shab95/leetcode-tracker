const assert = require("node:assert/strict");
const test = require("node:test");
const P = require("../tools/catalog-pipeline.js");

const label = (slug, extra = {}) => ({
  slug, labeler: "a", recognized: true,
  topic: { value: "Trees", confidence: "high" }, technique: { value: "tree-dfs", confidence: "high" },
  kind: { value: "pattern", confidence: "high" },
  approach: { label: "DFS", time: "O(n)", space: "O(h)", confidence: "high" }, relation: null, ...extra,
});

test("the first batch is free Easy and Medium outside problems with the hand-picked thin topics", () => {
  const batch = P.firstBatch();
  assert.ok(batch.length >= 250 && batch.length <= 300, String(batch.length));
  assert.equal(new Set(batch.map((row) => row.slug)).size, batch.length);
  for (const slug of [...P.HAND_PICKED.Intervals, ...P.HAND_PICKED["Advanced Graphs"]]) assert.ok(batch.some((row) => row.slug === slug), slug);
  assert.ok(!batch.some((row) => row.slug === "divide-intervals-into-minimum-number-of-groups"));
});

test("checks catch values off the fixed lists, missing confidence and impossible relations", () => {
  const { errors } = P.check([
    label("symmetric-tree"),
    label("path-sum-iii", { technique: { value: "made-up", confidence: "high" } }),
    label("sort-list", { approach: { label: "x", time: "fast", space: "O(1)" } }),
    label("find-the-smallest-divisor-given-a-threshold", { technique: { value: "binary-search", confidence: "high" },
      relation: { type: "equivalent", to: "koko-eating-bananas", confidence: "high" } }),
    label("move-zeroes", { relation: { type: "variant", to: "sort-list", confidence: "high" } }),
  ]);
  assert.ok(!errors.some((line) => line.startsWith("symmetric-tree")));
  assert.ok(errors.some((line) => line.startsWith("path-sum-iii") && line.includes("technique")));
  assert.ok(errors.some((line) => line.startsWith("sort-list") && line.includes("big-O")));
  assert.ok(errors.some((line) => line.startsWith("sort-list") && line.includes("confidence")));
  assert.ok(errors.some((line) => line.includes("equivalent to koko-eating-bananas but a different technique")));
  assert.ok(errors.some((line) => line.startsWith("move-zeroes") && line.includes("study-list")));
});

test("a quadratic answer fails when the constraints allow 10^5 inputs", () => {
  assert.equal(P.constraintBound({ content: "<li><code>1 &lt;= nums.length &lt;= 10<sup>5</sup></code></li>".replace(/<sup>/g, "^").replace(/<\/sup>/g, "") }), 100000);
  assert.equal(P.timeRank("O(n^2)"), 4);
  assert.equal(P.timeRank("O(n log n)"), 3);
  assert.equal(P.timeRank("O(n)"), 2);
});

test("only fields both labelers agree on, with no low confidence, are accepted", () => {
  const a = [label("symmetric-tree"), label("path-sum-iii"), label("sort-list", { kind: { value: "pattern", confidence: "low" } })];
  const b = [label("symmetric-tree", { labeler: "b" }), label("path-sum-iii", { labeler: "b", technique: { value: "prefix-sum", confidence: "high" } }),
    label("sort-list", { labeler: "b" })];
  const { accepted, queue } = P.merge(a, b);
  assert.deepEqual(accepted.map((row) => row.slug), ["symmetric-tree"]);
  assert.deepEqual(queue.map((row) => row.slug).sort(), ["path-sum-iii", "sort-list"]);
});

test("scoring against the curated holdout is perfect for the curated answers themselves", () => {
  const { describe } = require("../data/practice-patterns");
  const kinds = require("../data/problem-kinds").BY_SLUG;
  const { getApproachLadder } = require("../data/approach-ladders");
  const { catalog } = require("../study-catalog").loadStudyCatalog();
  const labels = P.holdout().map(({ slug }) => {
    const plan = catalog.find((item) => item.slug === slug);
    const expected = getApproachLadder(slug).find((entry) => entry.isExpected);
    return label(slug, { topic: { value: plan.topic, confidence: "high" }, technique: { value: describe(plan).id, confidence: "high" },
      kind: { value: kinds[slug], confidence: "high" },
      approach: { label: expected.label, time: expected.timeComplexity, space: expected.spaceComplexity, confidence: "high" } });
  });
  assert.equal(labels.length, 277);
  const { fields } = P.score(labels);
  for (const [name, [right, total]] of Object.entries(fields)) assert.equal(right, total, name);
  assert.equal(P.check(labels).errors.length, 0);
});
