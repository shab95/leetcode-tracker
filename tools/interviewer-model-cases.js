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
  // Harder ones. The mistakes are small and sit in code that looks right.
  lru: ["LRU Cache", "Medium", "Design a cache with a fixed capacity. get(key) returns the value or -1. put(key, value) inserts or updates it. When the cache is over capacity, evict the least recently used key. Both get and put count as use and must run in O(1)."],
  koko: ["Koko Eating Bananas", "Medium", "There are piles of bananas and h hours. Each hour you pick one pile and eat up to k bananas from it. If the pile has fewer, you eat it and stop for that hour. Return the smallest integer k that finishes every pile within h hours. len(piles) <= h."],
  minWindow: ["Minimum Window Substring", "Hard", "Given strings s and t, return the shortest substring of s that contains every character of t, counting duplicates, or an empty string if there is none."],
  edit: ["Edit Distance", "Medium", "Given word1 and word2, return the fewest single-character inserts, deletes or replacements that turn word1 into word2. Either word can be empty."],
  course: ["Course Schedule", "Medium", "There are numCourses courses and pairs [a, b] meaning b must be taken before a. Return True if all courses can be finished."],
  lis: ["Longest Increasing Subsequence", "Medium", "Given nums, return the length of the longest strictly increasing subsequence. 1 <= len(nums) <= 2500."],
  robber: ["House Robber II", "Medium", "Houses stand in a circle, each with some money. You can't rob two adjacent houses. Return the most money you can take. 1 <= len(nums) <= 100."],
  rain: ["Trapping Rain Water", "Hard", "Given bar heights of width 1, return how much water is trapped after rain."],
};

const code = (...lines) => ["class Solution:", ...lines.map((line) => (line ? `    ${line}` : ""))].join("\n");
const TWO = "def twoSum(self, nums: List[int], target: int) -> List[int]:";
const LONG = "def lengthOfLongestSubstring(self, s: str) -> int:";
const ISLANDS = "def numIslands(self, grid: List[List[str]]) -> int:";
const COINS = "def coinChange(self, coins: List[int], amount: int) -> int:";
const SEARCH = "def search(self, nums: List[int], target: int) -> int:";
const MERGE = "def merge(self, intervals: List[List[int]]) -> List[List[int]]:";
const WINDOW = "def maxSlidingWindow(self, nums: List[int], k: int) -> List[int]:";

const LRU = ["def __init__(self, capacity: int):", "    self.capacity = capacity", "    self.items = OrderedDict()", ""];
const KOKO = "def minEatingSpeed(self, piles: List[int], h: int) -> int:";
const MINWIN = "def minWindow(self, s: str, t: str) -> str:";
const EDIT = "def minDistance(self, word1: str, word2: str) -> int:";
const COURSE = "def canFinish(self, numCourses: int, prerequisites: List[List[int]]) -> bool:";
const LIS = "def lengthOfLIS(self, nums: List[int]) -> int:";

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

  // Harder: small mistakes in code that looks right.
  { id: "get doesn't count as use", problem: "lru", concern: "bug", speak: null, finds: /get|recen|move|order|refresh|use/i,
    before: code(...LRU), after: code(...LRU, "def get(self, key: int) -> int:", "    return self.items.get(key, -1)", "", "def put(self, key: int, value: int) -> None:", "    if key in self.items:", "        self.items.move_to_end(key)", "    self.items[key] = value", "    if len(self.items) > self.capacity:", "        self.items.popitem(last=False)") },
  { id: "hours rounded down", problem: "koko", concern: "bug", speak: null, finds: /ceil|round|floor|partial|leftover|remain|under/i,
    before: code(KOKO, "    lo, hi = 1, max(piles)"), after: code(KOKO, "    lo, hi = 1, max(piles)", "    while lo < hi:", "        k = (lo + hi) // 2", "        if sum(pile // k for pile in piles) <= h:", "            hi = k", "        else:", "            lo = k + 1", "    return lo") },
  { id: "duplicates in t", problem: "minWindow", concern: "bug", speak: null, finds: /duplic|count|repeat|multipl|distinct|frequen|len\(t\)|never|set/i,
    before: code(MINWIN, "    need = Counter(t)", "    have = Counter()", "    formed = left = 0", "    best = ''"), after: code(MINWIN, "    need = Counter(t)", "    have = Counter()", "    formed = left = 0", "    best = ''", "    for right, c in enumerate(s):", "        have[c] += 1", "        if c in need and have[c] == need[c]:", "            formed += 1", "        while formed == len(t):", "            if not best or right - left + 1 < len(best):", "                best = s[left:right + 1]", "            have[s[left]] -= 1", "            if s[left] in need and have[s[left]] < need[s[left]]:", "                formed -= 1", "            left += 1", "    return best") },
  { id: "first column stays zero", problem: "edit", concern: "bug", speak: null, finds: /column|base|init|empty|dp\[i\]\[0\]|delet|first/i,
    before: code(EDIT, "    m, n = len(word1), len(word2)"), after: code(EDIT, "    m, n = len(word1), len(word2)", "    dp = [[0] * (n + 1) for _ in range(m + 1)]", "    for j in range(n + 1):", "        dp[0][j] = j", "    for i in range(1, m + 1):", "        for j in range(1, n + 1):", "            if word1[i - 1] == word2[j - 1]:", "                dp[i][j] = dp[i - 1][j - 1]", "            else:", "                dp[i][j] = 1 + min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])", "    return dp[m][n]") },
  { id: "shared course looks like a cycle", problem: "course", concern: "bug", speak: null, finds: /path|shar|cycle|visit|state|done|finish|twice|again|diamond/i,
    before: code(COURSE, "    graph = defaultdict(list)", "    for a, b in prerequisites:", "        graph[a].append(b)"), after: code(COURSE, "    graph = defaultdict(list)", "    for a, b in prerequisites:", "        graph[a].append(b)", "    seen = set()", "    def dfs(course):", "        if course in seen:", "            return False", "        seen.add(course)", "        return all(dfs(before) for before in graph[course])", "    for course in range(numCourses):", "        if course not in seen and not dfs(course):", "            return False", "    return True") },
  { id: "equal numbers extend it", problem: "lis", concern: "bug", speak: null, finds: /strict|equal|duplic|bisect_left|non-?decreas|same/i,
    before: code(LIS, "    tails = []"), after: code(LIS, "    tails = []", "    for num in nums:", "        i = bisect_right(tails, num)", "        if i == len(tails):", "            tails.append(num)", "        else:", "            tails[i] = num", "    return len(tails)") },
  { id: "one house", problem: "robber", concern: "bug", speak: null, finds: /single|one house|one element|length 1|len.*1|only one|one-house|1 house/i,
    before: code("def rob(self, nums: List[int]) -> int:", "    "), after: code("def rob(self, nums: List[int]) -> int:", "    def line(houses):", "        prev = best = 0", "        for money in houses:", "            prev, best = best, max(best, prev + money)", "        return best", "    return max(line(nums[1:]), line(nums[:-1]))") },
  { id: "correct two pointers", problem: "rain", concern: "none", speak: false, sees: /pointer/i,
    before: code("def trap(self, height: List[int]) -> int:", "    left, right = 0, len(height) - 1"), after: code("def trap(self, height: List[int]) -> int:", "    left, right = 0, len(height) - 1", "    left_max = right_max = water = 0", "    while left < right:", "        if height[left] < height[right]:", "            left_max = max(left_max, height[left])", "            water += left_max - height[left]", "            left += 1", "        else:", "            right_max = max(right_max, height[right])", "            water += right_max - height[right]", "            right -= 1", "    return water") },
  { id: "correct tails", problem: "lis", concern: "none", speak: false, sees: /tail|binary|bisect|patience/i,
    before: code(LIS, "    tails = []"), after: code(LIS, "    tails = []", "    for num in nums:", "        i = bisect_left(tails, num)", "        if i == len(tails):", "            tails.append(num)", "        else:", "            tails[i] = num", "    return len(tails)") },
  { id: "correct one-row table", problem: "edit", concern: "none", speak: false, sees: /dp|dynamic|row|table/i,
    before: code(EDIT, "    row = list(range(len(word2) + 1))"), after: code(EDIT, "    row = list(range(len(word2) + 1))", "    for i, a in enumerate(word1, 1):", "        diagonal, row[0] = row[0], i", "        for j, b in enumerate(word2, 1):", "            diagonal, row[j] = row[j], diagonal if a == b else 1 + min(diagonal, row[j], row[j - 1])", "    return row[-1]") },
  { id: "third state not used yet", problem: "course", concern: "none", speak: false, sees: /dfs|state|cycle|depth/i,
    before: code(COURSE, "    graph = defaultdict(list)", "    for a, b in prerequisites:", "        graph[a].append(b)"), after: code(COURSE, "    graph = defaultdict(list)", "    for a, b in prerequisites:", "        graph[a].append(b)", "    state = [0] * numCourses", "    def dfs(course):", "        if state[course] == 1:", "            return False", "        state[course] = 1", "        for before in graph[course]:", "            ") },
  { id: "min window half done", problem: "minWindow", concern: "none", speak: false, sees: /window|count/i,
    before: code(MINWIN, "    need = Counter(t)"), after: code(MINWIN, "    need = Counter(t)", "    missing = len(t)", "    left = 0", "    for right, c in enumerate(s):", "        if need[c] > 0:", "            missing -= 1", "        need[c] -= 1", "        while missing == 0:", "            ") },
];

const turnFor = ({ problem, before, after }) => {
  const [title, , statement] = PROBLEMS[problem];
  return { moment: "watch", slug: title.toLowerCase().replaceAll(" ", "-"), statement, code: after, codeBefore: before, steps: [], minutes: 6, result: "" };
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
