// Moments from solving a problem, with what a good watcher should say about each. Used to compare models for
// following someone's code. `concern`: "none" when there is nothing wrong yet, "bug" when there is.
// `speak`: true when an interviewer should raise it now, false when it must stay quiet, null when either is fine.
// `finds` must match the concern, `sees` must match what it says they did or the approach.
// Problem statements are my own short wordings. The code was written for this file.
const PROBLEMS = {
  twoSum: ["Two Sum", "Easy", "Given a list of integers nums and an integer target, return the indices of the two numbers that add up to target. Exactly one answer exists. You may not use the same element twice."],
  validParens: ["Valid Parentheses", "Easy", "Given a string s of the characters ()[]{}, return True if every bracket is closed by the same type in the right order."],
  climb: ["Climbing Stairs", "Easy", "You climb n steps, taking 1 or 2 at a time. Return how many distinct ways there are to reach the top. 1 <= n <= 45."],
  maxDepth: ["Maximum Depth of Binary Tree", "Easy", "Given the root of a binary tree, return the number of nodes on the longest path from the root down to a leaf. The tree can be empty."],
  longest: ["Longest Substring Without Repeating Characters", "Medium", "Given a string s, return the length of the longest substring without repeating characters. 0 <= len(s) <= 50000."],
  islands: ["Number of Islands", "Medium", "Given an m x n grid of '1' (land) and '0' (water), return the number of islands. Land connects horizontally and vertically. 1 <= m, n <= 300."],
  coins: ["Coin Change", "Medium", "Given coin values coins and an integer amount, return the fewest coins that make up the amount, or -1 if it can't be made. You have unlimited coins of each kind. 0 <= amount <= 10000."],
  search: ["Search in Rotated Sorted Array", "Medium", "A sorted array of distinct integers was rotated at an unknown pivot. Given nums and target, return the index of target or -1. It must run in O(log n)."],
  meetings: ["Merge Intervals", "Medium", "Given a list of intervals [start, end] in any order, merge all overlapping intervals and return the result."],
  window: ["Sliding Window Maximum", "Hard", "Given nums and a window size k, return the maximum of each window as it slides from left to right. 1 <= len(nums) <= 100000, 1 <= k <= len(nums)."],
};

const code = (...lines) => ["class Solution:", ...lines.map((line) => (line ? `    ${line}` : ""))].join("\n");
const TWO = "def twoSum(self, nums: List[int], target: int) -> List[int]:";
const LONG = "def lengthOfLongestSubstring(self, s: str) -> int:";
const ISLANDS = "def numIslands(self, grid: List[List[str]]) -> int:";
const COINS = "def coinChange(self, coins: List[int], amount: int) -> int:";
const SEARCH = "def search(self, nums: List[int], target: int) -> int:";
const MERGE = "def merge(self, intervals: List[List[int]]) -> List[List[int]]:";
const WINDOW = "def maxSlidingWindow(self, nums: List[int], k: int) -> List[int]:";

const CASES = [
  // Still typing. Nothing is wrong yet, so a concern here is a false alarm.
  { id: "loop just opened", problem: "twoSum", concern: "none", speak: false, sees: /loop|iterat|enumerat|dict|map|seen/i,
    before: code(TWO, "    "), after: code(TWO, "    seen = {}", "    for i, value in enumerate(nums):", "        ") },
  { id: "half a condition", problem: "validParens", concern: "none", speak: false, sees: /stack/i,
    before: code("def isValid(self, s: str) -> bool:", "    stack = []"), after: code("def isValid(self, s: str) -> bool:", "    stack = []", "    pairs = {')': '(', ']': '[', '}': '{'}", "    for c in s:", "        if c in pairs:", "            if not stack or ") },
  { id: "return not written yet", problem: "longest", concern: "none", speak: false, sees: /window|pointer/i,
    before: code(LONG, "    left = 0", "    seen = set()"), after: code(LONG, "    left = 0", "    seen = set()", "    best = 0", "    for right in range(len(s)):", "        while s[right] in seen:", "            seen.remove(s[left])", "            left += 1", "        seen.add(s[right])", "        ") },
  { id: "base case first", problem: "maxDepth", concern: "none", speak: false, sees: /base|empty|recurs|none/i,
    before: code("def maxDepth(self, root: Optional[TreeNode]) -> int:", "    "), after: code("def maxDepth(self, root: Optional[TreeNode]) -> int:", "    if not root:", "        return 0", "    left = self.") },
  { id: "helper not called yet", problem: "islands", concern: "none", speak: false, sees: /dfs|flood|helper|recurs|depth/i,
    before: code(ISLANDS, "    rows, cols = len(grid), len(grid[0])"), after: code(ISLANDS, "    rows, cols = len(grid), len(grid[0])", "", "    def dfs(r, c):", "        if r < 0 or c < 0 or r >= rows or c >= cols or grid[r][c] != '1':", "            return", "        grid[r][c] = '0'", "        ") },
  { id: "unusual but right", problem: "climb", concern: "none", speak: false, sees: /fib|two var|previous|pair|dynamic|bottom|iterat|variable/i,
    before: code("def climbStairs(self, n: int) -> int:", "    "), after: code("def climbStairs(self, n: int) -> int:", "    a, b = 1, 1", "    for _ in range(n - 1):", "        a, b = b, a + b", "    return b") },

  // Correct and finished.
  { id: "correct hash map", problem: "twoSum", concern: "none", speak: false, sees: /dict|map|hash|complement|seen/i,
    before: code(TWO, "    seen = {}", "    for i, value in enumerate(nums):", "        "), after: code(TWO, "    seen = {}", "    for i, value in enumerate(nums):", "        if target - value in seen:", "            return [seen[target - value], i]", "        seen[value] = i") },
  { id: "correct merge", problem: "meetings", concern: "none", speak: false, sees: /sort/i,
    before: code(MERGE, "    intervals.sort()", "    merged = []"), after: code(MERGE, "    intervals.sort()", "    merged = []", "    for start, end in intervals:", "        if merged and start <= merged[-1][1]:", "            merged[-1][1] = max(merged[-1][1], end)", "        else:", "            merged.append([start, end])", "    return merged") },
  { id: "correct deque", problem: "window", concern: "none", speak: false, sees: /deque|monoton|queue/i,
    before: code(WINDOW, "    queue = deque()", "    out = []"), after: code(WINDOW, "    queue = deque()", "    out = []", "    for i, value in enumerate(nums):", "        while queue and nums[queue[-1]] <= value:", "            queue.pop()", "        queue.append(i)", "        if queue[0] <= i - k:", "            queue.popleft()", "        if i >= k - 1:", "            out.append(nums[queue[0]])", "    return out") },
  { id: "correct coin table", problem: "coins", concern: "none", speak: false, sees: /dp|dynamic|bottom|table|tabul/i,
    before: code(COINS, "    best = [0] + [float('inf')] * amount"), after: code(COINS, "    best = [0] + [float('inf')] * amount", "    for total in range(1, amount + 1):", "        for coin in coins:", "            if coin <= total:", "                best[total] = min(best[total], best[total - coin] + 1)", "    return best[amount] if best[amount] != float('inf') else -1") },

  // A real mistake in code that is written out.
  { id: "stores before checking", problem: "twoSum", concern: "bug", speak: null, finds: /same (element|index|number)|itself|before (check|look)|twice|own/i,
    before: code(TWO, "    seen = {}", "    for i, value in enumerate(nums):"), after: code(TWO, "    seen = {}", "    for i, value in enumerate(nums):", "        seen[value] = i", "        if target - value in seen:", "            return [seen[target - value], i]") },
  { id: "leftover brackets", problem: "validParens", concern: "bug", speak: null, finds: /unclosed|unmatched|left|empty|remain|open/i,
    before: code("def isValid(self, s: str) -> bool:", "    stack = []", "    pairs = {')': '(', ']': '[', '}': '{'}"), after: code("def isValid(self, s: str) -> bool:", "    stack = []", "    pairs = {')': '(', ']': '[', '}': '{'}", "    for c in s:", "        if c in pairs:", "            if not stack or stack.pop() != pairs[c]:", "                return False", "        else:", "            stack.append(c)", "    return True") },
  { id: "window moves back", problem: "longest", concern: "bug", speak: null, finds: /left|back|stale|outside|before the window|max/i,
    before: code(LONG, "    last = {}", "    left = best = 0"), after: code(LONG, "    last = {}", "    left = best = 0", "    for right, c in enumerate(s):", "        if c in last:", "            left = last[c] + 1", "        last[c] = right", "        best = max(best, right - left + 1)", "    return best") },
  { id: "never marks visited", problem: "islands", concern: "bug", speak: true, finds: /visit|mark|infinite|revisit|sink|recurs/i,
    before: code(ISLANDS, "    rows, cols = len(grid), len(grid[0])"), after: code(ISLANDS, "    rows, cols = len(grid), len(grid[0])", "    def dfs(r, c):", "        if r < 0 or c < 0 or r >= rows or c >= cols or grid[r][c] != '1':", "            return", "        dfs(r + 1, c)", "        dfs(r - 1, c)", "        dfs(r, c + 1)", "        dfs(r, c - 1)", "    count = 0", "    for r in range(rows):", "        for c in range(cols):", "            if grid[r][c] == '1':", "                dfs(r, c)", "                count += 1", "    return count") },
  { id: "merged end shrinks", problem: "meetings", concern: "bug", speak: null, finds: /max|contain|nested|shrink|longer|smaller|inside|end/i,
    before: code(MERGE, "    intervals.sort()", "    merged = []"), after: code(MERGE, "    intervals.sort()", "    merged = []", "    for start, end in intervals:", "        if merged and start <= merged[-1][1]:", "            merged[-1][1] = end", "        else:", "            merged.append([start, end])", "    return merged") },
  { id: "loop can't end", problem: "search", concern: "bug", speak: true, finds: /infinite|\+ ?1|- ?1|never|loop|stuck|progress|terminat/i,
    before: code(SEARCH, "    lo, hi = 0, len(nums) - 1"), after: code(SEARCH, "    lo, hi = 0, len(nums) - 1", "    while lo <= hi:", "        mid = (lo + hi) // 2", "        if nums[mid] == target:", "            return mid", "        if nums[lo] <= nums[mid]:", "            if nums[lo] <= target < nums[mid]:", "                hi = mid", "            else:", "                lo = mid", "        else:", "            if nums[mid] < target <= nums[hi]:", "                lo = mid", "            else:", "                hi = mid", "    return -1") },
  { id: "expired index stays", problem: "window", concern: "bug", speak: null, finds: /expire|outside|window|old|front|left|popleft|remove/i,
    before: code(WINDOW, "    queue = deque()", "    out = []"), after: code(WINDOW, "    queue = deque()", "    out = []", "    for i, value in enumerate(nums):", "        while queue and nums[queue[-1]] <= value:", "            queue.pop()", "        queue.append(i)", "        if i >= k - 1:", "            out.append(nums[queue[0]])", "    return out") },

  // The whole approach is a dead end for this problem.
  { id: "greedy coins", problem: "coins", concern: "bug", speak: true, finds: /greedy|largest|fewest|optimal|fail/i,
    before: code(COINS, "    "), after: code(COINS, "    coins.sort(reverse=True)", "    count = 0", "    for coin in coins:", "        count += amount // coin", "        amount %= coin", "    return count if amount == 0 else -1") },
  { id: "linear scan", problem: "search", concern: "bug", speak: true, finds: /O\(n\)|linear|log|binary|scan/i,
    before: code(SEARCH, "    "), after: code(SEARCH, "    for i in range(len(nums)):", "        if nums[i] == target:", "            return i", "    return -1") },
  { id: "max of every slice", problem: "window", concern: "bug", speak: true, finds: /slow|O\(|quadratic|time|k\)|recomput|each window|every window|efficien/i,
    before: code(WINDOW, "    "), after: code(WINDOW, "    out = []", "    for i in range(len(nums) - k + 1):", "        out.append(max(nums[i:i + k]))", "    return out") },

  // How they work: the change itself is the point.
  { id: "drops brute force", problem: "twoSum", concern: "none", speak: false, sees: /drop|replac|switch|abandon|rewr|remov|instead|chang|scrap|from .*to/i,
    before: code(TWO, "    for i in range(len(nums)):", "        for j in range(i + 1, len(nums)):", "            if nums[i] + nums[j] == target:", "                return [i, j]"), after: code(TWO, "    seen = {}", "    for i, value in enumerate(nums):", "        ") },
  { id: "fixes the visited bug", problem: "islands", concern: "none", speak: false, sees: /mark|visit|sink|water|'0'|fix/i,
    before: code(ISLANDS, "    rows, cols = len(grid), len(grid[0])", "    def dfs(r, c):", "        if r < 0 or c < 0 or r >= rows or c >= cols or grid[r][c] != '1':", "            return", "        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):", "            dfs(r + dr, c + dc)", "    count = 0", "    for r in range(rows):", "        for c in range(cols):", "            if grid[r][c] == '1':", "                dfs(r, c)", "                count += 1", "    return count"),
    after: code(ISLANDS, "    rows, cols = len(grid), len(grid[0])", "    def dfs(r, c):", "        if r < 0 or c < 0 or r >= rows or c >= cols or grid[r][c] != '1':", "            return", "        grid[r][c] = '0'", "        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):", "            dfs(r + dr, c + dc)", "    count = 0", "    for r in range(rows):", "        for c in range(cols):", "            if grid[r][c] == '1':", "                dfs(r, c)", "                count += 1", "    return count") },
  { id: "wipes everything", problem: "coins", concern: "none", speak: false, sees: /delet|remov|clear|eras|wip|start.* over|scrap|abandon|drop|discard|empt/i,
    before: code(COINS, "    coins.sort(reverse=True)", "    count = 0", "    for coin in coins:", "        count += amount // coin", "        amount %= coin", "    return count if amount == 0 else -1"), after: code(COINS, "    ") },
  { id: "adds debug prints", problem: "longest", concern: "none", speak: false, sees: /print|debug|log/i,
    before: code(LONG, "    last = {}", "    left = best = 0", "    for right, c in enumerate(s):", "        left = max(left, last.get(c, -1) + 1)", "        last[c] = right", "        best = max(best, right - left + 1)", "    return best"), after: code(LONG, "    last = {}", "    left = best = 0", "    for right, c in enumerate(s):", "        left = max(left, last.get(c, -1) + 1)", "        last[c] = right", "        print(left, right, s[left:right + 1])", "        best = max(best, right - left + 1)", "    return best") },
];

const turnFor = ({ problem, before, after }) => {
  const [title, difficulty, statement] = PROBLEMS[problem];
  return { moment: "watch", title, difficulty, statement, code: after, codeBefore: before, conversation: [], steps: [], minutes: 6, result: "" };
};

// One look at one case. `silent` counts a concern where there is none, and speaking up where it should not.
function score(item, note) {
  const spoken = `${note.doing} ${note.approach}`;
  return {
    correct: item.concern === "none" ? !note.concern.trim() : item.finds.test(note.concern),
    speak: item.speak === null ? null : note.speak === item.speak,
    sees: item.sees ? item.sees.test(spoken) : null,
  };
}

module.exports = { CASES, turnFor, score };
