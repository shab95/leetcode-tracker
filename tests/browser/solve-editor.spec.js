const { chromium, expect, test: plain } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const { mkdtemp, rm } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { startFakeOpenAI } = require("../helpers/fake-openai");
const { skipSetupQuestions } = require("../helpers/import-tour");
const { startIsolatedHosted } = require("../helpers/hosted-server");
const { emptyState, startIsolatedQa } = require("../helpers/qa-server");
const { hardToReadInAnyTheme } = require("../helpers/theme-contrast");

const root = path.resolve(__dirname, "../..");
const appOrigin = "https://solve-editor.test";
const statement = `<p>Given <code>nums</code>, return <strong>indices</strong>.</p><img src="https://assets.leetcode.com/a.png" alt="A diagram">
  <img src="https://tracker.example/pixel.png"><script>window.leaked = true</script><p onclick="window.leaked = true" style="position:fixed">Example</p>`;

// The real extension, the real worker and a pretend LeetCode. Requests from the LeetCode tab are recorded.
const test = plain.extend({
  features: [{ FEATURE_SOLVE_EDITOR: "true" }, { option: true }],
  interviewer: [false, { option: true }],
  watcherLightModel: ["", { option: true }],
  watcherConsentAvailable: [true, { option: true }],
  accessGiven: [true, { option: true }],
  solve: async ({ features, interviewer, accessGiven, watcherLightModel, watcherConsentAvailable }, use) => {
    const folder = await mkdtemp(path.join(os.tmpdir(), "solve-editor-"));
    const openai = interviewer ? await startFakeOpenAI() : null;
    const qa = interviewer
      ? await startIsolatedHosted({ appOrigin, allowedEmails: "invited@example.test,second@example.test", extraEnv: {
        ...features, FEATURE_INTERVIEWER: "true", OPENAI_API_KEY: "synthetic-key", OPENAI_BASE_URL: openai.origin,
        ...(watcherLightModel ? { INTERVIEWER_LIGHT_MODEL: watcherLightModel, DEEPSEEK_API_KEY: "synthetic-deep", DEEPSEEK_BASE_URL: openai.origin } : {}),
      } })
      : await startIsolatedQa(emptyState, { env: features });
    const extension = path.join(folder, "extension");
    execFileSync(process.execPath, [path.join(root, "tools/package-leetcode-extension.js"), "--qa", appOrigin, "--out", extension, ...(accessGiven ? ["--leetcode-access-given"] : [])], { cwd: root });
    const context = await chromium.launchPersistentContext(path.join(folder, "profile"), {
      channel: "chromium", headless: true, viewport: { width: 1440, height: 1000 }, serviceWorkers: "allow",
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    });
    if (interviewer) {
      const [name, value] = (await qa.createSession({ id: 1 })).cookie.split("=");
      await context.addCookies([{ name, value, url: appOrigin, secure: true, httpOnly: true }]);
    }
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
      const response = await route.fetch({ url: `${qa.origin}${url.pathname}${url.search}`, headers: { ...await route.request().allHeaders(), "x-forwarded-proto": "https", ...(interviewer ? {} : { origin: qa.origin, host: new URL(qa.origin).host }) } });
      if (!watcherConsentAvailable && url.pathname === "/api/me") {
        const json = await response.json();
        delete json.watcherConsentScope;
        return route.fulfill({ response, json });
      }
      return route.fulfill({ response });
    });
    if (interviewer) await skipSetupQuestions(context);
    const tab = await context.newPage();
    await tab.goto("https://leetcode.com/problemset/");
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (/content security policy/i.test(message.text())) errors.push(message.text()); });
    await page.goto(`${appOrigin}/index.html`);
    if (interviewer) await page.getByRole("dialog", { name: "Already practicing on LeetCode?" }).getByRole("button", { name: "Start practicing" }).click();
    await use({ page, leetcode, context, openai, qa });
    expect(errors).toEqual([]);
    await context.unrouteAll({ behavior: "ignoreErrors" });
    await context.close();
    await qa.close();
    await openai?.close();
    await rm(folder, { recursive: true, force: true });
  },
});

async function installEditorClock(page) {
  await expect(page.getByRole("button", { name: "Begin rep" })).toBeVisible();
  const readyDayAtNoon = await page.evaluate(() => new Date(practiceV2Runtime.recommendationDate + "T12:00:00").getTime());
  await page.clock.install({ time: readyDayAtNoon });
}

async function begin(page) {
  await page.getByRole("button", { name: "Begin rep" }).click();
  await expect(page.locator('[data-v2-state="attempting"]')).toBeVisible();
}
const code = (page) => page.locator(".solve-code .cm-content");
const runButton = (page) => page.locator(".solve-run", { hasText: "Run" });
const submitButton = (page) => page.locator(".solve-bar .solve-submit");
const result = (page) => page.getByRole("tabpanel", { name: "Test Result" });
const sent = (leetcode, kind) => leetcode.requests.filter((request) => request.kind === kind);

test("a problem opened from Library goes straight to the editor", async ({ solve: { page, leetcode } }) => {
  await expect(page.getByRole("button", { name: "Begin rep" })).toBeVisible();
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await page.locator("#searchInput").fill("alien dictionary");
  await page.getByRole("button", { name: "Solve Alien Dictionary" }).click();
  await expect(page.getByRole("region", { name: "Solving Alien Dictionary" })).toBeVisible();
  await expect(code(page)).toBeVisible();
  expect(sent(leetcode, "load")[0].body.variables).toEqual({ slug: "alien-dictionary" });
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(result(page)).toContainText("Accepted");
  expect(sent(leetcode, "submit")[0].url).toContain("/alien-dictionary/");
  await page.locator(".solve-finish").click();
  await expect(page.locator('[data-v2-state="grading"]')).toBeVisible();
});

test("solves a problem on a full-screen page and records it", async ({ solve: { page, leetcode } }) => {
  await begin(page);
  await expect(page.locator(".solve-content")).toContainText("return indices");
  await expect(page.locator(".solve-content img")).toHaveCount(1);
  expect(await page.evaluate(() => window.leaked)).toBeUndefined();
  expect(await page.locator(".solve-content [style], .solve-content [onclick], .solve-content script").count()).toBe(0);
  const box = await page.locator(".solve-app").boundingBox();
  expect(box).toMatchObject({ x: 0, y: 0, height: 1000 });
  expect(box.width).toBeGreaterThan(1420);
  expect(await page.locator(".app-shell").evaluate((shell) => shell.inert)).toBe(true);
  await expect(page.getByRole("textbox", { name: "nums" })).toHaveValue("[2,7]");
  await expect(page.getByRole("textbox", { name: "target" })).toHaveValue("9");

  await code(page).click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type("return [0, 1]");
  await page.keyboard.press("ControlOrMeta+'");
  await expect(result(page)).toContainText("Accepted");
  await expect(result(page)).toContainText("2 / 2 cases passed");
  expect(sent(leetcode, "submit")).toHaveLength(0);
  expect(sent(leetcode, "run")).toHaveLength(1);
  expect(sent(leetcode, "run")[0].body).toMatchObject({ lang: "python3", question_id: "1", data_input: "[2,7]\n9\n[3,2,4]\n6" });
  expect(sent(leetcode, "run")[0].body.typed_code).toContain("return [0, 1]");

  // The shortcut also works from a test case field, and one press sends one submission.
  await page.getByRole("tab", { name: "Testcase" }).click();
  await page.getByRole("textbox", { name: "target" }).focus();
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(result(page)).toContainText("66 / 66 tests passed");
  await expect(result(page)).toContainText("3 ms");
  expect(sent(leetcode, "submit")).toHaveLength(1);
  const state = await page.evaluate(async () => (await fetch("/api/state")).text());
  expect(state).not.toContain("return [0, 1]");
  expect(state).not.toContain("return indices");

  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.locator(".solve-app")).toBeHidden();
  await expect(page.getByRole("radio", { name: /Solved independently/ })).toBeVisible();
  await page.getByRole("button", { name: "Back to attempt" }).click();
  await expect(code(page)).toContainText("return [0, 1]");
});

test("the solve page is readable in every theme", async ({ solve: { page } }) => {
  await begin(page);
  await code(page).click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type("# note\nseen: dict = {}\nreturn len(\"ab\") + 1");
  expect(await hardToReadInAnyTheme(page, "solving")).toEqual([]);
  await page.keyboard.press("ControlOrMeta+'");
  await expect(result(page)).toContainText("Accepted");
  expect(await hardToReadInAnyTheme(page, "result")).toEqual([]);
});

test("keeps code, cases and layout through a reload but not into the next attempt", async ({ solve: { page } }) => {
  await begin(page);
  await code(page).click();
  await page.keyboard.type("# my idea ");
  await page.getByRole("textbox", { name: "target" }).fill("11");
  const splitter = page.getByRole("separator", { name: "Resize description and code" });
  await splitter.focus();
  await page.keyboard.press("ArrowRight");
  await expect(splitter).toHaveAttribute("aria-valuenow", "44");
  await page.reload();
  await expect(code(page)).toContainText("# my idea");
  await expect(page.getByRole("textbox", { name: "target" })).toHaveValue("11");
  await expect(splitter).toHaveAttribute("aria-valuenow", "44");

  // Leaving the editor keeps the attempt, and Library is reachable from there.
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await expect(page.locator(".solve-app")).toBeHidden();
  await page.getByRole("button", { name: "Open the editor" }).click();
  await expect(code(page)).toContainText("# my idea");
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await page.getByRole("button", { name: "Back to ready" }).click();
  await begin(page);
  await expect(code(page)).toContainText("class Solution");
  await expect(code(page)).not.toContainText("# my idea");
});

test("the timer pauses, resets and restarts when you type, and the paused time is what gets recorded", async ({ solve: { page } }) => {
  await installEditorClock(page);
  await begin(page);
  await expect(code(page)).toBeVisible();
  const clock = page.getByRole("timer");
  await page.clock.fastForward("04:00");
  await expect(clock).toHaveText(/^04:0\d$/);
  await page.getByRole("button", { name: "Pause timer" }).click();
  await expect(page.getByText("Paused. Type to resume.")).toBeVisible();
  await page.clock.fastForward("30:00");
  await expect(clock).toHaveText(/^04:0\d$/);
  await page.reload();
  await expect(clock).toHaveText(/^04:0\d$/);
  await expect(code(page)).toBeVisible();
  await page.getByRole("button", { name: "Reset timer" }).click();
  await expect(clock).toHaveText("00:00");
  await code(page).click();
  await expect(page.getByRole("button", { name: "Start timer" })).toBeVisible();
  await page.keyboard.type("x");
  await expect(page.getByRole("button", { name: "Pause timer" })).toBeVisible();
  await expect(page.getByText("Paused. Type to resume.")).toBeHidden();
  await page.clock.fastForward("03:00");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.locator("#practiceV2GradeElapsed")).toHaveValue(/^3(\.1)?$/);
});

test("the timer stops when LeetCode accepts, and typing afterwards doesn't start it", async ({ solve: { page, leetcode } }) => {
  await installEditorClock(page);
  const accept = leetcode.verdict;
  leetcode.verdict = (kind) => (kind === "submit" ? { status_msg: "Wrong Answer", total_correct: 1, total_testcases: 66 } : accept(kind));
  await begin(page);
  await expect(code(page)).toBeVisible();
  const clock = page.getByRole("timer");
  await code(page).click();
  await page.keyboard.type("return [0, 1]");
  await page.clock.fastForward("04:00");
  await submitButton(page).click();
  await page.clock.runFor(3_000);
  await expect(page.getByText("Wrong Answer")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pause timer" })).toBeVisible();
  leetcode.verdict = accept;
  await runButton(page).click();
  await page.clock.runFor(3_000);
  await expect(page.locator(".solve-verdict")).toContainText("Accepted");
  await expect(page.getByRole("button", { name: "Pause timer" })).toBeVisible();
  await submitButton(page).click();
  await page.clock.runFor(3_000);
  await expect(page.getByText("Accepted. Timer stopped.")).toBeVisible();
  const stoppedAt = await clock.textContent();
  await page.clock.fastForward("04:00");
  await code(page).click();
  await page.keyboard.type(" # more");
  await runButton(page).click();
  await page.clock.runFor(3_000);
  await page.reload();
  await expect(page.getByText("Accepted. Timer stopped.")).toBeVisible();
  await expect(clock).toHaveText(stoppedAt);
  await page.getByRole("button", { name: "Start timer" }).click();
  await expect(page.getByText("Accepted. Timer stopped.")).toBeHidden();
  await page.getByRole("button", { name: "Pause timer" }).click();
  await expect(page.getByText("Paused. Type to resume.")).toBeVisible();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.locator("#practiceV2GradeElapsed")).toHaveValue(/^4(\.\d)?$/);
});

test("the timer pauses itself when nothing happens, without counting the time away", async ({ solve: { page } }) => {
  await installEditorClock(page);
  await begin(page);
  await expect(code(page)).toBeVisible();
  const clock = page.getByRole("timer");
  await page.clock.fastForward("04:00");
  await page.mouse.move(700, 400);
  await page.mouse.move(720, 420);
  await page.clock.fastForward("04:00");
  await expect(page.getByRole("button", { name: "Pause timer" })).toBeVisible();
  // A laptop asleep for two hours.
  await page.clock.fastForward("02:00:00");
  await expect(page.getByRole("button", { name: "Start timer" })).toBeVisible();
  await expect(clock).toHaveText(/^09:0\d$/);
  await runButton(page).click();
  await expect(page.getByRole("button", { name: "Pause timer" })).toBeVisible();
});

test("shows failed runs and never sends a submission twice by itself", async ({ solve: { page, leetcode } }) => {
  await begin(page);
  await expect(code(page)).toBeVisible();
  leetcode.verdict = () => ({ status_msg: "Accepted", correct_answer: false, total_correct: 1, total_testcases: 2, code_answer: ["[0,1]", "[0,0]"], expected_code_answer: ["[0,1]", "[1,2]"] });
  await runButton(page).click();
  await expect(result(page)).toContainText("Wrong Answer");
  await expect(result(page).getByRole("tab", { name: "Case 2 (wrong)" })).toHaveAttribute("aria-selected", "true");
  await expect(result(page)).toContainText("nums = [3,2,4]");

  leetcode.verdict = () => ({ status_msg: "Wrong Answer", total_correct: 5, total_testcases: 66, last_testcase: "[3,3]\n6", code_output: "[]", expected_output: "[0,1]" });
  leetcode.dropChecks = 2;
  await submitButton(page).click();
  await expect(result(page)).toContainText("5 / 66 tests passed");
  await expect(result(page)).toContainText("[3,3]");
  expect(sent(leetcode, "submit")).toHaveLength(1);

  leetcode.submitStatus = 429;
  await submitButton(page).click();
  await expect(result(page)).toContainText("too many requests");
  expect(sent(leetcode, "submit")).toHaveLength(2);
});

test("test cases can be added and removed", async ({ solve: { page, leetcode } }) => {
  await begin(page);
  await page.getByRole("button", { name: "Add a test case" }).click();
  await page.getByRole("textbox", { name: "target" }).fill("0");
  await runButton(page).click();
  await expect(result(page)).toContainText("Accepted");
  expect(sent(leetcode, "run")[0].body.data_input).toBe("[2,7]\n9\n[3,2,4]\n6\n[2,7]\n0");
  await page.getByRole("tab", { name: "Testcase" }).click();
  await page.getByRole("button", { name: "Remove case" }).click();
  await expect(page.getByRole("tab", { name: /^Case/ }).and(page.locator(":visible"))).toHaveCount(2);
});

test("explains sign-in and loading problems and can try again", async ({ solve: { page, leetcode } }) => {
  leetcode.loadStatus = 500;
  await begin(page);
  await expect(page.locator(".solve-status")).toContainText("Couldn’t reach LeetCode");
  await expect(runButton(page)).toBeDisabled();
  leetcode.loadStatus = 200;
  leetcode.signedIn = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".solve-status")).toContainText("not signed in to LeetCode");
  await expect(runButton(page)).toBeEnabled();
});

test("warns when the draft cannot be stored and keeps it available to copy", async ({ solve: { page } }) => {
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (String(key).endsWith(".code") && !window.allowDraftSave) throw new DOMException("full", "QuotaExceededError");
      return setItem.call(this, key, value);
    };
  });
  await page.reload();
  await begin(page);
  await code(page).click();
  await page.keyboard.type("# copyable draft");
  await expect(page.locator(".solve-app .solve-save-warning")).toBeVisible();
  await expect(code(page)).toContainText("# copyable draft");
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await expect(page.locator(".solve-inline .solve-save-warning")).toBeVisible();
  await page.getByRole("button", { name: "Open the editor" }).click();
  await expect(code(page)).toBeFocused();
  await page.evaluate(() => { window.allowDraftSave = true; });
  await page.keyboard.type(" saved");
  await expect(page.locator(".solve-app .solve-save-warning")).toBeHidden();
  await page.reload();
  await expect(code(page)).toContainText("# copyable draft saved");
});

test("widening offers the editor without loading the problem or stealing focus", async ({ solve: { page, leetcode } }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  await begin(page);
  const back = page.getByRole("button", { name: "Back to ready" });
  await back.focus();
  await page.setViewportSize({ width: 1440, height: 1000 });
  const reopen = page.getByRole("button", { name: "Open the editor" });
  await expect(reopen).toBeVisible();
  await expect(back).toBeFocused();
  await expect(page.locator(".solve-app")).toBeHidden();
  expect(leetcode.requests).toHaveLength(0);
  await reopen.click();
  await code(page).click();
  expect(sent(leetcode, "load")).toHaveLength(1);
  await page.keyboard.type("# retained");
  await page.setViewportSize({ width: 700, height: 900 });
  await expect(page.locator(".solve-app")).toBeHidden();
  await expect(reopen).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(page.locator(".solve-app")).toBeHidden();
  await reopen.click();
  await expect(code(page)).toContainText("# retained");
  expect(sent(leetcode, "load")).toHaveLength(1);
  await expect(page.locator(".solve-app")).toHaveCount(1);
});

test.describe("before leetcode.com access is given", () => {
  test.use({ accessGiven: false });

  test("asks for permission in the extension first, then opens the editor", async ({ solve: { page, leetcode, context } }) => {
    await begin(page);
    await expect(page.locator(".solve-notice")).toContainText("is off in your Solve extension");
    await expect(page.locator(".solve-app")).toBeHidden();
    const open = async () => (await Promise.all([context.waitForEvent("page"), page.getByRole("button", { name: "Turn it on" }).click()]))[0];

    const access = await open();
    await expect(access.getByRole("heading")).toHaveText("Solve LeetCode problems in Solve");
    expect(await access.evaluate(() => chrome.permissions.contains({ origins: ["https://leetcode.com/*"] }))).toBe(false);
    // Chrome's own prompt can't be answered here, so its answer is pretended.
    await access.evaluate(() => { chrome.permissions.request = async () => false; });
    await access.getByRole("button", { name: "Continue" }).click();
    await expect(access.getByRole("status")).toContainText("nothing changed");
    await Promise.all([access.waitForEvent("close"), access.getByRole("button", { name: "Not now" }).click()]);
    expect(leetcode.requests).toHaveLength(0);

    // The extension's popup says it's off, and leads to the same page.
    const [worker] = context.serviceWorkers();
    const popup = await context.newPage();
    await popup.goto(new URL("popup.html", worker.url()).href);
    await expect(popup.locator("#solvingText")).toContainText("Off.");
    const [again] = await Promise.all([context.waitForEvent("page"), popup.getByRole("button", { name: "Turn on solving in Solve" }).click()]);
    await expect(again.getByRole("heading")).toHaveText("Solve LeetCode problems in Solve");
    await again.close();
    await page.bringToFront();
    await worker.evaluate(() => { chrome.permissions.contains = async () => true; });
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(page.locator(".solve-app")).toBeVisible();
    await expect(page.getByRole("button", { name: "Turn it on" })).toBeHidden();
  });

  test("widening does not open the Chrome permission page", async ({ solve: { page, leetcode, context } }) => {
    await page.setViewportSize({ width: 700, height: 900 });
    await begin(page);
    const originalTabs = context.pages().length;
    await page.setViewportSize({ width: 1440, height: 1000 });
    await expect(page.getByRole("button", { name: "Turn it on" })).toBeVisible();
    expect(context.pages()).toHaveLength(originalTabs);
    expect(leetcode.requests).toHaveLength(0);
    await expect(page.locator(".solve-app")).toBeHidden();
  });
});

test("the extension's popup turns solving off, and the editor says so", async ({ solve: { page, leetcode, context } }) => {
  await begin(page);
  await expect(runButton(page)).toBeEnabled();
  const [worker] = context.serviceWorkers();
  const popup = await context.newPage();
  await popup.goto(new URL("popup.html", worker.url()).href);
  await expect(popup.locator("#solvingText")).toContainText("On.");
  // This build can't give the permission back, so Chrome's answers are pretended.
  await popup.evaluate(() => {
    let on = true;
    chrome.permissions.contains = async () => on;
    chrome.permissions.remove = async ({ origins }) => { on = origins[0] !== "https://leetcode.com/*"; return true; };
  });
  await popup.getByRole("button", { name: "Turn off solving in Solve" }).click();
  await expect(popup.locator("#solvingText")).toContainText("Importing your history still works");
  await expect(popup.getByRole("button", { name: "Turn on solving in Solve" })).toBeVisible();
  await worker.evaluate(() => { chrome.permissions.contains = async () => false; });
  await page.bringToFront();
  await runButton(page).click();
  await expect(result(page)).toContainText("turned off in the Solve extension");
  expect(sent(leetcode, "run")).toHaveLength(0);
});

test("the editor opens only while solving is on in the extension", async ({ solve: { page, leetcode, context } }) => {
  const [worker] = context.serviceWorkers();
  const allow = (on) => worker.evaluate((value) => { chrome.permissions.contains = async () => value; }, on);
  const editor = page.locator(".solve-app");
  const reopen = page.getByRole("button", { name: "Open the editor" });
  const turnOn = page.getByRole("button", { name: "Turn it on" });
  const onLeetcode = page.locator("#practiceV2OpenLink");
  await begin(page);
  await expect(runButton(page)).toBeEnabled();
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await expect(reopen).toBeFocused();
  await expect(onLeetcode).toHaveClass(/ghost-btn/);

  // Turned off after the page asked: the button checks again instead of opening an editor that can't submit.
  await allow(false);
  await reopen.click();
  await expect(turnOn).toBeVisible();
  await expect(reopen).toBeHidden();
  await expect(editor).toBeHidden();

  await page.reload();
  await expect(turnOn).toBeVisible();
  await expect(editor).toBeHidden();
  await expect(onLeetcode).toBeVisible();
  await expect(page.getByRole("button", { name: "I finished the attempt" })).toBeVisible();
  expect(sent(leetcode, "load")).toHaveLength(1);

  await allow(true);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(editor).toBeVisible();
  await expect(page.locator(".solve-content")).toContainText("return indices");
});

test("says where to get the extension when it isn't there", async ({ solve: { page } }) => {
  await page.addInitScript(() => window.addEventListener("message", (event) => {
    if (event.data?.source === "solve-app") event.stopImmediatePropagation();
  }, true));
  await page.reload();
  await begin(page);
  await expect(page.locator(".solve-notice")).toContainText("Add or update the extension");
  await expect(page.getByRole("link", { name: "Get the extension" })).toHaveAttribute("href", /chromewebstore/);
  await expect(page.locator("#practiceV2OpenLink")).toHaveClass(/primary-btn/);
  await expect(page.locator(".solve-app")).toBeHidden();
  await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: "Reload page" }).click()]);
  await expect(page.locator('[data-v2-state="attempting"]')).toBeVisible();
});

test.describe("with the watcher", () => {
  test.use({ interviewer: true });
  const panel = (page) => page.getByRole("region", { name: "Watcher" });
  const watcherButton = (page) => page.locator(".solve-watcher");
  async function type(page, text) {
    await code(page).click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type(text);
  }

  test("sends nothing before it is turned on, then follows the code and reviews an accepted solution", async ({ solve: { page, leetcode, openai } }) => {
    await installEditorClock(page);
    openai.note = () => ({ doing: "Tried nested loops.", approach: "brute force", concern: "Reuses an index.", speak: true });
    await begin(page);
    await expect(panel(page)).toContainText("go to OpenAI");
    await expect(watcherButton(page)).toHaveText("Watcher off");
    await type(page, "for i in range(len(nums)): print(i)");
    await page.clock.runFor(12_000);
    await submitButton(page).click();
    await page.clock.runFor(5_000);
    await expect(result(page)).toContainText("Accepted");
    expect([openai.requests.length, openai.looks.length]).toEqual([0, 0]);
    expect(await hardToReadInAnyTheme(page, "watcher intro")).toEqual([]);

    // The accepted solution stopped the timer. Carrying on starts both again.
    await page.getByRole("button", { name: "Start timer" }).click();
    await page.getByRole("button", { name: "Turn on" }).click();
    await expect(watcherButton(page)).toHaveText("Watching");
    await page.clock.runFor(2_000);
    await type(page, "\nanother = [value for value in nums]");
    await page.clock.runFor(12_000);
    await expect.poll(() => openai.looks.length).toBe(1);
    await expect(page.getByRole("button", { name: "Review now" })).toBeEnabled();
    // Its notes stay out of sight, and nothing is sent while nothing changes.
    await expect(panel(page)).not.toContainText("nested loops");
    await page.clock.runFor(120_000);
    leetcode.verdict = () => ({ status_msg: "Accepted", correct_answer: false, total_correct: 1, total_testcases: 2, code_answer: ["[0,1]", "[0,0]"], expected_code_answer: ["[0,1]", "[1,2]"] });
    await runButton(page).click();
    await page.clock.runFor(5_000);
    await expect(result(page)).toContainText("Wrong Answer");
    expect([openai.requests.length, openai.looks.length]).toEqual([0, 1]);
    expect(await hardToReadInAnyTheme(page, "watching")).toEqual([]);

    leetcode.verdict = () => ({ status_msg: "Accepted", total_correct: 66, total_testcases: 66 });
    await submitButton(page).click();
    await page.clock.runFor(5_000);
    await expect(panel(page).getByRole("article")).toContainText("You went straight to a map.");
    await expect(panel(page)).toContainText("O(n) time and O(n) extra space.");
    expect(openai.requests).toHaveLength(1);
    const { model, input } = openai.requests[0].body;
    expect(model).toBe("gpt-6.2-sol");
    expect(input[2].content).toContain("Tried nested loops.");
    expect(input[2].content).toContain("output [0,0], expected [1,2]");
    expect(input[2].content).toMatch(/Back after \d+ minutes without typing/);
    expect(await hardToReadInAnyTheme(page, "watcher review")).toEqual([]);

    await panel(page).getByRole("button", { name: "Yes" }).click();
    await expect(panel(page)).toContainText("Thanks for telling us.");
    await page.clock.runFor(1_000);
    await page.reload();
    await expect(panel(page).getByRole("article")).toContainText("Thanks for telling us.");
  });

  test("Finish drafts the grade and reflection from the review, and the user confirms", async ({ solve: { page } }) => {
    await installEditorClock(page);
    await begin(page);
    await page.getByRole("button", { name: "Turn on" }).click();
    await type(page, "return [0, 1]");
    await page.clock.runFor(1_000);
    await submitButton(page).click();
    await page.clock.runFor(5_000);
    await expect(panel(page).getByRole("article")).toBeVisible();
    await page.getByRole("button", { name: "Finish", exact: true }).click();
    await expect(page.locator("#practiceV2WatcherGrade")).toHaveText("The AI watcher picked “Solved independently”. Your first submission was accepted. It’s only a suggestion, so change it if that’s wrong.");
    await expect(page.getByRole("radio", { name: /Solved independently/ })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("radio", { name: /Solved independently/ })).toContainText("AI suggestion");
    await page.getByRole("button", { name: "Continue" }).click();
    const mark = (name) => page.locator(`[data-ai-mark="${name}"]`);
    await expect(mark("note")).toBeVisible();
    await expect(mark("trouble")).toBeHidden();
    await expect(page.locator("#practiceV2WatcherReflection")).toHaveText("The AI watcher suggested approach efficiency, your note, and a small slip. Change anything that’s wrong before you save.");
    await expect(page.locator("#practiceV2Note")).toHaveValue("Look up the partner before storing the number.");
    await expect(page.locator("#practiceV2SolutionQuality")).toHaveValue("expected");
    await page.locator("#practiceV2Note").fill("My own words");
    await page.locator("#practiceV2Note").blur();
    await expect(page.locator("#practiceV2WatcherReflection")).toHaveText("The AI watcher suggested approach efficiency and a small slip. Change anything that’s wrong before you save.");
    await expect(mark("note")).toBeHidden();
    await expect(mark("efficiency")).toBeVisible();
  });

  test("a long solve with code trouble suggests the trouble, and the mark goes when the user changes it", async ({ solve: { page, openai } }) => {
    await installEditorClock(page);
    openai.review = () => ({ summary: "Debugging took a while.", path: [], well: "", slowed: "", complexity: "", next: "",
      suggestion: { result: "friction", why: "The code took several fixes.", efficiency: "optimal", trouble: "implementation", slip: "none", note: "Reverse in three parts." } });
    await begin(page);
    await page.getByRole("button", { name: "Turn on" }).click();
    for (let part = 0; part < 12; part += 1) {
      await type(page, `return [0, ${part}]`);
      await page.clock.fastForward("04:00");
    }
    await submitButton(page).click();
    await page.clock.runFor(5_000);
    await expect(panel(page).getByRole("article")).toBeVisible();
    await page.getByRole("button", { name: "Finish", exact: true }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    const blocker = page.locator("#practiceV2Blocker");
    await expect(blocker.locator("[data-ai-mark]")).toBeVisible();
    await expect(blocker.locator('input[value="implementation"]')).toBeChecked();
    expect(await hardToReadInAnyTheme(page, "suggested answers")).toEqual([]);
    await blocker.locator(".multi-select-button").click();
    await blocker.getByRole("checkbox", { name: "I was never stuck, just slow throughout" }).check();
    await expect(blocker.locator("[data-ai-mark]")).toBeHidden();
  });

  test("Finish without a review asks for one, and an answer chosen meanwhile stays", async ({ solve: { page, openai } }) => {
    await installEditorClock(page);
    openai.review = () => ({ summary: "You got stuck.", path: [], well: "", slowed: "", complexity: "", next: "",
      suggestion: { result: "unsolved", why: "Nothing was accepted.", efficiency: "", trouble: "no-start", slip: "none", note: "" } });
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await page.route("**/api/interviewer", async (route) => {
      if (route.request().postDataJSON().moment === "review") await held;
      await route.fallback();
    });
    await begin(page);
    await page.getByRole("button", { name: "Turn on" }).click();
    await page.clock.runFor(2_000);
    await type(page, "for number in nums: print(number)");
    await page.clock.runFor(12_000);
    await expect(page.getByRole("button", { name: "Review now" })).toBeEnabled();
    await page.getByRole("button", { name: "Finish", exact: true }).click();
    await expect(page.locator("#practiceV2WatcherGrade")).toContainText("writing its suggestion");
    await page.getByRole("radio", { name: /help or slowly/ }).click();
    release();
    await expect(page.locator("#practiceV2WatcherGrade")).toContainText("suggested “Could not solve”. Nothing was accepted.");
    await expect(page.getByRole("radio", { name: /help or slowly/ })).toHaveAttribute("aria-checked", "true");
  });

  test("the watcher panel can be resized before and after a review", async ({ solve: { page } }) => {
    await installEditorClock(page);
    await begin(page);
    await page.getByRole("button", { name: "Turn on" }).click();
    const bar = page.getByRole("separator", { name: "Resize description and watcher" });
    const height = async () => (await panel(page).boundingBox()).height;
    const drag = async (by) => {
      const box = await bar.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + 4);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2, box.y + 4 + by, { steps: 4 });
      await page.mouse.up();
    };
    const first = await height();
    await drag(-200);
    expect(Math.abs(await height() - first - 200)).toBeLessThan(6);
    await bar.dblclick();
    expect(Math.abs(await height() - first)).toBeLessThan(2);
    await bar.focus();
    await page.keyboard.press("ArrowUp");
    expect(await height()).toBeGreaterThan(first);
    await type(page, "return [0, 1]");
    await page.clock.runFor(1_000);
    await submitButton(page).click();
    await page.clock.runFor(5_000);
    await expect(panel(page).getByRole("article")).toBeVisible();
    const reviewed = await height();
    await drag(150);
    expect(Math.abs(reviewed - await height() - 150)).toBeLessThan(6);
  });

  test("stops while the timer is paused or it is closed, and says so", async ({ solve: { page, openai } }) => {
    await installEditorClock(page);
    await begin(page);
    await page.getByRole("button", { name: "Turn on" }).click();
    await page.clock.runFor(2_000);
    await type(page, "seen = {} # a map of values");
    await page.getByRole("button", { name: "Pause timer" }).click();
    await expect(watcherButton(page)).toHaveText("Watcher paused");
    await page.clock.runFor(60_000);
    expect(openai.looks).toHaveLength(0);

    await type(page, "\nfor value in nums: pass");
    await expect(watcherButton(page)).toHaveText("Watching");
    await page.clock.runFor(12_000);
    await expect.poll(() => openai.looks.length).toBeGreaterThan(0);
    await expect(page.getByRole("button", { name: "Review now" })).toBeEnabled();

    await page.getByRole("button", { name: "Close the watcher and stop watching" }).last().click();
    await expect(panel(page)).toBeHidden();
    await expect(watcherButton(page)).toHaveText("Watcher off");
    await type(page, "\nprint('more code than before')");
    await page.clock.runFor(60_000);
    await submitButton(page).click();
    await page.clock.runFor(5_000);
    await expect(result(page)).toContainText("Accepted");
    expect(openai.requests).toHaveLength(0);
    // Slow typing can take two looks before the watcher closes, but none may hold code typed after that.
    expect(JSON.stringify(openai.looks)).toContain("for value in nums");
    expect(JSON.stringify(openai.looks)).not.toContain("more code than before");

    await watcherButton(page).click();
    await expect(panel(page)).toBeVisible();
    await page.getByRole("button", { name: "Review now" }).click();
    await expect(panel(page).getByRole("article")).toBeVisible();
  });

  test("waits for the editor to reopen before requesting an accepted review", async ({ solve: { page, openai } }) => {
    await begin(page);
    await page.getByRole("button", { name: "Turn on" }).click();
    await submitButton(page).click();
    await page.getByRole("button", { name: "Practice", exact: true }).click();
    await expect(page.locator(".solve-verdict")).toContainText("Accepted");
    expect(openai.requests).toHaveLength(0);
    await page.getByRole("button", { name: "Open the editor" }).click();
    await expect(panel(page).getByRole("article")).toContainText("You went straight to a map.");
    expect(openai.requests).toHaveLength(1);
  });

  test("ignores a review response from before the watcher was switched off", async ({ solve: { page, openai } }) => {
    let unblock;
    const hold = new Promise((resolve) => { unblock = resolve; });
    await page.route(`${appOrigin}/api/interviewer`, async (route) => {
      await hold;
      await route.fallback();
    });
    await begin(page);
    await page.getByRole("button", { name: "Turn on" }).click();
    try {
      const request = page.waitForRequest(`${appOrigin}/api/interviewer`);
      await submitButton(page).click();
      await request;
      await panel(page).getByRole("button", { name: "Close the watcher and stop watching" }).click();
      await watcherButton(page).click();
      const response = page.waitForResponse(`${appOrigin}/api/interviewer`);
      unblock();
      await response;
      await expect(page.getByRole("button", { name: "Review now" })).toBeEnabled();
      await expect(panel(page).getByRole("article")).toHaveCount(0);
      expect(openai.requests).toHaveLength(1);
    } finally {
      unblock();
    }
  });

  test("explains when it can't work, and solving goes on", async ({ solve: { page, openai } }) => {
    openai.failure = { status: 429, payload: { error: { code: "insufficient_quota" } } };
    await begin(page);
    await page.getByRole("button", { name: "Turn on" }).click();
    await submitButton(page).click();
    await expect(panel(page)).toContainText("out of credit");
    await expect(watcherButton(page)).toHaveText("Watcher stopped");
    await expect(result(page)).toContainText("Accepted");
  });
});

test.describe("with the feature off", () => {
  test.use({ features: {} });
  test("Practice is unchanged and nothing is loaded", async ({ solve: { page, leetcode } }) => {
    await begin(page);
    await expect(page.locator(".practice-v2-instructions")).toBeVisible();
    await expect(page.locator(".solve-app, .solve-inline")).toHaveCount(0);
    expect(await page.evaluate(() => [...document.scripts].filter((script) => /solve-(editor|codemirror)\.js/.test(script.src)).length)).toBe(0);
    expect(leetcode.requests).toEqual([]);
  });
});

test.describe("watcher consent", () => {
  test.use({ interviewer: true });

  test("consent does not transfer to another account in the same browser", async ({ solve: { page, context, qa, openai } }) => {
    await begin(page);
    const turnOn = page.getByRole("button", { name: "Turn on", exact: true });
    await turnOn.click();
    const consentKeys = () => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("leetcode-tracker.interviewer-consent.v4.")));
    expect(await consentKeys()).toHaveLength(1);
    const [name, value] = (await qa.createSession({ id: 2, email: "second@example.test" })).cookie.split("=");
    await context.addCookies([{ name, value, url: appOrigin, secure: true, httpOnly: true }]);
    await page.reload();
    const welcome = page.getByRole("dialog", { name: "Already practicing on LeetCode?" });
    const beginButton = page.getByRole("button", { name: "Begin rep" });
    await expect(welcome.or(beginButton).first()).toBeVisible();
    if (await welcome.isVisible()) await welcome.getByRole("button", { name: "Start practicing" }).click();
    await begin(page);
    await expect(turnOn).toBeVisible();
    expect(openai.looks).toHaveLength(0);
    expect(openai.requests).toHaveLength(0);
    await turnOn.click();
    expect(await consentKeys()).toHaveLength(2);
  });

  test.describe("with mixed providers", () => {
    test.use({ watcherLightModel: "deepseek-flash" });

    test("discloses the current providers and rejects a stale request before forwarding", async ({ solve: { page, openai } }) => {
      await page.evaluate(async () => {
        const me = await (await fetch("/api/me")).json();
        localStorage.setItem("leetcode-tracker.interviewer-consent.v3", "true");
        localStorage.setItem(`leetcode-tracker.interviewer-consent.v4.${me.watcherConsentScope}.OpenAI`, "true");
      });
      await page.reload();
      await expect(page.getByRole("button", { name: "Begin rep" })).toBeVisible();
      await installEditorClock(page);
      await begin(page);
      const watcher = page.getByRole("region", { name: "Watcher" });
      await expect(watcher).toContainText("DeepSeek and OpenAI");
      await expect(watcher).toContainText("may include code excerpts");
      await code(page).click();
      await page.keyboard.press("ControlOrMeta+End");
      await page.keyboard.type("synthetic = 12345678901234567890");
      await page.clock.runFor(30_000);
      expect(openai.looks).toHaveLength(0);
      await page.getByRole("button", { name: "Turn on", exact: true }).click();
      await page.clock.runFor(2_000);
      await code(page).click();
      await page.keyboard.type("more = 12345678901234567890");
      await page.clock.runFor(12_000);
      await expect.poll(() => openai.looks.length).toBe(1);
      expect(openai.looks[0].key).toBe("Bearer synthetic-deep");

      await page.route("**/api/interviewer", (route) => route.fallback({
        headers: { ...route.request().headers(), "x-interviewer-providers": "OpenAI" },
      }));
      await code(page).click();
      await page.keyboard.type("another = 12345678901234567890");
      await page.clock.runFor(12_000);
      await expect(watcher).toContainText("providers changed. Reload");
      expect(openai.looks).toHaveLength(1);
    });
  });

  test.describe("without an account scope", () => {
    test.use({ watcherConsentAvailable: false });

    test("asks again after reload instead of storing browser-wide consent", async ({ solve: { page } }) => {
      await begin(page);
      const turnOn = page.getByRole("button", { name: "Turn on", exact: true });
      await turnOn.click();
      expect(await page.evaluate(() => Object.keys(localStorage).some((key) => key.startsWith("leetcode-tracker.interviewer-consent.v4.")))).toBe(false);
      await page.reload();
      await expect(turnOn).toBeVisible();
    });
  });
});

const twoSum = "seen = {}\nfor i, n in enumerate(nums):\nprint(n)\nif target - n in seen:\nreturn [seen[target - n], i]\n\bseen[n] = i";
async function typeTwoSum(page) {
  await code(page).click();
  await page.keyboard.press("ControlOrMeta+End");
  for (const line of twoSum.split("\n")) {
    if (line.startsWith("\b")) await page.keyboard.press("Backspace");
    await page.keyboard.type(line.replace("\b", ""));
    await page.keyboard.press("Enter");
  }
}

test("goes straight to the editor when the extension is ready", async ({ solve: { page } }) => {
  // The extension answers while the pick is still on the page.
  await page.waitForFunction(() => window.SolveEditor);
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    window.frames = [];
    const look = () => {
      const page = document.querySelector('[data-v2-state="attempting"]');
      const editor = document.querySelector(".solve-app");
      if (page.getClientRects().length && (!editor || editor.hidden)) window.framesOfPage = (window.framesOfPage || 0) + 1;
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await begin(page);
  await expect(page.locator(".solve-content")).toContainText("return indices");
  expect(await page.evaluate(() => window.framesOfPage || 0)).toBe(0);
});

// Hosted, because the debugger may only load files from the address the server knows.
test.describe("debugger", () => {
  test.use({ interviewer: true });
  test("steps through the code on the selected case", async ({ solve: { page, leetcode } }) => {
    test.slow();
    await begin(page);
    await typeTwoSum(page);
    await page.getByRole("tab", { name: "Case 2" }).click();
    await page.getByRole("button", { name: "Debug", exact: true }).click();
    const panel = page.getByRole("tabpanel", { name: "Debugger" });
    await expect(panel).toContainText("About to run line 3 in twoSum", { timeout: 60_000 });
    await expect(panel).toContainText("Case 2");
    await expect(page.locator(".cm-stepLine")).toHaveText(/seen = \{\}/);
    await page.getByRole("button", { name: "Step forward" }).click();
    await expect(panel.locator(".is-changed")).toHaveText("seen{}");
    await expect(page.locator(".cm-stepLine")).toHaveText(/for i, n/);
    await panel.getByRole("slider", { name: "Step" }).press("End");
    await expect(panel).toContainText("Finished. Your code returned [1, 2].");
    await expect(panel).toContainText("Printed so far");
    await page.getByRole("button", { name: "Step back" }).click();
    await expect(panel).not.toContainText("Finished.");
    expect(sent(leetcode, "run")).toHaveLength(0);
    await code(page).click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText("class Solution:\n    def twoSum(self, nums, target):\n        return nums[5]\n");
    await expect(panel).toContainText("Your code changed.");
    // Typing while it works keeps the typing and drops the outdated run.
    await page.getByRole("button", { name: "Debug", exact: true }).click();
    await code(page).click();
    await page.keyboard.type(" ");
    await expect(panel).toContainText("Your code changed.");
    await page.waitForTimeout(500);
    await expect(panel.getByRole("slider")).toHaveCount(0);
    await expect(page.locator(".cm-stepLine")).toHaveCount(0);
    await page.getByRole("button", { name: "Debug", exact: true }).click();
    await panel.getByRole("slider", { name: "Step" }).press("End");
    await expect(panel).toContainText("IndexError: list index out of range (line 3)");
    await code(page).click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText("class Solution:\n    def twoSum(self, nums, target):\n        while True: sum(range(10**9))\n");
    await page.getByRole("button", { name: "Debug", exact: true }).click();
    await expect(panel).toContainText("still running after 10 seconds", { timeout: 20_000 });
  });
});

test("adds a failed submission to the test cases", async ({ solve: { page, leetcode } }) => {
  leetcode.verdict = () => ({ status_msg: "Wrong Answer", total_correct: 3, total_testcases: 66, last_testcase: "[3,3]\n6", code_output: "[]", expected_output: "[0,1]" });
  await begin(page);
  await typeTwoSum(page);
  await page.keyboard.press("ControlOrMeta+Enter");
  await page.getByRole("button", { name: "Add to test cases" }).click();
  await expect(page.getByRole("tab", { name: "Case 3" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("textbox", { name: "nums" })).toHaveValue("[3,3]");
  await expect(page.getByRole("textbox", { name: "target" })).toHaveValue("6");
  await page.getByRole("tab", { name: "Test Result" }).click();
  await page.getByRole("button", { name: "Add to test cases" }).click();
  await expect(page.getByRole("tab", { name: /^Case/ })).toHaveCount(3);
});

// The selection is painted in its own layer, so it is measured from its color, the pane behind it and the code on it.
const selectionProblems = (page) => page.evaluate(() => {
  const context = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const paint = (...layers) => {
    context.clearRect(0, 0, 1, 1);
    for (const layer of layers) {
      context.fillStyle = layer;
      context.fillRect(0, 0, 1, 1);
    }
    return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
  };
  const luminance = (color) => color.map((value) => value / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
  const ratio = (a, b) => {
    const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (high + 0.05) / (low + 0.05);
  };
  const editor = document.querySelector(".solve-code").shadowRoot;
  const pane = getComputedStyle(document.querySelector(".solve-pane")).backgroundColor;
  const selection = getComputedStyle(editor.querySelector(".cm-selectionBackground")).backgroundColor;
  const [plain, selected] = [paint(pane), paint(pane, selection)];
  const problems = [];
  if (Math.hypot(...plain.map((value, index) => value - selected[index])) < 30) problems.push(`selection is hard to see: ${plain} and ${selected}`);
  for (const token of editor.querySelectorAll(".cm-line, .cm-line span")) {
    const found = ratio(paint(getComputedStyle(token).color), selected);
    if (found < 3) problems.push(`${found.toFixed(2)} "${token.textContent.slice(0, 20)}"`);
  }
  return [...new Set(problems)];
});

test("only the selected code looks selected, in every theme", async ({ solve: { page } }) => {
  await begin(page);
  await code(page).click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText("class Solution:\n    def f(self, head):\n        # note\n        head = head.next if head else None\n        head = head.next if head else None\n        return len(\"ab\")\n");
  // One whole line: its copy must not light up, and the line with the cursor must not cover it.
  await page.locator(".cm-line").nth(3).click();
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+End");
  await expect(page.locator(".cm-selectionBackground")).toHaveCount(1);
  const marks = page.locator(".cm-selectionMatch");
  for (const mark of await marks.all()) {
    await expect(mark).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(mark).toHaveCSS("box-shadow", "none");
  }
  await expect(page.locator(".cm-line.cm-activeLine")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  expect(await hardToReadInAnyTheme(page, "selection", selectionProblems)).toEqual([]);
  // One word: the other places it is used get an outline without a fill.
  await page.locator(".cm-line").nth(3).getByText("head").first().dblclick();
  await expect(marks.first()).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(marks.first()).not.toHaveCSS("box-shadow", "none");
});
