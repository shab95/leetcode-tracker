const { test: base, expect } = require("@playwright/test");
const path = require("node:path");
const { chooseFrom } = require("./qa-fixture");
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
  // A device already on the next date asks for a refresh instead.
  await expect(page.locator("#practiceV2BeginBtn:enabled").or(page.getByRole("button", { name: "Refresh recommendation" }))).toBeVisible();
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
async function sendScan(page, records, { stoppedBecause = "", omitCompletion = false } = {}) {
  if (!new URL(page.url()).pathname.startsWith("/settings")) {
    await page.getByRole("link", { name: "Settings", exact: true }).click();
  }
  await expect(page.locator("#leetcodeImportReviewBtn")).toBeEnabled();
  await page.evaluate(({ records, stoppedBecause, omitCompletion }) => {
    const history = records.map(({ plan, rows }) => window.LeetcodeSessionHistory.fromApiSubmissions(
      { slug: plan.slug, title: plan.title, difficulty: plan.difficulty }, rows));
    window.postMessage({ source: "leetcode-progress-extension", type: "LEETCODE_PROGRESS_CAPTURED", history,
      ...(omitCompletion ? {} : { stoppedBecause }) }, location.origin);
  }, { records: records.map(({ plan, rows }) => ({ plan: { slug: plan.slug, title: plan.title, difficulty: plan.difficulty }, rows })), stoppedBecause, omitCompletion });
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

async function proof(page, name) {
  if (process.env.QA_PROOF_DIR) await page.screenshot({ path: path.join(process.env.QA_PROOF_DIR, `mvp-${name}.png`), animations: "disabled" });
}

test("a fresh account gets a pick at once, and can import before any rep", async ({ page }) => {
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText("Two Sum");
  await expect(page.locator("#firstPracticeTitle")).toHaveText("Already practicing on LeetCode?");
  await proof(page, "fresh");
  await page.locator("#firstPracticeImportBtn").click();
  await expect(page.locator("#leetcodeImportGuide")).toBeVisible();
  await expect(page.getByRole("link", { name: /Open Chrome Web Store/ })).toBeVisible();
  await proof(page, "guide");
});

test("an experienced user importing 160 problems goes straight to a personalized pick", async ({ page }) => {
  const plans = nc250.filter((plan) => !plan.premium).slice(0, 160);
  const records = plans.map((plan, index) => ({ plan, rows: Array.from({ length: 6 }, (_, n) => (
    { id: String(10_000 + index * 10 + n), timestamp: nowSeconds() - (20 + index) * DAY - n * 600, statusDisplay: n ? "Wrong Answer" : "Accepted" })) }));
  await sendScan(page, records);
  await proof(page, "experienced-preview");
  await save(page);
  const card = page.locator("#leetcodeImportStatus");
  await expect(card).toContainText("Import saved. 160 problems added.");
  await expect(card).toContainText("Next up:");
  await proof(page, "experienced-saved");
  await page.getByRole("link", { name: "Go to Practice" }).click();
  const title = await pickTitle(page);
  await expect(card).toContainText(`Next up: ${title}.`);
  // Every Arrays problem on the study lists is solved, so the first pick is an unsolved one.
  expect(plans.map((plan) => plan.title)).not.toContain(title);
  await expect(page.locator("#practiceV2Reason")).not.toContainText("Previously solved");
  await proof(page, "experienced-practice");
  const state = await readState(page);
  expect(allRows(state)).toHaveLength(960);
  expect(state.problems).toHaveLength(0);
  expect(state.sessions).toHaveLength(0);

  // Two identical rescans change nothing.
  for (let round = 0; round < 2; round += 1) {
    await sendScan(page, records);
    await expect(page.locator("#leetcodeImportPreview")).toContainText("No new submissions in this scan. 960 already saved.");
    await save(page);
    await expect(card).toContainText("Nothing new since your last scan.");
    const saved = (await readState(page)).leetcodeImportHistory;
    const withoutScanTime = (entries) => entries.map(({ capturedAt, ...entry }) => entry);
    expect(withoutScanTime(saved)).toEqual(withoutScanTime(state.leetcodeImportHistory));
    await page.getByRole("link", { name: "Go to Practice" }).click();
    expect(await pickTitle(page)).toBe(title);
  }
});

test("a user with 60 solved problems starts on an unsolved Medium", async ({ page }) => {
  const plans = nc250.filter((plan, index) => !plan.premium && index % 4 === 1);
  await sendScan(page, plans.map((plan, index) => solved(plan, 15_000 + index, nowSeconds() - (10 + index) * DAY)));
  await save(page);
  await page.getByRole("link", { name: "Go to Practice" }).click();
  expect(plans.map((plan) => plan.title)).not.toContain(await pickTitle(page));
  await expect(page.locator("#practiceV2Difficulty")).toHaveText("Medium");
  await proof(page, "sixty-solved");
});

test("a user who solved all of NC250 still gets a rep, never a Hard, a grade or a review", async ({ page }) => {
  await sendScan(page, nc250.map((plan, index) => solved(plan, 20_000 + index, nowSeconds() - 60 * DAY - index * 60)));
  await save(page);
  await page.getByRole("link", { name: "Go to Practice" }).click();
  await expect(page.locator("#practiceV2BeginBtn")).toBeEnabled();
  await expect(page.locator("#practiceV2Difficulty")).not.toHaveText("Hard");
  expect(nc250.map((plan) => plan.title)).not.toContain(await pickTitle(page));
  await expect(page.locator("#practiceV2Reason")).not.toContainText("Previously solved");
  await proof(page, "nc250");
  const state = await readState(page);
  expect(state.leetcodeImportHistory).toHaveLength(nc250.length);
  expect(state.sessions).toHaveLength(0);
  expect(state.problems.flatMap((problem) => problem.reviewHistory || [])).toHaveLength(0);
});

test("20 imports, 30 tracker grades and two missed problems: only the two are offered, and logging one is optional", async ({ page }) => {
  const plans = nc250.filter((plan) => !plan.premium);
  const older = plans.slice(0, 20).map((plan, index) => solved(plan, 30_000 + index, nowSeconds() - 60 * DAY));
  await sendScan(page, older);
  await save(page);
  await gradeAll(page, plans.slice(20, 50).map((plan, index) => ({ plan, grade: ["green", "yellow", "red"][index % 3] })));
  const before = await readState(page);
  expect(before.sessions).toHaveLength(30);
  const recent = plans.slice(20, 52).map((plan, index) => solved(plan, 31_000 + index, nowSeconds() - 60));
  await sendScan(page, [...older, ...recent]);
  await expect(page.locator("#leetcodeImportPreview")).toContainText("32 new submissions. 20 already saved. 32 problems are new to your history.");
  await save(page);
  await expect(page.locator("#leetcodeImportStatus")).toContainText("Import saved. 32 new submissions, 32 new problems.");
  await expect(page.locator("#leetcodeImportLogBtn")).toHaveText("Log 2 recent problems");
  await expect(page.locator("#leetcodeImportRecentHelp")).toContainText("last 14 days");
  const after = await readState(page);
  expect(after.sessions).toEqual(before.sessions);
  expect(after.problems).toEqual(before.problems);
  await page.getByRole("button", { name: "View saved history" }).click();
  await expect(page.locator("[data-import-reflect]")).toHaveCount(2);
  await proof(page, "two-missed");
  await page.locator("[data-import-reflect]").first().click();
  await page.locator("#backfillGrade").selectOption("red");
  await page.locator("#backfillSaveBtn").click();
  await expect(page.locator("[data-import-reflect]")).toHaveCount(1);
  expect((await readState(page)).sessions).toHaveLength(31);
});

test("several submissions and two tracker grades on one day all survive a rescan", async ({ page }) => {
  const plan = nc250.find((item) => item.slug === "two-sum");
  await gradeAll(page, [{ plan, grade: "red" }, { plan, grade: "green" }]);
  const before = await readState(page);
  expect(before.problems[0].reviewHistory.map((entry) => entry.grade)).toEqual(["red", "green"]);
  const base = nowSeconds() - 300;
  const rows = ["Wrong Answer", "Wrong Answer", "Runtime Error", "Accepted", "Accepted"]
    .map((statusDisplay, index) => ({ id: String(40_000 + index), timestamp: base + index * 30, statusDisplay }));
  for (let round = 0; round < 2; round += 1) {
    await sendScan(page, [{ plan, rows }]);
    await save(page);
    const after = await readState(page);
    expect(allRows(after)).toHaveLength(5);
    expect(after.problems).toEqual(before.problems);
    expect(after.sessions).toEqual(before.sessions);
    await page.getByRole("button", { name: "View saved history" }).click();
    await expect(page.locator("[data-import-reflect]")).toHaveCount(0);
    await page.locator("#cancelLeetcodeImportBtn").click();
  }
});

test("logging recent attempts shows how each one went, confirms the save and keeps the count right", async ({ page }) => {
  const bySlug = (slug) => nc250.find((item) => item.slug === slug);
  const at = (days, minutes = 0) => nowSeconds() - days * DAY - 3600 + minutes * 60;
  let id = 50_000;
  const record = (slug, tries) => ({ plan: bySlug(slug), rows: tries.map(([days, minutes, accepted]) => (
    { id: String(id++), timestamp: at(days, minutes), statusDisplay: accepted ? "Accepted" : "Wrong Answer" })) });
  await sendScan(page, [
    record("majority-element", [[1, 0, false], [1, 5, false], [1, 9, false], [1, 20, true], [1, 25, false]]),
    record("group-anagrams", [[5, 0, false], [2, 0, true]]), // failed on an earlier day
    record("design-hashset", [[3, 0, false], [3, 5, false]]),
    record("valid-anagram", [[4, 0, true]]),
    record("two-sum", [[8, 0, false], [8, 5, true], [5, 0, false], [5, 5, true]]), // only tries since the last solve count
  ]);
  await save(page);
  await page.getByRole("button", { name: "Log 5 recent problems" }).click();
  const row = (slug) => page.locator(`[data-import-reflect="${slug}"]`);
  await expect(row("majority-element").locator("small")).toHaveText("1 failed try since your last acceptance");
  await expect(row("group-anagrams").locator("small")).toHaveText("Accepted after 1 failed try");
  await expect(row("design-hashset").locator("small")).toHaveText("2 failed tries");
  await expect(row("valid-anagram").locator("small")).toHaveText("Accepted");
  await expect(row("two-sum").locator("small")).toHaveText("Accepted after 1 failed try");
  await proof(page, "log-list");

  const notice = page.locator(".import-logged");
  const log = async (slug, grade, blocker = "") => {
    await row(slug).click();
    await expect(page.locator("#backfillGrade")).toHaveValue("");
    await expect(page.locator("#backfillGrade")).toBeFocused();
    await page.locator("#backfillGrade").selectOption(grade);
    if (blocker) await chooseFrom(page, "#backfillBlocker", blocker);
    await expect(page.locator("#backfillSaveBtn")).toBeInViewport({ ratio: 1 });
    await page.locator("#backfillSaveBtn").click();
    await expect(page.locator("#backfillDialog")).toBeHidden();
  };
  await row("majority-element").click();
  await expect(page.locator("#backfillProblemContext")).toContainText("1 failed try since your last acceptance on LeetCode");
  await page.locator("#backfillCancelBtn").click();
  await expect(notice).toHaveCount(0);
  await log("majority-element", "yellow", "implementation");
  await expect(notice).toContainText(/Logged Majority Element on .*: Solved with help or heavy friction\. Next review: /);
  await expect(row("majority-element")).toHaveCount(0);
  await log("valid-anagram", "green");
  await expect(notice).toContainText("Solved independently. No review needed.");
  await page.locator("#cancelLeetcodeImportBtn").click();
  await expect(page.getByRole("button", { name: "Log 3 recent problems" })).toBeVisible();
  await expect(page.locator("#leetcodeImportRecentHelp")).toContainText("last 14 days");
  await page.getByRole("button", { name: "Log 3 recent problems" }).click();
  await log("two-sum", "green");
  await log("group-anagrams", "green");
  await log("design-hashset", "red", "implementation");
  await expect(notice).toContainText("No more recent problems to log.");
  await page.locator("#cancelLeetcodeImportBtn").click();
  await expect(page.locator("#leetcodeImportLogBtn")).toBeHidden();
  await expect(page.locator("#leetcodeImportStatus")).not.toContainText("Optional");
  const state = await readState(page);
  expect(state.sessions).toHaveLength(5);
  // The status names the pick Practice actually shows.
  await page.getByRole("link", { name: "Go to Practice" }).click();
  await expect(page.locator("#leetcodeImportStatus")).toContainText(`Next up: ${await pickTitle(page)}.`);
});

test("a phone says to import from a computer, and can still log what was imported", async ({ page }) => {
  await sendScan(page, [solved(nc250.find((item) => item.slug === "valid-anagram"), 51_000, nowSeconds() - DAY)]);
  await page.locator("#cancelLeetcodeImportBtn").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148 Safari/604.1" });
    Object.defineProperty(navigator, "userAgentData", { get: () => undefined });
  });
  await page.goto(new URL("/", page.url()).href);
  await expect(page.locator("#practiceV2BeginBtn")).toBeEnabled();
  await expect(page.locator("#firstPracticeCopy")).toContainText("open Solve in Chrome on a computer");
  await expect(page.locator("#firstPracticeImportBtn")).toContainText("See import instructions");
  await proof(page, "phone-practice");
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page.locator("#leetcodeImportCard")).toContainText("open Solve in Chrome on a computer");
  await expect(page.locator("#leetcodeImportReviewBtn")).toBeVisible();
  await expect(page.locator("#leetcodeImportGuideBtn")).toBeHidden();
  await page.locator("#leetcodeImportReviewBtn").click();
  await expect(page.locator("#leetcodeImportDeviceNote")).toBeVisible();
  await expect(page.locator("#leetcodeImportSteps")).toBeHidden();
  await page.locator("#cancelLeetcodeImportBtn").click();
  await proof(page, "phone-settings");
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await expect(page.locator("#emptyLibraryImportBtn")).toBeHidden();
  // Stands in for a history saved from a computer.
  await page.evaluate(async () => {
    const [row] = [{ id: "51000", at: new Date(Date.now() - 86400000).toISOString() }];
    const entry = window.LeetcodeSessionHistory.fromApiSubmissions({ slug: "valid-anagram", title: "Valid Anagram", difficulty: "Easy" },
      [{ id: row.id, timestamp: Math.floor(Date.parse(row.at) / 1000), statusDisplay: "Accepted" }]);
    await commitLeetcodeHistory([entry]);
    render();
  });
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page.locator("#leetcodeImportGuideBtn")).toBeVisible();
  await page.getByRole("button", { name: "Log 1 recent problem" }).click();
  await page.locator('[data-import-reflect="valid-anagram"]').click();
  await page.locator("#backfillGrade").selectOption("green");
  await expect(page.locator("#backfillSaveBtn")).toBeInViewport({ ratio: 1 });
  await page.locator("#backfillSaveBtn").click();
  await expect(page.locator(".import-logged")).toContainText("Logged Valid Anagram");
  expect((await readState(page)).sessions).toHaveLength(1);
});

test("a partial scan with missing IDs and times keeps everything already saved", async ({ page }) => {
  const plans = nc250.slice(0, 5);
  const full = plans.map((plan, index) => solved(plan, 50_000 + index, nowSeconds() - 5 * DAY));
  await sendScan(page, full);
  await save(page);
  const before = await readState(page);
  await sendScan(page, [
    full[0],
    { plan: plans[1], rows: [{ id: "", timestamp: nowSeconds() - 5 * DAY, statusDisplay: "Accepted" }] },
    { plan: plans[2], rows: [{ id: "50002", statusDisplay: "Accepted" }] },
  ], { stoppedBecause: "Some problems couldn’t be read. Check your history before saving." });
  await expect(page.locator("#leetcodeImportPreview")).toContainText("Some problems couldn’t be read.");
  await expect(page.locator("#leetcodeImportPreview")).toContainText("Exact new counts are unavailable.");
  await save(page);
  const after = await readState(page);
  expect(after.leetcodeImportHistory).toHaveLength(5);
  expect(allRows(after).map((row) => row.id).sort()).toEqual(allRows(before).map((row) => row.id).sort());
});

test("saved rescan status only claims full coverage when completion was reported", async ({ page }) => {
  const records = nc250.slice(0, 3).map((plan, index) => solved(plan, 51_000 + index, nowSeconds() - 5 * DAY));
  await sendScan(page, records);
  await save(page);
  const before = await readState(page);

  await sendScan(page, records.slice(0, 1), { stoppedBecause: "Stopped at the 100-page limit." });
  await expect(page.locator("#leetcodeImportPreview")).toContainText("Stopped at the 100-page limit.");
  await expect(page.locator("#leetcodeImportPreview")).toContainText("No new submissions in this scan. 1 already saved.");
  await save(page);
  await expect(page.locator("#leetcodeImportStatus")).toContainText("No new submissions in this scan.");
  await expect(page.locator("#leetcodeImportStatus")).not.toContainText("Nothing new since your last scan.");

  await sendScan(page, records.slice(0, 1), { omitCompletion: true });
  await save(page);
  await expect(page.locator("#leetcodeImportStatus")).toContainText("No new submissions in this scan.");

  await sendScan(page, records);
  await save(page);
  await expect(page.locator("#leetcodeImportStatus")).toContainText("Nothing new since your last scan.");
  const after = await readState(page);
  expect(allRows(after)).toEqual(allRows(before));
  expect(after.problems).toEqual(before.problems);
  expect(after.sessions).toEqual(before.sessions);
});

test("rescanning from another time zone adds nothing", async ({ page, context, hosted, browser }) => {
  // 03:30 UTC is the previous evening in New York and the next afternoon in Tokyo.
  const late = Math.floor(Date.now() / 1000 / DAY) * DAY - 5 * DAY + 3.5 * 3600;
  const records = nc250.slice(0, 6).map((plan, index) => solved(plan, 60_000 + index, late + index * 60));
  await sendScan(page, records);
  await save(page);
  const before = await readState(page);
  const tokyo = await browser.newContext({ timezoneId: "Asia/Tokyo", serviceWorkers: "block" });
  try {
    await tokyo.addCookies(await context.cookies());
    await skipImportTour(tokyo);
    await tokyo.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== hosted.appOrigin) return route.abort();
      const headers = { ...await route.request().allHeaders(), "x-forwarded-proto": "https" };
      return route.fulfill({ response: await route.fetch({ url: hosted.origin + url.pathname + url.search, headers, maxRedirects: 0 }) });
    });
    const other = await tokyo.newPage();
    await openPractice(other, hosted, emails[0]);
    await sendScan(other, records);
    await expect(other.locator("#leetcodeImportPreview")).toContainText("No new submissions in this scan. 6 already saved.");
    await save(other);
    const rows = (state) => allRows(state).map(({ id, at, date }) => ({ id, at, date }));
    expect(rows(await readState(other))).toEqual(rows(before));
  } finally {
    await tokyo.close();
  }
});

test("a scan from a different LeetCode account needs an explicit confirmation", async ({ page }) => {
  await sendScan(page, nc250.slice(0, 5).map((plan, index) => solved(plan, 70_000 + index, nowSeconds() - 9 * DAY)));
  await expect(page.locator("#leetcodeImportMismatch")).toBeHidden();
  await save(page);
  const before = await readState(page);
  // The same problems solved by someone else: titles match, submission IDs don't.
  const someoneElse = nc250.slice(0, 8).map((plan, index) => solved(plan, 90_000 + index, nowSeconds() - 3 * DAY));
  await sendScan(page, someoneElse);
  await expect(page.locator("#leetcodeImportMismatch")).toBeVisible();
  await expect(page.locator("#applyLeetcodeImportBtn")).toBeDisabled();
  await proof(page, "other-leetcode-account");
  await page.locator("#cancelLeetcodeImportBtn").click();
  expect(await readState(page)).toEqual(before);
  await sendScan(page, someoneElse);
  await page.locator("#leetcodeImportMismatchConfirm").check();
  await save(page);
  expect(allRows(await readState(page))).toHaveLength(13);
});

test("switching tracker accounts with a preview open saves to neither account", async ({ page, context, hosted, accounts }) => {
  await gradeAll(page, [{ plan: nc250[0], grade: "green" }]);
  const first = await readState(page);
  await sendScan(page, nc250.slice(0, 5).map((plan, index) => solved(plan, 80_000 + index, nowSeconds() - 2 * DAY)));
  await expect(page.locator("#leetcodeImportDestination")).toContainText(emails[0]);
  await signIn(context, hosted, accounts[1]);
  await page.locator("#applyLeetcodeImportBtn").click();
  await expect(page.locator("#sessionChangedView")).toBeVisible();
  await proof(page, "account-switched");
  const other = await context.newPage();
  await openPractice(other, hosted, emails[1]);
  const second = await readState(other);
  expect(second.leetcodeImportHistory || []).toEqual([]);
  expect(second.sessions).toEqual([]);
  await signIn(context, hosted, accounts[0]);
  const back = await context.newPage();
  await openPractice(back, hosted, emails[0]);
  expect(await readState(back)).toEqual(first);
});

test("a save that fails, then succeeds, imports exactly once", async ({ page }) => {
  const records = nc250.slice(0, 5).map((plan, index) => solved(plan, 85_000 + index, nowSeconds() - 2 * DAY));
  const before = await readState(page);
  await sendScan(page, records);
  let fail = true;
  await page.route("**/api/state", (route) => fail && route.request().method() === "POST" ? route.abort() : route.fallback());
  await page.getByRole("button", { name: "Save import" }).click();
  await expect(page.locator("#leetcodeImportError")).toContainText("The scan is still available.");
  expect(await readState(page)).toEqual(before);
  fail = false;
  await save(page);
  expect(allRows(await readState(page))).toHaveLength(5);
});

test("turning the import flag off returns to grades only and keeps the saved history", async ({ page, context, hosted, accounts }) => {
  await sendScan(page, nc250.slice(0, 40).map((plan, index) => solved(plan, 95_000 + index, nowSeconds() - 20 * DAY)));
  await save(page);
  await page.getByRole("link", { name: "Go to Practice" }).click();
  await expect(page.locator("#practiceV2ReadyTitle")).not.toHaveText("Two Sum");
  await context.route("**/api/env", async (route) => {
    const env = await (await fetch(`${hosted.origin}/api/env`, { headers: { "x-forwarded-proto": "https" } })).json();
    return route.fulfill({ json: { ...env, features: { ...env.features, leetcodeImport: false } } });
  });
  const off = await context.newPage();
  await openPractice(off, hosted, emails[0]);
  await gradeAll(off, [{ plan: nc250[60], grade: "green" }]);
  // Grades alone decide the pick again: a new account's first topic opens on its first Easy.
  await expect(off.locator("#practiceV2ReadyTitle")).toHaveText("Two Sum");
  const state = await readState(off);
  expect(state.sessions).toHaveLength(1);
  expect(state.leetcodeImportHistory).toHaveLength(40);
  await off.goto(`${hosted.appOrigin}/settings`);
  await expect(off.locator("#leetcodeImportCard")).toBeHidden();
});

test("a rep on a problem outside the study lists survives a reload, saves, and can be undone", async ({ page }) => {
  // Accepted outside problems that rank above the pick must not push it out while the rep is open.
  const popular = catalog.filter((plan) => plan.extended && !plan.premium && plan.topic === "Arrays and Hashing" && plan.difficulty === "Medium")
    .sort((a, b) => a.popularityRank - b.popularityRank).slice(0, 12);
  const imported = [...nc250, ...popular];
  await sendScan(page, imported.map((plan, index) => solved(plan, 30_000 + index, nowSeconds() - 60 * DAY - index * 60)));
  await save(page);
  await page.getByRole("link", { name: "Go to Practice" }).click();
  const title = await pickTitle(page);
  const plan = catalog.find((item) => item.title === title);
  expect(plan).toMatchObject({ extended: true, topic: "Arrays and Hashing" });
  expect(imported).not.toContain(plan);

  await page.locator("#practiceV2BeginBtn").click();
  await expect(page.locator("#practiceV2AttemptTitle")).toHaveText(title);
  await page.reload();
  await expect(page.locator("#practiceV2AttemptTitle")).toHaveText(title);
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.reload();
  await chooseEfficiency(page, "expected");
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
  await proof(page, "outside-saved");
  const state = await readState(page);
  expect(state.sessions).toMatchObject([{ title, grade: "green" }]);
  expect(state.problems).toHaveLength(1);
  expect(state.problems[0]).toMatchObject({ titleSlug: plan.slug, topic: plan.topic, difficulty: plan.difficulty });
  expect(state.leetcodeImportHistory).toHaveLength(imported.length);

  await page.locator("#practiceV2UndoBtn").click();
  await expect.poll(async () => (await readState(page)).sessions).toHaveLength(0);
  expect((await readState(page)).leetcodeImportHistory).toHaveLength(imported.length);
});

test("a problem outside the study lists can be marked familiar", async ({ page }) => {
  await sendScan(page, nc250.map((plan, index) => solved(plan, 40_000 + index, nowSeconds() - 60 * DAY - index * 60)));
  await save(page);
  await page.getByRole("link", { name: "Go to Practice" }).click();
  const title = await pickTitle(page);
  await page.getByRole("button", { name: "Choose another" }).click();
  await page.getByRole("checkbox", { name: /Mark familiar for later review/ }).check();
  await page.getByRole("button", { name: "Skip and review later" }).click();
  await expect(page.getByText(`Marked familiar. ${title} can come back from`)).toBeVisible();
  await expect(page.locator("#practiceV2ReadyTitle")).not.toHaveText(title);
  const state = await readState(page);
  expect(state.problems.map((problem) => problem.title)).toEqual([title]);
  expect(state.sessions).toHaveLength(0);
});


test("reflection describes ordered retries and preserves uncertainty across rescans", async ({ page }) => {
  const bySlug = (slug) => nc250.find((item) => item.slug === slug);
  const base = Math.floor(nowSeconds() / DAY) * DAY - 2 * DAY + 12 * 3600;
  const record = (slug, statuses, id) => ({ plan: bySlug(slug), rows: statuses.map((statusDisplay, index) =>
    ({ id: String(id + index), timestamp: base + index * 60, statusDisplay })) });
  const records = [
    record("two-sum", ["Accepted", "Wrong Answer", "Wrong Answer", "Accepted"], 110000),
    record("valid-anagram", ["Accepted", "Wrong Answer", "Wrong Answer"], 120000),
    record("contains-duplicate", ["Wrong Answer", "Accepted"], 130000),
    record("group-anagrams", ["Accepted", "Internal Error"], 140000),
  ];
  await sendScan(page, records);
  await save(page);
  await sendScan(page, records);
  await save(page);
  await page.getByRole("button", { name: "Log 4 recent problems" }).click();
  const label = (slug) => page.locator(`[data-import-reflect="${slug}"] small`);
  await expect(label("two-sum")).toHaveText("Accepted after 2 failed tries");
  await expect(label("valid-anagram")).toHaveText("2 failed tries since your last acceptance");
  await expect(label("contains-duplicate")).toHaveText("Accepted after 1 failed try");
  await expect(label("group-anagrams")).toHaveText("1 accepted · 1 result unavailable captured · order unavailable");
  await page.locator('[data-import-reflect="valid-anagram"]').click();
  await expect(page.locator("#backfillProblemContext")).toContainText("2 failed tries since your last acceptance on LeetCode");
  await expect(page.locator("#backfillGrade")).toHaveValue("");
  await page.locator("#backfillCancelBtn").click();
  const state = await readState(page);
  expect(state.sessions).toHaveLength(0);
  expect(state.problems).toHaveLength(0);
});

test("date-only and mixed-time records never claim an order", async ({ page }) => {
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.evaluate(() => {
    const date = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
    const at = `${date}T12:00:00.000Z`;
    const history = [
      window.LeetcodeSessionHistory.fromDetails({ slug: "two-sum", title: "Two Sum", reportedSubmissions: 2 },
        [{ date, result: "Accepted" }, { date, result: "Wrong Answer" }], { complete: true }),
      window.LeetcodeSessionHistory.fromDetails({ slug: "valid-anagram", title: "Valid Anagram", reportedSubmissions: 2 },
        [{ id: "123", at, date, result: "Accepted" }, { date, result: "Wrong Answer" }], { complete: true }),
      window.LeetcodeSessionHistory.fromDetails({ slug: "contains-duplicate", title: "Contains Duplicate", reportedSubmissions: 2 },
        [{ id: "124", at, date, result: "Accepted" }, { id: "125", at, date, result: "Wrong Answer" }], { complete: true }),
      window.LeetcodeSessionHistory.fromDetails({ slug: "group-anagrams", title: "Group Anagrams", reportedSubmissions: 3 },
        [{ id: "126", at, date, result: "Accepted" }, { date, result: "Wrong Answer" }]),
    ];
    window.postMessage({ source: "leetcode-progress-extension", type: "LEETCODE_PROGRESS_CAPTURED", history }, location.origin);
  });
  await save(page);
  await page.getByRole("button", { name: "Log 4 recent problems" }).click();
  for (const slug of ["two-sum", "valid-anagram", "contains-duplicate", "group-anagrams"]) {
    await expect(page.locator(`[data-import-reflect="${slug}"] small`)).toHaveText("1 accepted · 1 failed try captured · order unavailable");
  }
  await page.locator("#cancelLeetcodeImportBtn").click();
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await page.locator('[data-imported-history="two-sum"]').first().click();
  await expect(page.locator("#importedLeetcodeProblemHistory")).toContainText("order unavailable");
});

test("rescan offers every missed problem at the 14-day boundary", async ({ page }) => {
  const plans = nc250.filter((plan) => !plan.premium).slice(0, 34);
  const [inside, outside] = await page.evaluate(() => [13, 14].map((offset) => {
    const day = new Date();
    day.setDate(day.getDate() - offset);
    day.setHours(12, 0, 0, 0);
    return Math.floor(day.getTime() / 1000);
  }));
  const old = solved(plans[0], 150000, outside);
  await sendScan(page, [old]);
  await save(page);
  await expect(page.locator("#leetcodeImportLogBtn")).toBeHidden();
  const recent = plans.slice(1).map((plan, index) => solved(plan, 150001 + index, inside));
  await sendScan(page, [old, ...recent]);
  await save(page);
  await page.getByRole("button", { name: "Log 33 recent problems" }).click();
  const list = page.locator(".import-reflections");
  await expect(list.locator("[data-import-reflect]")).toHaveCount(33);
  await expect(list.locator(`[data-import-reflect="${plans[0].slug}"]`)).toHaveCount(0);
  await expect(list.locator(`[data-import-reflect="${plans.at(-1).slug}"]`)).toHaveCount(1);
  const state = await readState(page);
  expect(state.sessions).toHaveLength(0);
  expect(state.problems).toHaveLength(0);
});
