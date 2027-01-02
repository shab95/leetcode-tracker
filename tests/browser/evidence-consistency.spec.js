const { test, expect, chooseFrom, emptyState, readState } = require("./qa-fixture");
const { deriveV3Evidence } = require("../../recommendation-engine");

async function openLibraryProblem(page, title) {
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await page.getByRole("button", { name: `Open details for ${title}`, exact: true }).click();
}

test.describe("Practice reflection notes", () => {
  const notes = "My permanent Library reference";
  const title = "Contains Duplicate";
  test.use({ seedState: { ...emptyState, problems: [{
    id: "contains-duplicate", title, titleSlug: "contains-duplicate", listMemberships: ["blind75"],
    notes,
  }] } });

  for (const note of ["", "The repeated item can occur far apart."]) {
    test(`a ${note ? "written" : "blank"} attempt note preserves the Library note`, async ({ page, request, qaOrigin }) => {
      await expect(page.locator("#practiceV2ReadyTitle")).toHaveText(title);
      await page.getByRole("button", { name: "Begin rep", exact: true }).click();
      await page.getByRole("button", { name: "I finished the attempt" }).click();
      await page.locator('[data-v2-grade="green"]').click();
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.locator("#practiceV2SolutionQuality").selectOption("expected");
      if (note) await page.locator("#practiceV2Note").fill(note);
      await page.getByRole("button", { name: "Save rep" }).click();
      await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
      const state = await readState(request, qaOrigin);
      expect(state.problems[0].notes).toBe(notes);
      expect(state.problems[0].reviewHistory).toHaveLength(1);
      expect(state.problems[0].reviewHistory[0].note || "").toBe(note);
      await page.reload();
      await openLibraryProblem(page, title);
      await expect(page.locator("#notesInput")).toHaveValue(notes);
      await page.getByRole("tab", { name: "History", exact: true }).click();
      const history = page.locator("#historyList");
      await expect(history).not.toContainText(notes);
      if (note) await expect(history).toContainText(note);
    });
  }
});

test.describe("Manual backfill evidence", () => {
  const problem = {
    id: "anagrams", title: "Group Anagrams", titleSlug: "group-anagrams", topic: "Arrays & Hashing",
    listMemberships: ["blind75"], difficulty: "Medium",
  };
  test.use({ seedState: { ...emptyState, problems: [problem] } });

  test("an unremembered past friction stays unknown", async ({ page, request, qaOrigin }) => {
    await openLibraryProblem(page, problem.title);
    await page.getByRole("tab", { name: "History", exact: true }).click();
    await page.getByRole("button", { name: "Log past attempt" }).click();
    await page.locator("#backfillGrade").selectOption("green");
    await expect(page.locator("#backfillFriction input:checked")).toHaveValue("unknown");
    await expect(page.locator("#backfillSlip")).toHaveValue("unknown");
    await expect(page.locator("#backfillFriction [data-hard-part-hint]")).toHaveJSProperty("hidden", false);
    await page.getByRole("button", { name: "Add past attempt" }).click();
    await expect(page.locator("#historyList")).toContainText("Friction not recorded");
    const state = await readState(request, qaOrigin);
    expect(state.problems[0].reviewHistory[0].friction).toBe("unknown");
    expect(state.sessions[0].friction).toBe("unknown");
  });

  test("changing the grade saves only evidence from the submitted branch", async ({ page, request, qaOrigin }) => {
    const beforeNoonUtc = "2026-12-05T10:15:00.000Z";
    await page.clock.setFixedTime(new Date(beforeNoonUtc));
    await openLibraryProblem(page, problem.title);
    await page.getByRole("tab", { name: "History", exact: true }).click();
    await page.getByRole("button", { name: "Log past attempt" }).click();
    await page.locator("#backfillGrade").selectOption("yellow");
    await chooseFrom(page, "#backfillAssistance", "hint");
    await chooseFrom(page, "#backfillBlocker", "wrong-approach");
    await page.locator("#backfillGrade").selectOption("green");
    await page.locator("#backfillSlip").selectOption("implementation");
    await page.locator("#backfillSolutionQuality").selectOption("expected");
    await page.getByRole("button", { name: "Add past attempt" }).click();
    await expect(page.locator("#historyList")).toContainText("Implementation friction");
    let state = await readState(request, qaOrigin);
    const green = { grade: "green", assistance: "none", blocker: null, friction: "implementation", solutionQuality: "expected" };
    expect(state.problems[0].reviewHistory).toMatchObject([green]);
    expect(state.problems[0].reviewHistory[0]).toMatchObject({ date: "2026-12-05", recordedAt: beforeNoonUtc });
    expect(state.problems[0].reviewHistory[0].occurredAt).toBeUndefined();
    expect(state.sessions).toMatchObject([green]);
    const evidence = deriveV3Evidence(state, { today: "2026-12-05", now: beforeNoonUtc, catalog: [problem], studyListScope: "all" });
    expect(evidence.independentMediumSlugs.has(problem.titleSlug)).toBe(true);

    await page.getByRole("button", { name: "Log past attempt" }).click();
    await page.locator("#backfillDate").fill("2026-12-03");
    await page.locator("#backfillGrade").selectOption("green");
    await page.locator("#backfillSolutionQuality").selectOption("suboptimal");
    await page.locator("#backfillSlip").selectOption("optimization");
    await page.locator("#backfillGrade").selectOption("red");
    await page.getByRole("button", { name: "Add past attempt" }).click();
    await expect(page.locator("#historyList .history-row")).toHaveCount(2);
    state = await readState(request, qaOrigin);
    const red = { grade: "red", assistance: "unknown", blocker: "unknown", friction: null, solutionQuality: "not-applicable" };
    expect(state.problems[0].reviewHistory.find((entry) => entry.grade === "red")).toMatchObject(red);
    expect(state.sessions.find((session) => session.grade === "red")).toMatchObject(red);

    await page.reload();
    const queue = (await readState(request, qaOrigin)).practiceV2Queue;
    await expect(page.locator("#practiceV2ReadyTitle")).toHaveText(queue.recommendation.title);
    expect(queue.recommendation.title).not.toBe(problem.title);
  });

  test("a past attempt records several kinds of help, and I don't remember can't be combined", async ({ page, request, qaOrigin }) => {
    await page.getByRole("link", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: `Log attempt for ${problem.title}` }).click();
    await page.locator("#backfillDate").fill("2026-12-01");
    await page.locator("#backfillGrade").selectOption("yellow");
    const help = page.getByRole("button", { name: /^Did you use help\?/ });
    await expect(help).toHaveText("I don't remember");
    await chooseFrom(page, "#backfillAssistance", "editorial");
    await expect(help).toHaveText("Editorial");
    // Clearing the last answer goes back to I don't remember.
    await help.click();
    await page.locator("#backfillAssistance").getByRole("checkbox", { name: "Editorial" }).click();
    await expect(help).toHaveText("I don't remember");
    // Escape closes only the dropdown, not the form.
    await page.keyboard.press("Escape");
    await expect(page.locator("#backfillDialog")).toBeVisible();
    await chooseFrom(page, "#backfillAssistance", "hint", "editorial");
    // Just slow: offered without a time or past the target, but not for a problem that wasn't solved.
    const slow = page.locator("#backfillBlocker .choice-row").filter({ has: page.locator('input[value="time"]') });
    await expect(slow).not.toHaveAttribute("hidden");
    await page.locator("#backfillElapsed").fill("5");
    await expect(slow).toHaveAttribute("hidden");
    await page.locator("#backfillElapsed").fill("100");
    await page.locator("#backfillGrade").selectOption("red");
    await expect(slow).toHaveAttribute("hidden");
    await page.locator("#backfillGrade").selectOption("yellow");
    await chooseFrom(page, "#backfillBlocker", "time");
    await page.locator("#backfillSolutionQuality").selectOption("expected");
    await page.getByRole("button", { name: "Add past attempt" }).click();
    await expect(page.locator("#backfillDialog")).toBeHidden();
    const state = await readState(request, qaOrigin);
    const saved = { assistance: "editorial", assistanceTypes: ["hint", "editorial"], blocker: "time" };
    expect(state.problems[0].reviewHistory).toMatchObject([saved]);
    expect(state.sessions).toMatchObject([saved]);
  });

  test("backfilling from Library row supports approaches, decimal duration, preserves complexityKnown, and warns on same-day dates", async ({ page, request, qaOrigin }) => {
    await page.getByRole("link", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: `Log attempt for ${problem.title}` }).click();
    const dialog = page.locator("#backfillDialog");
    await expect(dialog).toBeVisible();

    // First log a solved attempt with explained complexity and an approach.
    await page.locator("#backfillDate").fill("2026-12-01");
    await page.locator("#backfillGrade").selectOption("green");
    await page.locator("#backfillElapsed").fill("12.5");
    await page.locator("#backfillComplexity").selectOption("explained");
    await page.locator("#backfillLadderPicker").getByRole("button", { name: /Other approach/ }).click();
    const titleBox = await page.locator("#backfillApproachTitle").boundingBox();
    const timeBox = await page.locator("#backfillApproachTime").boundingBox();
    expect(Math.abs(titleBox.height - timeBox.height)).toBeLessThanOrEqual(1);
    expect(Math.abs(titleBox.y - timeBox.y)).toBeLessThanOrEqual(1);
    await page.locator("#backfillApproachTitle").fill("Frequency map grouping");
    await page.locator("#backfillApproachTime").fill("O(n k)");
    await page.locator("#backfillApproachSpace").fill("O(n k)");
    await page.locator("#backfillSolutionQuality").selectOption("expected");
    await page.getByRole("button", { name: "Add past attempt" }).click();

    await expect(dialog).toBeHidden();
    await expect(page.locator("#libraryActionStatus")).toContainText(`Backfilled solved cleanly for ${problem.title}`);

    // Reopen directly from Library row: selecting the already-graded date warns immediately.
    await page.getByRole("button", { name: `Log attempt for ${problem.title}` }).click();
    await page.locator("#backfillDate").fill("2026-12-01");
    await expect(page.locator("#backfillDateHint")).toBeVisible();
    await expect(page.locator("#backfillDateHint")).toContainText("already exists");

    // Log a newer attempt leaving complexity at "I don't remember" and brute-force quality: complexityKnown stays true.
    await page.locator("#backfillDate").fill("2026-12-04");
    await expect(page.locator("#backfillDateHint")).toBeHidden();
    await page.locator("#backfillGrade").selectOption("green");
    await page.locator("#backfillSolutionQuality").selectOption("brute-force");
    await page.getByRole("button", { name: "Add past attempt" }).click();
    await expect(dialog).toBeHidden();

    const state = await readState(request, qaOrigin);
    const savedProblem = state.problems[0];
    expect(savedProblem.complexityKnown).toBe(true);
    expect(savedProblem.approaches.some((app) => app.title === "Frequency map grouping" && app.timeComplexity === "O(n k)")).toBe(true);
    expect(savedProblem.reviewHistory.some((entry) => entry.date === "2026-12-01" && entry.elapsedMinutes === 12.5)).toBe(true);
    expect(savedProblem.reviewHistory.some((entry) => entry.date === "2026-12-04" && entry.solutionQuality === "brute-force")).toBe(true);
  });

  test("a past attempt keeps every reason, with the first one listed guiding practice", async ({ page, request, qaOrigin }) => {
    await page.getByRole("link", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: `Log attempt for ${problem.title}` }).click();
    await page.locator("#backfillDate").fill("2026-12-01");
    await page.locator("#backfillGrade").selectOption("yellow");
    await page.locator("#backfillSolutionQuality").selectOption("expected");
    await chooseFrom(page, "#backfillAssistance", "hint");
    const checked = page.locator("#backfillBlocker input:checked");
    const values = () => checked.evaluateAll((inputs) => inputs.map((input) => input.value));
    await chooseFrom(page, "#backfillBlocker", "implementation", "time");
    expect(await values()).toEqual(["time"]);
    await chooseFrom(page, "#backfillBlocker", "other", "unknown");
    expect(await values()).toEqual(["unknown"]);
    await chooseFrom(page, "#backfillBlocker", "other", "implementation", "wrong-approach");
    expect(await values()).toEqual(["wrong-approach", "implementation", "other"]);
    // A new grade keeps them.
    await page.locator("#backfillGrade").selectOption("red");
    await page.getByRole("button", { name: "Add past attempt" }).click();
    await expect(page.locator("#backfillError")).toContainText("Add a few words");
    await page.locator("#backfillNote").fill("Misread the limits");
    await page.getByRole("button", { name: "Add past attempt" }).click();
    await expect(page.locator("#backfillDialog")).toBeHidden();
    const saved = { blocker: "wrong-approach", blockerTypes: ["wrong-approach", "implementation", "other"] };
    await page.reload();
    const state = await readState(request, qaOrigin);
    expect(state.problems[0].reviewHistory).toMatchObject([saved]);
    expect(state.sessions).toMatchObject([saved]);
  });

  test("a past yellow without help has to be slow, and every message names it the same way", async ({ page, request, qaOrigin }) => {
    await page.getByRole("link", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: `Log attempt for ${problem.title}` }).click();
    await page.locator("#backfillDate").fill("2026-12-01");
    await page.locator("#backfillGrade").selectOption("yellow");
    await page.locator("#backfillElapsed").fill("8");
    await page.locator("#backfillSolutionQuality").selectOption("expected");
    await page.locator("#backfillAssistance .multi-select-button").click();
    await page.locator('#backfillAssistance input[value="none"]').check();
    await page.keyboard.press("Escape");
    await page.locator("#backfillBlocker .multi-select-button").press("ArrowDown");
    await expect(page.locator('#backfillBlocker input[value="unknown"]')).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Space");
    await page.keyboard.press("Enter");
    await expect(page.locator("#backfillBlockerValue")).toHaveText("Finding an approach was hard");
    await expect(page.locator("#backfillBlockerOptions")).toBeHidden();
    await page.getByRole("button", { name: "Add past attempt" }).click();
    await expect(page.locator("#backfillError")).toContainText("within the");
    await page.locator("#backfillElapsed").fill("70");
    await page.getByRole("button", { name: "Add past attempt" }).click();
    await expect(page.locator("#libraryActionStatus")).toContainText(`Backfilled solved alone, but slowly for ${problem.title}`);
    const saved = (await readState(request, qaOrigin)).problems[0].reviewHistory.find((entry) => entry.date === "2026-12-01");
    expect(saved).toMatchObject({ grade: "yellow", assistance: "none", blocker: "no-start", gradingVersion: 2 });

    await page.getByRole("button", { name: `Log attempt for ${problem.title}` }).click();
    await page.locator("#backfillDate").fill("2026-12-01");
    await expect(page.locator("#backfillDateHint")).toContainText("already exists on Dec 1 (solved alone, but slowly)");
  });
});

test("a catalog title can log its first attempt directly without creating empty saved records", async ({ page, request, qaOrigin }) => {
  const title = "Search In Rotated Sorted Array II";
  const url = "https://leetcode.com/problems/search-in-rotated-sorted-array-ii/";
  await page.setViewportSize({ width: 390, height: 740 });
  await page.getByRole("link", { name: "Library", exact: true }).click();
  const rows = page.locator("#problemRows tr");
  await expect(rows).toHaveCount(250);
  expect((await readState(request, qaOrigin)).problems).toEqual([]);
  await page.locator("#searchInput").fill("Search in Rotated Sorted Array II");
  await expect(rows).toHaveCount(1);
  await expect(rows.first().locator(".evidence-badge")).toHaveText("Unseen");
  const log = page.getByRole("button", { name: `Log attempt for ${title}` });
  await log.click();
  expect((await readState(request, qaOrigin)).problems).toEqual([]);
  const backfill = page.locator("#backfillDialog");
  await expect(backfill).toContainText(title);
  await backfill.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(log).toBeFocused();
  expect((await readState(request, qaOrigin)).problems).toEqual([]);
  await log.click();
  await page.locator("#backfillDate").fill("2026-12-05");
  await page.locator("#backfillGrade").selectOption("green");
  await page.locator("#backfillSolutionQuality").selectOption("unknown");
  page.on("dialog", (dialog) => dialog.accept());
  let failOnce = true;
  await page.route("**/api/state", async (route) => {
    if (route.request().method() === "POST" && failOnce) {
      failOnce = false;
      return route.fulfill({ status: 503 });
    }
    return route.continue();
  });
  await page.getByRole("button", { name: "Add past attempt" }).click();
  await expect(backfill.locator("#backfillError")).toContainText("Your entry is still in the form");
  await expect(backfill.locator("#backfillGrade")).toHaveValue("green");
  expect((await readState(request, qaOrigin)).problems).toEqual([]);
  await page.getByRole("button", { name: "Add past attempt" }).click();
  await expect(page.locator("#libraryActionStatus")).toContainText(`Backfilled solved cleanly for ${title}`);
  expect((await readState(request, qaOrigin)).problems).toMatchObject([{
    title, url, topic: "Binary Search", difficulty: "Medium", listMemberships: ["neetcode250"],
    reviewHistory: [{ date: "2026-12-05", grade: "green", backfilled: true }],
  }]);
  await page.locator("#searchInput").fill(url);
  await expect(rows).toHaveCount(1);
  await page.getByRole("button", { name: `Open details for ${title}`, exact: true }).click();
  await page.getByRole("tab", { name: "History", exact: true }).click();
  await expect(page.locator("#historyList")).toContainText("Solved cleanly");
});

test("Library shows 250 problems and attaches Practice and backfill history without adding rows", async ({ page, request, qaOrigin }) => {
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await expect(page.locator("#addProblemBtn")).toHaveCount(0);
  await expect(page.locator("#problemRows tr")).toHaveCount(250);
  await expect(page.locator('#listFilter option[value="other"]')).toHaveAttribute("hidden", "");
  const filter = page.locator("#listFilter");
  if (!(await filter.isVisible())) await page.getByRole("button", { name: "More filters" }).click();
  await filter.selectOption("blind75");
  await expect(page.locator("#problemRows tr")).toHaveCount(75);
  await filter.selectOption("neetcode150");
  await expect(page.locator("#problemRows tr")).toHaveCount(150);
  await filter.selectOption("neetcode250");
  await expect(page.getByRole("button", { name: "Import LeetCode history" })).toBeHidden();

  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page.locator("#seedBlindBtn, #seedNeetcodeBtn, #seedNeetcode250Btn")).toHaveCount(0);

  // A completed rep adds history to its existing catalog row.
  await page.getByRole("link", { name: "Practice", exact: true }).click();
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText("Contains Duplicate");
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.locator("#practiceV2SolutionQuality").selectOption("expected");
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();

  await page.getByRole("link", { name: "Library", exact: true }).click();
  await expect(page.locator("#problemRows tr")).toHaveCount(250);
  await page.getByRole("button", { name: "Open details for Contains Duplicate", exact: true }).click();
  await page.getByRole("tab", { name: "History", exact: true }).click();
  await page.getByRole("button", { name: "Log past attempt" }).click();

  const backfill = page.locator("#backfillDialog");
  await expect(backfill).toBeVisible();
  await page.locator("#backfillDate").fill("2026-12-02");
  await page.locator("#backfillGrade").selectOption("green");
  await page.locator("#backfillLadderPicker").getByRole("button", { name: /Interview optimal/i }).click();
  await page.getByRole("button", { name: "Add past attempt" }).click();

  await expect(page.locator("#problemDialogStatus")).toContainText("Backfilled solved cleanly for Contains Duplicate");
  await expect(page.locator("#historyList .history-row")).toHaveCount(2);
  const state = await readState(request, qaOrigin);
  expect(state.problems.some((p) => p.title === "Contains Duplicate" && p.completionCount === 2 && p.approaches.length >= 1)).toBe(true);
  await page.locator("#closeDialogBtn").click();

  await page.locator("#searchInput").fill("definitely-missing-title");
  await expect(page.locator("#emptyStateTitle")).toHaveText("No matching problems");
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(page.locator("#problemRows tr")).toHaveCount(250);
});

test.describe("Diagnostics, imports, responsive layout, and conflict handling", () => {
  const seedProblem = {
    id: "anagrams-seeded",
    title: "Group Anagrams",
    titleSlug: "group-anagrams",
    url: "https://leetcode.com/problems/group-anagrams/",
    topic: "Arrays & Hashing",
    difficulty: "Medium",
    listMemberships: ["blind75"],
    stage: 1,
    completionCount: 1,
    nextReview: "2026-11-11",
    reviewHistory: [{
      id: "seed-red-1",
      date: "2026-11-10",
      occurredAt: "2026-11-10T15:00:00.000Z",
      grade: "red",
      assistance: "solution",
      blocker: "strategy",
      newStage: 0,
      intervalDays: 1,
    }],
  };
  // Memory shows skills after five graded problems.
  const others = [["Rotate Image", "rotate-image"], ["Word Search", "word-search"], ["Spiral Matrix", "spiral-matrix"], ["Jump Game", "jump-game"]]
    .map(([title, titleSlug]) => ({ ...seedProblem, id: titleSlug, title, titleSlug, topic: "Greedy", url: `https://leetcode.com/problems/${titleSlug}/`,
      reviewHistory: [{ ...seedProblem.reviewHistory[0], id: `seed-${titleSlug}` }] }));
  test.use({ seedState: { ...emptyState, problems: [seedProblem, ...others] } });

  test("Memory priority skills filter Library, mobile layout avoids overflow, and dark theme persists", async ({ page }) => {
    await page.getByRole("link", { name: "Memory", exact: true }).click();
    await expect(page.getByRole("progressbar", { name: "Skills practiced" })).toHaveAttribute("aria-valuetext", /\d+ of \d+ skills/);
    await page.locator('#attentionTopics [data-topic-filter="Arrays and Hashing"]').click();
    await expect(page.locator("#topicFilter")).toHaveValue("Arrays and Hashing");
    await page.getByRole("link", { name: "Memory", exact: true }).click();
    await page.locator("#viewAllTopicsBtn").click();
    const attention = page.locator("#attentionDialog");
    await expect(attention).toBeVisible();
    await attention.locator('[data-topic-filter="Arrays and Hashing"]').click();

    await expect(attention).toBeHidden();
    await expect(page.locator("#libraryView")).toBeVisible();
    await expect(page.locator("#topicFilter")).toHaveValue("Arrays and Hashing");
    await expect(page.locator("#problemRows")).toContainText("Group Anagrams");

    await page.setViewportSize({ width: 375, height: 812 });
    const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(hasOverflow).toBe(false);

    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await page.getByRole("radiogroup", { name: "Theme preference" }).getByText("Dark", { exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.getByRole("link", { name: "Practice", exact: true }).click();
    const changeBox = await page.locator("#practiceV2ChangeBtn").boundingBox();
    expect(changeBox.height).toBeLessThanOrEqual(48);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });

  test("Settings hides CSV onboarding and extension import preserves completionCount on already-graded problems", async ({ page, request, qaOrigin }) => {
    await page.route("**/api/env", async (route) => {
      const response = await route.fetch();
      const env = await response.json();
      await route.fulfill({ response, json: { ...env, authRequired: true, storageMode: "cloud", features: { ...env.features, leetcodeImport: true } } });
    });
    await page.route("**/api/me", (route) => route.fulfill({ json: {
      authenticated: true, allowed: true, user: { id: 1, email: "importer@example.test" }, sessionBinding: "importer-binding",
    } }));
    page.on("dialog", (dialog) => dialog.accept());
    await page.goto(`${qaOrigin}/settings`);
    await expect(page.locator("#csvImportInput")).toHaveCount(0);
    await expect(page.locator("#importMeta")).toBeHidden();
    await expect(page.locator("#leetcodeImportCard")).toHaveAttribute("data-ready", "true");

    await page.evaluate(() => window.postMessage({
      source: "leetcode-progress-extension",
      type: "LEETCODE_PROGRESS_CAPTURED",
      captureId: "cap-preserve-count",
      rows: [
        { slug: "group-anagrams", title: "Group Anagrams", date: "2026-11-01", result: "Accepted", submissions: 1 },
        { slug: "contains-duplicate", title: "Contains Duplicate", date: "2026-11-15", result: "Accepted", submissions: 1 },
      ],
    }, window.location.origin));
    const dialog = page.locator("#leetcodeImportDialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Save import" }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole("link", { name: "Library", exact: true }).click();
    await expect(page.locator("#problemRows")).toContainText("Contains Duplicate");
    const state = await readState(request, qaOrigin);
    const anagrams = state.problems.find((item) => item.titleSlug === "group-anagrams");
    const duplicate = state.problems.find((item) => item.titleSlug === "contains-duplicate");
    expect(anagrams.completionCount).toBe(1);
    expect(duplicate).toBeUndefined();
    expect(state.leetcodeImportHistory.map((problem) => problem.slug)).toEqual(
      expect.arrayContaining(["group-anagrams", "contains-duplicate"]),
    );
  });

  test("409 save conflict on backfill preserves inputs and shows inline dialog error", async ({ page }) => {
    page.on("dialog", (dialog) => dialog.accept());
    await page.route("**/api/state", async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({ status: 409, json: { currentRevision: 99 } });
        return;
      }
      await route.continue();
    });

    await page.getByRole("link", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: "Log attempt for Group Anagrams" }).click();
    await page.locator("#backfillDate").fill("2026-12-03");
    await page.locator("#backfillGrade").selectOption("green");
    await page.locator("#backfillNote").fill("Keep my conflict draft");
    await page.getByRole("button", { name: "Add past attempt" }).click();

    await expect(page.locator("#backfillDialog")).toBeVisible();
    await expect(page.locator("#backfillNote")).toHaveValue("Keep my conflict draft");
    await expect(page.locator("#backfillError")).toBeVisible();
    await expect(page.locator("#backfillError")).toContainText("Reload before adding this backfill");
  });
});

test.describe("Past attempt unknown friction", () => {
  const first = { id: "unknown-friction", title: "Group Anagrams", titleSlug: "group-anagrams", topic: "Arrays and Hashing", difficulty: "Medium" };
  const second = { id: "no-friction", title: "3Sum", titleSlug: "3sum", topic: "Two Pointers", difficulty: "Medium" };
  const existing = { id: "existing", title: "Two Sum", titleSlug: "two-sum", topic: "Arrays and Hashing", difficulty: "Easy",
    reviewHistory: [{ date: "2026-11-01", grade: "green", friction: "none" }] };
  test.use({ seedState: { ...emptyState, problems: [first, second, existing] } });
  test("unknown and explicit none preserve grade, independent credit and schedule without rewriting history", async ({ page, request, qaOrigin }) => {
    const before = await readState(request, qaOrigin);
    await page.getByRole("link", { name: "Library", exact: true }).click();
    for (const [problem, friction] of [[first, "unknown"], [second, "none"]]) {
      await page.getByRole("button", { name: `Log attempt for ${problem.title}`, exact: true }).click();
      await page.locator("#backfillDate").fill("2026-12-01");
      await page.locator("#backfillGrade").selectOption("green");
      await chooseFrom(page, "#backfillFriction", friction);
      await page.locator("#backfillSlip").selectOption(friction);
      await page.locator("#backfillSolutionQuality").selectOption("expected");
      await page.getByRole("button", { name: "Add past attempt" }).click();
      await expect(page.locator("#backfillDialog")).toBeHidden();
    }
    const state = await readState(request, qaOrigin);
    const a = state.problems.find((item) => item.id === first.id);
    const b = state.problems.find((item) => item.id === second.id);
    for (const key of ["status", "stage", "nextReview", "greenStreak", "completionCount"]) expect(a[key]).toEqual(b[key]);
    expect(a.reviewHistory[0].grade).toBe("green");
    expect(b.reviewHistory[0].grade).toBe("green");
    expect(a.reviewHistory[0].friction).toBe("unknown");
    expect(b.reviewHistory[0].friction).toBe("none");
    const evidence = deriveV3Evidence(state, { today: "2026-12-05", now: "2026-12-05T17:00:00.000Z", catalog: [first, second], studyListScope: "all" });
    expect(evidence.independentMediumSlugs.has(first.titleSlug)).toBe(true);
    expect(evidence.independentMediumSlugs.has(second.titleSlug)).toBe(true);
    expect(state.problems.find((item) => item.id === existing.id).reviewHistory).toEqual(before.problems.find((item) => item.id === existing.id).reviewHistory);
  });
});
