const { test, expect } = require("@playwright/test");
const { startIsolatedHosted } = require("../helpers/hosted-server");
const { skipImportTour } = require("../helpers/import-tour");
const { loadStudyCatalog } = require("../../study-catalog");

const catalog = loadStudyCatalog().catalog;
const nc250 = catalog.filter((plan) => plan.listMemberships?.includes("neetcode250"));

async function state(page) {
  return page.evaluate(async () => {
    const { sessionBinding } = await (await fetch("/api/me")).json();
    const response = await fetch("/api/state", { headers: { "X-Tracker-Session": sessionBinding } });
    if (!response.ok) throw new Error(`State read failed: ${response.status}`);
    return response.json();
  });
}

async function scan(page, records) {
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page.locator("#leetcodeImportReviewBtn")).toBeEnabled();
  await page.evaluate((records) => {
    const history = records.map(({ plan, id, timestamp }) => window.LeetcodeSessionHistory.fromApiSubmissions(
      { slug: plan.slug, title: plan.title, difficulty: plan.difficulty },
      [{ id: String(id), timestamp, statusDisplay: "Accepted" }],
    ));
    window.postMessage({ source: "leetcode-progress-extension", type: "LEETCODE_PROGRESS_CAPTURED", history }, location.origin);
  }, records);
  await expect(page.locator("#leetcodeImportDialog")).toBeVisible();
}

async function saveImport(page) {
  await page.getByRole("button", { name: "Save import" }).click();
  await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
  await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
}

test("hosted NC250 import, real rep and rescan preserve evidence", async ({ page, context }) => {
  const hosted = await startIsolatedHosted({ importQA: false, leetcodeImport: true, recommendationV4: true, memoryChecks: true });
  try {
    const { cookie } = await hosted.createSession({ id: 1 });
    const [name, ...value] = cookie.split("=");
    await context.addCookies([{ name, value: value.join("="), url: hosted.appOrigin, secure: true, httpOnly: true }]);
    await skipImportTour(context);
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== hosted.appOrigin) return route.abort();
      const headers = { ...await route.request().allHeaders(), "x-forwarded-proto": "https" };
      const response = await route.fetch({ url: hosted.origin + url.pathname + url.search, headers, maxRedirects: 0 });
      return route.fulfill({ response });
    });
    await page.addLocatorHandler(page.locator("#releaseNotesDialog"), (dialog) => dialog.getByRole("button", { name: "Got it" }).click());
    await page.goto(hosted.appOrigin);
    await expect(page.locator("#accountLabel")).toHaveText("invited@example.test");
    const env = await page.evaluate(async () => (await fetch("/api/env")).json());
    expect(env).toMatchObject({ isQa: false, features: { leetcodeImport: true, recommendationV4: true, memoryChecks: true, reviewedOutsidePicks: false, followUpRules: false } });
    await expect(page.locator("#practiceV2Friction [data-hard-part-hint]")).toHaveJSProperty("hidden", true);
    await expect(page.getByLabel("Practice scope")).toHaveValue("auto");

    const timestamp = Math.floor(Date.now() / 1000) - 60 * 86400;
    const records = nc250.map((plan, index) => ({ plan, id: 10000 + index, timestamp: timestamp - index * 60 }));
    await scan(page, records);
    await saveImport(page);
    await page.getByRole("link", { name: "Go to Practice" }).click();
    const title = page.locator("#practiceV2ReadyTitle");
    await expect(page.locator("#practiceV2BeginBtn")).toBeEnabled();
    const picked = (await title.innerText()).trim();
    const plan = catalog.find((item) => item.title === picked);
    expect(plan).toBeTruthy();
    expect(records.map(({ plan }) => plan.slug)).not.toContain(plan.slug);
    expect(plan.premium).toBeFalsy();
    expect(["Easy", "Medium"]).toContain(plan.difficulty);
    await expect(page.locator("#practiceV2Difficulty")).toHaveText(plan.difficulty);
    await expect(page.locator("#practiceV2Reason")).toBeVisible();
    await expect(page.locator("#practiceV2Reason")).not.toBeEmpty();
    const imported = await state(page);
    expect(imported.leetcodeImportHistory).toHaveLength(nc250.length);
    expect(imported.sessions).toHaveLength(0);

    await page.locator("#practiceV2BeginBtn").click();
    await expect(page.locator("#practiceV2AttemptTitle")).toHaveText(picked);
    await page.getByRole("button", { name: "I finished the attempt" }).click();
    await page.locator('[data-v2-grade="green"]').click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.locator("#practiceV2SolutionQuality").selectOption("expected");
    await page.locator("#practiceV2Note").fill("Synthetic hosted journey rep");
    await page.getByRole("button", { name: "Save rep" }).click();
    await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
    await expect(page.locator("#practiceV2CompleteEvidence")).toBeVisible();
    await expect(page.locator("#practiceV2CompleteEvidence")).not.toBeEmpty();
    await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
    const graded = await state(page);
    expect(graded.sessions).toMatchObject([{ title: picked, grade: "green" }]);
    expect(graded.problems.find((problem) => problem.titleSlug === plan.slug).reviewHistory).toHaveLength(1);

    await scan(page, records);
    await expect(page.locator("#leetcodeImportPreview")).toContainText(`No new submissions in this scan. ${nc250.length} already saved.`);
    await saveImport(page);
    const rescanned = await state(page);
    expect(rescanned.sessions).toEqual(graded.sessions);
    expect(rescanned.problems).toEqual(graded.problems);
    expect(rescanned.leetcodeImportHistory.flatMap((entry) => entry.submissions)).toHaveLength(nc250.length);
    await page.reload();
    const reloaded = await state(page);
    expect(reloaded.sessions).toEqual(graded.sessions);
    expect(reloaded.problems).toEqual(graded.problems);
    expect(reloaded.leetcodeImportHistory).toEqual(rescanned.leetcodeImportHistory);
    await page.getByRole("link", { name: "Library", exact: true }).click();
    await page.locator("#listFilter").selectOption("leetcode");
    await page.getByRole("searchbox", { name: "Search" }).fill(picked);
    await page.getByRole("button", { name: `Open details for ${picked}`, exact: true }).click();
    await page.getByRole("tab", { name: "History" }).click();
    await expect(page.locator("#historyList")).toContainText("Synthetic hosted journey rep");
    await expect(page.locator("#historyList .history-row")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "View saved history" }).click();
    await page.getByRole("button", { name: "Remove imported history" }).click();
    await expect(page.locator("#leetcodeImportRemoveConfirm")).toContainText("Reps you logged here, grades, reviews and goals stay.");
    await page.locator("#confirmRemoveLeetcodeHistoryBtn").click();
    await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
    await expect(page.locator("#leetcodeImportStatus")).toHaveText("Imported history removed.");
    await page.reload();
    const removed = await state(page);
    expect(removed.leetcodeImportHistory).toEqual([]);
    expect(removed.sessions).toEqual(graded.sessions);
    // A subsequent state write normalizes absent backfilled flags to false.
    const normalized = (problems) => problems.map((problem) => ({ ...problem,
      reviewHistory: problem.reviewHistory.map((entry) => ({ ...entry, backfilled: entry.backfilled ?? false })),
    }));
    expect(normalized(removed.problems)).toEqual(normalized(graded.problems));
  } finally {
    await context.unrouteAll({ behavior: "ignoreErrors" });
    await hosted.close();
  }
});
