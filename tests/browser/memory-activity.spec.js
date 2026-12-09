const { test, expect, emptyState } = require("./qa-fixture");

test.use({ seedState: { ...emptyState, problems: [{
  id: "my-two-sum", title: "Two Sum", titleSlug: "two-sum", topic: "Arrays and Hashing",
  status: "review", difficulty: "Easy", stage: 2, nextReview: "2026-12-20", reviewHistory: [
    { id: "old", date: "2026-11-18", grade: "red" },
    { id: "help", date: "2026-12-04", grade: "yellow", assistance: "hint" },
    { id: "clean", date: "2026-12-05", grade: "green", assistance: "none" },
    { id: "imported", date: "2026-12-05", grade: "imported" },
    { id: "future", date: "2026-12-05", occurredAt: "2026-12-05T23:59:00.000Z", grade: "red" },
  ],
}], sessions: [{ problemId: "my-two-sum", historyEntryId: "clean", date: "2026-12-05", grade: "green" }] } });

test("Memory charts dated graded attempts once and supports keyboard inspection", async ({ page }) => {
  await page.getByRole("link", { name: "Memory", exact: true }).click();
  const chart = page.getByRole("region", { name: "Practice activity" });
  await expect(chart.locator("#memoryActivityRepCount")).toHaveText("3");
  await expect(chart.locator("#memoryActivityDayCount")).toHaveText("3");
  await expect(chart.locator("#memoryActivityIndependent")).toHaveText("1");
  await expect(chart.locator("[data-memory-date]")).toHaveCount(30);

  await chart.getByRole("button", { name: "7 days", exact: true }).click();
  await expect(chart.locator("#memoryActivityRepCount")).toHaveText("2");
  await expect(chart.locator("[data-memory-date]")).toHaveCount(7);
  const selected = chart.locator('[data-memory-date][aria-pressed="true"]');
  await selected.press("ArrowLeft");
  await expect(selected).toBeFocused();
  await expect(selected).toHaveAttribute("data-memory-date", "2026-12-04");
  await expect(chart.locator("#memoryActivityDetail")).toContainText("1 with help or friction");
  await selected.press("End");
  await expect(chart.locator("#memoryActivityDetail")).toContainText("1 independent");
});
