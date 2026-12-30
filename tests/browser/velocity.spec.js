const { test, expect, emptyState } = require("./qa-fixture");

// Fixed "today" is Saturday 2026-12-05, so the 4-week pace covers Nov 8 to Dec 5.
const problem = (index, title, slug, reviewHistory) => ({
  id: `p-${index}`, title, titleSlug: slug, topic: "Arrays and Hashing", status: "review", difficulty: "Easy",
  stage: 1, nextReview: "2026-12-20", reviewHistory,
});
const list = [["Two Sum", "two-sum"], ["Valid Anagram", "valid-anagram"], ["Contains Duplicate", "contains-duplicate"],
  ["Group Anagrams", "group-anagrams"], ["3Sum", "3sum"], ["Climbing Stairs", "climbing-stairs"],
  ["House Robber", "house-robber"], ["Coin Change", "coin-change"]];
const green = { grade: "green", assistance: "none" };
const steady = list.map(([title, slug], index) => problem(index, title, slug, [
  // One new problem every 2 days from Nov 10; the first four are solved without help.
  { id: `n-${index}`, date: `2026-11-${10 + index * 2}`, ...(index < 4 ? green : { grade: "yellow", assistance: "hint" }) },
  // Two reviews this week, neither of them new or newly independent.
  ...(index < 2 ? [{ id: `r-${index}`, date: "2026-12-04", ...green }] : []),
  ...(index === 0 ? [{ id: "imported", date: "2025-01-01", grade: "imported" }] : []),
]));

const openVelocity = async (page) => {
  await page.getByRole("link", { name: "Memory", exact: true }).click();
  return page.getByRole("region", { name: "Velocity" });
};

test("an empty history shows no pace or dates", async ({ page }) => {
  await openVelocity(page);
  await expect(page.locator("#memoryStarter")).toHaveText("Finish 5 problems to see your pace, strengths and gaps.");
  await expect(page.locator("[data-memory-later]:visible")).toHaveCount(0);
  await expect(page.locator("#memoryActivityEmpty")).toBeVisible();
  await expect(page.locator("#listProgressPanel")).toBeVisible();
});

test.describe("steady practice", () => {
  test.use({ seedState: { ...emptyState, problems: [
    problem("old", "Rotate Image", "rotate-image", [{ id: "old", date: "2026-10-01", ...green }]),
    ...steady,
  ] } });

  test("shows the weekly pace and dates for totals and study lists", async ({ page }) => {
    const panel = await openVelocity(page);
    // 8 new, 4 newly independent and 2 reviews over 4 weeks.
    await expect(panel.locator("#velocityNewPace")).toHaveText("2");
    await expect(panel.locator("#velocityIndependentPace")).toHaveText("1");
    await expect(panel.locator("#velocityReviewPace")).toHaveText("0.5");
    const weeks = panel.locator("[data-velocity-week]");
    await expect(weeks).toHaveCount(12);
    await expect(weeks.last()).toHaveAttribute("data-counts", "0,2");
    await expect(weeks.last()).toBeHidden();
    await panel.getByText("Week by week, and how this is estimated").click();
    await weeks.last().press("ArrowLeft");
    await expect(panel.locator("#velocityDetail")).toContainText("1 new");

    // 9 practiced so far: 16 more at 2 a week is 56 days. 5 independent: 20 more at 1 a week is 140 days.
    const goals = panel.locator("#velocityMilestones .velocity-goal");
    await expect(goals).toHaveCount(3);
    await expect(goals.filter({ hasText: "25 practiced" })).toContainText("Jan 30");
    await expect(goals.filter({ hasText: "25 independent" })).toContainText("Apr 2027");
    // 66 of the Blind 75 left at 2 a week is 231 days.
    await expect(goals.filter({ hasText: "Blind 75" })).toContainText("Jul 2027");
    await expect(goals.filter({ hasText: "Blind 75" })).toContainText("66 to go");

    const goal = panel.getByLabel("Your goal");
    const result = panel.locator("#velocityTargetResult div");
    await goal.fill("11");
    await expect(result.nth(0)).toHaveText("PracticedDec 12");
    // 6 more independent solves at 1 a week.
    await expect(result.nth(1)).toHaveText("IndependentJan 16");
    await expect(panel.locator(".velocity-dot")).toHaveCount(2);
    await goal.fill("5");
    await expect(result.getByText("Done")).toHaveCount(2);
    await goal.fill("");
    await expect(result).toHaveText("Enter 1 to 4000");
    await expect(goal).toHaveAttribute("aria-invalid", "true");

    // 12 weeks ahead: 9 + 24 practiced, 5 + 12 independent.
    await expect(panel.locator("#velocityTable tr").last()).toContainText("3317");
  });
});

test.describe("too little recent practice", () => {
  test.use({ seedState: { ...emptyState, problems: [
    // Old problems, so Memory shows its details.
    problem("old-2", "Word Search", "word-search", [{ id: "old-2", date: "2026-10-01", ...green }]),
    problem("old-3", "Spiral Matrix", "spiral-matrix", [{ id: "old-3", date: "2026-10-01", ...green }]),
    problem("old", "Rotate Image", "rotate-image", [{ id: "old", date: "2026-10-01", ...green }]),
    ...steady.slice(0, 2),
  ] } });

  test("shows the graph without guessing dates", async ({ page }) => {
    const panel = await openVelocity(page);
    await expect(panel.locator("#velocityWaiting")).toContainText("Grade 3 new problems");
    await expect(panel.locator("#velocityGoals")).toBeHidden();
    await expect(panel.locator("#velocityChart svg")).toBeVisible();
    await expect(panel.locator(".velocity-line-ahead")).toHaveCount(0);
  });
});
