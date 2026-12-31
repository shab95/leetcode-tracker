const { test: base, expect } = require("@playwright/test");
const path = require("node:path");
const { startIsolatedHosted } = require("../helpers/hosted-server");
const { skipImportTour } = require("../helpers/import-tour");
const { loadStudyCatalog } = require("../../study-catalog");

// Runs with production settings (QA mode off, imports and v4 on). Set IMPORT_TEST_QA=1 for QA mode.
const test = base.extend({
  page: async ({ page, context }, use) => {
    const hosted = await startIsolatedHosted({ importQA: process.env.IMPORT_TEST_QA === "1", recommendationV4: true });
    try {
      const { cookie } = await hosted.createSession({ id: 1 });
      const [name, value] = cookie.split("=");
      await context.addCookies([{ name, value, url: hosted.appOrigin, secure: true, httpOnly: true }]);
      await skipImportTour(context);
      await context.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== hosted.appOrigin) return route.abort();
        // The proxy's pooled connection can race the temporary server's idle close
        // during a reload. Use a fresh local connection, including for writes.
        const headers = { ...await route.request().allHeaders(), "x-forwarded-proto": "https", connection: "close" };
        const response = await route.fetch({ url: hosted.origin + url.pathname + url.search, headers, maxRedirects: 0 });
        return route.fulfill({ response });
      });
      await page.goto(hosted.appOrigin);
      await expect(page.locator("#accountLabel")).toHaveText("invited@example.test");
      await expect(page.locator("#practiceV2ReadyTitle")).toHaveText("Two Sum");
      await expect(page.locator("#practiceV2BeginBtn")).toBeEnabled();
      await use(page);
    } finally {
      await hosted.close();
    }
  },
});

async function readState(page) {
  return page.evaluate(async () => {
    const { sessionBinding } = await (await fetch("/api/me")).json();
    const response = await fetch("/api/state", { headers: { "X-Tracker-Session": sessionBinding } });
    if (!response.ok) throw new Error(`Could not read hosted state (${response.status})`);
    return response.json();
  });
}

const problems = [
  { slug: "two-sum", title: "Two Sum", difficulty: "Easy" },
  { slug: "contains-duplicate", title: "Contains Duplicate", difficulty: "Easy" },
  { slug: "valid-anagram", title: "Valid Anagram", difficulty: "Easy" },
  { slug: "group-anagrams", title: "Group Anagrams", difficulty: "Medium" },
];

const yesterday = () => Math.floor(Date.now() / 1000) - 86400;

async function openScan(page, timestamp = yesterday()) {
  await openScanRecords(page, problems.map((problem, index) => ({ problem, timestamp: timestamp - index * 3600 })));
}

async function openScanRecords(page, records) {
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page.locator("#leetcodeImportReviewBtn")).toBeEnabled();
  await page.evaluate((records) => {
    const history = records.map(({ problem, timestamp }, index) => window.LeetcodeSessionHistory.fromApiSubmissions(problem, [
      { id: String(100 + index), timestamp, statusDisplay: "Accepted" },
    ]));
    window.postMessage({ source: "leetcode-progress-extension", type: "LEETCODE_PROGRESS_CAPTURED", history }, location.origin);
  }, records);
  await expect(page.locator("#leetcodeImportDialog")).toBeVisible();
}

async function saveAndReturn(page) {
  await page.getByRole("button", { name: "Save import" }).click();
  await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
  await page.getByRole("link", { name: "Go to Practice" }).click();
}

async function proof(page, name) {
  if (process.env.QA_PROOF_DIR) {
    await page.screenshot({ path: path.join(process.env.QA_PROOF_DIR, name + ".png"), fullPage: false, animations: "disabled" });
  }
}

test("a recent scan replaces the ready Easy with a new Medium and a rescan keeps that pick", async ({ page }) => {
  const initial = await readState(page);
  const timestamp = yesterday();
  await proof(page, "before-import");
  await openScan(page, timestamp);
  await expect(page.locator(".import-impact")).toHaveText("Next pick after you save: Top K Frequent Elements · Medium");
  await proof(page, "first-preview");
  if (process.env.QA_PROOF_DIR) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(process.env.QA_PROOF_DIR, "mobile-first-preview.png"), animations: "disabled" });
    await page.setViewportSize({ width: 1280, height: 720 });
  }
  await page.getByRole("button", { name: "Save import" }).click();
  await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
  await expect(page.locator("#leetcodeImportPracticeLink")).toHaveClass(/primary-btn/);
  await proof(page, "first-saved");
  if (process.env.QA_PROOF_DIR) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(process.env.QA_PROOF_DIR, "mobile-first-saved.png"), fullPage: true, animations: "disabled" });
    await page.emulateMedia({ colorScheme: "dark" });
    await page.screenshot({ path: path.join(process.env.QA_PROOF_DIR, "mobile-first-saved-dark.png"), fullPage: true, animations: "disabled" });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.screenshot({ path: path.join(process.env.QA_PROOF_DIR, "desktop-first-saved-dark.png"), fullPage: true, animations: "disabled" });
    await page.emulateMedia({ colorScheme: "light" });
  }
  await page.getByRole("link", { name: "Go to Practice" }).click();
  await expect(page.locator("#practiceV2Difficulty")).toHaveText("Medium");
  await expect(page.locator("#practiceV2BeginBtn")).toBeVisible();
  const title = await page.locator("#practiceV2ReadyTitle").innerText();
  expect(problems.map((problem) => problem.title)).not.toContain(title);
  await proof(page, "after-import");

  await openScan(page, timestamp);
  await expect(page.locator("#leetcodeImportPreview")).toContainText("No new submissions in this scan.");
  await proof(page, "rescan-review");
  if (process.env.QA_PROOF_DIR) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(process.env.QA_PROOF_DIR, "mobile-rescan-review.png"), animations: "disabled" });
    await page.setViewportSize({ width: 1280, height: 720 });
  }
  await saveAndReturn(page);
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText(title);
  await proof(page, "after-rescan");
  await page.reload();
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText(title);
  await expect(page.locator("#practiceV2BeginBtn")).toBeVisible();
  const saved = await readState(page);
  expect(saved.leetcodeImportHistory).toHaveLength(4);
  expect(saved.leetcodeImportHistory.flatMap((entry) => entry.submissions)).toHaveLength(4);
  expect(saved.problems).toEqual(initial.problems);
  expect(saved.sessions).toEqual(initial.sessions);
});

test("rescanning 30 same-day grades and two ungraded titles preserves every untimed rep", async ({ page }) => {
  const { catalog } = loadStudyCatalog();
  const now = new Date();
  await page.clock.setFixedTime(now);
  const timestamp = Math.floor(now.getTime() / 1000);
  const older = catalog.slice(0, 20).map((problem) => ({ problem, timestamp: timestamp - 60 * 86400 }));
  await openScanRecords(page, older);
  await saveAndReturn(page);

  const graded = catalog.slice(20, 50).map((plan, index) => ({ plan, grade: ["green", "yellow", "red"][index % 3] }));
  await page.evaluate(async (graded) => {
    for (const { plan, grade } of graded) {
      const { id } = addProblemFromPlan(plan);
      const result = await applyGrade(id, grade, {
        attemptContext: "practice-v2", attemptType: "new", suppressPostGradePrompt: true,
        attemptMetadata: { timeTracked: false, timingSource: "untracked" },
      });
      if (!result.ok) throw new Error(`Could not grade ${plan.slug}`);
    }
  }, graded);
  const before = await readState(page);
  expect(before.leetcodeImportHistory).toHaveLength(20);
  expect(before.problems).toHaveLength(30);
  expect(before.sessions).toHaveLength(30);
  for (const { plan, grade } of graded) {
    const problem = before.problems.find((item) => item.titleSlug === plan.slug);
    expect(problem.reviewHistory).toMatchObject([{ grade, timeTracked: false, timingSource: "untracked" }]);
  }

  const ungraded = catalog.slice(50, 52);
  const recent = [...graded.map(({ plan }) => plan), ...ungraded];
  const records = [...older, ...recent.map((problem) => ({ problem, timestamp }))];
  const preview = page.locator("#leetcodeImportPreview");
  await openScanRecords(page, records);
  await expect(preview).toContainText("32 new submissions. 20 already saved.");
  await proof(page, "overlap-review");
  await saveAndReturn(page);
  const saved = await readState(page);
  expect(saved.problems).toEqual(before.problems);
  expect(saved.sessions).toEqual(before.sessions);
  expect(saved.leetcodeImportHistory).toHaveLength(52);
  expect(saved.leetcodeImportHistory.flatMap((entry) => entry.submissions)).toHaveLength(52);
  const title = await page.locator("#practiceV2ReadyTitle").innerText();
  await proof(page, "after-overlap");

  await openScanRecords(page, records);
  await expect(preview).toContainText("No new submissions in this scan. 52 already saved.");
  await proof(page, "overlap-rescan");
  await saveAndReturn(page);
  await page.reload();
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText(title);
  const repeated = await readState(page);
  expect(repeated.problems).toEqual(before.problems);
  expect(repeated.sessions).toEqual(before.sessions);
  expect(repeated.leetcodeImportHistory).toEqual(saved.leetcodeImportHistory);
});

test("a failed save leaves the ready pick and tracker history unchanged", async ({ page }) => {
  const initial = await readState(page);
  await openScan(page);
  await page.route("**/api/state", (route) => route.request().method() === "POST"
    ? route.fulfill({ status: 503 }) : route.fallback());
  await page.getByRole("button", { name: "Save import" }).click();
  await expect(page.locator("#leetcodeImportError")).toContainText("Could not save the import");
  await proof(page, "import-save-error");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("link", { name: "Practice", exact: true }).click();
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText("Two Sum");
  await expect(page.locator("#firstPracticeImportBtn")).toBeVisible();
  await expect(page.locator("#practiceV2BeginBtn")).toBeVisible();
  expect(await readState(page)).toEqual(initial);
});

test("saving a scan in the same tab keeps an active Two Sum rep gradable", async ({ page }) => {
  await page.locator("#practiceV2BeginBtn").click();
  await expect(page.locator("#practiceV2AttemptTitle")).toHaveText("Two Sum");
  const timestamp = yesterday();
  await openScan(page, timestamp);
  await saveAndReturn(page);
  await expect(page.locator("#practiceV2AttemptTitle")).toBeVisible();
  await expect(page.locator("#practiceV2AttemptTitle")).toHaveText("Two Sum");
  await expect(page.locator("#practiceV2StaleBanner")).toBeHidden();
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.locator("#practiceV2SolutionQuality").selectOption("expected");
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
  const saved = await readState(page);
  expect(saved.sessions).toMatchObject([{ title: "Two Sum", grade: "green" }]);
  expect(saved.leetcodeImportHistory).toHaveLength(4);
  await proof(page, "graded-after-import");

  await openScan(page, timestamp);
  await saveAndReturn(page);
  const rescanned = await readState(page);
  expect(rescanned.sessions).toEqual(saved.sessions);
  expect(rescanned.problems).toEqual(saved.problems);
});

test("a saved problem can be graded once from the optional prompt, with no assumed result", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const timestamp = yesterday();
  await openScanRecords(page, [{ problem: problems[0], timestamp }]);
  await page.locator("#applyLeetcodeImportBtn").click();
  await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
  await page.locator("#leetcodeImportReviewBtn").click();
  await proof(page, "optional-reflection");
  await page.locator('[data-import-reflect="two-sum"]').click();
  const saved = await readState(page);
  expect(saved.sessions).toHaveLength(0);
  await expect(page.locator("#backfillDate")).toHaveValue(saved.leetcodeImportHistory[0].lastSubmitted);
  await expect(page.locator("#backfillGrade")).toHaveValue("");
  await page.locator("#backfillGrade").selectOption("red");
  await page.locator("#backfillSaveBtn").click();
  await expect(page.locator("#leetcodeImportDialog")).toBeVisible();
  await expect(page.locator("[data-import-reflect]")).toHaveCount(0);
  const graded = await readState(page);
  expect(graded.problems[0].reviewHistory).toMatchObject([{ grade: "red" }]);
  expect(graded.leetcodeImportHistory).toEqual(saved.leetcodeImportHistory);
});

test("an extension tab waits for an active rep in the original tab", async ({ page, context }) => {
  await page.locator("#practiceV2BeginBtn").click();
  await expect(page.locator("#practiceV2AttemptTitle")).toBeVisible();
  const review = await context.newPage();
  await review.goto(page.url());
  await expect(review.locator("#accountLabel")).toHaveText("invited@example.test");
  await openScan(review);
  await review.locator("#applyLeetcodeImportBtn").click();
  await expect(review.locator("#leetcodeImportError")).toContainText("rep open in another Solve tab. Finish it there");
  await proof(review, "other-tab");
  expect((await readState(page)).leetcodeImportHistory || []).toEqual([]);
  await expect(page.locator("#practiceV2StaleBanner")).toBeHidden();
  // Closing that tab is the way out the message offers.
  await page.close();
  await review.locator("#applyLeetcodeImportBtn").click();
  await expect(review.locator("#leetcodeImportDialog")).toBeHidden();
  await expect(review.locator("#leetcodeImportPracticeLink")).toBeFocused();
  expect((await readState(review)).leetcodeImportHistory).toHaveLength(4);
});

test("a slow import cannot be dismissed mid-write", async ({ page }) => {
  await openScan(page);
  let release;
  const wait = new Promise((resolve) => { release = resolve; });
  await page.route("**/api/state", async (route) => {
    if (route.request().method() === "POST") await wait;
    return route.fallback();
  });
  const sending = page.waitForRequest((request) => request.url().endsWith("/api/state") && request.method() === "POST");
  await page.locator("#applyLeetcodeImportBtn").click();
  await sending;
  try {
    await page.keyboard.press("Escape");
    await expect(page.locator("#leetcodeImportDialog")).toBeVisible();
    await expect(page.locator("#closeLeetcodeImportDialogBtn")).toBeDisabled();
    await expect(page.locator("#cancelLeetcodeImportBtn")).toBeDisabled();
  } finally {
    release();
  }
  await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
  expect((await readState(page)).leetcodeImportHistory).toHaveLength(4);
});

test("an optional reflection cannot interrupt a rep that started in another tab", async ({ page, context }) => {
  await openScan(page);
  await saveAndReturn(page);
  const review = await context.newPage();
  await review.goto(new URL("/settings", page.url()).href);
  await review.getByRole("button", { name: "View saved history" }).click();
  await review.locator(".import-reflections summary").click();
  await review.locator('[data-import-reflect="two-sum"]').click();
  await review.locator("#backfillGrade").selectOption("red");
  await page.locator("#practiceV2BeginBtn").click();
  await expect(page.locator("#practiceV2AttemptTitle")).toBeVisible();
  const before = await readState(page);
  await review.locator("#backfillSaveBtn").click();
  await expect(review.locator("#backfillError")).toContainText("rep in your other tab");
  expect(await readState(page)).toEqual(before);
});

test("Practice offers every eligible problem from 14 calendar days through a single optional list", async ({ page }) => {
  const { catalog } = loadStudyCatalog();
  const records = await page.evaluate((plans) => plans.map((problem, index) => {
    const day = new Date();
    day.setDate(day.getDate() - (index < 7 ? index : index + 6));
    day.setHours(0, 0, 0, 0);
    return { problem, timestamp: day.getTime() / 1000 };
  }), catalog.filter((plan) => !plan.premium).slice(0, 9));
  await openScanRecords(page, records);
  await saveAndReturn(page);
  await page.locator("#recentImportHistoryBtn").click();
  const list = page.locator(".import-reflections");
  await expect(list.locator("summary")).toContainText("8 problems");
  await list.locator("summary").click();
  await expect(list.locator("[data-import-reflect]")).toHaveCount(8);
  await expect(list.locator('[data-import-reflect="' + records[7].problem.slug + '"]')).toBeVisible();
  await expect(list.locator('[data-import-reflect="' + records[8].problem.slug + '"]')).toHaveCount(0);
  await proof(page, "all-recent");
  await list.locator("[data-import-reflect]").last().click();
  await page.locator("#backfillGrade").selectOption("red");
  await page.locator("#backfillSaveBtn").click();
  await expect(list.locator("[data-import-reflect]")).toHaveCount(7);
  await expect(list.locator("[data-import-reflect]").last()).toBeVisible();
});

test("an overnight import makes no promise about yesterday’s cached pick", async ({ page }) => {
  const tomorrow = new Date(Date.now() + 86400000);
  await page.clock.setFixedTime(tomorrow);
  await openScan(page);
  await expect(page.locator(".import-impact")).toContainText("will use this history");
  await expect(page.locator(".import-impact")).not.toContainText("stays the same");
  await proof(page, "deferred");
});

test("a returning pick shows the month it was solved even when it is over a year old", async ({ page }) => {
  const { catalog } = loadStudyCatalog();
  const timestamp = Date.parse("2025-11-07T17:00:00Z") / 1000;
  // Only someone who has solved everything on offer gets a solved problem first.
  const records = catalog.filter((plan) => !plan.premium).map((problem) => ({ problem, timestamp }));
  await openScanRecords(page, records);
  await saveAndReturn(page);
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText("Group Anagrams");
  await expect(page.locator("#practiceV2Reason")).toBeVisible();
  await expect(page.locator("#practiceV2Reason")).toContainText("Previously solved on LeetCode in November 2025.");
  await proof(page, "old-solve");
  await page.reload();
  await expect(page.locator("#practiceV2Reason")).toContainText("November 2025");
  expect((await readState(page)).sessions).toHaveLength(0);
});

test("grading Trees keeps an imported Arrays Medium available in the preview and after reload", async ({ page }) => {
  const tree = loadStudyCatalog().catalog.find((plan) => plan.slug === "invert-binary-tree");
  // The first load saves the account; a grade is refused until that finishes.
  await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
  await page.evaluate(async (plan) => {
    // The app's own buttons wait for a save that is still running too.
    await earlierSavesDone();
    const { id } = addProblemFromPlan(plan);
    const result = await applyGrade(id, "green", {
      attemptContext: "practice-v2", attemptType: "new", suppressPostGradePrompt: true,
      attemptMetadata: { timeTracked: false, assistance: "none", solutionQuality: "expected" },
    });
    if (!result.ok) throw new Error("Could not save the Trees rep");
  }, tree);
  const before = await readState(page);
  expect(before.sessions).toHaveLength(1);
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText("Two Sum");
  await openScan(page);
  await expect(page.locator(".import-impact")).toContainText("Top K Frequent Elements");
  await proof(page, "trees-grade-arrays-preview");
  await saveAndReturn(page);
  await page.reload();
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText("Top K Frequent Elements");
  await expect(page.locator("#practiceV2Difficulty")).toHaveText("Medium");
  const after = await readState(page);
  expect(after.sessions).toEqual(before.sessions);
  expect(after.problems).toEqual(before.problems);
  const releaseNotes = page.locator("#releaseNotesDialog");
  if (await releaseNotes.isVisible()) await releaseNotes.getByRole("button", { name: "Got it" }).click();
  await expect(page.locator("#practiceV2BeginBtn")).toBeEnabled();
  await proof(page, "trees-grade-arrays-practice");
});

test("a date-only record next to a graded rep is not offered as a missed rep", async ({ page }) => {
  const plans = loadStudyCatalog().catalog.filter((plan) => ["two-sum", "valid-anagram"].includes(plan.slug));
  await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
  const day = await page.evaluate(async (plan) => {
    await earlierSavesDone();
    const { id } = addProblemFromPlan(plan);
    const result = await applyGrade(id, "green", {
      attemptContext: "practice-v2", attemptType: "new", suppressPostGradePrompt: true,
      attemptMetadata: { timeTracked: false, assistance: "none", solutionQuality: "expected" },
    });
    if (!result.ok) throw new Error("Could not save the rep");
    const problem = problems.find((item) => item.id === id);
    const yesterday = toIsoDate(addDays(new Date(), -1));
    problem.reviewHistory.forEach((entry) => { entry.date = yesterday; delete entry.occurredAt; delete entry.createdAt; });
    return toIsoDate(new Date());
  }, plans.find((plan) => plan.slug === "two-sum"));
  await page.evaluate(({ plans, day }) => {
    trackerStateExtras = { ...trackerStateExtras, leetcodeImportHistory: plans.map((plan) => window.LeetcodeSessionHistory.fromDetails(
      { slug: plan.slug, title: plan.title, reportedSubmissions: 1 }, [{ date: day, accepted: true }], { complete: true })) };
    openLeetcodeImportReview();
  }, { plans, day });
  const review = page.locator("#leetcodeImportPreview");
  expect(await page.evaluate(() => Object.values(importProfiles(getLeetcodeHistory())).map(({ status }) => status).sort())).toEqual(["external", "unclear"]);
  await expect(review.locator('[data-import-reflect="valid-anagram"]')).toBeVisible();
  await expect(review.locator('[data-import-reflect="two-sum"]')).toHaveCount(0);
  await proof(page, "probably-graded");
});

test("a malformed JSON backup leaves hosted data intact and allows another file", async ({ page }) => {
  const before = await readState(page);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  const message = page.waitForEvent("dialog");
  await page.locator("#jsonImportInput").setInputFiles({ name: "invalid.json", mimeType: "application/json", buffer: Buffer.from("{invalid") });
  const dialog = await message;
  expect(dialog.message()).toBe("That JSON file does not look like a tracker export.");
  await dialog.accept();
  await expect(page.locator("#jsonImportInput")).toHaveValue("");
  expect(await readState(page)).toEqual(before);
});

test("Save import pressed during a slow save goes through when that save finishes", async ({ page }) => {
  await openScanRecords(page, [{ problem: problems[0], timestamp: yesterday() }]);
  // Stands in for an earlier save that is still going out.
  await page.evaluate(() => { enqueueRemoteSave(() => new Promise((resolve) => { window.finishEarlierSave = resolve; })); });
  await page.locator("#applyLeetcodeImportBtn").click();
  await expect(page.locator("#applyLeetcodeImportBtn")).toBeDisabled();
  await expect(page.locator("#leetcodeImportDialog")).toBeVisible();
  await page.evaluate(() => window.finishEarlierSave());
  await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
  expect((await readState(page)).leetcodeImportHistory).toHaveLength(1);
});

test("an import whose reply was lost can be saved again without a duplicate", async ({ page }) => {
  await openScanRecords(page, [{ problem: problems[0], timestamp: yesterday() }]);
  // The write happens, then the page never hears back, and the next read fails too.
  await page.evaluate(() => {
    const realFetch = window.fetch;
    let step = 0;
    window.fetch = async (input, options) => {
      const isState = new URL(input, location.origin).pathname === "/api/state";
      if (isState && step === 0 && options?.method === "POST") {
        await realFetch(input, options);
        step = 1;
        throw new TypeError("Failed to fetch");
      }
      if (isState && step === 1) {
        step = 2;
        throw new TypeError("Failed to fetch");
      }
      return realFetch(input, options);
    };
  });
  await page.locator("#applyLeetcodeImportBtn").click();
  await expect(page.locator("#leetcodeImportDialog")).toContainText("couldn’t confirm that the import was saved");
  const { revision, leetcodeImportHistory } = await readState(page);
  expect(leetcodeImportHistory).toHaveLength(1);
  await page.locator("#applyLeetcodeImportBtn").click();
  await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
  const after = await readState(page);
  expect(after.leetcodeImportHistory).toHaveLength(1);
  expect(after.revision).toBe(revision + 1);
});
