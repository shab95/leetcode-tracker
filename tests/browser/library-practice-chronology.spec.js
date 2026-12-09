const { test, expect, emptyState } = require("./qa-fixture");

const fixedToday = "2026-12-05";

const familiarityProblem = {
  id: "familiar-deferred",
  title: "Familiar Deferred",
  titleSlug: "familiar-deferred",
  topic: "Arrays and Hashing",
  difficulty: "Easy",
  status: "review",
  completionCount: 1,
  nextReview: "2026-12-01",
  reviewHistory: [
    {
      id: "familiar-attempt",
      date: "2026-11-20",
      grade: "green",
      assistance: "none",
    },
    {
      id: "familiar-deferral",
      kind: "familiarity",
      date: fixedToday,
      occurredAt: "2026-12-05T15:00:00.000Z",
      eligibleAgainAt: "2026-12-20",
      priorNextReview: "2026-12-01",
      revokedAt: "",
    },
  ],
};

const actualDueProblem = {
  id: "actual-due",
  title: "Actual Due",
  titleSlug: "actual-due",
  topic: "Arrays and Hashing",
  difficulty: "Easy",
  status: "review",
  completionCount: 1,
  nextReview: fixedToday,
  reviewHistory: [{ id: "actual-due-attempt", date: "2026-11-25", grade: "green", assistance: "none" }],
};

test.describe("Library and Practice chronology", () => {
  test.use({
    seedState: {
      ...emptyState,
      problems: [familiarityProblem, actualDueProblem],
    },
  });

  test("uses familiarity eligibility for due filtering and exact-title sorting", async ({ page }) => {
    await page.getByRole("link", { name: "Library", exact: true }).click();
    await page.locator("#sortSelect").selectOption("due");

    const rows = page.locator("#problemRows tr");
    await expect(rows.first()).toContainText("Actual Due");
    await expect(rows.nth(1)).toContainText("Familiar Deferred");
    await expect(rows.filter({ hasText: "Familiar Deferred" }).locator(".library-exact-review")).toContainText("Marked familiar");

    await page.locator("#listFilter").selectOption("due");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("Actual Due");
    await expect(rows).not.toContainText("Familiar Deferred");
  });
});

test.describe("Library evidence chronology", () => {
  test.use({
    seedState: {
      ...emptyState,
      problems: [
        {
          id: "future-green",
          title: "Future Green",
          titleSlug: "future-green",
          topic: "Arrays and Hashing",
          difficulty: "Easy",
          status: "review",
          completionCount: 1,
          nextReview: "2026-12-27",
          reviewHistory: [{
            id: "future-green-attempt",
            date: "2026-12-20",
            occurredAt: "2026-12-20T15:00:00.000Z",
            grade: "green",
            assistance: "none",
          }],
        },
        {
          id: "past-green",
          title: "Past Green",
          titleSlug: "past-green",
          topic: "Arrays and Hashing",
          difficulty: "Easy",
          status: "review",
          completionCount: 1,
          nextReview: "2026-12-10",
          reviewHistory: [{ id: "past-green-attempt", date: "2026-12-04", grade: "green", assistance: "none" }],
        },
      ],
    },
  });

  test("does not use future attempts for evidence or recent-practice order", async ({ page }) => {
    await expect(page.locator("#recentPracticeRows")).toContainText("Past Green");
    await expect(page.locator("#recentPracticeRows")).not.toContainText("Future Green");
    await page.getByRole("link", { name: "Library", exact: true }).click();
    await page.locator("#sortSelect").selectOption("recentPractice");

    const rows = page.locator("#problemRows tr");
    await expect(rows.first()).toContainText("Past Green");
    const futureRow = rows.filter({ hasText: "Future Green" });
    await expect(futureRow.locator(".evidence-badge")).toHaveText("Assessment pending");

    await futureRow.getByRole("button", { name: "Open details for Future Green" }).click();
    await expect(page.locator("#reviewSummaryStats")).toContainText("Assessment pending");
    await expect(page.locator("#reviewSummaryStats")).toContainText("Historical context only");
  });
});
