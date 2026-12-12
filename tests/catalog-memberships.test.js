const test = require("node:test");
const assert = require("node:assert/strict");
const { loadStudyCatalog } = require("../study-catalog.js");

test("canonical catalog is a 75 / 150 / 250 hierarchy with unique candidates", () => {
  const catalog = loadStudyCatalog();
  assert.equal(catalog.catalog.filter((problem) => !problem.extended).length, 250);
  assert.equal(catalog.catalog.filter((problem) => problem.listMemberships.includes("blind75")).length, 75);
  assert.equal(catalog.catalog.filter((problem) => problem.listMemberships.includes("neetcode150")).length, 150);
  assert.equal(catalog.catalog.filter((problem) => problem.listMemberships.includes("neetcode250")).length, 250);
  assert.ok(catalog.catalog
    .filter((problem) => problem.listMemberships.includes("blind75"))
    .every((problem) => problem.listMemberships.includes("neetcode150") && problem.listMemberships.includes("neetcode250")));
  assert.ok(catalog.catalog
    .filter((problem) => problem.listMemberships.includes("neetcode150"))
    .every((problem) => problem.listMemberships.includes("neetcode250")));
  assert.deepEqual(catalog.membershipsFor({ titleSlug: "two-sum" }), ["blind75", "neetcode150", "neetcode250"]);
  assert.deepEqual(catalog.membershipsFor({ titleSlug: "permutation-in-string" }), ["neetcode150", "neetcode250"]);
  assert.deepEqual(catalog.membershipsFor({ titleSlug: "concatenation-of-array" }), ["neetcode250"]);
  assert.deepEqual(catalog.membershipsFor({ titleSlug: "not-a-catalog-problem" }), []);
  assert.equal(catalog.orderFor({ titleSlug: "two-sum" }, "blind75"), 3);
  assert.equal(catalog.orderFor({ titleSlug: "two-sum" }, "neetcode150"), 3);
  assert.equal(catalog.orderFor({ titleSlug: "two-sum" }, "neetcode250"), 4);
});

test("NeetCode 250 is the pinned official sequence with one rank per title", () => {
  const catalog = loadStudyCatalog();
  const nc250 = catalog.catalog
    .filter((problem) => problem.listMemberships.includes("neetcode250"))
    .sort((a, b) => a.listOrders.neetcode250 - b.listOrders.neetcode250);
  assert.equal(nc250.length, 250);
  assert.deepEqual(nc250.map((problem) => problem.listOrders.neetcode250), Array.from({ length: 250 }, (_, index) => index + 1));
  assert.deepEqual(nc250.slice(0, 5).map((problem) => problem.slug), [
    "concatenation-of-array", "contains-duplicate", "valid-anagram", "two-sum", "longest-common-prefix",
  ]);
  assert.equal(nc250.at(-1).slug, "minimum-array-end");
});

test("catalog aliases repair historical title variants", () => {
  const catalog = loadStudyCatalog();
  assert.deepEqual(catalog.membershipsFor({ titleSlug: "implement-trie", title: "Implement Trie" }), ["blind75", "neetcode150", "neetcode250"]);
  assert.equal(catalog.match({ titleSlug: "valid-parenthesis" })?.slug, "valid-parentheses");
  assert.deepEqual(catalog.membershipsFor({ titleSlug: "valid-parenthesis", title: "Valid Parenthesis" }), ["blind75", "neetcode150", "neetcode250"]);
  assert.equal(catalog.match({ titleSlug: "valid-parenthesis-string" })?.slug, "valid-parenthesis-string");
});

test("legacy NeetCode titles and URLs resolve to the right entries across study lists", () => {
  const catalog = loadStudyCatalog();
  const cases = [
    ["Reconstruct Itenerary", "reconstruct-itenerary", "reconstruct-itinerary"],
    ["course schedule 2", "course-schedule-2", "course-schedule-ii"],
    ["Subsets 2", "subsets-2", "subsets-ii"],
    ["Combination Sum 2", "combination-sum-2", "combination-sum-ii"],
    ["Word Search 2", "word-search-2", "word-search-ii"],
  ];
  for (const [title, oldSlug, slug] of cases) {
    const canonical = catalog.match({ titleSlug: slug });
    assert.ok(canonical.listMemberships.includes("neetcode250"));
    assert.equal(catalog.match({ title }).slug, slug);
    assert.equal(catalog.match({ url: `https://leetcode.com/problems/${oldSlug}/` }).slug, slug);
    assert.deepEqual(catalog.membershipsFor({ titleSlug: oldSlug }), canonical.listMemberships);
    assert.equal(catalog.orderFor({ titleSlug: oldSlug }, "neetcode250"), canonical.listOrders.neetcode250);
  }
  assert.equal(catalog.match({ title: "Word Search" }).slug, "word-search");
  assert.equal(catalog.match({ title: "Course Schedule" }).slug, "course-schedule");
});
