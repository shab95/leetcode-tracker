const { test: base, expect } = require("@playwright/test");
const { startIsolatedHosted } = require("../helpers/hosted-server");
const { skipImportTour } = require("../helpers/import-tour");
const { loadStudyCatalog } = require("../../study-catalog");

// Production settings: QA mode off, LeetCode import and recommendation v4 on. Synthetic accounts only.
const emails = ["first@example.test", "second@example.test"];
const { catalog } = loadStudyCatalog();
const nc250 = catalog.filter((plan) => plan.listMemberships?.includes("neetcode250"));
const DAY = 86400;
const nowSeconds = () => Math.floor(Date.now() / 1000);

const test = base.extend({
  hosted: async ({}, use) => {
    const hosted = await startIsolatedHosted({ allowedEmails: emails.join(","), recommendationV4: true });
    await use(hosted);
    await hosted.close();
  },
  accounts: async ({ hosted }, use) => {
    const accounts = [];
    for (const [index, email] of emails.entries()) accounts.push(await hosted.createSession({ id: index + 1, email }));
    await use(accounts);
  },
  page: async ({ page, context, hosted, accounts }, use) => {
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== hosted.appOrigin) return route.abort();
      const headers = { ...await route.request().allHeaders(), "x-forwarded-proto": "https" };
      const response = await route.fetch({ url: hosted.origin + url.pathname + url.search, headers, maxRedirects: 0 });
      return route.fulfill({ response });
    });
    // What's new opens a moment after Practice loads, so close it whenever it gets in the way.
    await page.addLocatorHandler(page.locator("#releaseNotesDialog"), (dialog) => dialog.getByRole("button", { name: "Got it" }).click());
    await signIn(context, hosted, accounts[0]);
    await openPractice(page, hosted, emails[0]);
    const env = await page.evaluate(async () => (await fetch("/api/env")).json());
    expect(env).toMatchObject({ isQa: false, features: { leetcodeImport: true, recommendationV4: true } });
    await use(page);
    await context.unrouteAll({ behavior: "ignoreErrors" });
  },
});

async function signIn(context, hosted, account) {
  const [name, value] = account.cookie.split("=");
  await context.addCookies([{ name, value, url: hosted.appOrigin, secure: true, httpOnly: true }]);
  await skipImportTour(context);
}

async function openPractice(page, hosted, email) {
  await page.goto(hosted.appOrigin);
  await expect(page.locator("#accountLabel")).toHaveText(email);
  // Returning accounts see What's new first.
  const notes = page.locator("#releaseNotesDialog");
  if (await notes.isVisible()) await notes.getByRole("button", { name: "Got it" }).click();
  await expect(page.locator("#practiceV2BeginBtn")).toBeEnabled();
  await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
}

function readState(page) {
  return page.evaluate(async () => {
    const { sessionBinding } = await (await fetch("/api/me")).json();
    return (await fetch("/api/state", { headers: { "X-Tracker-Session": sessionBinding } })).json();
  });
}

const solved = (plan, id, timestamp, status = "Accepted") => ({ plan, rows: [{ id: String(id), timestamp, statusDisplay: status }] });

// Hands the page the same message the extension sends after a scan of LeetCode's list.
async function sendScan(page, records, { stoppedBecause = "" } = {}) {
  if (!new URL(page.url()).pathname.startsWith("/settings")) {
    await page.getByRole("link", { name: "Settings", exact: true }).click();
  }
  await expect(page.locator("#leetcodeImportReviewBtn")).toBeEnabled();
  await page.evaluate(({ records, stoppedBecause }) => {
    const history = records.map(({ plan, rows }) => window.LeetcodeSessionHistory.fromApiSubmissions(
      { slug: plan.slug, title: plan.title, difficulty: plan.difficulty }, rows));
    window.postMessage({ source: "leetcode-progress-extension", type: "LEETCODE_PROGRESS_CAPTURED", history, stoppedBecause }, location.origin);
  }, { records: records.map(({ plan, rows }) => ({ plan: { slug: plan.slug, title: plan.title, difficulty: plan.difficulty }, rows })), stoppedBecause });
  await expect(page.locator("#leetcodeImportDialog")).toBeVisible();
}

async function save(page) {
  await page.getByRole("button", { name: "Save import" }).click();
  await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
}

async function pickTitle(page) {
  // The page starts with placeholder text until the state loads.
  await expect(page.locator("#practiceV2ReadyTitle")).not.toContainText("Finding the strongest");
  return page.locator("#practiceV2ReadyTitle").innerText();
}
const allRows = (state) => (state.leetcodeImportHistory || []).flatMap((entry) => entry.submissions);

async function gradeAll(page, items) {
  await page.evaluate(async (items) => {
    for (const { plan, grade } of items) {
      const { id } = findProblemByPlan(plan) || addProblemFromPlan(plan);
      const result = await applyGrade(id, grade, {
        attemptContext: "practice-v2", attemptType: "new", suppressPostGradePrompt: true,
        attemptMetadata: { timeTracked: false, timingSource: "untracked" },
      });
      if (!result.ok) throw new Error(`Could not grade ${plan.slug}`);
    }
  }, items);
}

// What happens when the saved import no longer matches LeetCode and the user imports again.
const plan = (slug) => catalog.find((item) => item.slug === slug);
const byTitle = (title) => catalog.find((item) => item.title === title);
const arrays = nc250.filter((item) => item.topic === plan("two-sum").topic && !item.premium);
const arrayEasies = arrays.filter((item) => item.difficulty === "Easy");
const ids = (state) => allRows(state).map((row) => row.id).sort();
const grades = (state) => JSON.stringify([state.problems, state.sessions]);

// Changes the saved history directly, the way an edited backup or a database fix would.
async function setHistory(page, history) {
  expect(await page.evaluate(async (history) => {
    const result = await commitLeetcodeHistory(history);
    render();
    return result.ok;
  }, history)).toBe(true);
}

async function goPractice(page) {
  await page.getByRole("link", { name: "Practice", exact: true }).click();
  return pickTitle(page);
}

// Two Sum and another Arrays Easy solved months ago, three submissions each.
const baseline = () => [plan("two-sum"), arrayEasies.find((item) => item.slug !== "two-sum")].map((item, index) => ({ plan: item, rows: [0, 1, 2].map((n) => (
  { id: String(500 + index * 10 + n), timestamp: nowSeconds() - (200 + index) * DAY - n * 600, statusDisplay: n ? "Wrong Answer" : "Accepted" })) }));

test("erased submissions and problems come back on a rescan, and so does the pick", async ({ page }) => {
  const records = baseline();
  await sendScan(page, records);
  await save(page);
  const before = await readState(page);
  const pick = await goPractice(page);
  expect(records.map((item) => item.plan.title)).not.toContain(pick);

  // One problem gone completely, the other down to one submission.
  const kept = before.leetcodeImportHistory.find((entry) => entry.slug !== "two-sum");
  await setHistory(page, [{ ...kept, submissions: kept.submissions.slice(0, 1) }]);
  expect(ids(await readState(page))).toHaveLength(1);
  expect(await goPractice(page)).toBe("Two Sum");

  await sendScan(page, records);
  await expect(page.locator("#leetcodeImportPreview")).toContainText("5 new submissions. 1 already saved. 1 problem is new");
  await save(page);
  const after = await readState(page);
  expect(ids(after)).toEqual(ids(before));
  expect(grades(after)).toBe(grades(before));
  expect(await goPractice(page)).toBe(pick);
});

test("submissions that exist only in the tracker survive a rescan until history is removed", async ({ page }) => {
  const records = baseline();
  await sendScan(page, records);
  await save(page);
  const clean = await readState(page);
  const pick = await goPractice(page);

  const extra = await page.evaluate(({ slug, title, difficulty, timestamp }) => window.LeetcodeSessionHistory.fromApiSubmissions(
    { slug, title, difficulty }, [{ id: "999999", timestamp, statusDisplay: "Accepted" }]), { ...byTitle(pick), timestamp: nowSeconds() - 30 * DAY });
  await setHistory(page, [...clean.leetcodeImportHistory, extra]);
  const extraPick = await goPractice(page);
  expect(extraPick).not.toBe(pick);

  await sendScan(page, records);
  await expect(page.locator("#leetcodeImportPreview")).toContainText("No new submissions in this scan.");
  await save(page);
  expect(ids(await readState(page))).toContain("999999");
  expect(await goPractice(page)).toBe(extraPick);

  // Remove and scan again is the way to match LeetCode exactly.
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.locator("#leetcodeImportReviewBtn").click();
  await page.locator("#removeLeetcodeHistoryBtn").click();
  await page.locator("#confirmRemoveLeetcodeHistoryBtn").click();
  await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
  await sendScan(page, records);
  await save(page);
  expect(ids(await readState(page))).toEqual(ids(clean));
  expect(await goPractice(page)).toBe(pick);
});

for (const [name, statusDisplay] of [["solving", "Accepted"], ["failing", "Wrong Answer"]]) {
  test(`${name} the current pick on LeetCode today moves the next import to another problem`, async ({ page }) => {
    const records = baseline();
    await sendScan(page, records);
    await save(page);
    const pick = await goPractice(page);
    await sendScan(page, [...records, solved(byTitle(pick), 7001, nowSeconds() - 60, statusDisplay)]);
    await save(page);
    expect(await goPractice(page)).not.toBe(pick);
    expect((await readState(page)).problems).toHaveLength(0);
  });
}

test("graded problems keep their grades and review dates through new submissions, an erase and a rescan", async ({ page }) => {
  const [red, green] = arrayEasies;
  await gradeAll(page, [{ plan: red, grade: "red" }, { plan: green, grade: "green" }]);
  const before = grades(await readState(page));
  const records = [solved(red, 1, nowSeconds()), { plan: green, rows: [
    { id: "2", timestamp: nowSeconds() - 5 * DAY, statusDisplay: "Wrong Answer" },
    { id: "3", timestamp: nowSeconds() - 6 * DAY, statusDisplay: "Accepted" }] }];
  await sendScan(page, records);
  await save(page);
  const pick = await goPractice(page);
  await setHistory(page, []);
  await sendScan(page, records);
  await save(page);
  const after = await readState(page);
  expect(grades(after)).toBe(before);
  expect(ids(after)).toEqual(["1", "2", "3"]);
  expect(await goPractice(page)).toBe(pick);
});

test("erasing solved Mediums drops the starting level and a rescan restores it", async ({ page }) => {
  const records = arrays.filter((item) => item.difficulty === "Medium").slice(0, 2)
    .map((item, index) => solved(item, 40 + index, nowSeconds() - 300 * DAY));
  await sendScan(page, records);
  await save(page);
  const { leetcodeImportHistory: history } = await readState(page);
  await goPractice(page);
  await expect(page.locator("#practiceV2Difficulty")).toHaveText("Medium");
  await setHistory(page, history.slice(0, 1));
  await expect(page.locator("#practiceV2Difficulty")).toHaveText("Easy");
  await sendScan(page, records);
  await save(page);
  await goPractice(page);
  await expect(page.locator("#practiceV2Difficulty")).toHaveText("Medium");
});

test("a rep in progress survives an erase and a rescan", async ({ page }) => {
  const records = baseline();
  await sendScan(page, records);
  await save(page);
  const pick = await goPractice(page);
  await page.locator("#practiceV2BeginBtn").click();
  await expect.poll(() => page.evaluate(() => practiceV2Runtime.phase)).toBe("attempting");
  await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
  await setHistory(page, []);
  await sendScan(page, [...records, solved(byTitle(pick), 7002, nowSeconds() - 60)]);
  await save(page);
  const active = () => page.evaluate(() => practiceV2Runtime && [practiceV2Runtime.phase, practiceV2Runtime.recommendation?.public?.title, isPracticeV2RuntimeStale()]);
  expect(await active()).toEqual(["attempting", pick, false]);
  await page.reload();
  await expect(page.locator("#accountLabel")).toHaveText(emails[0]);
  await expect.poll(active).toEqual(["attempting", pick, false]);
});

test("a queue the user already changed keeps its pick, even one just solved on LeetCode", async ({ page }) => {
  const records = baseline();
  await sendScan(page, records);
  await save(page);
  const first = await goPractice(page);
  await page.locator("#practiceV2ChangeBtn").click();
  await page.locator("#practiceV2SkipDialog").getByRole("checkbox", { name: "Wanted a new problem" }).check();
  await page.locator("#practiceV2SkipSubmitBtn").click();
  await expect(page.locator("#practiceV2ReadyTitle")).not.toHaveText(first);
  await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
  const chosen = await pickTitle(page);
  await sendScan(page, [...records, solved(byTitle(chosen), 7003, nowSeconds() - 60)]);
  await save(page);
  expect(await goPractice(page)).toBe(chosen);
  await expect(page.locator("#practiceV2Reason")).toContainText("Previously solved on LeetCode");
});
