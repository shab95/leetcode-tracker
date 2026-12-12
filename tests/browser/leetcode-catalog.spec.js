const { test, expect, readState } = require("./qa-fixture");

test("All LeetCode lists the full catalog in pages and logs a first attempt on a non-list problem", async ({ page, request, qaOrigin }) => {
  await page.getByRole("link", { name: "Library", exact: true }).click();
  const filter = page.locator("#listFilter");
  if (!(await filter.isVisible())) await page.getByRole("button", { name: "More filters" }).click();
  await filter.selectOption("leetcode");
  await expect(page.locator("#resultCount")).toHaveText(/^3\d{3} problems$/);
  // 100 rows plus the "Show more" row.
  await expect(page.locator("#problemRows tr")).toHaveCount(101);
  await page.getByRole("button", { name: "Show 100 more" }).click();
  await expect(page.locator("#problemRows tr")).toHaveCount(201);

  await page.locator("#searchInput").fill("fizz buzz");
  await expect(page.locator("#resultCount")).toHaveText("1 problem");
  const row = page.locator("#problemRows tr", { hasText: "Fizz Buzz" });
  await expect(row).toContainText("Easy");
  await expect(row.getByRole("link", { name: /Open on LeetCode/ })).toHaveAttribute("href", "https://leetcode.com/problems/fizz-buzz/");
  await row.getByRole("button", { name: "Log attempt for Fizz Buzz" }).click();
  await expect(page.locator("#backfillDialog")).toBeVisible();
  await page.locator("#backfillGrade").selectOption("green").catch(() => {});
  await page.locator("#backfillForm button[type=submit]").click();
  await expect(page.locator("#backfillDialog")).toBeHidden();
  const state = await readState(request, qaOrigin);
  const saved = state.problems.find((problem) => problem.titleSlug === "fizz-buzz");
  expect(saved).toBeTruthy();
  expect(saved.difficulty).toBe("Easy");
  expect(saved.reviewHistory).toHaveLength(1);
});

test("the LeetCode Premium setting shows premium problems in All LeetCode and saves with the profile", async ({ page, request, qaOrigin }) => {
  await page.getByRole("link", { name: "Library", exact: true }).click();
  const filter = page.locator("#listFilter");
  if (!(await filter.isVisible())) await page.getByRole("button", { name: "More filters" }).click();
  await filter.selectOption("leetcode");
  await page.locator("#searchInput").fill("walls and gates");
  await expect(page.locator("#resultCount")).toHaveText("0 problems");
  const before = Number((await page.locator("#resultCount").textContent()).match(/\d+/)[0]);

  await page.getByRole("link", { name: "Settings", exact: true }).click();
  const toggle = page.getByRole("checkbox", { name: "I have LeetCode Premium" });
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await expect(page.locator("#leetcodePremiumStatus")).toContainText("can be picked");
  await expect.poll(async () => (await readState(request, qaOrigin)).trainingProfile?.leetcodePremium).toBe(true);

  await page.getByRole("link", { name: "Library", exact: true }).click();
  if (!(await filter.isVisible())) await page.getByRole("button", { name: "More filters" }).click();
  await filter.selectOption("leetcode");
  await page.locator("#searchInput").fill("walls and gates");
  await page.locator("#searchInput").dispatchEvent("input");
  const row = page.locator("#problemRows tr", { hasText: "Walls and Gates" });
  await expect(row).toContainText("Premium");
  expect(before).toBe(0);
});
