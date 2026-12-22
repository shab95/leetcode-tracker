// Which problems outside the study lists have been reviewed well enough to recommend.
// Labels for a problem and permission to recommend it are separate: a problem can be described
// (for example to explain an imported solve) without ever being offered as new practice.
// Record: slug: [topic, relation to a study-list problem or null, review batch, date]
// Relation: "equivalent" (same problem, never offered as new), "variant" (same pattern in a new
// setting, good for transfer) or "advanced" (a harder step on the same idea).
(function attachCatalogReview(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.CatalogReview = api;
})(typeof window === "undefined" ? null : window, () => {
  "use strict";
  const RELATIONS = Object.freeze(["equivalent", "variant", "advanced"]);
  // The 27 problems curated in December 2026, less Hards, premium and unclear topics. Techniques
  // and approaches were curated then; topics were checked by AI in the step 2 audit, not by a person.
  const first = "curated-december-2026";
  const day = "2026-12-21";
  const RECORDS = Object.freeze({
    "find-first-and-last-position-of-element-in-sorted-array": ["Binary Search", null, first, day],
    "find-peak-element": ["Binary Search", null, first, day],
    "single-element-in-a-sorted-array": ["Binary Search", null, first, day],
    "next-permutation": ["Two Pointers", null, first, day],
    "move-zeroes": ["Two Pointers", null, first, day],
    "3sum-closest": ["Two Pointers", ["variant", "3sum"], first, day],
    "find-all-anagrams-in-a-string": ["Sliding Window", ["variant", "permutation-in-string"], first, day],
    "palindrome-linked-list": ["Linked List", null, first, day],
    "intersection-of-two-linked-lists": ["Linked List", null, first, day],
    "linked-list-cycle-ii": ["Linked List", ["advanced", "linked-list-cycle"], first, day],
    "middle-of-the-linked-list": ["Linked List", null, first, day],
    "swap-nodes-in-pairs": ["Linked List", null, first, day],
    "sort-list": ["Linked List", null, first, day],
    "lowest-common-ancestor-of-a-binary-tree": ["Trees", ["advanced", "lowest-common-ancestor-of-a-binary-search-tree"], first, day],
    "symmetric-tree": ["Trees", null, first, day],
    "flatten-binary-tree-to-linked-list": ["Trees", null, first, day],
    "all-nodes-distance-k-in-binary-tree": ["Trees", null, first, day],
    "binary-tree-zigzag-level-order-traversal": ["Trees", ["variant", "binary-tree-level-order-traversal"], first, day],
    "convert-sorted-array-to-binary-search-tree": ["Trees", null, first, day],
    "path-sum-iii": ["Trees", null, first, day],
    "pascals-triangle": ["1-D Dynamic Programming", null, first, day],
    "palindrome-number": ["Math & Geometry", null, first, day],
    "fizz-buzz": ["Math & Geometry", null, first, day],
  });

  // Problems whose topic and technique two labelers settled (tools/catalog-pipeline combine, "interpret").
  // Enough to read an imported solve, for example as evidence of a topic's starting level; never enough
  // to recommend the problem. slug: [topic, technique, labeling run]. Filled from reviewed pipeline runs.
  const INTERPRET = Object.freeze({});

  function reviewFor(slug) {
    const row = Object.hasOwn(RECORDS, slug) ? RECORDS[slug] : null;
    if (!row) return null;
    return { topic: row[0], relation: row[1] ? { type: row[1][0], to: row[1][1] } : null, batch: row[2], reviewedOn: row[3] };
  }

  // Hards wait for a later batch: a wrong technique label does the most harm there.
  function canRecommend(plan) {
    const review = plan ? reviewFor(plan.slug || plan.titleSlug) : null;
    return Boolean(review && review.topic === plan.topic && review.relation?.type !== "equivalent" &&
      (plan.difficulty === "Easy" || plan.difficulty === "Medium"));
  }

  // Whether imported history may use this problem's topic and difficulty. Recommendable problems qualify too.
  function canInterpret(plan) {
    const slug = plan?.slug || plan?.titleSlug;
    if (!slug) return false;
    if (Object.hasOwn(INTERPRET, slug)) return INTERPRET[slug][0] === plan.topic;
    const review = reviewFor(slug);
    return Boolean(review && review.topic === plan.topic);
  }

  return Object.freeze({ RELATIONS, RECORDS, INTERPRET, reviewFor, canRecommend, canInterpret });
});
