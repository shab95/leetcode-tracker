const assert = require("node:assert/strict");
const test = require("node:test");
const P = require("../tools/catalog-pipeline");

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

test("fields both labelers agree on are settled; a resolver settles disputes only by siding with one", () => {
  const a = [label("symmetric-tree"), label("path-sum-iii"), label("sort-list", { kind: { value: "pattern", confidence: "low" } })];
  const b = [label("symmetric-tree", { labeler: "b", approach: { label: "DFS", time: "O(n)", space: "O(height)", confidence: "high" } }),
    label("path-sum-iii", { labeler: "b", technique: { value: "prefix-sum", confidence: "high" } }), label("sort-list", { labeler: "b" })];
  for (const row of a) row.labeler = "a";
  assert.deepEqual(P.disagreements(a, b).map((item) => [item.slug, item.fields]), [["path-sum-iii", ["technique"]], ["sort-list", ["kind"]]]);
  const resolver = [label("path-sum-iii", { labeler: "c", technique: { value: "prefix-sum", confidence: "high" } }),
    label("sort-list", { labeler: "c", kind: { value: "drill", confidence: "high" } })];
  const [tree, path, list] = P.combine(a, b, resolver);
  assert.equal(tree.fields.space.status, "agreed");
  assert.ok(tree.interpret && tree.recommendCandidate && !tree.needsPerson.length);
  assert.equal(path.fields.technique.status, "resolved");
  assert.equal(path.fields.technique.value, "prefix-sum");
  assert.deepEqual(Object.keys(path.fields.technique.sources), ["a", "b", "c"]);
  assert.equal(list.fields.kind.status, "unresolved");
  assert.deepEqual(list.needsPerson, ["kind"]);
  assert.ok(list.interpret && !list.recommendCandidate);
});

test("a disputed relation withholds transfer credit but not recommendation", () => {
  const a = [label("symmetric-tree", { labeler: "a", relation: null })];
  const b = [label("symmetric-tree", { labeler: "b", relation: { type: "variant", to: "same-tree", confidence: "medium" } })];
  const [tree] = P.combine(a, b, []);
  assert.equal(tree.fields.relation.status, "unresolved");
  assert.deepEqual(tree.needsPerson, ["relation"]);
  assert.ok(tree.recommendCandidate && !tree.transferEligible);
  const [verified] = P.combineVerified(a, b, []);
  assert.ok(verified.recommendCandidate && !verified.transferEligible);
});

test("packed files hold the guide, the study-list slugs and one line per problem, without curated answers", () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pack-"));
  const files = P.pack(["symmetric-tree", "path-sum-iii", "sort-list"], dir, new Map(), 2, "haiku");
  assert.deepEqual(files.map((item) => item.problems), [2, 1]);
  const text = fs.readFileSync(files[0].file, "utf8");
  assert.match(text, /Complexity conventions/);
  assert.match(text, /two-sum/);
  assert.match(text, /symmetric-tree \| Symmetric Tree \| Easy/);
  assert.doesNotMatch(text, /tree-dfs.*symmetric|Bottom-up merge sort/);
  fs.rmSync(dir, { recursive: true });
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

test("disagreements that describe two correct solutions are accepted together, not put to a person", () => {
  const sonnet = (slug, technique, time, space) => label(slug, { labeler: "sonnet", technique: { value: technique, confidence: "high" },
    approach: { label: technique, time, space, confidence: "high" } });
  const opus = (slug, technique, time, space) => ({ ...sonnet(slug, technique, time, space), labeler: "opus" });
  const primary = [
    sonnet("set-mismatch", "index-placement", "O(n)", "O(1)"),
    sonnet("max-sum-of-a-pair-with-equal-sum-of-digits", "complement-map", "O(n log M)", "O(1)"),
    sonnet("delete-operation-for-two-strings", "sequence-dp", "O(m * n)", "O(n)"),
    sonnet("find-the-winner-of-the-circular-game", "simulation", "O(n)", "O(1)"),
    sonnet("isomorphic-strings", "frequency-map", "O(n)", "O(1)"),
    sonnet("find-duplicate-subtrees", "tree-dp", "O(n)", "O(n)"),
  ];
  const verifier = [
    opus("set-mismatch", "frequency-map", "O(n)", "O(n)"),
    opus("max-sum-of-a-pair-with-equal-sum-of-digits", "frequency-map", "O(n)", "O(n)"),
    opus("delete-operation-for-two-strings", "sequence-dp", "O(m * n)", "O(m * n)"),
    opus("find-the-winner-of-the-circular-game", "simulation", "O(n * k)", "O(n)"),
    opus("isomorphic-strings", "string-scan", "O(n)", "O(1)"),
    opus("find-duplicate-subtrees", "tree-dfs", "O(n^2)", "O(n^2)"),
  ];
  const out = new Map(P.combineVerified(primary, verifier, []).map((row) => [row.slug, row]));
  const mismatch = out.get("set-mismatch");
  assert.equal(mismatch.solutionRelation, "dominates");
  assert.deepEqual(mismatch.solutions.map((s) => [s.technique, s.tier]), [["index-placement", "interview-optimal"], ["frequency-map", "interview-alternative"]]);
  assert.equal(mismatch.fields.technique.status, "multiple");
  assert.deepEqual(mismatch.needsPerson, []);
  assert.equal(mismatch.confirmSolutions, true);
  assert.deepEqual(out.get("max-sum-of-a-pair-with-equal-sum-of-digits").solutions.map((s) => s.tier), ["interview-optimal", "interview-optimal"]);
  assert.equal(out.get("delete-operation-for-two-strings").solutionRelation, "dp-variant");
  assert.equal(out.get("delete-operation-for-two-strings").solutions[1].space, "O(m * n)");
  assert.equal(out.get("isomorphic-strings").solutionRelation, "equivalent");
  assert.equal(out.get("find-duplicate-subtrees").solutions[1].tier, "better-than-brute");
  const winner = out.get("find-the-winner-of-the-circular-game");
  assert.equal(winner.solutionRelation, "analysis");
  assert.deepEqual(winner.needsPerson, ["time", "space"]);
  assert.equal(winner.confirmSolutions, false);
});
