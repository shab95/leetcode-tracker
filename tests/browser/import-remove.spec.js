const { test: base, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const { startIsolatedHosted } = require("../helpers/hosted-server");
const { skipImportTour } = require("../helpers/import-tour");
const { loadStudyCatalog } = require("../../study-catalog");
const { chooseEfficiency, openReflectDetails } = require("../helpers/reflect");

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
  await expect(page.locator("#practiceV2BeginBtn")).toBeEnabled();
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

async function shot(page, name) {
  if (!process.env.QA_PROOF_DIR) return;
  fs.mkdirSync(process.env.QA_PROOF_DIR, { recursive: true });
  await page.screenshot({ path: path.join(process.env.QA_PROOF_DIR, `remove-${name}.png`), animations: "disabled" });
}

const card = (page) => page.locator("#leetcodeImportStatus");
const confirmBox = (page) => page.locator("#leetcodeImportRemoveConfirm");
const removeBtn = (page) => page.getByRole("button", { name: "Remove imported history" });
const confirmBtn = (page) => page.locator("#confirmRemoveLeetcodeHistoryBtn");
const solvedSet = (count, firstId = 10_000, age = 30) => nc250.filter((plan) => !plan.premium).slice(0, count)
  .map((plan, index) => solved(plan, firstId + index, nowSeconds() - (age + index) * DAY));

async function openSaved(page) {
  if (!new URL(page.url()).pathname.startsWith("/settings")) {
    await page.getByRole("link", { name: "Settings", exact: true }).click();
  }
  await page.getByRole("button", { name: "View saved history" }).click();
  await expect(page.locator("#leetcodeImportDialog")).toBeVisible();
}

async function importAndSave(page, count = 5) {
  await sendScan(page, solvedSet(count));
  await save(page);
}

async function askToRemove(page) {
  await openSaved(page);
  await removeBtn(page).click();
  await expect(confirmBox(page)).toBeVisible();
}

function countStatePosts(page) {
  const posts = { count: 0 };
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api/state") posts.count += 1;
  });
  return posts;
}

// Everything a removal must leave alone.
const untouched = ({ leetcodeImportHistory, revision, savedAt, practiceV2Queue, ...rest }) => rest;

// Graded accounts see What's new again after a reload.
async function reload(page) {
  await page.reload();
  await expect(page.locator("#practiceV2BeginBtn")).toBeEnabled();
  const notes = page.locator("#releaseNotesDialog");
  if (await notes.isVisible()) await notes.getByRole("button", { name: "Got it" }).click();
}

test("removing history keeps reps, grades and goals, resets the pick and survives a reload", async ({ page }) => {
  await importAndSave(page, 40);
  await gradeAll(page, [{ plan: nc250[60], grade: "green" }, { plan: nc250[61], grade: "red" }]);
  await page.evaluate(async () => {
    practiceGoals.push({ id: "goal-1", problemId: problems[0].id, goalType: "optimize", status: "active", dueDate: "2027-01-05" });
    if (!(await persist()).ok) throw new Error("goal not saved");
  });
  await reload(page);
  // The first save after a reload adds `backfilled: false` to graded reps. Settle that first.
  await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
  expect((await page.evaluate(() => persist())).ok).toBe(true);
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await expect(page.locator("#libraryView").getByText("Imported from LeetCode").first()).toBeVisible();
  const before = await readState(page);
  expect(before.practiceGoals).toHaveLength(1);
  expect(before.sessions).toHaveLength(2);

  await askToRemove(page);
  await expect(confirmBox(page)).toContainText("history for 40 problems imported from LeetCode");
  await expect(confirmBox(page)).toContainText("Reps you logged here, grades, reviews and goals stay.");
  await expect(page.locator("#keepLeetcodeHistoryBtn")).toBeFocused();
  await confirmBtn(page).click();
  await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
  await expect(card(page)).toHaveText("Imported history removed.");
  await expect(page.getByRole("button", { name: "How to import" })).toBeFocused();
  await expect(page.locator("#leetcodeImportGuideBtn")).toBeHidden();
  await expect(page.locator("#leetcodeImportPracticeLink")).toBeHidden();
  await expect(page.locator("#leetcodeImportCardLibraryLink")).toBeHidden();
  await expect(page.locator("#recentImportHistoryBtn")).toBeHidden();
  await shot(page, "removed-card");

  const after = await readState(page);
  expect(after.leetcodeImportHistory).toEqual([]);
  expect(after.revision).toBe(before.revision + 1);
  expect(untouched(after)).toEqual(untouched(before));
  for (let round = 0; round < 2; round += 1) {
    await page.getByRole("link", { name: "Library", exact: true }).click();
    await expect(page.locator("#libraryView").getByText("Imported from LeetCode")).toHaveCount(0);
    await page.getByRole("link", { name: "Practice", exact: true }).click();
    await expect(page.locator("#practiceV2Reason")).not.toContainText("LeetCode");
    await reload(page);
  }
  expect((await readState(page)).leetcodeImportHistory).toEqual([]);
});

test("removing history recomputes an untouched pick the way an import does", async ({ page }) => {
  const fresh = await pickTitle(page);
  await importAndSave(page, 60);
  await page.getByRole("link", { name: "Practice", exact: true }).click();
  expect(await pickTitle(page)).not.toBe(fresh);
  await askToRemove(page);
  await confirmBtn(page).click();
  await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
  await page.getByRole("link", { name: "Practice", exact: true }).click();
  expect(await pickTitle(page)).toBe(fresh);
  expect((await readState(page)).practiceV2Queue.recommendation.title).toBe(fresh);
  await page.reload();
  await expect(page.locator("#practiceV2BeginBtn")).toBeEnabled();
  expect(await pickTitle(page)).toBe(fresh);
});

test("Keep it, Close, Escape and reopening all leave the history and reset the confirmation", async ({ page }) => {
  await importAndSave(page);
  const before = await readState(page);
  const posts = countStatePosts(page);
  await askToRemove(page);
  await page.locator("#keepLeetcodeHistoryBtn").press("Enter");
  await expect(confirmBox(page)).toBeHidden();
  await expect(removeBtn(page)).toBeFocused();
  for (const leave of [
    () => page.getByRole("button", { name: "Close", exact: true }).click(),
    () => page.keyboard.press("Escape"),
  ]) {
    await removeBtn(page).press("Enter");
    await expect(confirmBox(page)).toBeVisible();
    await leave();
    await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
    await openSaved(page);
    await expect(confirmBox(page)).toBeHidden();
    await expect(removeBtn(page)).toBeVisible();
  }
  // A double press on the first button must not confirm.
  await removeBtn(page).dblclick();
  await expect(confirmBox(page)).toBeVisible();
  // A new scan and the guide never offer removal.
  await page.keyboard.press("Escape");
  await page.locator("#leetcodeImportGuideBtn").click();
  await expect(removeBtn(page)).toBeHidden();
  await expect(confirmBox(page)).toBeHidden();
  await page.keyboard.press("Escape");
  await sendScan(page, solvedSet(6));
  await expect(removeBtn(page)).toBeHidden();
  expect(posts.count).toBe(0);
  expect(await readState(page)).toEqual(before);
});

test("a rep in progress in this tab survives removal and can be graded", async ({ page }) => {
  await importAndSave(page, 20);
  await page.getByRole("link", { name: "Practice", exact: true }).click();
  const title = await pickTitle(page);
  await page.locator("#practiceV2BeginBtn").click();
  await expect(page.locator("#practiceV2AttemptTitle")).toHaveText(title);
  await askToRemove(page);
  await confirmBtn(page).click();
  await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
  await page.getByRole("link", { name: "Practice", exact: true }).click();
  await expect(page.locator("#practiceV2AttemptTitle")).toBeVisible();
  await expect(page.locator("#practiceV2AttemptTitle")).toHaveText(title);
  await expect(page.locator("#practiceV2StaleBanner")).toBeHidden();
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await chooseEfficiency(page, "expected");
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
  const saved = await readState(page);
  expect(saved.sessions).toMatchObject([{ title, grade: "green" }]);
  expect(saved.leetcodeImportHistory).toEqual([]);
});

test("a rep open in another tab blocks removal", async ({ page, context, hosted }) => {
  await importAndSave(page);
  const other = await context.newPage();
  await openPractice(other, hosted, emails[0]);
  await other.locator("#practiceV2BeginBtn").click();
  await expect(other.locator("#practiceV2AttemptTitle")).toBeVisible();
  const before = await readState(page);
  const posts = countStatePosts(page);
  await askToRemove(page);
  await confirmBtn(page).click();
  await expect(page.locator("#leetcodeImportError")).toHaveText("You have a rep open in another tab. Finish it there, then try again.");
  await expect(confirmBtn(page)).toBeEnabled();
  expect(posts.count).toBe(0);
  expect(await readState(page)).toEqual(before);
});

test("offline and server errors keep history and pick, then a retry removes it once", async ({ page }) => {
  await importAndSave(page, 20);
  const before = await readState(page);
  const stored = () => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  const local = await stored();
  let mode = "abort";
  let release;
  await page.route("**/api/state", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    if (mode === "abort") return route.abort();
    if (mode === "500") return route.fulfill({ status: 500, json: { error: "nope" } });
    await new Promise((resolve) => { release = resolve; });
    return route.fallback();
  });
  await askToRemove(page);
  for (const next of ["abort", "500"]) {
    mode = next;
    await confirmBtn(page).click();
    await expect(page.locator("#leetcodeImportError")).toHaveText("Could not remove the imported history. Please try again.");
    await expect(confirmBox(page)).toBeVisible();
    await expect(confirmBtn(page)).toBeFocused();
    expect(await readState(page)).toEqual(before);
    expect(await stored()).toBe(local);
  }
  await shot(page, "failed");
  expect(await page.evaluate(() => getLeetcodeHistory().length)).toBe(20);
  mode = "hold";
  const posts = countStatePosts(page);
  await confirmBtn(page).dblclick();
  await expect(confirmBtn(page)).toHaveText("Removing…");
  await expect(confirmBtn(page)).toBeDisabled();
  await expect(page.locator("#keepLeetcodeHistoryBtn")).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.locator("#leetcodeImportDialog")).toBeVisible();
  await expect.poll(() => Boolean(release)).toBe(true);
  release();
  await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
  expect(posts.count).toBe(1);
  expect((await readState(page)).leetcodeImportHistory).toEqual([]);
});

test("a save from another tab makes removal a conflict", async ({ page, context, hosted }) => {
  await importAndSave(page);
  await askToRemove(page);
  const other = await context.newPage();
  await openPractice(other, hosted, emails[0]);
  await gradeAll(other, [{ plan: nc250[70], grade: "green" }]);
  const before = await readState(other);
  await confirmBtn(page).click();
  await expect(page.locator("#leetcodeImportError")).toHaveText("Another tab saved changes. Reload Settings and try again.");
  expect(await readState(other)).toEqual(before);
  expect(await page.evaluate(() => getLeetcodeHistory().length)).toBe(5);
});

test("switching tracker accounts before confirming removes nothing", async ({ page, context, hosted, accounts }) => {
  await importAndSave(page);
  const before = await readState(page);
  await askToRemove(page);
  await signIn(context, hosted, accounts[1]);
  await confirmBtn(page).click();
  await expect(page.locator("#sessionChangedView")).toBeVisible();
  await signIn(context, hosted, accounts[0]);
  const back = await context.newPage();
  await openPractice(back, hosted, emails[0]);
  expect(await readState(back)).toEqual(before);
});

test("after removal another LeetCode account imports as a first import", async ({ page }) => {
  await importAndSave(page);
  await askToRemove(page);
  await confirmBtn(page).click();
  await expect(card(page)).toHaveText("Imported history removed.");
  await sendScan(page, solvedSet(8, 90_000, 3));
  await expect(page.locator("#leetcodeImportMismatch")).toBeHidden();
  await expect(page.locator("#leetcodeImportPreview")).not.toContainText("already saved");
  await save(page);
  await expect(card(page)).toContainText("Import saved. 8 problems added.");
  expect(allRows(await readState(page))).toHaveLength(8);
});

test("a scan that arrives during removal waits for review", async ({ page }) => {
  await importAndSave(page);
  let release;
  await page.route("**/api/state", async (route) => {
    if (route.request().method() !== "POST" || release) return route.fallback();
    await new Promise((resolve) => { release = resolve; });
    return route.fallback();
  });
  await askToRemove(page);
  await confirmBtn(page).click();
  await expect.poll(() => Boolean(release)).toBe(true);
  await sendScan(page, solvedSet(8, 90_000, 3));
  release();
  await expect(page.locator("#applyLeetcodeImportBtn")).toBeEnabled();
  await expect(page.locator("#leetcodeImportMismatch")).toBeHidden();
  await save(page);
  expect(allRows(await readState(page))).toHaveLength(8);
});

test("the button and confirmation fit at desktop and 375px, light and dark", async ({ page }) => {
  await importAndSave(page);
  for (const [width, height] of [[1280, 800], [375, 700]]) {
    for (const scheme of ["light", "dark"]) {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme: scheme });
      await openSaved(page);
      await expect(removeBtn(page)).toBeInViewport({ ratio: 1 });
      await shot(page, `${width}-${scheme}-button`);
      await removeBtn(page).click();
      await expect(confirmBtn(page)).toBeInViewport({ ratio: 1 });
      await expect(page.locator("#keepLeetcodeHistoryBtn")).toBeInViewport({ ratio: 1 });
      const overflow = await page.evaluate(() => [document.documentElement, document.querySelector("#leetcodeImportDialog"), document.querySelector("#leetcodeImportRemoveConfirm")]
        .map((node) => Math.max(0, node.scrollWidth - node.clientWidth)));
      expect(overflow).toEqual([0, 0, 0]);
      await shot(page, `${width}-${scheme}-confirm`);
      await page.keyboard.press("Escape");
    }
  }
});
