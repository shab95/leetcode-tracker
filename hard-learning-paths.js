(function initHardLearningPaths(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.HardLearningPaths = api;
})(typeof window === "undefined" ? globalThis : window, function createHardLearningPaths() {
  "use strict";

  // Each pair of groups supplies foundations for a first learning attempt.
  // The caller provides canonical Medium slugs already verified for scope, recency and independence.
  const foundations = new Map([
    // Reconnect list segments and find a node relative to a boundary.
    ["reverse-nodes-in-k-group", [
      ["reorder-list"],
      ["remove-nth-node-from-end-of-list"],
    ]],
    // Expand through a weighted graph and traverse neighboring grid cells.
    ["swim-in-rising-water", [
      ["network-delay-time", "min-cost-to-connect-all-points"],
      ["pacific-atlantic-water-flow", "walls-and-gates"],
    ]],
    // Traverse a grid and order dependent vertices in a directed graph.
    ["longest-increasing-path-in-a-matrix", [
      ["pacific-atlantic-water-flow", "max-area-of-island"],
      ["course-schedule", "course-schedule-ii"],
    ]],
    // Align two sequences and count alternative ways to reach a state.
    ["distinct-subsequences", [
      ["longest-common-subsequence", "edit-distance"],
      ["target-sum", "coin-change-ii"],
    ]],
    // Sort interval boundaries and sweep a changing collection of active intervals.
    ["minimum-interval-to-include-each-query", [
      ["merge-intervals", "non-overlapping-intervals"],
      ["meeting-rooms-ii"],
    ]],
    // Reason about edge direction and traverse an adjacency list.
    ["reconstruct-itinerary", [
      ["course-schedule", "course-schedule-ii"],
      ["clone-graph"],
    ]],
    // Optimize a two-index subproblem and explore cut points in a contiguous range.
    ["burst-balloons", [
      ["edit-distance", "longest-common-subsequence"],
      ["palindrome-partitioning"],
    ]],
  ]);

  function isReady(slug, independentMediumSlugs) {
    const groups = foundations.get(slug);
    if (!groups || typeof independentMediumSlugs?.has !== "function") return false;

    const [firstGroup, secondGroup] = groups;
    return firstGroup.some((first) =>
      independentMediumSlugs.has(first) &&
      secondGroup.some((second) => first !== second && independentMediumSlugs.has(second))
    );
  }

  function hasFoundation(slug, prerequisiteSlug) {
    return foundations.get(slug)?.some((group) => group.includes(prerequisiteSlug)) || false;
  }

  return Object.freeze({ isReady, hasFoundation });
});
