(function initApproachLadders(root, factory) {
  let catalogMemberships = root?.CatalogMemberships || null;
  if (typeof module === "object" && module.exports && typeof require === "function") {
    try {
      catalogMemberships = require("../catalog-memberships.js");
    } catch {
      catalogMemberships = null;
    }
  }
  const api = factory(catalogMemberships);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.ApproachLadders = api;
})(typeof window !== "undefined" ? window : globalThis, function createApproachLadders(catalogMemberships) {
  "use strict";

  const TIER_CODE_MAP = Object.freeze({
    b: "brute-force",
    w: "better-than-brute",
    a: "interview-alternative",
    o: "interview-optimal",
    s: "stretch",
  });

  const APPROACH_TIER_META = Object.freeze({
    "brute-force": Object.freeze({
      label: "Brute force",
      shortLabel: "Brute",
      description: "Works conceptually, too slow or TLE risk for interviews.",
      quality: "brute-force",
    }),
    "better-than-brute": Object.freeze({
      label: "Better than brute",
      shortLabel: "Intermediate",
      description: "Clean improvement over naive brute force, not yet top interview complexity.",
      quality: "suboptimal",
    }),
    "interview-alternative": Object.freeze({
      label: "Interview alternative",
      shortLabel: "Alternative",
      description: "Valid interview-ready paradigm with different trade-offs.",
      quality: "expected",
    }),
    "interview-optimal": Object.freeze({
      label: "Interview optimal",
      shortLabel: "Optimal",
      description: "Standard expected interview solution.",
      quality: "expected",
    }),
    stretch: Object.freeze({
      label: "Stretch / follow-up",
      shortLabel: "Stretch",
      description: "Above-and-beyond asymptotic or O(1)-space trick.",
      quality: "expected",
    }),
  });

  // Complexity and technique presets for the NeetCode 250 and reviewed extensions.
  // Format per tier: [tierCode, tierKey, label, time, space, techniqueHint]
  // Conventions (tools/catalog-pipeline/guide.md): space is auxiliary, excluding input and returned output,
  // and counts recursion depth. The standard interview solution is "o" (or "a" beside a space-optimized
  // "o"), so it earns expected credit; space-optimized versions stay as their own options. Two "o" entries
  // are allowed only when they trade time against space (one faster, the other smaller).
  const RAW_LADDERS = {
    "contains-duplicate": [
      ["b", "nested", "Nested pairwise comparison", "O(n^2)", "O(1)", "Pairwise loops"],
      ["o", "sort", "Sort and scan adjacent", "O(n log n)", "O(1)", "Sort adjacent equality"],
      ["o", "hashset", "Hash set seen check", "O(n)", "O(n)", "Track visited values in hash set"],
    ],
    "valid-anagram": [
      ["w", "sort", "Sort both strings", "O(n log n)", "O(1)", "Compare sorted strings"],
      ["o", "freq", "Character frequency array (26 slots)", "O(n)", "O(1)", "Fixed 26-bucket frequency difference"],
    ],
    "two-sum": [
      ["b", "pairs", "Nested pair loop", "O(n^2)", "O(1)", "Check every index pair"],
      ["o", "hashmap", "One-pass complement hash map", "O(n)", "O(n)", "Store seen value -> index and check target - x"],
    ],
    "group-anagrams": [
      ["w", "sort-key", "Sort each word as map key", "O(n * k log k)", "O(n * k)", "Hash map keyed by sorted string"],
      ["o", "count-key", "26-char frequency signature key", "O(n * k)", "O(n * k)", "Tuple of 26 counts per word"],
    ],
    "top-k-frequent-elements": [
      ["w", "sort-freq", "Count + sort by frequency", "O(n log n)", "O(n)", "Sort frequency entries"],
      ["a", "min-heap", "Count + size-k min-heap", "O(n log k)", "O(n)", "Maintain top k in min-heap"],
      ["o", "bucket", "Frequency bucket sort", "O(n)", "O(n)", "Buckets indexed by frequency 1..n"],
      ["s", "quickselect", "Quickselect on unique frequencies", "O(n) avg", "O(n)", "Hoare partition by frequency"],
    ],
    "product-of-array-except-self": [
      ["b", "pairs", "Multiply others per index", "O(n^2)", "O(1)", "Nested product scan"],
      ["a", "prefix-suffix-arrays", "Separate prefix and suffix arrays", "O(n)", "O(n)", "Precompute left and right product arrays"],
      ["o", "output-in-place", "Prefix pass + running suffix scalar in output", "O(n)", "O(1) aux", "Write prefix into output then sweep right with scalar suffix"],
    ],
    "encode-and-decode-strings": [
      ["o", "length-prefix", "Length-prefixed chunks (len#payload)", "O(m)", "O(1) aux", "Encode byte/char count + delimiter before each string"],
    ],
    "longest-consecutive-sequence": [
      ["b", "scan", "Repeated next-number lookup", "O(n^2)", "O(1)", "Linear search per element"],
      ["o", "sort", "Sort and track consecutive run", "O(n log n)", "O(1)", "Sort and skip duplicates"],
      ["o", "hashset-starts", "HashSet starting only at x when x-1 absent", "O(n)", "O(n)", "Begin streak expansion only at sequence roots (!set.has(x-1))"],
    ],
    "valid-palindrome": [
      ["w", "filtered-copy", "Filter alphanumeric string + reverse", "O(n)", "O(n)", "Clean string and compare reverse"],
      ["o", "two-pointers", "In-place opposite two pointers skipping non-alnum", "O(n)", "O(1)", "Left/right pointers skipping non-alphanumeric chars"],
    ],
    "3sum": [
      ["b", "triplets", "Three nested loops + dedup set", "O(n^3)", "O(k)", "Check all triplets"],
      ["a", "hash-two-sum", "Sorted or unsorted hash-based pair check", "O(n^2)", "O(n)", "Two-sum lookup per fixed pivot"],
      ["o", "sort-two-pointers", "Sort + fix i + two pointers skipping duplicates", "O(n^2)", "O(1) aux", "Sort then shrink [l, r] skipping repeated values"],
    ],
    "container-with-most-water": [
      ["b", "pairs", "Evaluate all (i, j) pairs", "O(n^2)", "O(1)", "All width-height pairs"],
      ["o", "two-pointers", "Greedy two pointers moving shorter wall", "O(n)", "O(1)", "Advance pointer with smaller height inward"],
    ],
    "best-time-to-buy-and-sell-stock": [
      ["b", "pairs", "Compare all buy/sell pairs", "O(n^2)", "O(1)", "Check every future sell day"],
      ["o", "min-prefix", "Track running minimum buy price", "O(n)", "O(1)", "Track min price seen so far and max profit"],
    ],
    "longest-substring-without-repeating-characters": [
      ["b", "substrings", "Check every substring for uniqueness", "O(n^2)", "O(k)", "Set check over subarrays"],
      ["w", "sliding-set", "Sliding window shrinking via set loop", "O(n)", "O(k)", "While duplicate in window, remove left"],
      ["o", "last-index-jump", "Sliding window jumping left via last-seen index map", "O(n)", "O(k)", "Jump l = max(l, lastSeen[ch] + 1) directly"],
    ],
    "longest-repeating-character-replacement": [
      ["b", "substrings", "Count frequencies per substring", "O(n^2)", "O(1)", "Check every window"],
      ["w", "window-recompute-max", "Sliding window recomputing max frequency", "O(26 * n)", "O(1)", "Scan 26 letters when shrinking"],
      ["o", "window-monotonic-maxf", "Sliding window keeping monotonic maxFreq", "O(n)", "O(1)", "Window never needs to shrink below best length; keep non-decreasing maxFreq"],
    ],
    "minimum-window-substring": [
      ["b", "substrings", "Check every substring covering t counts", "O(n^2)", "O(k)", "Brute substrings"],
      ["o", "sliding-have-need", "Sliding window with have/need character counter", "O(n + m)", "O(k)", "Expand until have == need, contract left while valid"],
    ],
    "valid-parentheses": [
      ["b", "replace-pairs", "Repeatedly strip (), [], {} pairs", "O(n^2)", "O(n)", "Iterative string replacement"],
      ["o", "stack", "Stack matching opening brackets", "O(n)", "O(n)", "Push openers, pop and verify closer match"],
    ],
    "find-minimum-in-rotated-sorted-array": [
      ["b", "linear", "Linear minimum scan", "O(n)", "O(1)", "Full scan"],
      ["o", "binary-search", "Binary search comparing mid against right", "O(log n)", "O(1)", "If nums[mid] > nums[r], min is right of mid"],
    ],
    "search-in-rotated-sorted-array": [
      ["b", "linear", "Linear search", "O(n)", "O(1)", "Full scan"],
      ["o", "one-pass-bs", "One-pass binary search checking sorted half", "O(log n)", "O(1)", "Determine which half [l..mid] or [mid..r] is sorted and check target range"],
    ],
    "reverse-linked-list": [
      ["a", "recursive", "Recursive pointer reversal", "O(n)", "O(n)", "Reverse tail recursively then flip head.next.next"],
      ["o", "iterative", "Iterative prev/curr/next 3-pointer loop", "O(n)", "O(1)", "In-place 3-pointer reversal"],
    ],
    "merge-two-sorted-lists": [
      ["a", "recursive", "Recursive head selection", "O(n + m)", "O(n + m)", "Recurse on smaller node's next"],
      ["o", "dummy-iterative", "Iterative dummy sentinel splice", "O(n + m)", "O(1)", "Dummy node tail splicing"],
    ],
    "reorder-list": [
      ["w", "array-list", "Copy nodes into array and re-link", "O(n)", "O(n)", "Two pointers on node array"],
      ["o", "mid-reverse-merge", "Find middle + reverse second half + interleave", "O(n)", "O(1)", "Fast/slow split -> reverse second half -> zip merge"],
    ],
    "remove-nth-node-from-end-of-list": [
      ["w", "two-pass", "Count length then remove L - n node", "O(n)", "O(1)", "Two traversals"],
      ["o", "one-pass-gap", "Dummy + fast/slow pointers n+1 apart", "O(n)", "O(1)", "Advance fast n steps ahead before moving both"],
    ],
    "linked-list-cycle": [
      ["w", "hashset", "Track visited node references", "O(n)", "O(n)", "Hash set of node pointers"],
      ["o", "floyd", "Floyd's fast/slow cycle detection", "O(n)", "O(1)", "Slow 1 step, fast 2 steps"],
    ],
    "merge-k-sorted-lists": [
      ["b", "collect-sort", "Collect values and rebuild sorted list", "O(N log N)", "O(N)", "Flatten + sort"],
      ["a", "min-heap", "Priority queue holding k list heads", "O(N log k)", "O(k)", "Min-heap across list fronts"],
      ["o", "divide-conquer", "Pairwise bottom-up merge divide & conquer", "O(N log k)", "O(1) aux", "Merge list pairs iteratively in log k rounds"],
    ],
    "invert-binary-tree": [
      ["a", "bfs-queue", "Iterative BFS queue swap", "O(n)", "O(n)", "Level-order child swapping"],
      ["o", "dfs", "Recursive DFS left/right swap", "O(n)", "O(h)", "Swap children recursively"],
    ],
    "maximum-depth-of-binary-tree": [
      ["a", "bfs", "Iterative level-order BFS depth count", "O(n)", "O(n)", "Count BFS levels"],
      ["o", "dfs", "Recursive DFS 1 + max(left, right)", "O(n)", "O(h)", "Bottom-up subtree depth"],
    ],
    "same-tree": [
      ["a", "iterative-queue", "Iterative queue/stack pair comparison", "O(n)", "O(h)", "Pairwise traversal"],
      ["o", "dfs", "Recursive simultaneous node + value check", "O(n)", "O(h)", "Check p, q nulls, values, and both subtrees"],
    ],
    "subtree-of-another-tree": [
      ["o", "dfs-sametree", "Match sameTree at each subtree node", "O(n * m)", "O(h)", "Recursive isSameTree per node"],
      ["s", "serialize-kmp", "Merkle tree hashing or Preorder serialization + KMP/Z", "O(n + m)", "O(n + m)", "Serialize with null markers + KMP substring search"],
    ],
    "lowest-common-ancestor-of-a-binary-search-tree": [
      ["w", "recursive-bst", "Recursive BST split check", "O(h)", "O(h)", "Recurse left/right using BST ordering"],
      ["o", "iterative-bst", "Iterative BST traversal to first split", "O(h)", "O(1)", "Follow left if both < node, right if both > node"],
    ],
    "binary-tree-level-order-traversal": [
      ["a", "dfs-depth", "Preorder DFS appending into levels[depth]", "O(n)", "O(n)", "Pass depth parameter"],
      ["o", "bfs-queue", "BFS queue processing level-size batches", "O(n)", "O(n)", "Snapshot queue length at start of each level"],
    ],
    "validate-binary-search-tree": [
      ["a", "inorder-prev", "Inorder traversal checking strictly increasing prev", "O(n)", "O(h)", "Track previous inorder node"],
      ["o", "bounds-dfs", "DFS propagating (low, high) open bounds", "O(n)", "O(h)", "Tighten min/max bounds down left and right edges"],
      ["s", "morris-inorder", "Morris O(1)-space inorder monotonicity check", "O(n)", "O(1)", "Thread predecessor to check inorder without stack"],
    ],
    "kth-smallest-element-in-a-bst": [
      ["w", "full-inorder", "Build full inorder array and index k-1", "O(n)", "O(n)", "Full DFS array"],
      ["o", "iterative-inorder", "Iterative inorder stack stopping at kth pop", "O(H + k)", "O(H)", "Early stop iterative stack traversal"],
      ["s", "morris-kth", "Morris O(1)-space inorder counting to k", "O(n)", "O(1)", "Morris threading without stack"],
    ],
    "construct-binary-tree-from-preorder-and-inorder-traversal": [
      ["w", "linear-slice", "Slice subarrays and linearly scan inorder", "O(n^2)", "O(n)", "IndexOf root in inorder per call"],
      ["o", "index-map", "Hash map of inorder indices + preorder cursor", "O(n)", "O(n)", "O(1) root split via inorder value->index map"],
      ["s", "sentinel-no-map", "Stop-bound recursion avoiding hash map", "O(n)", "O(h)", "Pass inorder stop value without map lookup"],
    ],
    "binary-tree-maximum-path-sum": [
      ["b", "all-paths", "Compute root-split sums per node via separate depth scans", "O(n^2)", "O(h)", "Re-traverse subtrees"],
      ["o", "postorder-gain", "Single postorder DFS tracking max downward gain", "O(n)", "O(h)", "Update global best with leftGain + rightGain + val; return max(left,right)+val"],
    ],
    "serialize-and-deserialize-binary-tree": [
      ["a", "bfs-level", "Level-order queue serialization with null tokens", "O(n)", "O(n)", "Queue-based encode/decode"],
      ["o", "preorder-null", "Preorder DFS with sentinel null markers", "O(n)", "O(n)", "Comma-separated preorder + shared cursor iterator"],
    ],
    "find-median-from-data-stream": [
      ["b", "insertion-scan", "Sort or binary-insert list per query", "O(n) per add", "O(n)", "Maintain sorted array"],
      ["o", "two-heaps", "Balanced max-heap (low half) + min-heap (high half)", "O(log n) add, O(1) find", "O(n)", "Rebalance heap sizes within 1"],
    ],
    "combination-sum": [
      ["b", "unpruned-dfs", "Backtrack all index subsets without start order", "O(k * n^T)", "O(T)", "Permutations then dedup"],
      ["o", "sorted-dfs", "Include/skip backtracking from start index (optional sort pruning)", "O(2^(T/min))", "O(T/min)", "Keep index >= start to avoid duplicates"],
    ],
    "word-search": [
      ["o", "dfs-in-place", "Grid backtracking marking visited cells in-place", "O(m * n * 3^L)", "O(L)", "Temporarily sentinel board[r][c] + early reverse if end char rarer"],
    ],
    "implement-trie-prefix-tree": [
      ["o", "trie-nodes", "26-child / map prefix nodes + terminal flag", "O(L) per op", "O(total chars)", "Fixed 26 array or char map children per node"],
    ],
    "design-add-and-search-words-data-structure": [
      ["o", "trie-wildcard-dfs", "Trie with recursive branch scan on '.'", "O(L) exact, O(26^k * L) wildcard", "O(total chars)", "Standard trie step; branch over existing children on '.'"],
    ],
    "word-search-ii": [
      ["b", "per-word-dfs", "Run Word Search I separately for each word", "O(W * m * n * 3^L)", "O(L)", "Repeat DFS per word"],
      ["o", "trie-dfs-prune", "Build Trie of words + board DFS pruning exhausted Trie leaves", "O(m * n * 4 * 3^(L-1))", "O(total chars)", "Match Trie node along DFS and prune dead leaf counts back up"],
    ],
    "pacific-atlantic-water-flow": [
      ["b", "per-cell-dfs", "Search from every cell toward both oceans", "O((m*n)^2)", "O(m*n)", "DFS outward from each cell"],
      ["o", "reverse-ocean-dfs", "Reverse DFS/BFS inward from ocean borders & intersect", "O(m * n)", "O(m * n)", "Climb uphill (next >= curr) starting from Pacific & Atlantic edges"],
    ],
    "number-of-islands": [
      ["a", "union-find", "Disjoint set union over adjacent land cells", "O(m * n * alpha)", "O(m * n)", "Union right/down neighbors"],
      ["o", "flood-fill", "DFS/BFS sink each discovered land island", "O(m * n)", "O(m * n)", "Sink visited '1' to '0' on flood fill"],
    ],
    "clone-graph": [
      ["a", "bfs-map", "BFS with old->new node hash map", "O(V + E)", "O(V)", "Queue + clone map"],
      ["o", "dfs-map", "Recursive DFS with old->new node hash map", "O(V + E)", "O(V)", "Create clone before recursing neighbors to handle cycles"],
    ],
    "course-schedule": [
      ["a", "dfs-colors", "3-color cycle detection DFS", "O(V + E)", "O(V + E)", "Visiting/visited cycle check"],
      ["o", "kahn-bfs", "Kahn's topological BFS with in-degree queue", "O(V + E)", "O(V + E)", "Peel zero-indegree nodes"],
    ],
    "graph-valid-tree": [
      ["a", "dfs-edge-check", "Verify edges == n-1 and single DFS reaches all n nodes", "O(V + E)", "O(V + E)", "Tree check: |E| == n - 1 + full connectivity"],
      ["o", "union-find", "Union-Find checking |E| == n-1 and zero redundant unions", "O(V * alpha)", "O(V)", "Reject union(u,v) if same root"],
    ],
    "number-of-connected-components-in-an-undirected-graph": [
      ["a", "dfs-bfs", "DFS/BFS counting unvisited starts", "O(V + E)", "O(V + E)", "Traversal per component"],
      ["o", "union-find", "Union-Find decrementing component count per merge", "O(V + E * alpha)", "O(V)", "Path compression + union by rank"],
    ],
    "alien-dictionary": [
      ["a", "dfs-postorder", "3-color DFS detecting cycles + reverse postorder", "O(C)", "O(U + min(U^2, N))", "DFS topological sort + prefix conflict guard"],
      ["o", "kahn-bfs", "Build char ordering graph from adjacent pairs + Kahn's BFS", "O(C)", "O(U + min(U^2, N))", "First differing char per pair; guard s1.length > s2.length with s1.startsWith(s2)"],
    ],
    "climbing-stairs": [
      ["b", "fib-rec", "Unmemoized recursion", "O(2^n)", "O(n)", "Exponential fib branching"],
      ["a", "dp-array", "Bottom-up DP table", "O(n)", "O(n)", "dp[i] = dp[i-1] + dp[i-2]"],
      ["o", "two-vars", "Rolling two-variable Fibonacci", "O(n)", "O(1)", "Keep prev1, prev2 scalars"],
      ["s", "matrix-exp", "2x2 Fibonacci matrix exponentiation", "O(log n)", "O(1)", "Fast doubling / Q-matrix power"],
    ],
    "house-robber": [
      ["b", "rec", "Recursion without memo", "O(2^n)", "O(n)", "Take/skip branch"],
      ["a", "dp-array", "Bottom-up DP array", "O(n)", "O(n)", "dp[i] = max(dp[i-1], dp[i-2] + nums[i])"],
      ["o", "rolling-two", "O(1)-space rolling rob1/rob2 variables", "O(n)", "O(1)", "Rolling max over previous two states"],
    ],
    "house-robber-ii": [
      ["o", "two-linear-runs", "Run O(1)-space House Robber on [0..n-2] and [1..n-1]", "O(n)", "O(1)", "Break circle into two linear subranges"],
    ],
    "longest-palindromic-substring": [
      ["b", "substrings", "Check every substring", "O(n^3)", "O(1)", "Brute endpoints + check"],
      ["w", "dp-table", "2D palindrome DP table", "O(n^2)", "O(n^2)", "dp[i][j] = s[i]==s[j] && dp[i+1][j-1]"],
      ["o", "expand-centers", "Expand around 2n-1 odd/even centers", "O(n^2)", "O(1)", "Outward expansion from each center"],
      ["s", "manacher", "Manacher's linear palindrome radius algorithm", "O(n)", "O(n)", "Mirror radius reuse via center + right boundary on '#' padded string"],
    ],
    "palindromic-substrings": [
      ["a", "dp-table", "2D DP boolean table", "O(n^2)", "O(n^2)", "Count true dp[i][j] cells"],
      ["o", "expand-centers", "Count palindromes while expanding 2n-1 centers", "O(n^2)", "O(1)", "Expand odd and even centers in O(1) space"],
      ["s", "manacher", "Manacher's linear radius sum ceil(p[i]/2)", "O(n)", "O(n)", "Sum half-radii across Manacher array"],
    ],
    "decode-ways": [
      ["b", "rec", "Brute recursion without memo", "O(2^n)", "O(n)", "1-digit or 2-digit split"],
      ["a", "dp-array", "1D DP count table", "O(n)", "O(n)", "Transition valid 1-char and 2-char encodings"],
      ["o", "rolling", "Rolling two-variable DP count", "O(n)", "O(1)", "Track dp1 and dp2 scalars"],
    ],
    "coin-change": [
      ["b", "rec", "Unbounded DFS without memo", "O(S^n)", "O(amount)", "Try all combinations"],
      ["o", "bottom-up-dp", "Bottom-up min-coins 1D DP (0..amount)", "O(amount * coins)", "O(amount)", "dp[a] = min(dp[a], 1 + dp[a - c])"],
    ],
    "maximum-product-subarray": [
      ["b", "pairs", "All subarrays product", "O(n^2)", "O(1)", "Try every [i..j]"],
      ["o", "minmax-kadane", "Track curMin and curMax through negatives (or prefix/suffix pass)", "O(n)", "O(1)", "Negatives swap min and max"],
    ],
    "word-break": [
      ["b", "dfs-no-memo", "Recursive prefix splits without memo", "O(2^n)", "O(n)", "Try every word split"],
      ["o", "dp-dict", "Bottom-up DP over string indices + dictionary hash set", "O(n^2 * L) or O(n * M * L)", "O(n + dict)", "dp[i] true if any dp[j] && dict.has(s[j..i])"],
    ],
    "longest-increasing-subsequence": [
      ["b", "dfs-no-memo", "Take/skip recursion without memo", "O(2^n)", "O(n)", "Exponential subsequence search"],
      ["o", "dp-quadratic", "Bottom-up quadratic DP (max 1 + dp[j] for j < i)", "O(n^2)", "O(n)", "Check all prior smaller elements j < i"],
      ["s", "patience-bs", "Patience sorting tails array + binary search", "O(n log n)", "O(n)", "Maintain smallest possible tail per length via bisect_left"],
    ],
    "longest-common-subsequence": [
      ["a", "dp-2d", "2D DP table over prefixes (m x n)", "O(m * n)", "O(m * n)", "Match diagonal + 1 or max(up, left)"],
      ["o", "rolling-1d", "Space-optimized 1D rolling row DP", "O(m * n)", "O(min(m, n))", "Use smaller dimension for two 1D rows"],
    ],
    "unique-paths": [
      ["a", "dp-2d", "2D DP grid sum", "O(m * n)", "O(m * n)", "dp[r][c] = dp[r-1][c] + dp[r][c-1]"],
      ["o", "dp-1d", "Single-row 1D DP sweep", "O(m * n)", "O(min(m, n))", "In-place row accumulation"],
      ["s", "combinatorics", "Direct binomial formula C(m+n-2, min(m,n)-1)", "O(min(m, n))", "O(1)", "Combinatorial step selection"],
    ],
    "jump-game": [
      ["w", "dp", "Bottom-up reachability DP", "O(n^2)", "O(n)", "Check reachable jumps"],
      ["o", "greedy-goal", "Greedy furthest reachable / backward goal shift", "O(n)", "O(1)", "Track furthest = max(furthest, i + nums[i])"],
    ],
    "maximum-subarray": [
      ["b", "pairs", "All subarrays", "O(n^2)", "O(1)", "Sum every range"],
      ["a", "divide-conquer", "Divide and conquer crossing midpoint sum", "O(n log n)", "O(log n)", "Max left, right, cross midpoint"],
      ["o", "kadane", "Kadane's linear running sum", "O(n)", "O(1)", "Reset curSum = max(x, curSum + x)"],
    ],
    "insert-interval": [
      ["w", "append-sort", "Append + sort + Merge Intervals", "O(n log n)", "O(n)", "Sort everything"],
      ["o", "linear-three-phase", "Collect before, merge overlapping, append remaining", "O(n)", "O(n)", "Single linear partition into < new, overlapping, > new"],
    ],
    "merge-intervals": [
      ["o", "sort-sweep", "Sort by start and merge overlapping tail", "O(n log n)", "O(n)", "Sort starts, extend result.at(-1)[1] when overlap"],
    ],
    "non-overlapping-intervals": [
      ["o", "greedy-earliest-end", "Sort by end (or min end on conflict) to count removals", "O(n log n)", "O(1) aux", "Keep interval with smaller end time on overlap"],
    ],
    "meeting-rooms": [
      ["b", "pairs", "Pairwise overlap test", "O(n^2)", "O(1)", "Compare all interval pairs"],
      ["o", "sort-adjacent", "Sort by start and check consecutive overlap", "O(n log n)", "O(1) aux", "Check intervals[i][0] < intervals[i-1][1]"],
    ],
    "meeting-rooms-ii": [
      ["a", "min-heap", "Sort by start + min-heap of room end times", "O(n log n)", "O(n)", "Pop earliest ending room if reusable"],
      ["o", "two-pointer-events", "Sorted start & end arrays sweep", "O(n log n)", "O(n)", "Separate sorted starts & ends tracking active rooms"],
    ],
    "rotate-image": [
      ["w", "copy-matrix", "Write rotated matrix into extra grid", "O(n^2)", "O(n^2)", "newGrid[c][n-1-r] = grid[r][c]"],
      ["o", "transpose-reverse", "Transpose diagonally then reverse each row (or 4-way cycle)", "O(n^2)", "O(1)", "In-place transpose + row horizontal flip"],
    ],
    "spiral-matrix": [
      ["o", "four-bounds", "Shrink top/bottom/left/right boundary walls", "O(m * n)", "O(1) aux", "Peel 4 layers inward guarding single row/col crossing"],
    ],
    "set-matrix-zeroes": [
      ["w", "row-col-sets", "Track zero rows/cols in O(m+n) boolean sets", "O(m * n)", "O(m + n)", "Row and col marker arrays"],
      ["o", "first-row-col-flags", "Reuse row 0 / col 0 + rowZero scalar in O(1) space", "O(m * n)", "O(1)", "Store markers inside first row/column then backfill bottom-up"],
    ],
    "reverse-bits": [
      ["o", "bit-loop", "Shift 32 bits from LSB to MSB", "O(1)", "O(1)", "Loop 32 bits extracting n & 1"],
      ["s", "divide-conquer-mask", "O(1) bit-mask butterfly swaps (16, 8, 4, 2, 1)", "O(1)", "O(1)", "Parallel bitmask swap without loop"],
    ],
    "number-of-1-bits": [
      ["w", "shift-32", "Test all 32 bits with shift", "O(1)", "O(1)", "Check (n >> i) & 1"],
      ["o", "kernighan", "Brian Kernighan's n &= (n - 1) clears lowest set bit", "O(k bits)", "O(1)", "Iterate only set bits via n & (n - 1)"],
    ],
    "counting-bits": [
      ["w", "popcount-each", "Compute bit count per i independently", "O(n log n)", "O(n)", "Kernighan per integer"],
      ["o", "dp-lsb-or-msb", "DP reusing subproblem: dp[i] = dp[i >> 1] + (i & 1)", "O(n)", "O(n)", "Shift right by 1 (or clear MSB offset)"],
    ],
    "missing-number": [
      ["w", "hashset", "Insert into hash set and scan 0..n", "O(n)", "O(n)", "Set membership scan"],
      ["o", "xor-or-gauss", "XOR indices 0..n with nums (or Gauss n*(n+1)/2)", "O(n)", "O(1)", "Zero extra space without overflow via XOR"],
    ],
    "sum-of-two-integers": [
      ["o", "bitwise-adder", "XOR sum without carry + ((a & b) << 1) loop (32-bit masked)", "O(1)", "O(1)", "Half-adder loop until carry == 0"],
    ],
    "valid-sudoku": [
      ["o", "hashsets", "Three 9-set collections for rows, cols, 3x3 boxes", "O(1)", "O(1)", "Row/col/box set uniqueness"],
      ["s", "bitmasks", "9-bit integer bitmasks for rows, cols, and boxes", "O(1)", "O(1)", "Use 3 uint16 bitmask arrays of length 9"],
    ],
    "two-sum-ii-input-array-is-sorted": [
      ["w", "binary-search-each", "For each i, binary search target - nums[i]", "O(n log n)", "O(1)", "N binary searches"],
      ["o", "two-pointers", "Opposite two pointers shrinking sum gap", "O(n)", "O(1)", "Move l right if sum < target, r left if >"],
    ],
    "trapping-rain-water": [
      ["b", "per-index-scan", "Scan left & right max for every index", "O(n^2)", "O(1)", "Brute boundary heights"],
      ["a", "prefix-suffix-max", "Precompute leftMax[] and rightMax[] arrays", "O(n)", "O(n)", "Two passes for boundary arrays"],
      ["o", "two-pointers", "Two-pointer running lMax/rMax trap accumulation", "O(n)", "O(1)", "Always advance side with smaller boundary height"],
    ],
    "permutation-in-string": [
      ["b", "sort-substrings", "Sort every s1-length window of s2", "O(n * m log m)", "O(m)", "Repeated window sorting"],
      ["w", "window-freq-cmp", "Fixed sliding window comparing 26-arrays", "O(26 * n)", "O(1)", "Slide window and compare 26 counts"],
      ["o", "window-matches-counter", "Fixed sliding window maintaining integer matches == 26", "O(n)", "O(1)", "Maintain delta match count on 2 changing letters per step"],
    ],
    "sliding-window-maximum": [
      ["b", "scan-each-window", "Take max across each k-window", "O(n * k)", "O(1)", "Naive inner window max"],
      ["w", "max-heap-lazy", "Max-heap of (val, idx) with lazy out-of-window pops", "O(n log n)", "O(n)", "Pop top if index <= i - k"],
      ["o", "monotonic-deque", "Monotonic decreasing deque storing indices", "O(n)", "O(k)", "Evict smaller back elements + expired front index"],
    ],
    "min-stack": [
      ["o", "paired-min-stack", "Stack storing (val, currentMin) or parallel minStack", "O(1) all ops", "O(n)", "Track prefix minimum per stack depth"],
      ["s", "delta-encoding", "Single stack encoding deltas relative to min", "O(1) all ops", "O(n) 1 array", "Store val - min scalar deltas"],
    ],
    "evaluate-reverse-polish-notation": [
      ["o", "operand-stack", "Evaluate postfix tokens via numeric stack", "O(n)", "O(n)", "Push numbers; pop b then a on operator"],
    ],
    "daily-temperatures": [
      ["b", "next-scan", "Scan forward for warmer day per index", "O(n^2)", "O(1)", "Brute right scan"],
      ["o", "monotonic-stack", "Monotonic decreasing index stack resolving warmer waits", "O(n)", "O(n)", "Pop cooler pending indices when warmer temp arrives"],
      ["s", "backward-jump", "Reverse array sweep jumping via answer offsets", "O(n)", "O(1) aux", "Jump j += answer[j] rightward without stack"],
    ],
    "car-fleet": [
      ["o", "sort-arrival-stack", "Sort descending by position and count non-overtaking arrival times", "O(n log n)", "O(n)", "New fleet whenever arrivalTime > slowestAhead"],
    ],
    "largest-rectangle-in-histogram": [
      ["b", "per-bar-expand", "Expand left & right bounds from every bar", "O(n^2)", "O(1)", "Find nearest shorter left/right per bar"],
      ["o", "monotonic-stack", "Monotonic increasing stack computing popped bar widths", "O(n)", "O(n)", "Push (startIdx, height); finalize width when shorter bar pops"],
    ],
    "binary-search": [
      ["o", "iterative-bs", "Iterative [l, r] binary search with safe midpoint", "O(log n)", "O(1)", "Standard l <= r narrowing"],
    ],
    "search-a-2d-matrix": [
      ["w", "row-then-col", "Find candidate row via scan + binary search row", "O(m + log n)", "O(1)", "Linear row pick then BS"],
      ["o", "double-bs-or-flat", "Two binary searches (row then col) or flattened m*n index", "O(log(m * n))", "O(1)", "Treat matrix as virtual sorted 1D array [0..m*n-1]"],
    ],
    "koko-eating-bananas": [
      ["b", "linear-speed", "Increment speed k = 1..max(piles)", "O(n * max(piles))", "O(1)", "Linear speed search"],
      ["o", "binary-search-answer", "Binary search minimum feasible eating speed [1..max]", "O(n log max(piles))", "O(1)", "Check sum(ceil(p/k)) <= h"],
    ],
    "time-based-key-value-store": [
      ["o", "map-list-bs", "HashMap key -> append-sorted (timestamp, value) + binary search", "O(1) set, O(log n) get", "O(n)", "Timestamps strictly increase, so bisect_right works directly"],
    ],
    "median-of-two-sorted-arrays": [
      ["w", "two-pointer-merge", "Merge step counting to half without building array", "O(m + n)", "O(1)", "Two-pointer count to median index"],
      ["o", "partition-binary-search", "Binary search cut partition on shorter array", "O(log min(m, n))", "O(1)", "Ensure Aleft <= Bright && Bleft <= Aright"],
    ],
    "copy-list-with-random-pointer": [
      ["w", "hashmap-twopass", "HashMap oldNode -> newNode copy + link pass", "O(n)", "O(n)", "Two passes with clone dictionary"],
      ["o", "interleave-o1", "Interleave A -> A' -> B -> B', wire randoms, then split", "O(n)", "O(1) aux", "Three-pass interleaved copy without hash map"],
    ],
    "add-two-numbers": [
      ["o", "carry-digit-loop", "Single-pass digit sum with carry + dummy head", "O(max(m, n))", "O(1) aux", "Loop while l1 || l2 || carry"],
    ],
    "find-the-duplicate-number": [
      ["w", "sort-or-set", "Sort or HashSet scan", "O(n) time / O(n) space", "O(n) or O(log n)", "HashSet seen check"],
      ["a", "binary-search-pigeonhole", "Binary search value range counting nums <= mid", "O(n log n)", "O(1)", "Non-mutating range binary search"],
      ["o", "floyd-cycle", "Floyd's cycle entrance detection (nums[i] pointer graph)", "O(n)", "O(1)", "Fast/slow intersection then second pointer from 0"],
    ],
    "lru-cache": [
      ["o", "hashmap-dll", "HashMap + doubly-linked list (or ordered map)", "O(1) get/put", "O(capacity)", "Move touched node to MRU, evict LRU tail on capacity"],
    ],
    "reverse-nodes-in-k-group": [
      ["w", "recursive-group", "Reverse k nodes if available then recurse", "O(n)", "O(n / k)", "Recursive group linking"],
      ["o", "iterative-group", "Iterative dummy + getKth + in-place k-segment reversal", "O(n)", "O(1)", "Check k ahead exists before reversing group in-place"],
    ],
    "diameter-of-binary-tree": [
      ["b", "all-nodes-depth", "Call maxDepth at each node", "O(n^2)", "O(h)", "Quadratic subtree height recomputation"],
      ["o", "postorder-height", "Single postorder DFS accumulating max(leftH + rightH)", "O(n)", "O(h)", "Update global diameter with left + right while returning 1 + max(left, right)"],
    ],
    "balanced-binary-tree": [
      ["b", "top-down-height", "Compute subtree height at every node top-down", "O(n^2)", "O(h)", "Repeated depth recomputation"],
      ["o", "bottom-up-sentinel", "Single bottom-up DFS returning -1 on imbalance", "O(n)", "O(h)", "Short-circuit with -1 sentinel if abs(l - r) > 1"],
    ],
    "binary-tree-right-side-view": [
      ["a", "dfs-right-first", "Reverse preorder (node, right, left) picking first per depth", "O(n)", "O(h)", "Add res[depth] when depth == res.length"],
      ["o", "bfs-level-last", "Level-order BFS taking last element per level", "O(n)", "O(n)", "Track rightMost node at each BFS level"],
    ],
    "count-good-nodes-in-binary-tree": [
      ["o", "dfs-max-so-far", "Preorder DFS passing running path maximum", "O(n)", "O(h)", "Increment count when node.val >= maxSoFar"],
    ],
    "kth-largest-element-in-a-stream": [
      ["w", "sorted-insert", "Keep sorted array / binary-insert", "O(n) add", "O(n)", "Linear array insertion"],
      ["o", "min-heap-k", "Size-k min-heap keeping top k elements", "O(log k) add", "O(k)", "Heap root is always kth largest"],
    ],
    "last-stone-weight": [
      ["w", "sort-loop", "Sort array after each smash", "O(n^2 log n)", "O(1)", "Re-sort after smash"],
      ["o", "max-heap", "Max-heap popping two heaviest stones", "O(n log n)", "O(n)", "Re-insert y - x when nonzero"],
    ],
    "k-closest-points-to-origin": [
      ["w", "full-sort", "Sort all points by squared distance", "O(n log n)", "O(1) aux", "Sort and slice [:k]"],
      ["a", "max-heap-k", "Bounded size-k max-heap saving space", "O(n log k)", "O(k)", "Evict farthest when heap size > k"],
      ["o", "quickselect", "Quickselect partitioning around kth squared distance", "O(n) avg", "O(1) aux", "In-place Hoare selection"],
    ],
    "kth-largest-element-in-an-array": [
      ["w", "full-sort", "Sort array and return nums[n - k]", "O(n log n)", "O(1)", "Full sort"],
      ["a", "min-heap-k", "Size-k min-heap keeping largest k", "O(n log k)", "O(k)", "Bounded min-heap"],
      ["o", "quickselect", "Randomized 3-way Quickselect", "O(n) avg", "O(1)", "3-way Dutch flag partition handles duplicates in O(n)"],
    ],
    "task-scheduler": [
      ["a", "max-heap-cooldown", "Max-heap + cooldown queue simulation", "O(N * n)", "O(1)", "Simulate cycles picking highest remaining freq"],
      ["o", "greedy-math", "Closed-form idle slot math max(N, (maxF - 1)*(n + 1) + countMax)", "O(N)", "O(1)", "Compute frame width by max frequency"],
    ],
    "design-twitter": [
      ["w", "scan-all-tweets", "Scan global tweet list filtering followees", "O(T)", "O(T)", "Reverse linear tweet filter"],
      ["o", "k-way-heap-merge", "Per-user tweet list + max-heap k-way merge of latest followees", "O(F log F + 10 log F)", "O(T + F)", "Push newest tail from each followed user into max-heap"],
    ],
    "subsets": [
      ["a", "cascading-iterative", "Iterative cascading append or bitmask loop", "O(n * 2^n)", "O(n) aux", "Bitmask 0..(1<<n)-1"],
      ["o", "backtracking", "Pick/skip DFS backtracking over index i", "O(n * 2^n)", "O(n) aux", "Push path copy at leaf / every node"],
    ],
    "combination-sum-ii": [
      ["o", "sorted-skip-dups", "Sort candidates + skip duplicates at same recursion depth", "O(2^n)", "O(n)", "if i > start && cand[i] === cand[i-1] continue"],
    ],
    "permutations": [
      ["a", "used-array", "DFS tracking boolean used[] array", "O(n * n!)", "O(n)", "Try unused elements cleanly"],
      ["o", "in-place-swap", "In-place swap backtracking at index i..n-1", "O(n * n!)", "O(n) stack", "Swap(i, j) then recurse i + 1"],
    ],
    "subsets-ii": [
      ["o", "sorted-skip-dups", "Sort + skip nums[i] === nums[i-1] on skip branch or loop level", "O(n * 2^n)", "O(n) aux", "Advance index past duplicate block on skip"],
    ],
    "palindrome-partitioning": [
      ["w", "backtrack-check", "Backtrack cuts checking palindrome linearly", "O(n * 2^n)", "O(n)", "Expand/check s[start..end]"],
      ["o", "backtrack-dp-precomp", "Precompute 2D palindrome DP table + backtrack partitions", "O(n * 2^n)", "O(n^2)", "Precomputed pal[l][r] avoids repeated scans"],
    ],
    "letter-combinations-of-a-phone-number": [
      ["o", "backtracking", "Digit-index DFS mapping keypad letters", "O(n * 4^n)", "O(n)", "Append char for each keypad option at index i"],
    ],
    "n-queens": [
      ["o", "bitmask-or-sets-bt", "Row-by-row backtracking tracking col, diag(r-c), antiDiag(r+c)", "O(n!)", "O(n)", "Use column and diagonal hash sets or bitmasks"],
    ],
    "generate-parentheses": [
      ["o", "backtrack-counts", "Track openCount < n and closeCount < openCount", "O(4^n / sqrt(n))", "O(n)", "Only allow ')' when close < open"],
    ],
    "max-area-of-island": [
      ["o", "dfs-bfs-area", "Flood-fill sink each land cell summing component area", "O(m * n)", "O(m * n)", "Return 1 + 4-neighbor flood area"],
    ],
    "walls-and-gates": [
      ["b", "per-gate-bfs", "Separate BFS from each gate without multi-source pruning", "O(G * m * n)", "O(m * n)", "Repeated per-gate search"],
      ["o", "multisource-bfs", "Multi-source BFS enqueueing all gates simultaneously", "O(m * n)", "O(m * n)", "Enqueue all 0-cells upfront so first visit guarantees shortest dist"],
    ],
    "rotting-oranges": [
      ["o", "multisource-bfs", "Multi-source BFS from all initial rotten oranges + fresh count", "O(m * n)", "O(m * n)", "Track remaining fresh count and elapsed minutes by level"],
    ],
    "surrounded-regions": [
      ["o", "border-dfs-flip", "DFS/BFS outward from border 'O's marking safe, flip remaining 'O'->'X'", "O(m * n)", "O(m * n)", "Invert framing: capture everything NOT connected to boundary"],
    ],
    "course-schedule-ii": [
      ["a", "dfs-postorder", "3-color DFS collecting postorder then reversing (or building prereqs first)", "O(V + E)", "O(V + E)", "Detect cycle via active visiting state"],
      ["o", "kahn-bfs", "Kahn's zero-indegree BFS producing exact valid order", "O(V + E)", "O(V + E)", "Collect nodes popped from zero-indegree queue; check len == n"],
    ],
    "redundant-connection": [
      ["b", "dfs-each-edge", "DFS check reachability before adding every edge", "O(n^2)", "O(n)", "Repeated graph reachability"],
      ["o", "union-find", "Union-Find returning first edge connecting existing component", "O(n * alpha)", "O(n)", "Disjoint set with path compression + rank"],
    ],
    "word-ladder": [
      ["w", "bfs-wildcards", "Standard BFS with pattern buckets (*ot -> hot, dot)", "O(M^2 * N)", "O(M^2 * N)", "Pre-index wildcard adjacency buckets"],
      ["o", "bidirectional-bfs", "Bidirectional BFS expanding smaller frontier between begin & end", "O(M^2 * N) faster factor", "O(M^2 * N)", "Expand smaller set each step until frontiers intersect"],
    ],
    "reconstruct-itinerary": [
      ["b", "backtrack-edges", "DFS trying edges lexicographically and backtracking on dead ends", "O(E^d)", "O(E)", "Backtrack on stuck partial path"],
      ["o", "hierholzer", "Hierholzer's postorder Eulerian circuit over sorted min-heaps", "O(E log E)", "O(E)", "Postorder DFS appends stuck node to route end, then reverse"],
    ],
    "min-cost-to-connect-all-points": [
      ["a", "kruskal", "Sort all n^2 edges + Union-Find MST", "O(n^2 log n)", "O(n^2)", "Kruskal over pairwise Manhattan weights"],
      ["o", "prim-o1-dense", "Prim's MST tracking minDist[] without full edge allocation", "O(n^2)", "O(n)", "Array-based Prim ideal for dense O(n^2) graph without heap blowup"],
    ],
    "network-delay-time": [
      ["a", "bellman-ford", "Bellman-Ford V-1 relaxation passes", "O(V * E)", "O(V)", "All-edge relaxations"],
      ["o", "dijkstra", "Dijkstra shortest path with min-heap from k", "O(E log V)", "O(V + E)", "Track visited/settled distances and return max"],
    ],
    "swim-in-rising-water": [
      ["a", "binary-search-bfs", "Binary search threshold T + grid BFS reachability", "O(n^2 log n)", "O(n^2)", "Monotonic threshold feasibility test"],
      ["o", "dijkstra-minimax", "Modified Dijkstra minimizing max elevation on path", "O(n^2 log n)", "O(n^2)", "Min-heap ordered by max(elevSoFar, grid[nr][nc])"],
    ],
    "cheapest-flights-within-k-stops": [
      ["w", "dijkstra-stops", "State-expanded Dijkstra (stops, cost, node)", "O(E * k log(V*k))", "O(V * k)", "Track best stops to prune worse cost+stops"],
      ["o", "bellman-ford-k1", "K+1 Bellman-Ford iterations reading snapshot prevPrices[]", "O(k * E)", "O(V)", "Read from previous round array so stops strictly increment by 1"],
    ],
    "min-cost-climbing-stairs": [
      ["a", "dp-array", "DP array dp[0..n]", "O(n)", "O(n)", "dp[i] = min(dp[i-1]+cost[i-1], dp[i-2]+cost[i-2])"],
      ["o", "rolling-two", "Two-variable rolling minimum cost", "O(n)", "O(1)", "Reuse cost array or keep two scalars"],
    ],
    "partition-equal-subset-sum": [
      ["o", "dp-set-or-1d", "1D boolean/set DP up to totalSum / 2", "O(n * sum)", "O(sum)", "Reverse sweep i from target down to num"],
      ["s", "bigint-bitset", "Bitset shift optimization (bits |= bits << num)", "O(n * sum / 64)", "O(sum / 64)", "Track reachable sums via BigInt bit-shifts"],
    ],
    "best-time-to-buy-and-sell-stock-with-cooldown": [
      ["a", "memo-state", "Top-down DP (i, buying) with O(n) table", "O(n)", "O(n)", "Cooldown jumps i+2 after sell"],
      ["o", "finite-state-o1", "O(1)-space state machine (hold, sold/cooldown, rest)", "O(n)", "O(1)", "Track 3 constant state scalars per day"],
    ],
    "coin-change-ii": [
      ["a", "dp-2d", "2D DP table (coins x amount)", "O(m * amount)", "O(m * amount)", "Outer coin loop avoids permutation double-counting"],
      ["o", "dp-1d-order", "1D forward DP iterating coins outer, amount inner", "O(m * amount)", "O(amount)", "Forward dp[a] += dp[a - coin] per coin"],
    ],
    "target-sum": [
      ["w", "dp-sum-map", "DP hash map tracking signed running sums", "O(n * totalSum)", "O(totalSum)", "Offset or map of sum -> count"],
      ["o", "subset-sum-reduce", "Reduce to positive subset count (total + target) / 2 in 1D DP", "O(n * totalSum)", "O(totalSum)", "Subset sum P = (total + target) / 2"],
    ],
    "interleaving-string": [
      ["a", "dp-2d", "2D DP table dp[i][j]", "O(m * n)", "O(m * n)", "Match s1[i] or s2[j] with s3[i+j]"],
      ["o", "dp-1d", "Rolling 1D boolean DP over shorter string", "O(m * n)", "O(min(m, n))", "In-place 1D update"],
    ],
    "longest-increasing-path-in-a-matrix": [
      ["b", "dfs-no-memo", "Unmemoized increasing DFS from each cell", "O(2^(m*n))", "O(m * n)", "Pure DFS"],
      ["a", "kahn-dag", "Out-degree / topological layer peeling from peaks or valleys", "O(m * n)", "O(m * n)", "Peel DAG longest chain bottom-up"],
      ["o", "dfs-memo", "DFS + 2D memo table (increasing edges guarantee DAG)", "O(m * n)", "O(m * n)", "Cache longest path starting at (r,c) without visited set"],
    ],
    "distinct-subsequences": [
      ["a", "dp-2d", "2D DP table dp[i][j]", "O(m * n)", "O(m * n)", "Add diagonal dp[i+1][j+1] when s[i]==t[j]"],
      ["o", "dp-1d-reverse", "Space-optimized 1D reverse sweep over t", "O(m * n)", "O(n)", "Traverse t backwards so dp[j+1] holds previous row"],
    ],
    "edit-distance": [
      ["a", "dp-2d", "2D Levenshtein DP table", "O(m * n)", "O(m * n)", "1 + min(insert, delete, replace) when chars differ"],
      ["o", "dp-1d", "1D rolling row with prevDiagonal scalar", "O(m * n)", "O(min(m, n))", "Keep prev diag cell in scalar during inner pass"],
    ],
    "burst-balloons": [
      ["b", "perm-dfs", "Try every bursting order recursively", "O(n!)", "O(n)", "Order explosion"],
      ["o", "interval-dp-last", "Interval DP picking LAST balloon i to burst inside (l, r)", "O(n^3)", "O(n^2)", "Frame subproblem by bursting i last so neighbors l and r stay intact"],
    ],
    "regular-expression-matching": [
      ["w", "dfs-memo", "Top-down memoized DFS (i, j) handling '*' star skip/consume", "O(m * n)", "O(m * n)", "Check p[j+1] === '*' for zero-or-more split"],
      ["o", "dp-bottom-up", "Bottom-up 2D/1D DP table", "O(m * n)", "O(n) or O(m*n)", "Transition match && dp[i+1][j+1] vs '*' split"],
    ],
    "jump-game-ii": [
      ["w", "dp", "O(n^2) DP min jumps to index i", "O(n^2)", "O(n)", "Check all predecessors"],
      ["o", "bfs-greedy-range", "Greedy implicit BFS tracking [l, r] window horizon", "O(n)", "O(1)", "Advance currentEnd boundary and increment jumps cleanly"],
    ],
    "gas-station": [
      ["b", "try-each-start", "Simulate circular trip from every start index", "O(n^2)", "O(1)", "Brute start trial"],
      ["o", "greedy-reset", "Single pass resetting start when running tank drops < 0", "O(n)", "O(1)", "Verify sum(gas) >= sum(cost); reset start to i + 1 on deficit"],
    ],
    "hand-of-straights": [
      ["o", "treemap-or-heap", "Min-heap + count map consuming smallest starts", "O(n log n)", "O(n)", "Pop stale zeros, decrement consecutive W values"],
      ["s", "count-roots-on", "O(n) linear pass finding sequence roots first", "O(n)", "O(n)", "Rewind to hand-start x where count[x-1] == 0 and batch subtract"],
    ],
    "merge-triplets-to-form-target-triplet": [
      ["o", "filter-valid-triplets", "Ignore any triplet exceeding target coordinate, track 3 axis hits", "O(n)", "O(1)", "Track 3 boolean flags for matching each target coordinate"],
    ],
    "partition-labels": [
      ["o", "last-occurrence-sweep", "Precompute last index of each char and split when i == end", "O(n)", "O(1)", "Extend current partition end = max(end, last[s[i]])"],
    ],
    "valid-parenthesis-string": [
      ["w", "dp-memo-or-stacks", "Two stacks (open indices, star indices) or DP", "O(n^2) DP / O(n) stacks", "O(n)", "Two-stack post-match index ordering"],
      ["o", "greedy-left-range", "Greedy [leftMin, leftMax] open-count interval", "O(n)", "O(1)", "Wildcard widens [leftMin-1, leftMax+1]; clamp leftMin >= 0"],
    ],
    "minimum-interval-to-include-each-query": [
      ["b", "query-scan", "Scan all intervals per query", "O(q * n)", "O(1)", "Brute check"],
      ["o", "sort-offline-heap", "Sort intervals & offline queries + min-heap of active sizes", "O(n log n + q log q)", "O(n + q)", "Push intervals starting <= q; lazy-pop expired ends < q"],
    ],
    "happy-number": [
      ["w", "hashset", "Detect cycle using seen HashSet", "O(log n)", "O(log n)", "Track seen sums"],
      ["o", "floyd-cycle", "Floyd's slow/fast digit-square cycle check", "O(log n)", "O(1)", "O(1) space cycle test"],
    ],
    "plus-one": [
      ["o", "reverse-carry", "Scan right-to-left breaking on first digit < 9", "O(n)", "O(1) aux", "Prepend 1 only on all-9 overflow"],
    ],
    "powx-n": [
      ["b", "multiply-n", "Multiply x iteratively n times", "O(n)", "O(1)", "TLE on large n"],
      ["o", "binary-exp", "Iterative binary exponentiation handling n < 0 safely", "O(log n)", "O(1)", "Square base and halve exponent"],
    ],
    "multiply-strings": [
      ["o", "schoolbook-array", "Grade-school index addition into len(m+n) digit buffer", "O(m * n)", "O(m + n)", "Multiply num1[i] * num2[j] directly into pos i+j and i+j+1"],
    ],
    "detect-squares": [
      ["o", "point-counts-diag", "Count points per coordinate; enumerate diagonal partners to test square", "O(1) add, O(n) count", "O(n)", "Loop matching same-x or non-zero dx == dy diagonal candidate"],
    ],
    "single-number": [
      ["w", "hashset-or-map", "HashMap frequency or HashSet", "O(n)", "O(n)", "Extra space count"],
      ["o", "xor", "XOR accumulate all numbers canceling pairs", "O(n)", "O(1)", "a ^ a == 0 leaves singleton"],
    ],
    "reverse-integer": [
      ["o", "mod-overflow-guard", "Pop digits with mod/div checking 32-bit signed bounds before multiply", "O(1)", "O(1)", "Compare against INT_MAX/10 and INT_MIN/10 before appending"],
    ],

    // NeetCode 250 additions, grouped by catalog topic.
    "concatenation-of-array": [
      ["o", "copy-twice", "Two writes per input value", "O(n)", "O(1) aux", "Preallocate 2n slots and write each value at i and i + n"],
    ],
    "longest-common-prefix": [
      ["o", "column-scan", "Character-by-character scan across words", "O(S)", "O(1) aux", "Stop at the first mismatch or end of a word; S is total input length"],
    ],
    "remove-element": [
      ["o", "compact", "Read/write compaction", "O(n)", "O(1)", "Advance the write index only for values that stay"],
    ],
    "majority-element": [
      ["w", "frequency-map", "Frequency map", "O(n) expected", "O(n)", "Count each value until one exceeds half the length"],
      ["o", "boyer-moore", "Boyer–Moore voting", "O(n)", "O(1)", "Cancel pairs of different values; the guaranteed majority survives"],
    ],
    "design-hashset": [
      ["a", "direct-address", "Boolean table for a bounded key range", "O(1) per operation, O(U) setup", "O(U)", "Index directly by key, where U is the size of the allowed key range"],
      ["o", "chained-buckets", "Separate chaining with resizable buckets", "O(1) expected amortized per operation", "O(n) with load-factor resizing", "Resolve collisions within a bucket and rehash when the table grows"],
    ],
    "design-hashmap": [
      ["a", "direct-address", "Direct indexing with a missing-value sentinel", "O(1) per operation, O(U) setup", "O(U)", "Use one slot per allowed key and a sentinel outside the value range"],
      ["o", "chained-buckets", "Buckets of key/value pairs", "O(1) expected amortized per operation", "O(n) with load-factor resizing", "Compare keys within their bucket and update a matching entry in place"],
    ],
    "sort-an-array": [
      ["a", "merge-sort", "Merge sort with a reusable buffer", "O(n log n)", "O(n)", "Merge sorted halves into one scratch array; this can preserve equal-key order"],
      ["o", "heap-sort", "In-place heap sort", "O(n log n)", "O(1)", "Heapify bottom-up and move the maximum to the sorted suffix"],
    ],
    "sort-colors": [
      ["a", "three-counts", "Count each color and rewrite", "O(n)", "O(1)", "Use three counters, then emit each color's run"],
      ["o", "three-way-partition", "Dutch national flag partition", "O(n)", "O(1)", "On a swap from the right boundary, inspect the incoming value before advancing"],
    ],
    "range-sum-query-2d-immutable": [
      ["o", "prefix-grid", "Padded 2D prefix sums", "O(r * c) setup, O(1) per query", "O(r * c)", "Use inclusion–exclusion over four corners of a zero-bordered prefix grid"],
    ],
    "best-time-to-buy-and-sell-stock-ii": [
      ["o", "positive-deltas", "Sum profitable adjacent increases", "O(n)", "O(1)", "Capture each rising run by adding its positive daily price changes"],
    ],
    "majority-element-ii": [
      ["w", "frequency-map", "Frequency map and threshold check", "O(n) expected", "O(n)", "Report every value whose frequency exceeds floor(n / 3)"],
      ["o", "two-vote-candidates", "Two-candidate Boyer–Moore voting", "O(n)", "O(1)", "Cancel triples of distinct values and verify the two remaining candidates"],
    ],
    "subarray-sum-equals-k": [
      ["w", "running-sum-per-start", "Running sum from every starting index", "O(n^2)", "O(1)", "Extend each start independently so negative values are handled"],
      ["o", "prefix-frequency", "Prefix-sum frequency map", "O(n) expected", "O(n)", "Seed the empty prefix, count previous prefixes at current minus k, then record current"],
    ],
    "first-missing-positive": [
      ["w", "positive-set", "Hash set of positive values", "O(n) expected", "O(n)", "Find the first absent value between 1 and n + 1"],
      ["o", "index-placement", "Place each positive at its matching index", "O(n)", "O(1)", "Swap values in [1, n] into value minus one slots; stop swaps on duplicates"],
    ],

    "reverse-string": [
      ["o", "end-swaps", "Swap inward from both ends", "O(n)", "O(1)", "Reverse the provided character array in place"],
    ],
    "valid-palindrome-ii": [
      ["o", "two-deletion-candidates", "Check both one-character deletions at the first mismatch", "O(n)", "O(1)", "At the first unequal pair, test the remaining range after skipping either endpoint"],
    ],
    "merge-strings-alternately": [
      ["o", "alternate-indices", "Alternate two read indices", "O(m + n)", "O(1) aux", "Append into a result buffer and include the remainder once one string ends"],
    ],
    "merge-sorted-array": [
      ["o", "merge-from-end", "Write the merge from the end", "O(m + n)", "O(1)", "Use the unused tail of the first array to avoid overwriting its unread values"],
    ],
    "remove-duplicates-from-sorted-array": [
      ["o", "unique-prefix", "Compact distinct values into a prefix", "O(n)", "O(1)", "Compare the read value with the last written value before copying"],
    ],
    "4sum": [
      ["o", "sort-two-pins", "Sort, fix two values, and sweep the remaining pair", "O(n^3)", "O(1) aux with in-place sort", "Skip duplicates at each depth and use a wide sum type"],
    ],
    "rotate-array": [
      ["w", "output-buffer", "Shift indexes through a temporary buffer", "O(n)", "O(n)", "Copy each element to its target index modulo n"],
      ["o", "three-reversals", "Three in-place reversals", "O(n)", "O(1)", "Reduce k modulo n, reverse the array, then reverse its two resulting parts"],
    ],
    "boats-to-save-people": [
      ["o", "sorted-greedy-pair", "Pair the heaviest with the lightest that fits", "O(n log n)", "O(1) aux with in-place sort", "Board the heaviest each turn and pair them with the lightest remaining if feasible"],
    ],
    "contains-duplicate-ii": [
      ["o", "rolling-set", "Set limited to the last k positions", "O(n) expected", "O(min(n, k + 1))", "Evict elements too far away before checking the current value"],
    ],
    "minimum-size-subarray-sum": [
      ["w", "prefix-binary-search", "Binary search on increasing prefix sums", "O(n log n)", "O(n)", "For each start, search for the first prefix that reaches the target gap"],
      ["o", "positive-window", "Expand and shrink a positive-sum window", "O(n)", "O(1)", "When the sum qualifies, record the length before removing the leftmost value"],
    ],
    "find-k-closest-elements": [
      ["w", "shrink-ends", "Remove the farther endpoint until k values remain", "O(n)", "O(1) aux", "On a tie, remove the larger value at the right boundary"],
      ["o", "binary-search-window-start", "Binary search for the best length-k window", "O(log(n - k + 1) + k)", "O(1) aux", "Compare the outgoing left value with the next right value to decide whether to shift"],
    ],

    "baseball-game": [
      ["o", "score-stack", "Stack of valid past scores", "O(n)", "O(n)", "Apply cancel, double, and sum commands to the latest valid rounds"],
    ],
    "implement-stack-using-queues": [
      ["o", "rotate-on-push", "One queue rotated on push", "O(n) push, O(1) pop and top", "O(n)", "Move older entries behind the new value so the queue front is the stack top"],
    ],
    "implement-queue-using-stacks": [
      ["o", "lazy-transfer", "Input and output stacks", "O(1) amortized per operation", "O(n)", "Transfer the input batch only when the output stack is empty"],
    ],
    "asteroid-collision": [
      ["o", "survivor-stack", "Stack of surviving asteroids", "O(n)", "O(n)", "Only a positive survivor and an incoming negative can collide"],
    ],
    "online-stock-span": [
      ["o", "price-span-stack", "Decreasing stack of prices with combined spans", "O(1) amortized per quote", "O(n)", "Absorb spans from all stack prices no greater than the new quote"],
    ],
    "simplify-path": [
      ["o", "component-stack", "Stack of normalized path components", "O(n)", "O(n)", "Skip empty and dot components, pop for double dot, and keep other names literally"],
    ],
    "decode-string": [
      ["o", "repeat-stack", "Stack of nested repeat frames", "O(n + W)", "O(n + L)", "Collect chunks per bracket frame; W is characters copied during expansion and L is final output length"],
    ],
    "maximum-frequency-stack": [
      ["o", "frequency-stacks", "Frequency map plus a stack for each count", "O(1) expected per operation", "O(n)", "Pop the newest value from the highest nonempty frequency stack"],
    ],

    "search-insert-position": [
      ["o", "lower-bound", "Binary search for the first value at least the target", "O(log n)", "O(1)", "Keep a half-open search interval so the array length is a valid result"],
    ],
    "guess-number-higher-or-lower": [
      ["o", "binary-with-oracle", "Binary search using the guess response", "O(log n) calls", "O(1)", "Narrow to the indicated half and stop when the response is zero"],
    ],
    "sqrtx": [
      ["o", "floor-root-search", "Binary search for the integer square root", "O(log x) for x ≥ 2", "O(1)", "Compare mid with x divided by mid to avoid overflow, handling zero separately"],
    ],
    "capacity-to-ship-packages-within-d-days": [
      ["o", "capacity-bisection", "Binary search capacity with a greedy day count", "O(n log(S + 1))", "O(1)", "For each capacity, start a new day only when the next package would overflow; S is total weight"],
    ],
    "search-in-rotated-sorted-array-ii": [
      ["o", "skip-ambiguous-duplicates", "Rotated binary search with duplicate trimming", "O(n) worst case", "O(1)", "Shrink equal boundaries when they hide which half is sorted; otherwise eliminate one half"],
    ],
    "split-array-largest-sum": [
      ["o", "largest-sum-bisection", "Binary search the maximum allowed segment sum", "O(n log(S + 1))", "O(1)", "Greedily count splits under a candidate bound; S is the sum of the nonnegative array"],
    ],
    "find-in-mountain-array": [
      ["o", "peak-and-two-searches", "Find the peak, then binary-search both slopes", "O(log n) calls", "O(1)", "Search the increasing side first to return the smallest matching index"],
    ],

    "reverse-linked-list-ii": [
      ["o", "sublist-head-insertion", "Reverse the selected segment in one pass", "O(n)", "O(1)", "Anchor the node before the reversal with a dummy head; reconnect both segment ends"],
    ],
    "design-circular-queue": [
      ["o", "ring-buffer", "Fixed-size ring buffer with size tracking", "O(1) per operation", "O(k)", "Wrap front and insertion positions modulo capacity; distinguish full from empty with size"],
    ],
    "lfu-cache": [
      ["o", "frequency-lru-buckets", "Key lookup plus LRU lists grouped by frequency", "O(1) expected per operation", "O(capacity)", "Maintain the lowest frequency; evict its least recently used member"],
    ],

    "binary-tree-inorder-traversal": [
      ["o", "inorder-stack", "Explicit stack for left, node, right traversal", "O(n)", "O(h) aux", "Stack the left spine, visit the next node, then follow its right child"],
      ["s", "morris-threading", "Morris inorder traversal", "O(n)", "O(1) aux", "Temporarily thread each predecessor back to its ancestor and remove the thread after use"],
    ],
    "binary-tree-preorder-traversal": [
      ["o", "preorder-stack", "Stack traversal visiting the root first", "O(n)", "O(h) aux", "Push the right child first so the left subtree is visited next"],
    ],
    "binary-tree-postorder-traversal": [
      ["o", "postorder-stack", "One-stack postorder with last-visited tracking", "O(n)", "O(h) aux", "Visit a node only after its children; track whether its right subtree is complete"],
    ],
    "insert-into-a-binary-search-tree": [
      ["o", "iterative-descent", "Follow the BST search path to an empty child", "O(h)", "O(1) aux", "Track the parent and attach the new node on the correct side"],
    ],
    "delete-node-in-a-bst": [
      ["o", "successor-relink", "Iterative search and successor replacement", "O(h)", "O(1) aux", "For two children, take the leftmost right-subtree value and splice out its original node"],
    ],
    "construct-quad-tree": [
      ["w", "scan-square", "Scan each region for a uniform value", "O(n^2 log n)", "O(log n) aux", "Split mixed regions; n is the side length and the output tree is excluded"],
      ["o", "prefix-region-check", "Use a prefix grid to test regions in constant time", "O(n^2)", "O(n^2) aux", "A region is uniform if its sum is zero or equals its area"],
    ],
    "house-robber-iii": [
      ["o", "rob-or-skip-pair", "Postorder DP with rob and skip totals", "O(n)", "O(h)", "Robbing a node forces skips for both children; skipping frees both choices"],
    ],
    "delete-leaves-with-a-given-value": [
      ["o", "postorder-pruning", "Prune matching leaves bottom-up", "O(n)", "O(h)", "After updating both children, check whether their parent has become a matching leaf"],
    ],

    "single-threaded-cpu": [
      ["o", "arrival-order-min-heap", "Sort arrivals and pick from a duration/index heap", "O(n log n)", "O(n)", "Jump time when idle and break equal-duration ties by original index"],
    ],
    "reorganize-string": [
      ["o", "hold-previous-letter", "Frequency heap holding back the last letter", "O(n log(A + 1))", "O(A) aux", "Reinsert the previous letter only after placing a different one; A is distinct letters"],
    ],
    "longest-happy-string": [
      ["o", "three-letter-greedy", "Max heap with a second-choice fallback", "O(a + b + c)", "O(1) aux", "Use the most frequent remaining letter unless it would form a triple"],
    ],
    "car-pooling": [
      ["a", "sorted-deltas", "Sort and sweep passenger changes", "O(n log n)", "O(n)", "Combine changes at the same stop before comparing to capacity"],
      ["o", "distance-difference-array", "Difference array over the bounded route", "O(n + U)", "O(U)", "Add passengers at pickup, subtract at drop-off, then scan U route positions"],
    ],
    "ipo": [
      ["o", "affordability-and-profit", "Capital-ordered sweep and max heap of profits", "O(n log n + k log(n + 1))", "O(n)", "Add every newly affordable project before taking the most profitable one"],
    ],

    "sum-of-all-subset-xor-totals": [
      ["w", "enumerate-xors", "Enumerate subsets with a running XOR", "O(2^n)", "O(n)", "Carry the subset XOR down include and exclude branches"],
      ["o", "bit-contribution", "OR the inputs and count each contributing bit", "O(n)", "O(1)", "Each bit present in any element is set in half of all subset XOR results"],
    ],
    "combinations": [
      ["o", "pruned-choose-k", "Increasing combinations with a capacity bound", "O(k * C(n, k))", "O(k) aux", "Stop a branch when too few larger values remain to complete it"],
    ],
    "permutations-ii": [
      ["o", "sort-skip-siblings", "Sorted backtracking with duplicate sibling checks", "O(n * n!) worst case", "O(n) aux", "At each depth, skip an equal unused value when its predecessor has not been used in this branch"],
    ],
    "matchsticks-to-square": [
      ["o", "four-side-search", "Place longest sticks first into four bounded sides", "O(n log n + 4^n) worst case", "O(n)", "Skip equivalent side totals and prune placements exceeding one quarter of the sum"],
    ],
    "partition-to-k-equal-sum-subsets": [
      ["o", "mask-remainder-dp", "Bitmask DP storing the current subset remainder", "O(n * 2^n)", "O(2^n)", "A reachable mask can add an unused value only if it fits before the next target boundary"],
    ],
    "n-queens-ii": [
      ["o", "available-square-bits", "Row search with column and diagonal bitmasks", "O(n!) upper bound", "O(n)", "Enumerate the available bits in the current row and shift each diagonal mask for the next row"],
    ],
    "word-break-ii": [
      ["o", "trie-and-reachable-cuts", "Build feasible word cuts, then enumerate sentences", "O(D + n * L + R)", "O(D + n * L) aux", "Use a trie to find cuts reaching the end; D is dictionary length, L the longest word, and R total output length"],
    ],
    "extra-characters-in-a-string": [
      ["o", "suffix-dp-trie", "Suffix DP with trie lookups", "O(D + n * L)", "O(D + n)", "At each index, either pay one extra character or advance past a dictionary match; D is dictionary length and L is longest word"],
    ],

    "island-perimeter": [
      ["o", "exposed-grid-edges", "Count exposed edges of each land cell", "O(r * c)", "O(1)", "Add four per land cell and subtract two per shared edge found above or to the left"],
    ],
    "verifying-an-alien-dictionary": [
      ["o", "ranked-adjacent-compare", "Rank letters and compare adjacent words", "O(S)", "O(1) for the fixed alphabet", "Use the first differing letter; a longer word cannot come before its exact prefix"],
    ],
    "find-the-town-judge": [
      ["o", "trust-balance", "Incoming minus outgoing trust counts", "O(n + e)", "O(n)", "The judge receives trust from n − 1 people and trusts nobody"],
    ],
    "open-the-lock": [
      ["o", "combination-bfs", "BFS over four-digit lock states", "O(10^4 + b)", "O(10^4 + b)", "Turn one dial at a time, skip visited states and b deadends, and return the first target distance"],
    ],
    "course-schedule-iv": [
      ["o", "transitive-closure", "Reachability closure before answering prerequisite queries", "O(n^3 + q)", "O(n^2) aux", "For each intermediate course, join paths entering and leaving it"],
    ],
    "accounts-merge": [
      ["o", "email-union-find", "Union emails by account and sort each connected group", "O(E * α(U) + U log U) expected", "O(U) aux", "First-seen email anchors each account; E counts email occurrences and U counts distinct addresses"],
    ],
    "evaluate-division": [
      ["a", "ratio-graph-search", "Search the reciprocal ratio graph per query", "O(E + q * (V + E))", "O(V + E) aux", "Multiply edge weights along a path and reject unknown variables"],
      ["o", "weighted-union-find", "Weighted union-find of variable ratios", "O((E + q) * α(V)) expected", "O(V) aux", "Store each variable's ratio to its parent; same-root queries divide root-relative weights"],
    ],
    "minimum-height-trees": [
      ["o", "peel-leaves", "Peel leaf layers until the tree centers remain", "O(n)", "O(n)", "Remove degree-one vertices in batches until at most two vertices remain"],
    ],

    "path-with-minimum-effort": [
      ["o", "minimax-dijkstra", "Dijkstra with maximum-edge path cost", "O(r * c * log(r * c + 1))", "O(r * c)", "A move costs the larger of the current effort and the height difference"],
    ],
    "find-critical-and-pseudo-critical-edges-in-minimum-spanning-tree": [
      ["o", "kruskal-edge-classification", "Kruskal trials excluding or forcing each edge", "O(E^2 * α(V) + E log E)", "O(V + E) aux", "Compare each modified tree with the baseline; disconnected exclusions also make an edge critical"],
      ["s", "weight-batch-bridges", "Union-find with bridges within equal-weight batches", "O(E log E + E * α(V))", "O(V + E)", "Contract lower-weight components, find bridges by edge ID so parallel edges work, then union each batch"],
    ],
    "build-a-matrix-with-conditions": [
      ["o", "two-topological-orders", "Topologically sort rows and columns separately", "O(k^2 + R + C)", "O(k + R + C) aux", "Reject cycles in either ordering and place each value at its two ranks; R and C count constraints"],
    ],
    "greatest-common-divisor-traversal": [
      ["o", "prime-factor-union", "Factor with a sieve and union indices sharing primes", "O(M log log M + n log M * α(n))", "O(M + n)", "Use smallest prime factors up to M = max(nums); any 1 isolates its index when n > 1"],
    ],

    "n-th-tribonacci-number": [
      ["o", "rolling-three", "Roll the last three Tribonacci values", "O(n)", "O(1)", "Start from 0, 1, 1 and shift the three-value state once per index"],
    ],
    "combination-sum-iv": [
      ["o", "ordered-sum-dp", "Count ordered sums by increasing target value", "O(n * T)", "O(T)", "Initialize one way to form zero, then add ways for each possible last number; T is the target"],
    ],
    "perfect-squares": [
      ["o", "min-squares-dp", "Minimum-count DP over square choices", "O(n * sqrt(n))", "O(n)", "For each total, try every square that fits and take one plus the best remainder"],
      ["s", "square-theorems", "Classify using one- and two-square tests and Legendre’s theorem", "O(sqrt(n))", "O(1)", "Remove powers of four when testing the four-square condition; test sums of two squares before returning three"],
    ],
    "integer-break": [
      ["w", "partition-dp", "Dynamic programming over the first cut", "O(n^2)", "O(n)", "Compare leaving the remainder whole with breaking it further"],
      ["o", "greedy-threes", "Break into threes with a remainder check", "O(n)", "O(1)", "Leave four as 2 × 2 instead of 3 × 1 and handle n = 2 or 3 separately"],
    ],
    "stone-game-iii": [
      ["o", "rolling-score-difference", "Suffix score-difference DP with three rolling values", "O(n)", "O(1)", "Try taking one to three stones and subtract the opponent’s best difference on the remainder"],
    ],

    "unique-paths-ii": [
      ["o", "rolling-path-counts", "One-row path counts with obstacle resets", "O(r * c)", "O(c)", "Combine paths from above and the left; reset a blocked cell to zero"],
    ],
    "minimum-path-sum": [
      ["o", "rolling-grid-cost", "One-row grid minimum DP", "O(r * c)", "O(c)", "Add each cell's weight to the cheaper reachable top or left cost"],
    ],
    "last-stone-weight-ii": [
      ["o", "half-sum-knapsack", "Subset-sum knapsack up to half the total weight", "O(n * S)", "O(S)", "Update reachable sums downward per stone; maximize the smaller pile to minimize the final difference"],
    ],
    "stone-game": [
      ["a", "interval-score-dp", "Interval score-difference DP", "O(n^2)", "O(n)", "For an interval, maximize the endpoint score minus the opponent's optimal remainder"],
      ["o", "parity-strategy", "Choose the larger parity class", "O(1) under the stated constraints", "O(1)", "With even piles and an odd total, the first player can force the parity class with the greater sum"],
    ],
    "stone-game-ii": [
      ["o", "suffix-minimax-m", "Memoized suffix game with index and M", "O(n^3)", "O(n^2)", "Take the suffix total minus the opponent’s maximum after each allowed pick size"],
    ],

    "lemonade-change": [
      ["o", "five-ten-counts", "Track fives and tens and spend tens first on large change", "O(n)", "O(1)", "For a twenty, prefer one ten and one five when available"],
    ],
    "maximum-sum-circular-subarray": [
      ["o", "dual-kadane", "Track both maximum and minimum non-wrapping subarrays", "O(n)", "O(1)", "Compare the normal best with total minus the minimum; reject the empty wrap in an all-negative array"],
    ],
    "longest-turbulent-subarray": [
      ["o", "alternating-sign-run", "Track the run of alternating comparisons", "O(n)", "O(1)", "A tie clears the run; a repeated sign starts a new length-two run"],
    ],
    "jump-game-vii": [
      ["o", "reachability-window", "Sliding count of reachable predecessor positions", "O(n)", "O(n)", "For each zero, check whether any reachable index falls between i − maxJump and i − minJump"],
    ],
    "dota2-senate": [
      ["o", "party-index-queues", "Two queues of senators’ next turn indices", "O(n)", "O(n)", "The earlier senator bans the later one and returns with index increased by n"],
    ],
    "candy": [
      ["o", "left-right-sweeps", "Two greedy passes combining neighbor requirements", "O(n)", "O(n)", "For each child, keep the larger requirement imposed by the two directions"],
      ["s", "slope-counting", "Count rising and falling run lengths", "O(n)", "O(1)", "Use triangular run totals and count their shared peak using the larger slope requirement"],
    ],
    "meeting-rooms-iii": [
      ["o", "free-and-busy-heaps", "Two heaps for free rooms and busy end times", "O(m log m + n + m log(n + 1))", "O(n) aux with in-place sort", "Release finished rooms before each meeting and break equal end times by smallest room number"],
    ],

    "excel-sheet-column-title": [
      ["o", "bijective-base-26", "Bijective base-26 conversion", "O(log(n + 1))", "O(1) aux", "Subtract one before extracting each digit so the alphabet has no zero digit"],
    ],
    "greatest-common-divisor-of-strings": [
      ["o", "virtual-commutation-and-gcd", "Compare virtual concatenations and take the GCD-length prefix", "O(m + n)", "O(1) aux", "Compare both concatenation orders by index without building them; a mismatch rules out a common repeating block"],
    ],
    "insert-greatest-common-divisors-in-linked-list": [
      ["o", "adjacent-euclid", "Single list pass using Euclid’s algorithm", "O(n log(V + 1))", "O(1) aux", "Splice each new GCD node between original neighbors, then advance to the next original node"],
    ],
    "transpose-matrix": [
      ["o", "swap-result-indices", "Copy into a result with swapped dimensions", "O(r * c)", "O(1) aux", "Write input row r, column c to output row c, column r"],
    ],
    "roman-to-integer": [
      ["o", "next-symbol-comparison", "Linear scan with subtractive-pair handling", "O(n)", "O(1)", "Subtract a symbol when the next one is larger; otherwise add it"],
    ],
    "add-binary": [
      ["o", "right-to-left-carry", "Right-to-left digit addition with carry", "O(max(m, n))", "O(1) aux", "Accumulate bits in reverse order and include a final carry before reversing"],
    ],
    "bitwise-and-of-numbers-range": [
      ["o", "common-high-bit-prefix", "Shift away bits below the common prefix", "O(w)", "O(1)", "Shift both endpoints until equal, then restore the removed low positions as zeros"],
    ],
    "minimum-array-end": [
      ["o", "fill-unset-bits", "Insert bits of n − 1 into zero positions of x", "O(log(x + 1) + log(n + 1))", "O(1)", "Preserve every set bit of x and fill uncovered positions from least significant to most significant"],
    ],
    // Extended catalog. h denotes tree height, and aux excludes the output.
    "find-first-and-last-position-of-element-in-sorted-array": [
      ["o", "binary-search", "Two boundary searches", "O(log n)", "O(1)", "Find the first position at least the target and the first strictly greater"],
    ],
    "next-permutation": [
      ["o", "permutation-step", "Pivot, swap and reverse", "O(n)", "O(1)", "Swap the rightmost ascent with its smallest larger successor and reverse the suffix"],
    ],
    "move-zeroes": [
      ["o", "in-place-partition", "Stable write pointer", "O(n)", "O(1)", "Write nonzero values in order and fill the remaining suffix with zeros"],
    ],
    "lowest-common-ancestor-of-a-binary-tree": [
      ["o", "tree-dfs", "Postorder subtree search", "O(n)", "O(h)", "Return a matched node or combine matches from both children at their parent"],
    ],
    "palindrome-linked-list": [
      ["o", "list-reversal", "Reverse and compare halves", "O(n)", "O(1)", "Find the midpoint, reverse the second half, compare and restore"],
    ],
    "symmetric-tree": [
      ["o", "tree-dfs", "Recursive mirror pairs", "O(n)", "O(h)", "Compare opposite children in pairs, including nulls"],
    ],
    "intersection-of-two-linked-lists": [
      ["o", "pointer-switch", "Switch heads at each end", "O(m + n)", "O(1)", "Walk equal total distances by switching lists at null and comparing node identity"],
    ],
    "palindrome-number": [
      ["o", "digit-arithmetic", "Reverse half the digits", "O(d) for d digits", "O(1)", "Handle negatives and trailing zeros before comparing the two halves"],
    ],
    "linked-list-cycle-ii": [
      ["o", "fast-slow", "Floyd cycle entry", "O(n)", "O(1)", "After meeting, restart one pointer at the head and advance both one step"],
    ],
    "pascals-triangle": [
      ["o", "row-dp", "Build from the previous row", "O(n^2)", "O(1) aux", "Fill interior entries from the two parents above"],
    ],
    "find-peak-element": [
      ["o", "binary-search", "Binary search by slope", "O(log n)", "O(1)", "Keep the uphill side by comparing the midpoint with its right neighbor"],
    ],
    "flatten-binary-tree-to-linked-list": [
      ["o", "tree-dfs", "Reverse preorder traversal", "O(n)", "O(h)", "Visit right then left before linking each node to its successor"],
    ],
    "longest-valid-parentheses": [
      ["o", "stack", "Stack of unmatched indices", "O(n)", "O(n)", "Track the last unmatched boundary to measure each valid suffix"],
    ],
    "middle-of-the-linked-list": [
      ["o", "fast-slow", "Fast and slow pointers", "O(n)", "O(1)", "Advance the fast pointer twice per step while two steps are available"],
    ],
    "find-all-anagrams-in-a-string": [
      ["o", "fixed-window", "Fixed-length frequency window", "O(n + m)", "O(1) aux", "Slide a window the size of the pattern and compare 26 lowercase counts"],
    ],
    "swap-nodes-in-pairs": [
      ["o", "list-reversal", "Iterative pair rewiring", "O(n)", "O(1)", "Use a dummy predecessor and reconnect each swapped pair to the remainder"],
    ],
    "single-element-in-a-sorted-array": [
      ["o", "binary-search", "Even-aligned binary search", "O(log n)", "O(1)", "Align the midpoint to an even index and check whether its pair is intact"],
    ],
    "search-a-2d-matrix-ii": [
      ["o", "matrix-staircase", "Staircase search from a corner", "O(m + n)", "O(1)", "From the top right, drop a column for large values or a row for small ones"],
    ],
    "sort-list": [
      ["o", "merge-list", "Bottom-up merge sort", "O(n log n)", "O(1) aux", "Merge adjacent runs in place and double the run length each pass"],
    ],
    "all-nodes-distance-k-in-binary-tree": [
      ["o", "tree-bfs", "Parent map and level traversal", "O(n)", "O(n)", "Add parent links and visit each node once up to distance k from the target"],
    ],
    "binary-tree-zigzag-level-order-traversal": [
      ["o", "tree-bfs", "Level-order traversal with alternating writes", "O(n)", "O(w) aux for width w", "Write each level at forward or reversed indices"],
    ],
    "maximal-rectangle": [
      ["o", "monotonic-stack", "Histogram per row", "O(m * n)", "O(n)", "Maintain consecutive heights per column and solve each histogram with a stack"],
    ],
    "convert-sorted-array-to-binary-search-tree": [
      ["o", "tree-construction", "Recursive midpoint construction", "O(n)", "O(log n) aux", "Choose middle roots recursively using index ranges without copying subarrays"],
    ],
    "path-sum-iii": [
      ["o", "prefix-sum", "Prefix counts on the current path", "O(n) expected", "O(h)", "Count matching prefix sums and remove the current sum while backtracking"],
    ],
    "3sum-closest": [
      ["o", "sorted-sum", "Sort and scan with two pointers", "O(n^2)", "O(log n) sort stack", "Fix one value and move the other pointers toward the target"],
    ],
    "integer-to-english-words": [
      ["o", "digit-arithmetic", "Format groups of three digits", "O(1) for 32-bit input", "O(1) for 32-bit input", "Spell each nonzero group and add its scale, handling zero separately"],
    ],
    "fizz-buzz": [
      ["o", "simulation", "Divisibility scan", "O(n) fixed-width integers", "O(1) aux", "Append both applicable labels before falling back to the number"],
    ],
  };

  function canonicalizeSlug(value) {
    if (catalogMemberships?.canonicalSlug) return catalogMemberships.canonicalSlug(value);
    return String(value || "").trim().toLowerCase().replace(/\/+$/g, "");
  }

  function normalizeLadderEntry(tuple, slug, idx) {
    const [code, tierKey, label, timeComplexity, spaceComplexity, techniqueHint] = tuple;
    const tier = TIER_CODE_MAP[code] || "interview-optimal";
    return Object.freeze({
      tierKey: String(tierKey || `${slug}-${idx + 1}`),
      tier,
      label: String(label || APPROACH_TIER_META[tier].label),
      timeComplexity: String(timeComplexity || ""),
      spaceComplexity: String(spaceComplexity || ""),
      isExpected: tier === "interview-optimal" || tier === "stretch" || tier === "interview-alternative",
      techniqueHint: String(techniqueHint || ""),
    });
  }

  const LADDERS = (() => {
    const map = {};
    for (const [rawSlug, entries] of Object.entries(RAW_LADDERS)) {
      const slug = canonicalizeSlug(rawSlug);
      map[slug] = Object.freeze(entries.map((tuple, idx) => normalizeLadderEntry(tuple, slug, idx)));
    }
    return Object.freeze(map);
  })();

  function getApproachLadder(slugOrProblem) {
    const rawSlug =
      typeof slugOrProblem === "string"
        ? slugOrProblem
        : catalogMemberships?.problemSlug?.(slugOrProblem) || slugOrProblem?.titleSlug || slugOrProblem?.slug || "";
    const slug = canonicalizeSlug(rawSlug);
    const entries = LADDERS[slug];
    if (entries) return entries;
    // Title fallback for problems without explicit titleSlug
    if (typeof slugOrProblem === "string" && slugOrProblem.includes(" ")) {
      const fromTitle = canonicalizeSlug(slugOrProblem.toLowerCase().replace(/\bsoduku\b/g, "sudoku").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
      if (LADDERS[fromTitle]) return LADDERS[fromTitle];
    }
    return null;
  }

  function getFallbackLadder() {
    return [
      Object.freeze({
        tierKey: "fallback-brute",
        tier: "brute-force",
        label: "Brute force / TLE risk",
        timeComplexity: "",
        spaceComplexity: "",
        isExpected: false,
        techniqueHint: "",
      }),
      Object.freeze({
        tierKey: "fallback-suboptimal",
        tier: "better-than-brute",
        label: "Working, faster approach exists",
        timeComplexity: "",
        spaceComplexity: "",
        isExpected: false,
        techniqueHint: "",
      }),
      Object.freeze({
        tierKey: "fallback-alternative",
        tier: "interview-alternative",
        label: "Alternative interview approach",
        timeComplexity: "",
        spaceComplexity: "",
        isExpected: true,
        techniqueHint: "",
      }),
      Object.freeze({
        tierKey: "fallback-optimal",
        tier: "interview-optimal",
        label: "Interview optimal",
        timeComplexity: "",
        spaceComplexity: "",
        isExpected: true,
        techniqueHint: "",
      }),
      Object.freeze({
        tierKey: "fallback-stretch",
        tier: "stretch",
        label: "Stretch / follow-up",
        timeComplexity: "",
        spaceComplexity: "",
        isExpected: true,
        techniqueHint: "",
      }),
    ];
  }

  function getSuggestedGoalTarget(slugOrProblem, currentTier, currentTierKey = "") {
    return suggestGoalFromLadder(getApproachLadder(slugOrProblem), currentTier, currentTierKey);
  }

  // A ladder may hold more than one "o" entry when they trade time against space: neither is faster and
  // smaller at once, so both are optimal and both earn expected credit.
  function getOptimalSolutions(slugOrProblem) {
    return (getApproachLadder(slugOrProblem) || []).filter((item) => item.tier === "interview-optimal");
  }

  function suggestGoalFromLadder(ladder, currentTier, currentTierKey = "") {
    if (!ladder || ladder.length === 0) {
      if (currentTier === "brute-force" || currentTier === "better-than-brute") {
        return {
          goalType: "optimize",
          targetTier: "interview-optimal",
          targetComplexity: "Faster optimal complexity",
          techniqueHint: "",
          label: "Optimal interview solution",
        };
      }
      if (currentTier === "interview-optimal") {
        return {
          goalType: "alternative",
          targetTier: "interview-alternative",
          targetComplexity: "",
          techniqueHint: "",
          label: "Alternative paradigm or O(1) space",
        };
      }
      return null;
    }

    if (currentTier === "brute-force" || currentTier === "better-than-brute") {
      const preferred =
        ladder.find((item) => item.tier === "interview-optimal") ||
        ladder.find((item) => item.tier === "stretch") ||
        ladder.find((item) => item.tier === "interview-alternative") ||
        ladder.find((item) => item.tier === "better-than-brute" && item.tierKey !== currentTierKey);
      if (!preferred) return null;
      return {
        goalType: "optimize",
        targetTier: preferred.tier,
        targetComplexity: [preferred.timeComplexity && `${preferred.timeComplexity} time`, preferred.spaceComplexity && `${preferred.spaceComplexity} space`].filter(Boolean).join(", "),
        techniqueHint: preferred.techniqueHint || preferred.label,
        label: preferred.label,
      };
    }

    if (currentTier === "interview-optimal") {
      const stretch = ladder.find((item) => item.tier === "stretch");
      const otherOptimal = currentTierKey && ladder.find((item) => item.tier === "interview-optimal" && item.tierKey !== currentTierKey);
      if (!stretch && otherOptimal) {
        return {
          goalType: "alternative",
          targetTier: "interview-optimal",
          targetComplexity: [otherOptimal.timeComplexity && `${otherOptimal.timeComplexity} time`, otherOptimal.spaceComplexity && `${otherOptimal.spaceComplexity} space`].filter(Boolean).join(", "),
          techniqueHint: otherOptimal.techniqueHint || otherOptimal.label,
          label: otherOptimal.label,
        };
      }
      if (stretch) {
        return {
          goalType: "stretch",
          targetTier: "stretch",
          targetComplexity: [stretch.timeComplexity && `${stretch.timeComplexity} time`, stretch.spaceComplexity && `${stretch.spaceComplexity} space`].filter(Boolean).join(", "),
          techniqueHint: stretch.techniqueHint || stretch.label,
          label: stretch.label,
        };
      }
      const alt = ladder.find((item) => item.tier === "interview-alternative");
      if (alt) {
        return {
          goalType: "alternative",
          targetTier: "interview-alternative",
          targetComplexity: [alt.timeComplexity && `${alt.timeComplexity} time`, alt.spaceComplexity && `${alt.spaceComplexity} space`].filter(Boolean).join(", "),
          techniqueHint: alt.techniqueHint || alt.label,
          label: alt.label,
        };
      }
    }

    if (currentTier === "interview-alternative") {
      const opt = ladder.find((item) => item.tier === "interview-optimal") || ladder.find((item) => item.tier === "stretch");
      if (opt) {
        return {
          goalType: opt.tier === "stretch" ? "stretch" : "optimize",
          targetTier: opt.tier,
          targetComplexity: [opt.timeComplexity && `${opt.timeComplexity} time`, opt.spaceComplexity && `${opt.spaceComplexity} space`].filter(Boolean).join(", "),
          techniqueHint: opt.techniqueHint || opt.label,
          label: opt.label,
        };
      }
    }
    return null;
  }

  return Object.freeze({
    APPROACH_TIER_META,
    LADDERS,
    getApproachLadder,
    getFallbackLadder,
    getSuggestedGoalTarget,
    getOptimalSolutions,
    suggestGoalFromLadder,
  });
});
