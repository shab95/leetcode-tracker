const { chromium, expect, test: plain } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const { mkdtemp, rm } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { emptyState, startIsolatedQa } = require("../helpers/qa-server");

const root = path.resolve(__dirname, "../..");
const appOrigin = "https://solve-editor.test";
const statement = `<p>Given <code>nums</code>, return <strong>indices</strong>.</p><img src="https://assets.leetcode.com/a.png" alt="A diagram">
  <img src="https://tracker.example/pixel.png"><script>window.leaked = true</script><p onclick="window.leaked = true" style="position:fixed">Example</p>`;

// The real extension, the real worker and a pretend LeetCode. Requests from the LeetCode tab are recorded.
const test = plain.extend({
  features: [{ FEATURE_SOLVE_EDITOR: "true" }, { option: true }],
  solve: async ({ features }, use) => {
    const folder = await mkdtemp(path.join(os.tmpdir(), "solve-editor-"));
    const qa = await startIsolatedQa(emptyState, { env: features });
    const extension = path.join(folder, "extension");
    execFileSync(process.execPath, [path.join(root, "tools/package-leetcode-extension.js"), "--qa", appOrigin, "--out", extension], { cwd: root });
    const context = await chromium.launchPersistentContext(path.join(folder, "profile"), {
      channel: "chromium", headless: true, viewport: { width: 1440, height: 1000 }, serviceWorkers: "allow",
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    });
    const leetcode = { requests: [], signedIn: true, submitStatus: 200, loadStatus: 200, content: statement, dropChecks: 0,
      verdict: (kind) => (kind === "run"
        ? { status_msg: "Accepted", correct_answer: true, total_correct: 2, total_testcases: 2, code_answer: ["[0,1]", "[1,2]", ""], expected_code_answer: ["[0,1]", "[1,2]", ""] }
        : { status_msg: "Accepted", total_correct: 66, total_testcases: 66, status_runtime: "3 ms", status_memory: "18 MB" }) };
    await context.route("https://leetcode.com/**", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
      if (request.method() === "GET" && !url.pathname.includes("/check/")) {
        return route.fulfill({ contentType: "text/html", headers: { "set-cookie": "csrftoken=token; Path=/; Secure" }, body: "<h1>LeetCode</h1>" });
      }
      const kind = url.pathname.endsWith("/submit/") ? "submit" : url.pathname.includes("interpret") ? "run" : url.pathname.includes("/check/") ? "check" : "load";
      leetcode.requests.push({ kind, body: request.method() === "POST" ? request.postDataJSON() : null, url: url.pathname });
      if (kind === "load") {
        return json({ data: { userStatus: { isSignedIn: leetcode.signedIn }, question: {
          questionId: "1", title: "Two Sum", isPaidOnly: false, content: leetcode.content, exampleTestcaseList: ["[2,7]\n9", "[3,2,4]\n6"],
          codeSnippets: [{ lang: "C++", langSlug: "cpp", code: "class Solution {};" }, { lang: "Python3", langSlug: "python3", code: "class Solution:\n    def twoSum(self, nums, target):\n        " }],
        } } }, leetcode.loadStatus);
      }
      if (kind === "run") return json({ interpret_id: "runcode_1" });
      if (kind === "submit") return json({ submission_id: 77 }, leetcode.submitStatus);
      if (leetcode.dropChecks > 0) {
        leetcode.dropChecks -= 1;
        return json({}, 500);
      }
      return json({ state: "SUCCESS", ...leetcode.verdict(url.pathname.includes("runcode") ? "run" : "submit") });
    });
    await context.route("https://assets.leetcode.com/**", (route) => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>' }));
    await context.route(`${appOrigin}/**`, async (route) => {
      const url = new URL(route.request().url());
      const response = await route.fetch({ url: `${qa.origin}${url.pathname}${url.search}`, headers: { ...route.request().headers(), origin: qa.origin, host: new URL(qa.origin).host } });
      return route.fulfill({ response });
    });
    const tab = await context.newPage();
    await tab.goto("https://leetcode.com/problemset/");
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (/content security policy/i.test(message.text())) errors.push(message.text()); });
    await page.goto(`${appOrigin}/index.html`);
    await use({ page, leetcode, context });
    expect(errors).toEqual([]);
    await context.close();
    await qa.close();
    await rm(folder, { recursive: true, force: true });
  },
});

async function begin(page) {
  await page.getByRole("button", { name: "Begin rep" }).click();
  await expect(page.locator("#practiceV2FinishBtn")).toBeVisible();
}
const code = (page) => page.locator(".solve-code .cm-content");
const sent = (leetcode, kind) => leetcode.requests.filter((request) => request.kind === kind);

test("solves a problem in Practice and records it", async ({ solve: { page, leetcode } }) => {
  await begin(page);
  await expect(page.locator(".solve-statement")).toContainText("return indices");
  await expect(page.locator(".solve-statement img")).toHaveCount(1);
  expect(await page.evaluate(() => window.leaked)).toBeUndefined();
  expect(await page.locator(".solve-statement [style], .solve-statement [onclick], .solve-statement script").count()).toBe(0);
  await expect(page.getByLabel("Programming language")).toHaveValue("python3");
  await expect(page.locator(".practice-v2-instructions")).toBeHidden();

  await code(page).click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type("return [0, 1]");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.locator(".solve-result")).toContainText("Passed these tests · 2 of 2 tests passed");
  await expect(page.locator(".solve-case")).toHaveCount(2);
  expect(sent(leetcode, "submit")).toHaveLength(0);
  expect(sent(leetcode, "run")[0].body).toMatchObject({ lang: "python3", question_id: "1", data_input: "[2,7]\n9\n[3,2,4]\n6" });
  expect(sent(leetcode, "run")[0].body.typed_code).toContain("return [0, 1]");

  await page.getByRole("button", { name: "Submit to LeetCode" }).click();
  await expect(page.locator(".solve-result")).toContainText("Accepted · 66 of 66 tests passed · 3 ms · 18 MB");
  expect(sent(leetcode, "submit")).toHaveLength(1);
  const state = await page.evaluate(async () => (await fetch("/api/state")).text());
  expect(state).not.toContain("return [0, 1]");
  expect(state).not.toContain("return indices");

  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await expect(page.getByRole("radio", { name: /Solved independently/ })).toBeVisible();
  await page.getByRole("button", { name: "Back to attempt" }).click();
  await expect(code(page)).toContainText("return [0, 1]");
});

test("keeps code through a reload but not into the next attempt", async ({ solve: { page } }) => {
  await begin(page);
  await code(page).click();
  await page.keyboard.type("# my idea ");
  await page.reload();
  await expect(code(page)).toContainText("# my idea");
  await page.getByLabel("Programming language").selectOption("cpp");
  await expect(code(page)).toContainText("class Solution {};");
  await page.getByLabel("Programming language").selectOption("python3");
  await expect(code(page)).toContainText("# my idea");
  await page.getByRole("button", { name: "Back to ready" }).click();
  await begin(page);
  await expect(code(page)).toContainText("class Solution");
  await expect(code(page)).not.toContainText("# my idea");
});

test("shows failed runs and never sends a submission twice by itself", async ({ solve: { page, leetcode } }) => {
  await begin(page);
  await expect(code(page)).toBeVisible();
  leetcode.verdict = () => ({ status_msg: "Accepted", correct_answer: false, total_correct: 1, total_testcases: 2, code_answer: ["[0,1]", "[0,0]"], expected_code_answer: ["[0,1]", "[1,2]"] });
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.locator(".solve-result")).toContainText("Wrong answer · 1 of 2 tests passed");
  await expect(page.locator(".solve-case[open]")).toContainText("[3,2,4]");

  leetcode.verdict = () => ({ status_msg: "Wrong Answer", total_correct: 5, total_testcases: 66, last_testcase: "[3,3]\n6", code_output: "[]", expected_output: "[0,1]" });
  leetcode.dropChecks = 2;
  await page.getByRole("button", { name: "Submit to LeetCode" }).click();
  await expect(page.locator(".solve-result")).toContainText("Wrong Answer · 5 of 66 tests passed");
  await expect(page.locator(".solve-case")).toContainText("[3,3]");
  expect(sent(leetcode, "submit")).toHaveLength(1);

  leetcode.submitStatus = 429;
  await page.getByRole("button", { name: "Submit to LeetCode" }).click();
  await expect(page.locator(".solve-result")).toContainText("too many requests");
  expect(sent(leetcode, "submit")).toHaveLength(2);
});

test("explains sign-in and loading problems and can try again", async ({ solve: { page, leetcode } }) => {
  leetcode.loadStatus = 500;
  await begin(page);
  await expect(page.locator(".solve-editor-notice")).toContainText("Couldn’t reach LeetCode");
  await expect(page.getByRole("link", { name: /LeetCode/ }).first()).toBeVisible();
  leetcode.loadStatus = 200;
  leetcode.signedIn = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".solve-editor-notice")).toContainText("not signed in to LeetCode");
});

test.describe("with the feature off", () => {
  test.use({ features: {} });
  test("Practice is unchanged and nothing is loaded", async ({ solve: { page, leetcode } }) => {
    await begin(page);
    await expect(page.locator(".practice-v2-instructions")).toBeVisible();
    await expect(page.locator(".solve-editor")).toHaveCount(0);
    expect(await page.evaluate(() => [...document.scripts].filter((script) => /solve-(editor|codemirror)\.js/.test(script.src)).length)).toBe(0);
    expect(leetcode.requests).toEqual([]);
  });
});
