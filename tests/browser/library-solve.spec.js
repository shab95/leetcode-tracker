const { test, expect, emptyState, readState } = require("./qa-fixture");

const url = (slug) => `https://leetcode.com/problems/${slug}/`;
// Solved cleanly two days ago, so Practice wouldn't offer it for a long time.
const recent = {
  id: "my-3sum", title: "3Sum", titleSlug: "3sum", url: url("3sum"), topic: "Two Pointers", difficulty: "Medium",
  status: "review", stage: 2, completionCount: 1, nextReview: "2027-02-01", notes: "Skip duplicates.",
  reviewHistory: [{ id: "first", attemptId: "first", grade: "green", date: "2026-12-03", assistance: "none", gradingVersion: 2, solutionQuality: "expected", note: "Went well." }],
};
const custom = { id: "mine", title: "My Unlisted Exercise", titleSlug: "my-unlisted-exercise", topic: "General", difficulty: "Easy", status: "todo" };

test.use({
  seedState: { ...emptyState, problems: [recent, custom] },
  serverEnv: { FEATURE_RECOMMENDATION_V4: "true" },
});

const attempting = (page) => page.locator('[data-v2-state="attempting"]');
const runtime = (page) => page.evaluate(() => ({ phase: practiceV2Runtime.phase, title: practiceV2Runtime.recommendation?.public?.title || "" }));

async function openLibrary(page, search, list = "neetcode250") {
  await page.getByRole("link", { name: "Library", exact: true }).click();
  const filter = page.locator("#listFilter");
  if (!(await filter.isVisible())) await page.getByRole("button", { name: "More filters" }).click();
  await filter.selectOption(list);
  await page.locator("#searchInput").fill(search);
}

async function expectStarted(page, title) {
  await expect(attempting(page)).toBeVisible();
  await expect(page.locator("#practiceV2AttemptTitle")).toHaveText(title);
}

async function finishCleanly(page) {
  await page.evaluate(() => movePracticeV2("finish"));
  await page.locator('[data-v2-grade="green"]').click();
  await page.locator("#practiceV2ContinueGradeBtn").click();
  await expect(page.locator(".practice-feedback-main")).toBeHidden();
  await page.locator("#practiceV2SolutionQuality").selectOption("expected");
  await page.locator("#practiceV2SaveBtn").click();
  await expect(page.locator('[data-v2-state="completed"]')).toBeVisible();
}

test("a problem that isn't due opens from Library, survives a reload and counts as a rep", async ({ page, request, qaOrigin }) => {
  await openLibrary(page, "3sum");
  await page.getByRole("button", { name: "Open details for 3Sum", exact: true }).click();
  const view = page.getByRole("dialog", { name: "3Sum" });
  await expect(view.getByRole("button", { name: "Solve", exact: true })).toBeFocused();
  await expect(view.getByRole("tab", { name: "History" })).toHaveAttribute("aria-selected", "true");
  await expect(view.locator("#historyList")).toContainText("Went well.");
  await expect(view.getByRole("button", { name: "Save", exact: true })).toBeHidden();
  await view.getByRole("button", { name: "Solve", exact: true }).click();
  await expect(view).toBeHidden();
  await expectStarted(page, "3Sum");

  await page.reload();
  await expectStarted(page, "3Sum");
  await finishCleanly(page);
  const saved = (await readState(request, qaOrigin)).problems.find((item) => item.id === "my-3sum");
  expect(saved.reviewHistory).toHaveLength(2);
  expect(saved.reviewHistory.at(-1)).toMatchObject({ grade: "green", attemptContext: "practice-v2", taskType: "retention" });
  const undo = page.locator("#practiceV2UndoBtn");
  await undo.click();
  await expect(page.locator('[data-v2-state="reflecting"]')).toBeVisible();
  expect((await runtime(page)).title).toBe("3Sum");
});

for (const [name, title, search, list, slug] of [
  ["a study-list problem never tried", "Alien Dictionary", "alien dictionary", "neetcode250", "alien-dictionary"],
  ["a problem outside every study list", "Fizz Buzz", "fizz buzz", "leetcode", "fizz-buzz"],
  ["a problem the user added", "My Unlisted Exercise", "unlisted", "other", "my-unlisted-exercise"],
]) {
  test(`${name} can be solved straight from its row`, async ({ page, request, qaOrigin }) => {
    await openLibrary(page, search, list);
    await page.getByRole("button", { name: `Solve ${title}`, exact: true }).click();
    await expectStarted(page, title);
    await page.reload();
    await expectStarted(page, title);
    await finishCleanly(page);
    const saved = (await readState(request, qaOrigin)).problems.filter((item) => item.titleSlug === slug);
    expect(saved).toHaveLength(1);
    expect(saved[0].reviewHistory).toHaveLength(1);
  });
}

test("a problem never tried opens too, with only what applies", async ({ page }) => {
  await openLibrary(page, "alien dictionary");
  await page.getByRole("button", { name: "Open details for Alien Dictionary", exact: true }).click();
  const view = page.getByRole("dialog", { name: "Alien Dictionary" });
  await expect(view).toContainText("You haven’t tried this one here yet.");
  await expect(view.getByRole("tab")).toHaveCount(0);
  await view.getByRole("button", { name: "Log past attempt" }).click();
  await expect(page.locator("#backfillDialog")).toContainText("Alien Dictionary");
});

test("canceling gives Practice its own pick back, and another rep isn't dropped", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Begin rep" })).toBeEnabled();
  const before = await runtime(page);
  await openLibrary(page, "3sum");
  await page.getByRole("button", { name: "Solve 3Sum", exact: true }).click();
  await expectStarted(page, "3Sum");

  await openLibrary(page, "4sum");
  await page.getByRole("button", { name: "Solve 4Sum", exact: true }).click();
  const view = page.getByRole("dialog", { name: "4Sum" });
  await expect(view).toContainText("You’re still working on 3Sum.");
  await view.getByRole("button", { name: "Go to your current rep" }).click();
  await expectStarted(page, "3Sum");

  await page.evaluate(() => movePracticeV2("cancel"));
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText(before.title);
});

test("a start that can't be saved says so and keeps the pick", async ({ page }) => {
  const before = await runtime(page);
  await openLibrary(page, "3sum");
  await page.route("**/api/state", (route) => (route.request().method() === "GET" ? route.continue() : route.fulfill({ status: 500, body: "{}" })));
  await page.getByRole("button", { name: "Open details for 3Sum", exact: true }).click();
  const view = page.getByRole("dialog", { name: "3Sum" });
  await view.getByRole("button", { name: "Solve", exact: true }).click();
  await expect(view.locator("#problemDialogStatus")).toBeVisible();
  await expect(view.getByRole("button", { name: "Solve", exact: true })).toBeEnabled();
  expect(await runtime(page)).toEqual({ phase: "ready", title: before.title });
});

test("notes typed before Solve are saved", async ({ page, request, qaOrigin }) => {
  await openLibrary(page, "3sum");
  await page.getByRole("button", { name: "Open details for 3Sum", exact: true }).click();
  await page.getByRole("tab", { name: "Notes" }).click();
  await page.getByLabel("Notes / gotchas").fill("Sort first.");
  await page.locator("#problemSolveBtn").click();
  await expectStarted(page, "3Sum");
  expect((await readState(request, qaOrigin)).problems.find((item) => item.id === "my-3sum").notes).toBe("Sort first.");
});

test("rows and the problem view fit a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openLibrary(page, "3sum");
  await page.getByRole("button", { name: "Open details for 3Sum", exact: true }).click();
  const overflow = await page.evaluate(() => [document.documentElement, document.querySelector("#problemForm")].map((node) => node.scrollWidth - node.clientWidth));
  expect(Math.max(...overflow)).toBeLessThanOrEqual(0);
});
