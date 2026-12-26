const { test, expect, chooseFrom, emptyState, readState } = require("./qa-fixture");
const { loadStudyCatalog } = require("../../study-catalog.js");

// Every Tries problem on the study lists is done, so Practice reaches past them into the full catalog.
const { catalog } = loadStudyCatalog();
const TITLE = "Maximum XOR of Two Numbers in an Array";
const outside = catalog.find((plan) => plan.title === TITLE);
const solved = catalog.filter((plan) => !plan.extended
  || (plan.topic === outside.topic && plan.popularityRank < outside.popularityRank));
const problems = solved.map((plan, index) => ({
  ...plan, id: `solved-${index}`, titleSlug: plan.slug, status: "mastered", stage: 4, completionCount: 1,
  firstAttemptAt: "2026-11-20", lastReviewedAt: "2026-11-20", nextReview: "2027-06-01",
  reviewHistory: [{ id: `r-${index}`, attemptId: `a-${index}`, date: "2026-11-20", grade: "green", assistance: "none", solutionQuality: "expected" }],
}));

test.use({ serverEnv: { FEATURE_RECOMMENDATION_V4: "true" }, seedState: { ...emptyState, problems } });

test("a rep on a problem outside the study lists saves after a reload", async ({ page, request, qaOrigin }) => {
  expect(outside.extended).toBe(true);
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText(TITLE);
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await page.locator('[data-v2-grade="red"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await chooseFrom(page, "#practiceV2Assistance", "ai");
  await chooseFrom(page, "#practiceV2Blocker", "missing-trick");
  await page.reload();
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();

  const saved = (await readState(request, qaOrigin)).problems.filter((problem) => problem.titleSlug === outside.slug);
  expect(saved).toHaveLength(1);
  expect(saved[0].reviewHistory).toMatchObject([{ grade: "red", assistance: "ai", blocker: "missing-trick" }]);
});

test("a problem outside the study lists can be marked familiar", async ({ page, request, qaOrigin }) => {
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText(TITLE);
  await page.getByRole("button", { name: "Choose another" }).click();
  await page.getByRole("checkbox", { name: /Mark familiar for later review/ }).check();
  await page.getByRole("button", { name: "Skip and review later" }).click();
  await expect(page.getByText(`Marked familiar. ${TITLE} can come back from`)).toBeVisible();
  expect((await readState(request, qaOrigin)).problems.some((problem) => problem.titleSlug === outside.slug)).toBe(true);
});
