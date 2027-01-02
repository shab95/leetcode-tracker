const { test, expect, chooseFrom, emptyState, readState } = require("./qa-fixture");

test.use({ seedState: { ...emptyState, problems: [{
  id: "contains-duplicate", title: "Contains Duplicate", titleSlug: "contains-duplicate", listMemberships: ["blind75"],
}] } });

test("a hard part and a small slip are separate answers, with examples, and both are saved", async ({ page, request, qaOrigin }) => {
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  const hard = page.getByRole("group", { name: "Was anything hard?" });
  await hard.locator(".multi-select-button").click();
  await expect(hard).toContainText("it already counts in your grade");
  await expect(hard.locator(".term-tip")).toHaveCount(3);
  await hard.locator(".term-tip").nth(1).hover();
  await expect(page.locator(".term-tip-card")).toContainText("merging overlapping ranges");
  await hard.getByRole("radio", { name: "Working out the exact steps" }).check();
  await expect(hard.locator(".multi-select-options")).toBeHidden();
  await expect(hard.locator(".multi-select-button")).toHaveText("Working out the exact steps");
  await page.locator("#practiceV2Slip").selectOption("syntax-api");
  await page.locator("#practiceV2SolutionQuality").selectOption("expected");
  await page.reload();
  await expect(hard.locator(".multi-select-button")).toHaveText("Working out the exact steps");
  await expect(page.locator("#practiceV2Slip")).toHaveValue("syntax-api");
  // Changing one answer keeps the other.
  await chooseFrom(page, "#practiceV2Friction", "hard-code");
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
  const state = await readState(request, qaOrigin);
  for (const entry of [state.problems[0].reviewHistory[0], state.sessions[0]]) expect(entry).toMatchObject({ friction: "hard-code", smallSlip: "syntax-api" });
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await page.getByRole("button", { name: "Open details for Contains Duplicate", exact: true }).click();
  await page.getByRole("tab", { name: "History", exact: true }).click();
  await expect(page.locator("#historyList")).toContainText("Getting the code right was hard");
  await expect(page.locator("#historyList")).toContainText("Syntax / API friction");
});
