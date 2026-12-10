const { test, expect, emptyState } = require("./qa-fixture");

const fixedToday = "2026-12-05";

const familiarityProblem = {
  id: "familiar-deferred",
  title: "Group Anagrams",
  titleSlug: "group-anagrams",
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
  title: "Valid Anagram",
  titleSlug: "valid-anagram",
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
    await expect(rows.first()).toContainText(actualDueProblem.title);
    await expect(rows.nth(1)).toContainText(familiarityProblem.title);
    await expect(rows.filter({ hasText: familiarityProblem.title }).locator(".library-exact-review")).toContainText("Marked familiar");

    await page.locator("#listFilter").selectOption("due");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(actualDueProblem.title);
    await expect(rows).not.toContainText(familiarityProblem.title);
  });
});

test.describe("Library evidence chronology", () => {
  test.use({
    seedState: {
      ...emptyState,
      problems: [
        {
          id: "future-green",
          title: "Two Sum",
          titleSlug: "two-sum",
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
          title: "Valid Anagram",
          titleSlug: "valid-anagram",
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
    await expect(page.locator("#recentPracticeRows")).toContainText("Valid Anagram");
    await expect(page.locator("#recentPracticeRows")).not.toContainText("Two Sum");
    await page.getByRole("link", { name: "Library", exact: true }).click();
    await page.locator("#sortSelect").selectOption("recentPractice");

    const rows = page.locator("#problemRows tr");
    await expect(rows.first()).toContainText("Valid Anagram");
    const futureRow = rows.filter({ has: page.getByRole("button", { name: "Open details for Two Sum", exact: true }) });
    await expect(futureRow.locator(".evidence-badge")).toHaveText("Assessment pending");

    await futureRow.getByRole("button", { name: "Open details for Two Sum", exact: true }).click();
    await expect(page.locator("#reviewSummaryStats")).toContainText("Assessment pending");
    await expect(page.locator("#reviewSummaryStats")).toContainText("Historical context only");
  });
});
