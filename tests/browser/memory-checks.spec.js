const { test: base, expect } = require("@playwright/test");
const { chooseFrom } = require("./qa-fixture");
const { startIsolatedHosted } = require("../helpers/hosted-server");
const { skipImportTour } = require("../helpers/import-tour");
const { loadStudyCatalog } = require("../../study-catalog");
const { kindFor } = require("../../data/problem-kinds");

const { catalog } = loadStudyCatalog();
const easies = catalog.filter((plan) => !plan.extended && !plan.premium && plan.difficulty === "Easy" && kindFor(plan.slug) !== "drill");
const old = catalog.find((plan) => plan.slug === "validate-binary-search-tree");

const test = base.extend({
  memoryChecks: [true, { option: true }],
  page: async ({ page, context, memoryChecks }, use) => {
    const hosted = await startIsolatedHosted({ recommendationV4: true, memoryChecks });
    try {
      const [name, value] = (await hosted.createSession({ id: 1 })).cookie.split("=");
      await context.addCookies([{ name, value, url: hosted.appOrigin, secure: true, httpOnly: true }]);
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
      await expect(page.locator("#practiceV2BeginBtn")).toBeEnabled();
      await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
      await use(page);
      await context.unrouteAll({ behavior: "ignoreErrors" });
    } finally {
      await hosted.close();
    }
  },
});

// Nine graded reps, then an import with one solve from 2024.
async function setUp(page) {
  await page.evaluate(async (plans) => {
    // A grade is refused while an earlier save is still going out.
    const idle = async () => {
      while (document.querySelector("#saveStatus").dataset.status !== "saved" || blockTrackerMutationWhileSaving()) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
    };
    for (const plan of plans) {
      await idle();
      const { id } = addProblemFromPlan(plan);
      const result = await applyGrade(id, "green", {
        attemptContext: "practice-v2", attemptType: "new", suppressPostGradePrompt: true,
        attemptMetadata: { timeTracked: false, assistance: "none", solutionQuality: "expected" },
      });
      if (!result.ok) throw new Error(`Could not grade ${plan.slug}`);
    }
  }, easies.slice(0, 9));
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page.locator("#leetcodeImportReviewBtn")).toBeEnabled();
  await page.evaluate((plan) => {
    const history = [window.LeetcodeSessionHistory.fromApiSubmissions(plan, [
      { id: "100", timestamp: Date.parse("2024-05-07T17:00:00Z") / 1000, statusDisplay: "Accepted" },
    ])];
    window.postMessage({ source: "leetcode-progress-extension", type: "LEETCODE_PROGRESS_CAPTURED", history }, location.origin);
  }, old);
  await page.getByRole("button", { name: "Save import" }).click();
  await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
  await page.getByRole("link", { name: "Go to Practice" }).click();
}

test("an old solve comes back after nine reps and its grade is saved as a memory check", async ({ page }) => {
  await setUp(page);
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText(old.title);
  await expect(page.locator("#practiceV2Reason")).toContainText("Previously solved on LeetCode in May 2024.");
  await page.reload();
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText(old.title);
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await page.locator('[data-v2-grade="red"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await chooseFrom(page, "#practiceV2Assistance", "solution");
  await chooseFrom(page, "#practiceV2Blocker", "wrong-approach");
  await page.reload();
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
  const saved = await page.evaluate(async () => {
    const { sessionBinding } = await (await fetch("/api/me")).json();
    return (await fetch("/api/state", { headers: { "X-Tracker-Session": sessionBinding } })).json();
  });
  const problem = saved.problems.filter((item) => item.titleSlug === old.slug);
  expect(problem).toHaveLength(1);
  expect(problem[0].reviewHistory).toMatchObject([{ grade: "red", taskType: "memory-check" }]);
});

test.describe("with memory checks off", () => {
  test.use({ memoryChecks: false });
  test("the old solve stays out of the way", async ({ page }) => {
    await setUp(page);
    await expect(page.locator("#practiceV2BeginBtn")).toBeEnabled();
    await expect(page.locator("#practiceV2ReadyTitle")).not.toHaveText(old.title);
  });
});
