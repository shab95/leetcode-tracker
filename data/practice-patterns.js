// Keep v4 transfer metadata separate from v3 so historical replays remain comparable.
// These are teaching choices, not claims that only one solution exists.
(function attach(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.PracticePatterns = api;
})(typeof window === "undefined" ? null : window, () => {
  const groups = {
    "hash-set": "contains-duplicate longest-consecutive-sequence valid-sudoku",
    "frequency-map": "valid-anagram group-anagrams hand-of-straights",
    "complement-map": "two-sum",
    "top-k": "top-k-frequent-elements kth-largest-element-in-a-stream k-closest-points-to-origin kth-largest-element-in-an-array",
    "prefix-sum": "range-sum-query-2d-immutable subarray-sum-equals-k",
    "prefix-suffix": "product-of-array-except-self",
    "string-scan": "longest-common-prefix roman-to-integer",
    "length-prefix": "encode-and-decode-strings",
    "simulation": "concatenation-of-array spiral-matrix lemonade-change",
    "voting": "majority-element majority-element-ii",
    "hash-design": "design-hashset design-hashmap",
    "sorting": "sort-an-array",
    "index-placement": "first-missing-positive",
    "in-place-partition": "remove-element sort-colors remove-duplicates-from-sorted-array",
    "palindrome-scan": "valid-palindrome valid-palindrome-ii",
    "sorted-sum": "3sum 4sum two-sum-ii-input-array-is-sorted",
    "two-pointers": "container-with-most-water trapping-rain-water boats-to-save-people",
    "reverse-array": "reverse-string rotate-array",
    "merge-scan": "merge-strings-alternately merge-sorted-array",
    "running-extreme": "best-time-to-buy-and-sell-stock",
    "variable-window": "longest-substring-without-repeating-characters longest-repeating-character-replacement minimum-window-substring minimum-size-subarray-sum",
    "fixed-window": "permutation-in-string contains-duplicate-ii",
    "monotonic-queue": "sliding-window-maximum",
    "stack": "valid-parentheses evaluate-reverse-polish-notation baseball-game asteroid-collision simplify-path decode-string",
    "stack-design": "min-stack implement-stack-using-queues implement-queue-using-stacks maximum-frequency-stack",
    "monotonic-stack": "daily-temperatures car-fleet largest-rectangle-in-histogram online-stock-span",
    "rotated-search": "find-minimum-in-rotated-sorted-array search-in-rotated-sorted-array search-in-rotated-sorted-array-ii",
    "binary-search": "binary-search search-a-2d-matrix time-based-key-value-store search-insert-position guess-number-higher-or-lower find-in-mountain-array find-k-closest-elements",
    "answer-search": "sqrtx koko-eating-bananas capacity-to-ship-packages-within-d-days split-array-largest-sum",
    "partition-search": "median-of-two-sorted-arrays",
    "list-reversal": "reverse-linked-list reorder-list reverse-nodes-in-k-group reverse-linked-list-ii",
    "merge-list": "merge-two-sorted-lists merge-k-sorted-lists",
    "fast-slow": "remove-nth-node-from-end-of-list linked-list-cycle find-the-duplicate-number happy-number",
    "node-map": "copy-list-with-random-pointer clone-graph",
    "digit-arithmetic": "add-two-numbers plus-one multiply-strings reverse-integer add-binary excel-sheet-column-title",
    "cache-design": "lru-cache lfu-cache",
    "queue-design": "design-circular-queue",
    "tree-dfs": "invert-binary-tree maximum-depth-of-binary-tree same-tree subtree-of-another-tree count-good-nodes-in-binary-tree delete-leaves-with-a-given-value",
    "tree-bfs": "binary-tree-level-order-traversal binary-tree-right-side-view",
    "bst-order": "lowest-common-ancestor-of-a-binary-search-tree validate-binary-search-tree kth-smallest-element-in-a-bst insert-into-a-binary-search-tree delete-node-in-a-bst",
    "tree-construction": "construct-binary-tree-from-preorder-and-inorder-traversal serialize-and-deserialize-binary-tree construct-quad-tree",
    "tree-dp": "binary-tree-maximum-path-sum diameter-of-binary-tree balanced-binary-tree house-robber-iii",
    "tree-traversal": "binary-tree-inorder-traversal binary-tree-preorder-traversal binary-tree-postorder-traversal",
    "dual-heap": "find-median-from-data-stream",
    "heap": "last-stone-weight design-twitter ipo",
    "heap-scheduling": "task-scheduler single-threaded-cpu reorganize-string longest-happy-string",
    "sweep-line": "car-pooling meeting-rooms meeting-rooms-ii minimum-interval-to-include-each-query meeting-rooms-iii",
    "combination-search": "combination-sum subsets combination-sum-ii subsets-ii sum-of-all-subset-xor-totals combinations",
    "grid-search": "word-search word-search-ii",
    "permutation-search": "permutations permutations-ii letter-combinations-of-a-phone-number",
    "partition-search-dfs": "palindrome-partitioning matchsticks-to-square partition-to-k-equal-sum-subsets word-break-ii",
    "constraint-search": "n-queens generate-parentheses n-queens-ii",
    "trie": "implement-trie-prefix-tree design-add-and-search-words-data-structure extra-characters-in-a-string",
    "flood-fill": "pacific-atlantic-water-flow number-of-islands max-area-of-island surrounded-regions island-perimeter",
    "topological-sort": "course-schedule course-schedule-ii course-schedule-iv minimum-height-trees alien-dictionary build-a-matrix-with-conditions",
    "union-find": "graph-valid-tree number-of-connected-components-in-an-undirected-graph redundant-connection accounts-merge greatest-common-divisor-traversal",
    "multi-source-bfs": "walls-and-gates rotting-oranges",
    "bfs": "word-ladder open-the-lock",
    "custom-order": "verifying-an-alien-dictionary",
    "degree-count": "find-the-town-judge",
    "weighted-traversal": "evaluate-division",
    "eulerian-path": "reconstruct-itinerary",
    "minimum-spanning-tree": "min-cost-to-connect-all-points find-critical-and-pseudo-critical-edges-in-minimum-spanning-tree",
    "shortest-path": "network-delay-time swim-in-rising-water path-with-minimum-effort",
    "bounded-path": "cheapest-flights-within-k-stops",
    "linear-dp": "climbing-stairs house-robber house-robber-ii decode-ways min-cost-climbing-stairs n-th-tribonacci-number",
    "expand-center": "longest-palindromic-substring palindromic-substrings",
    "unbounded-knapsack": "coin-change combination-sum-iv perfect-squares integer-break coin-change-ii",
    "ending-here": "maximum-product-subarray maximum-subarray maximum-sum-circular-subarray longest-turbulent-subarray",
    "word-segmentation": "word-break",
    "increasing-subsequence": "longest-increasing-subsequence",
    "subset-sum": "partition-equal-subset-sum target-sum last-stone-weight-ii",
    "game-dp": "stone-game-iii stone-game stone-game-ii",
    "sequence-dp": "longest-common-subsequence interleaving-string distinct-subsequences edit-distance regular-expression-matching",
    "grid-dp": "unique-paths unique-paths-ii minimum-path-sum",
    "state-machine-dp": "best-time-to-buy-and-sell-stock-with-cooldown",
    "memoized-dfs": "longest-increasing-path-in-a-matrix",
    "interval-dp": "burst-balloons",
    "reachability": "jump-game jump-game-ii jump-game-vii valid-parenthesis-string",
    "greedy": "gas-station merge-triplets-to-form-target-triplet partition-labels candy best-time-to-buy-and-sell-stock-ii",
    "queue": "dota2-senate",
    "interval-merge": "insert-interval merge-intervals non-overlapping-intervals",
    "matrix-transform": "rotate-image set-matrix-zeroes transpose-matrix",
    "fast-power": "powx-n",
    "geometry": "detect-squares",
    "gcd": "greatest-common-divisor-of-strings insert-greatest-common-divisors-in-linked-list",
    "bit-operations": "reverse-bits number-of-1-bits counting-bits sum-of-two-integers bitwise-and-of-numbers-range minimum-array-end",
    "xor": "missing-number single-number",
  };
  const curated = new Map();
  for (const [id, slugs] of Object.entries(groups)) {
    for (const slug of slugs.split(" ")) {
      if (curated.has(slug)) throw new Error(`Duplicate practice pattern for ${slug}`);
      curated.set(slug, id);
    }
  }

  // Manually selected primary techniques for reviewed extended problems.
  const extended = new Map([
    ["find-first-and-last-position-of-element-in-sorted-array", "binary-search"],
    ["next-permutation", "permutation-step"],
    ["move-zeroes", "in-place-partition"],
    ["lowest-common-ancestor-of-a-binary-tree", "tree-dfs"],
    ["palindrome-linked-list", "list-reversal"],
    ["symmetric-tree", "tree-dfs"],
    ["intersection-of-two-linked-lists", "pointer-switch"],
    ["palindrome-number", "digit-arithmetic"],
    ["linked-list-cycle-ii", "fast-slow"],
    ["pascals-triangle", "row-dp"],
    ["find-peak-element", "binary-search"],
    ["flatten-binary-tree-to-linked-list", "tree-dfs"],
    ["longest-valid-parentheses", "stack"],
    ["middle-of-the-linked-list", "fast-slow"],
    ["find-all-anagrams-in-a-string", "fixed-window"],
    ["swap-nodes-in-pairs", "list-reversal"],
    ["single-element-in-a-sorted-array", "binary-search"],
    ["search-a-2d-matrix-ii", "matrix-staircase"],
    ["sort-list", "merge-list"],
    ["all-nodes-distance-k-in-binary-tree", "tree-bfs"],
    ["binary-tree-zigzag-level-order-traversal", "tree-bfs"],
    ["maximal-rectangle", "monotonic-stack"],
    ["convert-sorted-array-to-binary-search-tree", "tree-construction"],
    ["path-sum-iii", "prefix-sum"],
    ["3sum-closest", "sorted-sum"],
    ["integer-to-english-words", "digit-arithmetic"],
    ["fizz-buzz", "simulation"],
  ]);

  // Prefer named techniques to broad labels. A generic tag like Array is
  // searchable context, never evidence that two problems test the same skill.
  const techniques = new Map([
    ["Monotonic Stack", "monotonic-stack"], ["Monotonic Queue", "monotonic-queue"],
    ["Union-Find", "union-find"], ["Topological Sort", "topological-sort"],
    ["Minimum Spanning Tree", "minimum-spanning-tree"], ["Shortest Path", "shortest-path"],
    ["Dijkstra's Algorithm", "shortest-path"], ["Eulerian Circuit", "eulerian-path"],
    ["DP on Trees", "tree-dp"], ["Binary Search Tree", "bst-order"],
    ["Longest Common Subsequence", "sequence-dp"], ["Longest Increasing Subsequence", "increasing-subsequence"],
    ["0-1 Knapsack", "subset-sum"], ["Complete Knapsack", "unbounded-knapsack"],
    ["Sweep Line", "sweep-line"], ["Trie", "trie"], ["Quickselect", "top-k"],
    ["Binary Indexed Tree", "fenwick-tree"], ["Segment Tree", "segment-tree"],
    ["Sliding Window", "sliding-window"], ["Binary Search", "binary-search"],
    ["Prefix Sum", "prefix-sum"], ["Rolling Hash", "rolling-hash"],
    ["Backtracking", "backtracking"], ["Two Pointers", "two-pointers"],
    ["Breadth-First Search", "bfs"], ["Depth-First Search", "dfs"],
    ["Heap (Priority Queue)", "heap"], ["Ordered Set", "ordered-set"],
    ["Bit Manipulation", "bit-operations"], ["Stack", "stack"], ["Queue", "queue"],
    ["Greatest Common Divisor", "gcd"], ["Number Theory", "number-theory"],
    ["Dynamic Programming", "dynamic-programming"], ["Greedy", "greedy"],
    ["Counting", "frequency-map"], ["Hash Table", "hash-table"], ["Sorting", "sorting"],
    ["Simulation", "simulation"], ["Geometry", "geometry"], ["Linked List", "linked-list"],
    ["Binary Tree", "tree-traversal"], ["String Matching", "string-matching"],
    ["Recursion", "recursion"], ["Enumeration", "enumeration"], ["Combinatorics", "combinatorics"],
    ["Divide and Conquer", "divide-and-conquer"], ["Game Theory", "game-theory"],
    ["Design", "design"], ["Bitmask", "bitmask"], ["Memoization", "memoized-dfs"],
    ["Merge Sort", "merge-sort"], ["Matrix", "matrix"], ["Data Stream", "data-stream"],
  ]);
  // These tag families are specific enough to count toward an overflow Hard.
  // Broad tags can rank alternatives but never open an acquisition gate.
  const transferable = new Set([
    "monotonic-stack", "monotonic-queue", "union-find", "topological-sort", "minimum-spanning-tree",
    "shortest-path", "eulerian-path", "tree-dp", "bst-order", "sequence-dp", "increasing-subsequence",
    "subset-sum", "unbounded-knapsack", "sweep-line", "trie", "top-k", "fenwick-tree",
    "segment-tree", "prefix-sum", "rolling-hash", "sliding-window", "binary-search",
  ]);
  const cache = new WeakMap();
  const priority = [...techniques.keys()];
  function describe(plan) {
    if (!plan || typeof plan !== "object") return null;
    if (cache.has(plan)) return cache.get(plan);
    const slug = plan.slug || plan.titleSlug;
    const tags = plan.tags || [];
    const curatedId = curated.get(slug) || extended.get(slug);
    const tag = curatedId ? null : priority.find((name) => tags.includes(name));
    const source = curatedId ? "curated" : tag ? "tag" : "topic";
    const id = curatedId || techniques.get(tag) || `topic-${String(plan.topic || "unknown").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    const result = Object.freeze({ id, source, canUnlock: source !== "topic" && transferable.has(id) });
    cache.set(plan, result);
    return result;
  }
  return Object.freeze({ describe });
});
