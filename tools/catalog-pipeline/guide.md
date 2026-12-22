# Labeling guide (version 2)

Label each problem from its title, LeetCode tags, difficulty and the statement excerpt, plus what you know about it. Choose values only from the fixed lists, spelled exactly. Give a confidence for every field: high, medium or low. When you are unsure, say low; an honest low is more useful than a guess. If you don't know the problem and the excerpt isn't enough, set "recognized": false and leave the fields out.

## Fields

- **topic**: the one NeetCode-style topic a learner would practice it under. When two fit, choose the topic of the key idea, not of the data structure in the input (a heap used to schedule intervals is Intervals only if the interval reasoning is the hard part).
- **technique**: the single main technique of the standard interview solution, from the list below. Choose the most specific one that fits.
- **kind**: decide in this order and stop at the first that applies:
  1. **basic**: an Easy whose expected solution is a direct application with no key insight (a loop, one hash set, a textbook traversal). Never a Medium or Hard.
  2. **drill**: the problem *is* a standard building block: implementing a data structure (stack, queue, trie, LRU cache, hash map), or the canonical template of an algorithm (plain binary search, BFS level order, union-find, topological sort, reversing a list). The point is to re-solve this exact problem until the code is automatic. Famous problems that merely *use* a pattern (Two Sum, 3Sum, sliding-window classics) are not drills.
  3. **trick**: the solution hinges on one specific insight that does not carry over to other problems (a math identity, a clever bit trick, a one-off observation).
  4. **pattern**: everything else: the technique is learned by solving new problems that use it.
- **approach**: the expected interview solution: a short name, its time and its space, following the conventions below.
- **relation**: only when the problem is closely tied to a NeetCode 250 problem from the list. "equivalent" = essentially the same problem, solving one solves the other; "variant" = the same core idea in a new setting; "advanced" = a harder step on the same idea. Otherwise null. Never relate a problem to itself.

## Complexity conventions

- **Time**: worst case of the expected solution (average case only where that is the standard statement, such as hashing). For design problems give each operation, e.g. "get O(1), put O(1)".
- **Space**: auxiliary space only. Do **not** count the returned output or the input. Do count recursion depth, hash maps, queues, heaps, DP tables and copies. Modifying the input in place is O(1).
  - A sort's own memory is not counted: sort-then-scan is O(1) space.
  - A stack that becomes the returned string is counted: building the answer on a stack is O(n) space.
  - A fixed alphabet or value range (26 letters, values up to 100) counts as O(1).
- **Recursion**: count the stack. On trees write O(h) for height h. On graphs and grids write the worst-case depth, e.g. O(m * n).
- **Design problems**: space is the total storage the structure holds.
- **Variables**: use the names the statement defines (n, m, k, target, words...). Write multiplication with *, powers with ^, logs as log n.
- If a better solution exists but the standard one is accepted in interviews, give the standard one.

## Techniques
answer-search: binary search over the answer value with a feasibility check
bfs: plain breadth-first search for shortest steps in an unweighted graph or state space
binary-search: binary search over a sorted array or index range
bit-operations: bit tricks such as shifts, masks, counting bits
bounded-path: shortest path with a limit on steps/stops (Bellman-Ford style)
bst-order: using BST ordering or inorder properties
cache-design: designing a cache (LRU/LFU) with maps and linked lists
combination-search: backtracking to choose subsets/combinations
complement-map: hash map lookup of a complement (target - x)
constraint-search: backtracking that places items under constraints
custom-order: comparing by a given custom ordering
degree-count: counting in/out degrees of graph nodes
digit-arithmetic: digit-by-digit arithmetic on numbers or strings
dual-heap: two heaps balancing lower and upper halves
ending-here: best subarray ending at each index (Kadane style)
eulerian-path: path using every edge once (Hierholzer)
expand-center: expand around centers for palindromes
fast-power: exponentiation by squaring
fast-slow: fast and slow pointers, or a pointer lead
fixed-window: sliding window of fixed size
flood-fill: DFS/BFS over grid cells or components
frequency-map: counting occurrences with a map or array
game-dp: DP over game states with two players
gcd: greatest common divisor reasoning
geometry: points, lines, areas
greedy: a greedy choice argument
grid-dp: DP over grid positions
grid-search: backtracking search over a grid
hash-design: implementing a hash set/map
hash-set: membership checks with a set
heap: a single priority queue
heap-scheduling: heap-driven scheduling or arrangement over time
in-place-partition: rearranging an array in place (write pointer, partition)
increasing-subsequence: longest increasing subsequence style DP or patience sorting
index-placement: using indices as hash keys / cyclic placement
interval-dp: DP over subarray intervals [i, j]
interval-merge: sorting and merging/overlap logic on intervals
length-prefix: length-prefixed encoding
linear-dp: 1-D DP over positions with a few previous states
list-reversal: reversing linked list pointers
matrix-staircase: searching a sorted matrix from a corner
matrix-transform: rotating/transposing/marking a matrix in place
memoized-dfs: DFS with memoization over a graph or grid
merge-list: merging sorted linked lists or merge sort on lists
merge-scan: merging two sequences with two indices
minimum-spanning-tree: Prim or Kruskal
monotonic-queue: deque keeping a monotonic window
monotonic-stack: stack keeping monotonic order (next greater, spans)
multi-source-bfs: BFS started from many sources at once
node-map: map from original nodes to copies
palindrome-scan: two pointers checking palindromes
partition-search: binary search over a partition between arrays
partition-search-dfs: backtracking that partitions items into groups
permutation-search: backtracking over orderings or choices per position
permutation-step: computing the next/previous permutation
pointer-switch: switching list heads to align lengths
prefix-suffix: prefix and suffix passes
prefix-sum: prefix sums, possibly with a hash map
queue: a FIFO queue simulation
queue-design: implementing a queue structure
reachability: greedy furthest-reach or reachability scanning
reverse-array: reversing or rotating arrays
rotated-search: binary search on a rotated sorted array
row-dp: DP building rows (e.g. triangle rows)
running-extreme: tracking a running min/max in one pass
sequence-dp: 2-D DP comparing two sequences/strings
shortest-path: Dijkstra or weighted shortest paths
simulation: directly simulating the process
sorted-sum: sorting then two pointers for sums
sorting: sorting as the main idea
stack: a stack for matching or evaluation
stack-design: implementing a stack-based structure
state-machine-dp: DP with a few states per step (hold/sell/cooldown)
string-scan: a single pass over strings
subset-sum: 0/1 knapsack style DP
sweep-line: events sorted by time with a running count
top-k: heap or quickselect for k best elements
topological-sort: ordering a DAG (Kahn or DFS)
tree-bfs: level-order traversal of a tree
tree-construction: building or serializing trees
tree-dfs: recursive DFS on a tree
tree-dp: DFS returning values combined bottom-up on a tree
tree-traversal: iterative or recursive pre/in/post-order traversal
trie: a prefix tree
two-pointers: pointers moving inward or together (not sum-of-sorted)
unbounded-knapsack: knapsack with unlimited reuse
union-find: disjoint set union
variable-window: sliding window that grows and shrinks
voting: Boyer-Moore voting
weighted-traversal: DFS/BFS over weighted edges for ratios or products
word-segmentation: DP over string prefixes against a dictionary
xor: XOR cancellation tricks

## Output

One JSON object per line (JSONL), one line per problem, in the given order, nothing else:
{"slug":"...","labeler":"<your label id>","recognized":true,"topic":{"value":"...","confidence":"high"},"technique":{"value":"...","confidence":"medium"},"kind":{"value":"pattern","confidence":"medium"},"approach":{"label":"...","time":"O(n)","space":"O(1)","confidence":"high"},"relation":null}
A relation looks like {"type":"variant","to":"<nc250 slug>","confidence":"medium"}.
