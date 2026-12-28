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

test("Memory All time tab covers the full history", async ({ page }) => {
  await page.getByRole("link", { name: "Memory", exact: true }).click();
  const chart = page.getByRole("region", { name: "Practice activity" });
  await chart.getByRole("button", { name: "All time", exact: true }).click();
  await expect(chart.getByRole("button", { name: "All time", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(chart.locator("#memoryActivityRepCount")).toHaveText("3");
  await expect(chart.locator("#memoryActivityDayCount")).toHaveText("3");
  await expect(chart.locator("#memoryActivityDates")).toHaveText("Since Nov 18, 2026");
  await expect(chart.locator("[data-memory-date]")).toHaveCount(18);
  await expect(chart.locator("[data-memory-date]").first()).toHaveAttribute("data-memory-date", "2026-11-18");
});

test.describe("long history", () => {
  test.use({ seedState: { ...emptyState, problems: [{
    id: "my-two-sum", title: "Two Sum", titleSlug: "two-sum", topic: "Arrays and Hashing",
    status: "review", difficulty: "Easy", stage: 2, nextReview: "2026-12-20", reviewHistory: [
      { id: "a", date: "2025-03-04", grade: "green", assistance: "none" },
      { id: "b", date: "2025-03-06", grade: "red" },
      { id: "c", date: "2026-12-01", grade: "yellow", assistance: "hint" },
      { id: "d", date: "2026-12-05", grade: "green", assistance: "none" },
    ],
  }] } });

  test("Memory All time groups older history by week", async ({ page }) => {
    await page.getByRole("link", { name: "Memory", exact: true }).click();
    const chart = page.getByRole("region", { name: "Practice activity" });
    await expect(chart.locator("#memoryActivityRepCount")).toHaveText("2");

    await chart.getByRole("button", { name: "All time", exact: true }).click();
    await expect(chart.locator("#memoryActivityRepCount")).toHaveText("4");
    await expect(chart.locator("#memoryActivityIndependent")).toHaveText("2");
    await expect(chart.locator("#memoryActivityDayCount")).toHaveText("4");
    await expect(chart.locator("#memoryActivityDates")).toHaveText("Since Mar 4, 2025 · by week");
    const weeks = chart.locator("[data-memory-date]");
    await expect(weeks.first()).toHaveAttribute("data-memory-date", "2025-03-03");
    await expect(weeks.first()).toHaveAttribute("data-counts", "1,0,1");
    await expect(weeks.last()).toHaveAttribute("data-memory-date", "2026-11-30");
    await expect(weeks.last()).toHaveAttribute("data-counts", "1,1,0");
    await expect(chart.locator("#memoryActivityDetail")).toContainText("Nov 30, 2026 – Dec 6, 2026");

    await chart.getByRole("button", { name: "7 days", exact: true }).click();
    await expect(weeks).toHaveCount(7);
    await expect(chart.locator("#memoryActivityDetail")).toContainText("Dec 5");
  });
});

test.describe("study list progress", () => {
  test.use({ seedState: { ...emptyState, problems: [{
    id: "my-two-sum", title: "Two Sum", titleSlug: "two-sum", topic: "Arrays and Hashing",
    status: "review", difficulty: "Easy", stage: 2, nextReview: "2026-12-20", reviewHistory: [
      { id: "a", date: "2025-03-04", grade: "green", assistance: "none" },
    ],
  }] } });

  test("Study list progress All time counts older grades", async ({ page }) => {
    await page.getByRole("link", { name: "Memory", exact: true }).click();
    const panel = page.locator("#listProgressPanel");
    const first = panel.locator(".list-progress-item").first();
    await expect(first).toContainText("have current graded evidence");
    await expect(first.locator(".list-progress-legend")).toContainText("0 independent");

    await panel.getByRole("button", { name: "All time", exact: true }).click();
    await expect(panel.getByRole("button", { name: "All time", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(first).toContainText("1 of");
    await expect(first).toContainText("have been graded");
    await expect(first.locator(".list-progress-legend")).toContainText("1 independent");
    await expect(first.locator(".list-progress-legend")).toContainText("never graded");

    await panel.getByRole("button", { name: "30 days", exact: true }).click();
    await expect(first.locator(".list-progress-legend")).toContainText("0 independent");
  });
});

test.describe("study list progress outside the lists", () => {
  const outside = (id, title, reviewHistory) => ({
    id, title, titleSlug: id, topic: "Arrays and Hashing", status: "review", difficulty: "Medium",
    stage: 1, nextReview: "2026-12-20", reviewHistory,
  });
  test.use({ seedState: { ...emptyState, problems: [
    outside("two-sum", "Two Sum", [{ id: "l", date: "2025-03-04", grade: "green", assistance: "none" }]),
    outside("max-consecutive-ones", "Max Consecutive Ones", [{ id: "a", date: "2025-03-04", grade: "green", assistance: "none" }]),
    outside("fizz-buzz", "Fizz Buzz", [{ id: "b", date: "2025-03-05", grade: "red", assistance: "solution" }]),
    outside("my-own-problem", "My Own Problem", [{ id: "c", date: "2025-03-06", grade: "imported" }]),
  ] } });

  test("problems on no study list get their own progress row", async ({ page }) => {
    await page.getByRole("link", { name: "Memory", exact: true }).click();
    const panel = page.locator("#listProgressPanel");
    await expect(panel.locator(".list-progress-item")).toHaveCount(4);
    const other = panel.locator(".list-progress-other");
    // Every catalog problem on no study list, plus the custom one.
    const total = await page.evaluate(() => {
      const listed = new Set(window.NEETCODE_250.map((item) => window.CatalogMemberships.problemSlug?.(item) || item.slug));
      return (window.LEETCODE_CATALOG.filter((item) => !listed.has(item.slug)).length + 1).toLocaleString("en-US");
    });
    await expect(other).toContainText("Beyond NeetCode 250");
    await expect(other).toContainText(`0 of ${total} have current graded evidence`);

    await panel.getByRole("button", { name: "All time", exact: true }).click();
    await expect(other).toContainText(`2 of ${total} have been graded`);
    await expect(other.locator(".list-progress-legend")).toContainText("1 independent");
    await expect(other.locator(".list-progress-legend")).toContainText("1 developing");
    await expect(other.locator(".list-progress-legend")).toContainText("never graded");
  });
});
