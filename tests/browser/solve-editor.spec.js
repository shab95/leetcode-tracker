const { chromium, expect, test: plain } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const { mkdtemp, rm } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { startFakeOpenAI } = require("../helpers/fake-openai");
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
  solve: async ({ features, interviewer }, use) => {
    const folder = await mkdtemp(path.join(os.tmpdir(), "solve-editor-"));
    const openai = interviewer ? await startFakeOpenAI() : null;
    const qa = interviewer
      ? await startIsolatedHosted({ appOrigin, extraEnv: { ...features, FEATURE_INTERVIEWER: "true", OPENAI_API_KEY: "synthetic-key", OPENAI_BASE_URL: openai.origin } })
      : await startIsolatedQa(emptyState, { env: features });
    const extension = path.join(folder, "extension");
    execFileSync(process.execPath, [path.join(root, "tools/package-leetcode-extension.js"), "--qa", appOrigin, "--out", extension], { cwd: root });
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
      return route.fulfill({ response });
    });
    const tab = await context.newPage();
    await tab.goto("https://leetcode.com/problemset/");
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (/content security policy/i.test(message.text())) errors.push(message.text()); });
    await page.goto(`${appOrigin}/index.html`);
    if (interviewer) await page.getByRole("dialog", { name: "Already practicing on LeetCode?" }).getByRole("button", { name: "Start practicing" }).click();
    await use({ page, leetcode, context, openai });
    expect(errors).toEqual([]);
    await context.close();
    await qa.close();
    await openai?.close();
    await rm(folder, { recursive: true, force: true });
  },
});

async function begin(page) {
  await page.getByRole("button", { name: "Begin rep" }).click();
  await expect(page.locator('[data-v2-state="attempting"]')).toBeVisible();
}
const code = (page) => page.locator(".solve-code .cm-content");
const runButton = (page) => page.locator(".solve-run", { hasText: "Run" });
const submitButton = (page) => page.locator(".solve-submit");
const result = (page) => page.getByRole("tabpanel", { name: "Test Result" });
const sent = (leetcode, kind) => leetcode.requests.filter((request) => request.kind === kind);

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

test("the timer pauses and resets, and the paused time is what gets recorded", async ({ solve: { page } }) => {
  await page.clock.install({ time: Date.now() });
  await begin(page);
  await expect(code(page)).toBeVisible();
  const clock = page.getByRole("timer");
  await page.clock.fastForward("06:00");
  await expect(clock).toHaveText(/^06:0\d$/);
  await page.getByRole("button", { name: "Pause timer" }).click();
  await page.clock.fastForward("30:00");
  await expect(clock).toHaveText(/^06:0\d$/);
  await page.reload();
  await expect(clock).toHaveText(/^06:0\d$/);
  await page.getByRole("button", { name: "Reset timer" }).click();
  await expect(clock).toHaveText("00:00");
  await page.getByRole("button", { name: "Start timer" }).click();
  await page.clock.fastForward("12:00");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.locator("#practiceV2GradeElapsed")).toHaveValue(/^12(\.1)?$/);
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

test.describe("with the interviewer", () => {
  test.use({ interviewer: true });
  const panel = (page) => page.getByRole("region", { name: "Interviewer" });
  const moment = (request) => /What just happened: (.*)/.exec(request.body.input[2].content)[1];

  test("sends nothing before Start, then follows the code, the runs and the conversation", async ({ solve: { page, leetcode, openai } }) => {
    await begin(page);
    await expect(panel(page)).toContainText("go to OpenAI");
    await expect(panel(page)).toContainText("transcribes speech on this device");
    await expect(panel(page)).toContainText("including across reloads");
    await runButton(page).click();
    await expect(result(page)).toContainText("Accepted");
    expect(openai.requests).toHaveLength(0);
    expect(await hardToReadInAnyTheme(page, "interviewer intro")).toEqual([]);

    await page.getByRole("button", { name: "Start interview" }).click();
    await expect(panel(page)).toContainText("tell me how you’d approach it");
    await page.getByLabel("Your thoughts").fill("I'd use a map");
    await page.keyboard.press("Enter");
    await expect(panel(page)).toContainText("What does your loop do?");
    expect(openai.requests).toHaveLength(1);
    const [, problem, now] = openai.requests[0].body.input;
    expect(problem.content).toContain("return indices");
    expect(now.content).toContain("Candidate: I'd use a map");
    expect(now.content).toContain("def twoSum");

    openai.reply = () => ({ say: "Look at what you store.", hint: true });
    leetcode.verdict = () => ({ status_msg: "Accepted", correct_answer: false, total_correct: 1, total_testcases: 2, code_answer: ["[0,1]", "[0,0]"], expected_code_answer: ["[0,1]", "[1,2]"] });
    await runButton(page).click();
    await expect(panel(page)).toContainText("If this hint helped, mark it when you reflect.");
    expect(await hardToReadInAnyTheme(page, "interviewer")).toEqual([]);
    expect(openai.requests[1].body.input[2].content).toContain("output [0,0], expected [1,2]");

    await page.reload();
    await expect(panel(page)).toContainText("Look at what you store.");
    await page.getByRole("button", { name: "Finish", exact: true }).click();
    expect(await page.evaluate(() => practiceV2Runtime.reflectionDrafts.nonIndependent.assistance)).toBe("hint");
  });

  test("speaks up after a pause, never while typing, and can be turned off", async ({ solve: { page, openai } }) => {
    await page.clock.install({ time: Date.now() });
    await begin(page);
    await page.getByRole("button", { name: "Start interview" }).click();
    await page.clock.runFor(4_000);
    await code(page).click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type("seen = {}\nfor index, value in enumerate(nums): print(index, value)");
    await page.clock.runFor(8_000);
    expect(openai.requests).toHaveLength(0);
    openai.reply = () => ({ say: "", hint: false });
    await page.clock.runFor(60_000);
    await expect.poll(() => openai.requests.length).toBe(1);
    expect(moment(openai.requests[0])).toContain("paused after writing code");
    await expect(panel(page).locator(".solve-talk-line")).toHaveCount(1);

    openai.reply = () => ({ say: "What are you thinking about?", hint: false });
    await page.clock.runFor(150_000);
    await expect(panel(page)).toContainText("What are you thinking about?");
    expect(moment(openai.requests[1])).toContain("has not typed or spoken");
    await page.clock.runFor(400_000);
    expect(openai.requests).toHaveLength(2);

    await page.getByRole("button", { name: "Turn the interviewer off" }).click();
    await expect(panel(page)).toBeHidden();
    await runButton(page).click();
    await page.clock.runFor(5_000);
    await expect(result(page)).toContainText("Accepted");
    expect(openai.requests).toHaveLength(2);
  });

  test("turns speech into messages on this computer only", async ({ solve: { page, openai } }) => {
    await page.addInitScript(() => {
      window.SpeechRecognition = class {
        static available(options) { window.speechOptions = options; return Promise.resolve("available"); }
        start() { window.heard = this; }
        stop() { this.onend?.(); }
        abort() { this.onend?.(); }
      };
    });
    await page.reload();
    await begin(page);
    await page.getByRole("button", { name: "Start interview" }).click();
    await page.getByRole("button", { name: "Talk", exact: true }).click();
    await expect(page.getByRole("button", { name: "Stop talking" })).toBeVisible();
    await page.waitForFunction(() => window.heard);
    expect(await page.evaluate(() => [window.heard.processLocally, window.speechOptions.processLocally])).toEqual([true, true]);
    await page.evaluate(() => {
      const heard = Object.assign([{ transcript: "I would sort it first" }], { isFinal: true });
      window.heard.onresult({ resultIndex: 0, results: [heard] });
    });
    await expect(page.getByLabel("Your thoughts")).toHaveValue("I would sort it first");
    await expect(panel(page)).toContainText("What does your loop do?", { timeout: 8_000 });
    expect(openai.requests[0].body.input[2].content).toContain("Candidate: I would sort it first");
  });

  test("explains when OpenAI has no credit", async ({ solve: { page, openai } }) => {
    openai.failure = { status: 429, payload: { error: { code: "insufficient_quota" } } };
    await begin(page);
    await page.getByRole("button", { name: "Start interview" }).click();
    await page.getByRole("button", { name: "Hint" }).click();
    await expect(panel(page)).toContainText("out of credit");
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

test.describe("microphone privacy", () => {
  test.use({ interviewer: true });
  test("cancels pending setup on off, and permits an explicit retry", async ({ solve: { page, openai } }) => {
    await page.addInitScript(() => {
      window.SpeechRecognition = class {
        static available() { return new Promise((resolve) => { window.resolveSpeech = resolve; }); }
        start() { window.recognizer = this; }
        abort() { window.aborted = true; this.onend?.(); }
      };
    });
    await page.reload();
    await begin(page);
    await page.getByRole("button", { name: "Start interview" }).click();
    await page.getByRole("button", { name: "Talk", exact: true }).click();
    await expect(page.getByRole("button", { name: "Cancel microphone setup" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel microphone setup" }).click();
    await page.evaluate(() => window.resolveSpeech("available"));
    expect(await page.evaluate(() => window.recognizer)).toBeUndefined();
    await page.getByRole("button", { name: "Talk", exact: true }).click();
    await page.getByRole("button", { name: "Turn the interviewer off" }).click();
    await page.evaluate(() => window.resolveSpeech("available"));
    expect(await page.evaluate(() => window.recognizer)).toBeUndefined();
    await page.getByRole("button", { name: "Interviewer", exact: true }).click();
    await page.getByRole("button", { name: "Talk", exact: true }).click();
    await page.evaluate(() => window.resolveSpeech("available"));
    await page.waitForFunction(() => window.recognizer);
    expect(openai.requests).toHaveLength(0);
  });
  test("stops on leave and ignores late speech; visibility and explicit stop also stop it", async ({ solve: { page, openai } }) => {
    await page.addInitScript(() => {
      window.SpeechRecognition = class {
        static available() { return Promise.resolve("available"); }
        start() { window.recognizer = this; window.starts = (window.starts || 0) + 1; }
        abort() { window.aborts = (window.aborts || 0) + 1; this.onend?.(); }
      };
      window.hear = (transcript) => {
        const result = Object.assign([{ transcript }], { isFinal: true });
        window.recognizer.onresult({ resultIndex: 0, results: [result] });
      };
    });
    await page.reload();
    await begin(page);
    await page.getByRole("button", { name: "Start interview" }).click();
    const input = page.getByLabel("Your thoughts");
    await input.fill("typed before recording");
    await page.getByRole("button", { name: "Talk", exact: true }).click();
    await page.waitForFunction(() => window.starts === 1);
    await page.evaluate(() => window.hear("unsent speech"));
    await expect(input).toHaveValue("unsent speech");
    await page.getByRole("button", { name: "Practice", exact: true }).click();
    expect(await page.evaluate(() => window.aborts)).toBe(1);
    await page.evaluate(() => window.hear("late speech"));
    await page.waitForTimeout(2_600);
    expect(openai.requests).toHaveLength(0);
    await page.getByRole("button", { name: /Open.*editor/i }).click();
    await expect(input).toHaveValue("typed before recording");
    await page.getByRole("button", { name: "Talk", exact: true }).click();
    await page.waitForFunction(() => window.starts === 2);
    await page.getByRole("button", { name: "Stop talking" }).click();
    await page.evaluate(() => window.hear("late speech"));
    expect(await page.evaluate(() => window.aborts)).toBe(2);
    await page.getByRole("button", { name: "Talk", exact: true }).click();
    await page.waitForFunction(() => window.starts === 3);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
      window.hear("late speech");
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(await page.evaluate(() => window.aborts)).toBe(3);
    await page.waitForTimeout(2_600);
    expect(openai.requests).toHaveLength(0);
    expect(await page.evaluate(() => window.starts)).toBe(3);
    await expect(input).toHaveValue("typed before recording");
    await input.press("Enter");
    await expect.poll(() => openai.requests.length).toBe(1);
    expect(openai.requests[0].body.input[2].content).toContain("Candidate: typed before recording");
  });

  test("reads replies only after opt-in and clears speech when the rep ends", async ({ solve: { page, openai } }) => {
    await page.addInitScript(() => {
      window.readReplies = [];
      window.synthesisCancels = 0;
      window.SpeechSynthesisUtterance = class {
        constructor(text) { this.text = text; }
      };
      Object.defineProperty(window, "speechSynthesis", {
        value: {
          speak(utterance) { window.readReplies.push(utterance); },
          cancel() { window.synthesisCancels += 1; },
        },
      });
    });
    await page.reload();
    await begin(page);
    await page.getByRole("button", { name: "Start interview" }).click();
    const input = page.getByLabel("Your thoughts");
    const voice = page.getByRole("button", { name: "Read replies aloud" });
    await input.fill("first approach");
    await input.press("Enter");
    await expect(page.getByRole("log", { name: "Conversation" })).toContainText("What does your loop do?");
    await expect(voice).toHaveAttribute("aria-pressed", "false");
    expect(await page.evaluate(() => window.readReplies)).toHaveLength(0);
    await voice.click();
    openai.reply = () => ({ say: "Walk me through the next case.", hint: false });
    await input.fill("another approach");
    await input.press("Enter");
    await expect.poll(() => page.evaluate(() => window.readReplies.map(({ text }) => text))).toEqual(["Walk me through the next case."]);
    await page.getByRole("button", { name: "Finish", exact: true }).click();
    await expect(page.getByRole("radio", { name: /Solved independently/ })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.synthesisCancels)).toBe(1);
    await page.getByRole("button", { name: "Back to attempt" }).click();
    await page.evaluate(() => window.readReplies[0].onend());
    await expect(page.getByRole("button", { name: "Talk", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Practice", exact: true }).click();
    await page.getByRole("button", { name: "Back to ready" }).click();
    await begin(page);
    await expect(page.locator(".solve-app")).toHaveCount(1);
    await expect(page.getByRole("log", { name: "Conversation" })).not.toContainText("another approach");
    expect(await page.evaluate(() => window.synthesisCancels)).toBe(1);
  });
});

test.describe("pending speech setup on page exit", () => {
  test.use({ interviewer: true });
  test("pagehide invalidates a delayed install", async ({ solve: { page, openai } }) => {
    await page.addInitScript(() => {
      window.SpeechRecognition = class {
        static available() { return Promise.resolve("downloadable"); }
        static install() { return new Promise((resolve) => { window.finishInstall = resolve; }); }
        start() { window.startedAfterExit = true; }
        abort() {}
      };
    });
    await page.reload();
    await begin(page);
    await page.getByRole("button", { name: "Start interview" }).click();
    await page.getByRole("button", { name: "Talk", exact: true }).click();
    await page.waitForFunction(() => window.finishInstall);
    await page.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"));
      window.finishInstall(true);
    });
    expect(await page.evaluate(() => window.startedAfterExit)).toBeUndefined();
    expect(openai.requests).toHaveLength(0);
  });
});

test("shows a warning until an unsaved draft can be stored", async ({ solve: { page } }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (String(key).endsWith(".code") && !window.allowDraftSave) throw new DOMException("full", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  await page.reload();
  await begin(page);
  await expect(code(page)).toBeVisible();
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

test("offers the editor after widening without opening or stealing focus", async ({ solve: { page, leetcode } }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  await begin(page);
  await page.getByRole("button", { name: "Back to ready" }).focus();
  await page.setViewportSize({ width: 1440, height: 1000 });
  const reopen = page.getByRole("button", { name: "Open the editor" });
  await expect(reopen).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to ready" })).toBeFocused();
  await expect(page.locator(".solve-app")).toBeHidden();
  expect(leetcode.requests).toHaveLength(0);
  await reopen.click();
  await expect(code(page)).toBeVisible();
  expect(sent(leetcode, "load")).toHaveLength(1);
  await code(page).click();
  await page.keyboard.type("# retained");
  await page.setViewportSize({ width: 700, height: 900 });
  await expect(page.locator(".solve-app")).toBeHidden();
  await expect(reopen).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(page.locator(".solve-app")).toBeHidden();
  await reopen.click();
  await expect(code(page)).toContainText("# retained");
  expect(sent(leetcode, "load")).toHaveLength(1);
});

test.describe("resize with interviewer", () => {
  test.use({ interviewer: true });
  test("stops speech and never restarts it on widening", async ({ solve: { page } }) => {
    await page.addInitScript(() => {
      window.starts = 0;
      window.aborts = 0;
      window.SpeechRecognition = class {
        static available() { return Promise.resolve("available"); }
        start() { window.starts += 1; }
        abort() { window.aborts += 1; }
      };
    });
    await page.reload();
    await begin(page);
    await page.getByRole("button", { name: "Start interview" }).click();
    await page.getByRole("button", { name: "Talk", exact: true }).click();
    await page.waitForFunction(() => window.starts === 1);
    await page.setViewportSize({ width: 700, height: 900 });
    await expect.poll(() => page.evaluate(() => window.aborts)).toBe(1);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await expect(page.locator(".solve-app")).toBeHidden();
    await page.getByRole("button", { name: "Open the editor" }).click();
    expect(await page.evaluate(() => window.starts)).toBe(1);
  });
});
