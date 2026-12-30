const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const path = require("node:path");

// The debugger's Python also runs outside the browser, so its rules can be checked quickly here.
const python = spawnSync("python3", ["-c", "import sys; assert sys.version_info >= (3, 12)"]).status === 0;
const run = (code, starter, lines) => JSON.parse(execFileSync("python3", ["-c", `
import json, sys, importlib.util
spec = importlib.util.spec_from_file_location("debugger", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
print(module.debug(*json.load(sys.stdin)))
`, path.join(__dirname, "../solve-debugger.py")], { input: JSON.stringify([code, starter, lines]), encoding: "utf8", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } }));
const solution = (signature, body) => [`class Solution:\n    def ${signature}:\n${body.split("\n").map((line) => `        ${line}`).join("\n")}\n`, `class Solution:\n    def ${signature}:\n        `];
const options = { skip: !python && "needs Python 3.12 or newer" };

test("records each line with its variables, prints and returned value", options, () => {
  const [code, starter] = solution("twoSum(self, nums: List[int], target: int) -> List[int]", "seen = {}\nfor i, n in enumerate(nums):\n    print(n)\n    if target - n in seen:\n        return [seen[target - n], i]\n    seen[n] = i");
  const { steps, returned, error, output } = run(code, starter, ["[2,7,11]", "9"]);
  assert.equal(error, null);
  assert.equal(returned, "[0, 1]");
  assert.equal(output, "2\n7\n");
  assert.deepEqual(steps[0], { line: 3, event: "line", name: "twoSum", depth: 1, variables: [["nums", "[2, 7, 11]"], ["target", "9"]], printed: 0 });
  assert.deepEqual(steps.at(-1).variables.slice(2), [["seen", "{2: 0}"], ["i", "1"], ["n", "7"]]);
  assert.equal(steps.at(-1).event, "return");
  assert.equal(steps.at(-1).value, "[0, 1]");
});

test("builds and reads linked lists and trees, and stays safe on a loop", options, () => {
  const [reverse, reverseStarter] = solution("reverseList(self, head: Optional[ListNode]) -> Optional[ListNode]", "before = None\nwhile head:\n    head.next, before, head = before, head, head.next\nreturn before");
  assert.equal(run(`class ListNode:\n    pass\n${reverse}`, reverseStarter, ["[1,2,3]"]).returned, "3 → 2 → 1");
  const [loop, loopStarter] = solution("reverseList(self, head: Optional[ListNode]) -> Optional[ListNode]", "head.next.next = head\nreturn head");
  assert.equal(run(loop, loopStarter, ["[1,2]"]).returned, "1 → 2 → back to 1");
  const [ancestor, ancestorStarter] = solution("lowestCommonAncestor(self, root: 'TreeNode', p: 'TreeNode', q: 'TreeNode') -> 'TreeNode'", "return [root, p.val, q.val]");
  assert.equal(run(ancestor, ancestorStarter, ["[6,2,8,null,4]", "2", "8"]).returned, "[tree [6, 2, 8, null, 4], 2, 8]");
  const [merge, mergeStarter] = solution("mergeKLists(self, lists: List[Optional[ListNode]]) -> Optional[ListNode]", "return lists[1]");
  assert.equal(run(merge, mergeStarter, ["[[1],[4,5]]"]).returned, "4 → 5");
});

test("runs problems that ask for a whole class", options, () => {
  const code = "class MinStack:\n    def __init__(self):\n        self.items = []\n    def push(self, val: int) -> None:\n        self.items.append(val)\n    def top(self) -> int:\n        return self.items[-1]\n";
  const { steps, returned } = run(code, code, ['["MinStack","push","top"]', "[[],[5],[]]"]);
  assert.equal(returned, "[None, None, 5]");
  assert.deepEqual(steps.at(-1).variables, [["self.items", "[5]"]]);
});

test("explains mistakes and stops endless loops", options, () => {
  const [crash, starter] = solution("f(self, nums: List[int]) -> int", "x = 1\nreturn nums[x]");
  const failed = run(crash, starter, ["[1]"]);
  assert.deepEqual(failed.error, { message: "IndexError: list index out of range", line: 4 });
  assert.equal(failed.steps.at(-1).event, "raise");
  const typo = run("class Solution:\n    def f(self, nums)\n        pass", starter, ["[1]"]);
  assert.equal(typo.error.line, 2);
  assert.match(typo.error.message, /^SyntaxError/);
  const [endless] = solution("f(self, nums: List[int]) -> int", "while True:\n    nums.append(1)");
  const stopped = run(endless, starter, ["[1]"]);
  assert.equal(stopped.full, true);
  assert.equal(stopped.steps.length, 1500);
  assert.equal(stopped.error, null);
  assert.match(run(crash, starter, ["[1]", "2"]).error.message, /special setup/);
  assert.match(run("x = 1", starter, ["[1]"]).error.message, /needs the class Solution/);
  const [changes] = solution("f(self, nums: List[int]) -> None", "nums.reverse()");
  assert.deepEqual((({ returned, changed }) => [returned, changed])(run(changes, starter, ["[1,2]"])), ["None", "[2, 1]"]);
});

test("matches what LeetCode gives everyone, also without type hints", options, () => {
  const [, starter] = solution("f(self, head: Optional[ListNode]) -> int", "");
  assert.equal(run("class Solution:\n    def f(self, head):\n        return head.next.val", starter, ["[1,2]"]).returned, "2");
  const [helpers, number] = solution("f(self, n: int) -> int", "@lru_cache(None)\ndef down(i):\n    return 0 if i == 0 else 1 + down(i - 1)\nreturn [pow(3, 4, 5), deepcopy([n]), down(700)]");
  assert.equal(run(helpers, number, ["1"]).returned, "[1, [1], 700]");
  const [generator] = solution("f(self, n: int) -> int", "def each():\n    yield 1\n    return\nreturn list(each())");
  assert.deepEqual(run(generator, number, ["1"]).steps.filter(({ name }) => name === "each").map(({ event }) => event), ["line", "yield", "line", "return"]);
  const [missing] = solution("f(self, n: int) -> int", "import sortedcontainers_x");
  assert.match(run(missing, number, ["1"]).error.message, /doesn’t have sortedcontainers_x/);
  const [deep] = solution("f(self, n: int) -> int", "return 0 if n == 0 else 1 + self.f(n - 1)");
  assert.equal(run(deep, number, ["5000"]).full, true);
  const [grid, gridStarter] = solution("f(self, grid: List[List[int]]) -> int", "total = 0\nfor row in grid:\n    for cell in row:\n        total += cell\nreturn total");
  const started = Date.now();
  assert.equal(run(grid, gridStarter, [JSON.stringify(Array.from({ length: 200 }, () => Array(200).fill(1)))]).full, true);
  assert.ok(Date.now() - started < 2_000);
});
