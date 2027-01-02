const { test, expect, emptyState, readState } = require("./qa-fixture");

const problem = {
  id: "my-two-sum",
  title: "Two Sum",
  titleSlug: "two-sum",
  topic: "Arrays and Hashing",
  difficulty: "Easy",
  status: "review",
  stage: 1,
  nextReview: "2026-12-21",
  notes: "Permanent checklist",
  reviewHistory: [{
    id: "prior-rep", grade: "green", date: "2026-12-03", note: "Reflection from my last rep", assistance: "none",
  }],
};

test.use({ seedState: {
  ...emptyState,
  problems: [problem],
  practiceGoals: [{
    id: "older-goal", problemId: "two-sum", goalType: "optimize", targetTier: "interview-optimal",
    targetComplexity: "O(n) time, O(n) space", dueDate: "2026-12-20", status: "active",
  }],
} });

test("Library and problem details share older recall goals and expose keyboard-accessible history", async ({ page, request, qaOrigin }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => Boolean((await readState(request, qaOrigin)).practiceV2Queue)).toBe(true);
  await page.getByRole("link", { name: "Library", exact: true }).click();
  const row = page.locator("#problemRows tr").filter({ hasText: "Two Sum" });
  await expect(row.locator(".library-goal-chip")).toHaveText("O(n) time, O(n) space");
  await row.getByRole("button", { name: "Open details for Two Sum", exact: true }).click();
  const details = page.locator("#problemDialog");
  await expect(details.getByRole("heading", { name: "Two Sum", exact: true })).toBeVisible();
  const problemTab = details.getByRole("tab", { name: "Notes", exact: true });
  const approachTab = details.getByRole("tab", { name: "Approaches & goals" });
  const historyTab = details.getByRole("tab", { name: "History" });
  await expect(details.getByLabel("Notes / gotchas")).toHaveValue("Permanent checklist");
  await expect(approachTab).toHaveAttribute("tabindex", "-1");
  await expect(historyTab).toHaveAttribute("aria-selected", "true");
  await historyTab.press("ArrowRight");
  await expect(problemTab).toBeFocused();
  await problemTab.press("ArrowRight");
  await expect(approachTab).toBeFocused();
  await expect(approachTab).toHaveAttribute("aria-selected", "true");
  const goals = details.locator("#problemGoalsList");
  await expect(goals).toContainText("O(n) time, O(n) space");
  await expect(details.getByRole("button", { name: "Fill editor" })).toHaveCount(0);
  await expect(details.getByRole("button", { name: "Set 7d recall goal" })).toHaveCount(0);
  await goals.getByRole("button", { name: "Mark achieved" }).click();
  await expect.poll(async () => (await readState(request, qaOrigin)).practiceGoals).toMatchObject([
    { id: "older-goal", problemId: "my-two-sum", status: "achieved" },
  ]);
  await expect(details.locator("#problemLadderList").getByRole("button", { name: "Target in 7 days" })).toBeVisible();

  await approachTab.press("Home");
  await expect(historyTab).toBeFocused();
  await expect(historyTab).toHaveAttribute("aria-selected", "true");
  await expect(details.locator("#historyList")).toContainText("Reflection from my last rep");
  await expect(details.getByRole("button", { name: "Delete attempt", exact: true })).toBeVisible();
  await expect(details.getByRole("button", { name: "Delete problem", exact: true })).toBeHidden();
  await historyTab.press("ArrowLeft");
  await expect(approachTab).toBeFocused();
  await details.getByRole("button", { name: "Close", exact: true }).click();
  await expect(row.locator(".library-goal-chip")).toHaveCount(0);
});

test("catalog metadata and adaptive evidence stay locked when saving a personal note", async ({ page, request, qaOrigin }) => {
  const initial = (await readState(request, qaOrigin)).problems[0];
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await page.getByRole("button", { name: "Open details for Two Sum", exact: true }).click();
  const details = page.locator("#problemDialog");
  // LeetCode owns these, so they are shown as plain text rather than as a form that can't be edited.
  await expect(details.locator("#problemCatalogLock")).toContainText("Easy");
  await expect(details.locator("#problemCatalogLock")).toContainText("Arrays");
  await expect(details.getByRole("link", { name: /Open on LeetCode/ })).toHaveAttribute("href", /two-sum/);
  for (const id of ["title", "url", "difficulty", "topic"]) await expect(details.locator(`#${id}Input`)).toBeHidden();
  await expect(details.locator("#titleInput")).toHaveAttribute("readonly", "");
  await expect(details.locator("#urlInput")).toHaveAttribute("readonly", "");
  await expect(details.locator("#problemComplexityField")).toBeHidden();
  await expect(details.locator("#completionInput")).toBeDisabled();
  await details.getByRole("tab", { name: "Notes", exact: true }).click();
  await details.getByLabel("Notes / gotchas").fill("Check the complement before inserting.");
  await details.getByRole("button", { name: "Save", exact: true }).click();
  await expect(details).toBeHidden();
  const saved = (await readState(request, qaOrigin)).problems[0];
  expect(saved).toMatchObject({
    title: initial.title, titleSlug: initial.titleSlug, url: initial.url, topic: initial.topic,
    difficulty: initial.difficulty, nextReview: initial.nextReview, completionCount: initial.completionCount,
    complexityKnown: Boolean(initial.complexityKnown), status: initial.status, reviewHistory: initial.reviewHistory,
    notes: "Check the complement before inserting.",
  });
});

test.describe("saved legacy titles", () => {
  const legacy = [
    ["Reconstruct Itenerary", "reconstruct-itenerary", "Reconstruct Itinerary"],
    ["course schedule 2", "course-schedule-2", "Course Schedule II"],
    ["Subsets 2", "subsets-2", "Subsets II"],
    ["Combination Sum 2", "combination-sum-2", "Combination Sum II"],
    ["Word Search 2", "word-search-2", "Word Search II"],
  ];
  test.use({ seedState: { ...emptyState, problems: [
    ...legacy.map(([title, titleSlug]) => ({
      id: titleSlug, title, titleSlug, url: `https://leetcode.com/problems/${titleSlug}/`,
    })),
    { id: "unlisted", title: "My unlisted exercise", titleSlug: "my-unlisted-exercise" },
  ] } });

  test("Library files historical aliases under NeetCode 250 and keeps genuine Other titles separate", async ({ page }) => {
    await page.getByRole("link", { name: "Library", exact: true }).click();
    const filter = page.locator("#listFilter");
    if (!(await filter.isVisible())) await page.getByRole("button", { name: "More filters" }).click();
    await filter.selectOption("neetcode250");
    const rows = page.locator("#problemRows tr");
    await expect(rows).toHaveCount(250);
    for (const [, , canonicalTitle] of legacy) await expect(page.locator("#problemRows")).toContainText(canonicalTitle);
    const wordSearch = rows.filter({ hasText: "Word Search II" });
    await expect(wordSearch.getByRole("link", { name: /Open on LeetCode/ }))
      .toHaveAttribute("href", "https://leetcode.com/problems/word-search-ii/");
    await page.locator("#searchInput").fill("Word Search 2");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("Word Search II");
    await page.locator("#searchInput").clear();
    await filter.selectOption("other");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("My unlisted exercise");
  });
});

test.describe("a user-added problem", () => {
  test.use({ seedState: { ...emptyState, problems: [{
    id: "my-custom", title: "My Unlisted Exercise", titleSlug: "my-unlisted-exercise",
    difficulty: "Easy", topic: "General", status: "todo", notes: "Originally an array exercise.",
  }] } });

  test("keeps user-authored metadata editable", async ({ page, request, qaOrigin }) => {
    await page.getByRole("link", { name: "Library", exact: true }).click();
    const filter = page.locator("#listFilter");
    if (!(await filter.isVisible())) await page.getByRole("button", { name: "More filters" }).click();
    await filter.selectOption("other");
    await page.getByRole("button", { name: "Open details for My Unlisted Exercise", exact: true }).click();
    const details = page.locator("#problemDialog");
    await expect(details.getByLabel("Title", { exact: true })).not.toHaveAttribute("list", "catalogProblemList");
    await details.getByRole("tab", { name: "Approaches & goals" }).click();
    await expect(details.locator("#problemApproachesList")).not.toContainText("ladder below");
    await details.getByRole("tab", { name: "Notes", exact: true }).click();
    await details.getByLabel("Title", { exact: true }).fill("My Revised Exercise");
    await details.getByRole("combobox", { name: "Difficulty", exact: true }).selectOption("Hard");
    await details.getByRole("button", { name: "Save", exact: true }).click();
    await expect(details).toBeHidden();
    expect((await readState(request, qaOrigin)).problems[0]).toMatchObject({ title: "My Revised Exercise", difficulty: "Hard" });
  });
});
