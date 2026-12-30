const { test, expect } = require("@playwright/test");
const { emptyState, startIsolatedQa } = require("../helpers/qa-server");

let qa;
test.beforeEach(async () => { qa = null; });
test.afterEach(async () => { if (qa) await qa.close(); });

test("messy legacy JSON backup heals invalid dates, NaN counts, unsafe URLs, and duplicate aliases", async ({ page, request }) => {
  qa = await startIsolatedQa(emptyState);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("dialog", (dialog) => dialog.accept());

  await page.goto(`${qa.origin}/settings`);
  const dirtyBackup = {
    version: 4,
    problems: [
      {
        id: "legacy-vp-1",
        title: "Valid Parenthesis",
        titleSlug: "valid-parenthesis",
        topic: "Arrays & Hashing",
        difficulty: "easy",
        completionCount: "N/A",
        nextReview: "9999-99-99",
        url: "https://leetcode.com/problems/valid-parentheses/?envType=daily-question",
        complexityKnown: true,
        reviewHistory: [
          { date: "2026-11-10", grade: "green", newStage: 1, intervalDays: 3, nextReview: "2026-11-13" },
          { date: "9999-99-99", grade: "green", nextReview: "2026-02-31" },
        ],
      },
      {
        id: "legacy-dup-1",
        title: "Contains Duplicate",
        titleSlug: "contains-duplicate",
        url: "javascript:alert(1)",
        difficulty: "Easy",
        completionCount: 0,
        nextReview: "2026-02-31",
        reviewHistory: [],
      },
      {
        id: "legacy-vp-2",
        title: "Valid Parentheses",
        titleSlug: "valid-parentheses",
        topic: "Stack",
        difficulty: "Easy",
        completionCount: 0,
        reviewHistory: [],
      },
    ],
    sessions: [],
  };

  // The app turns an import away while the first save of a new tracker is still running.
  await expect(page.locator("#saveStatus")).toContainText("Saved");
  await page.locator("#jsonImportInput").setInputFiles({
    name: "dirty-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(dirtyBackup), "utf8"),
  });

  await page.getByRole("link", { name: "Library", exact: true }).click();
  await expect(page.locator("#problemRows")).toContainText(/Valid Parenthes/);
  await expect(page.locator("#problemRows")).toContainText("Contains Duplicate");

  // The import saves to the server in the background, so wait for the healed rows to land there.
  let state;
  await expect.poll(async () => {
    state = await (await request.get(`${qa.origin}/api/state`)).json();
    return state.problems.filter((p) => p.titleSlug === "valid-parentheses").length;
  }).toBe(1);
  await page.reload();
  await expect(page.locator("#problemRows")).toContainText("Contains Duplicate");

  const vpRows = state.problems.filter((p) => p.titleSlug === "valid-parentheses");
  const dup = state.problems.find((p) => p.titleSlug === "contains-duplicate");

  expect(vpRows).toHaveLength(1);
  expect(vpRows[0].complexityKnown).toBe(true);
  expect(Number.isFinite(vpRows[0].completionCount)).toBe(true);
  expect(vpRows[0].nextReview).not.toBe("9999-99-99");
  expect(vpRows[0].nextReview).not.toContain("NaN");

  expect(dup.url).not.toContain("javascript:");
  expect(dup.nextReview).not.toBe("2026-02-31");
  expect(dup.nextReview).not.toContain("NaN");
  expect(errors).toEqual([]);
});

test("multi-tab concurrency protects Tab A completion from stale Tab B backfill overwrite", async ({ browser, request }) => {
  const seed = {
    ...emptyState,
    problems: [
      { id: "two-sum", title: "Two Sum", titleSlug: "two-sum", topic: "Arrays and Hashing", difficulty: "Easy", listMemberships: ["blind75"] },
      { id: "valid-anagram", title: "Valid Anagram", titleSlug: "valid-anagram", topic: "Arrays and Hashing", difficulty: "Easy", listMemberships: ["blind75"] },
    ],
  };
  qa = await startIsolatedQa(seed);
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();
  pageA.on("dialog", (d) => d.accept());
  pageB.on("dialog", (d) => d.accept());

  try {
    await pageA.goto(`${qa.origin}/index.html`);
    await pageB.goto(`${qa.origin}/library`);
    await expect(pageA.locator("#practiceV2ReadyTitle")).toBeVisible();
    await expect(pageB.locator("#problemRows")).toContainText("Valid Anagram");

    // Tab A finishes and saves a full Practice V2 rep cleanly (advancing server revision)
    const practicedTitle = (await pageA.locator("#practiceV2ReadyTitle").textContent()).trim();
    await pageA.getByRole("button", { name: "Begin rep", exact: true }).click();
    await pageA.getByRole("button", { name: "I finished the attempt" }).click();
    await pageA.locator('[data-v2-grade="green"]').click();
    await pageA.getByRole("button", { name: "Continue", exact: true }).click();
    await pageA.locator("#practiceV2SolutionQuality").selectOption("expected");
    await pageA.getByRole("button", { name: "Save rep" }).click();
    await expect(pageA.locator("#practiceV2CompleteTitle")).toBeVisible();

    // Stale Tab B attempts to log a manual backfill -> hits 409, keeps draft intact, never clobbers Tab A
    const otherTitle = practicedTitle === "Two Sum" ? "Valid Anagram" : "Two Sum";
    await pageB.getByRole("button", { name: `Log attempt for ${otherTitle}`, exact: true }).click();
    await pageB.locator("#backfillDate").fill("2026-12-03");
    await pageB.locator("#backfillGrade").selectOption("yellow");
    await pageB.locator("#backfillNote").fill("Preserve this stale tab note");
    await pageB.getByRole("button", { name: "Add past attempt" }).click();

    await expect(pageB.locator("#backfillDialog")).toBeVisible();
    await expect(pageB.locator("#backfillNote")).toHaveValue("Preserve this stale tab note");
    await expect(pageB.locator("#backfillError")).toContainText("Reload before adding this backfill");

    const finalState = await (await request.get(`${qa.origin}/api/state`)).json();
    const aProblem = finalState.problems.find((p) => p.title === practicedTitle);
    const bProblem = finalState.problems.find((p) => p.title === otherTitle);
    expect(aProblem.reviewHistory).toHaveLength(1);
    expect(bProblem.reviewHistory || []).toHaveLength(0);
  } finally {
    await contextA.close();
    await contextB.close();
  }
});

test("network drop at begin and mid-save preserves drafts and retries exact-once without duplicate history", async ({ page, request }) => {
  qa = await startIsolatedQa({
    ...emptyState,
    problems: [
      { id: "contains-duplicate", title: "Contains Duplicate", titleSlug: "contains-duplicate", difficulty: "Easy", listMemberships: ["blind75"] },
    ],
  });
  let interceptMode = "none";
  await page.route("**/api/state", async (route) => {
    if (route.request().method() === "POST" && interceptMode !== "none") {
      const mode = interceptMode;
      interceptMode = "none";
      if (mode === "abort") return route.abort("failed");
      return route.fulfill({ status: 503, body: "temporary failure" });
    }
    await route.continue();
  });

  await page.goto(`${qa.origin}/index.html`);
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText("Contains Duplicate");

  // Drop connection on Begin rep -> safely stays Ready with inline notice, then retries cleanly
  interceptMode = "abort";
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await expect(page.locator("#practiceV2ActionStatus")).toContainText("Try again when your connection is stable");
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();

  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.locator("#practiceV2SolutionQuality").selectOption("expected");
  await page.locator("#practiceV2Note").fill("Network drop test note");

  // Failure 1 (connection aborted) & Failure 2 (503) at Save rep both keep reflection intact
  interceptMode = "abort";
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2Note")).toHaveValue("Network drop test note");
  await expect(page.locator("#practiceV2Error")).toBeVisible();

  interceptMode = "503";
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2Note")).toHaveValue("Network drop test note");

  // Retry succeeds cleanly with exactly 1 recorded attempt
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();

  const saved = await (await request.get(`${qa.origin}/api/state`)).json();
  expect(saved.problems[0].reviewHistory).toHaveLength(1);
  expect(saved.problems[0].reviewHistory[0].note).toBe("Network drop test note");
});

test("overnight midnight + Spring Forward DST sleep handles Ready staleness and active attempts cleanly", async ({ page, request }) => {
  qa = await startIsolatedQa({
    ...emptyState,
    problems: [
      { id: "contains-duplicate", title: "Contains Duplicate", titleSlug: "contains-duplicate", difficulty: "Easy", listMemberships: ["blind75"] },
    ],
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.clock.install({ time: new Date("2026-03-07T23:55:00-05:00") });
  await page.goto(`${qa.origin}/index.html`);
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText("Contains Duplicate");

  // Scenario A: Stay in Ready overnight across Spring Forward DST, wake next morning -> explicit refresh required cleanly
  await page.clock.setFixedTime(new Date("2026-03-08T09:15:00-04:00"));
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await expect(page.locator("#practiceV2RefreshBtn")).toBeVisible();
  await page.getByRole("button", { name: "Refresh recommendation" }).click();
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText("Contains Duplicate");

  // Scenario B: Begin attempt just before midnight (2026-03-08 -> 2026-03-09 rollover), finish next morning cleanly
  await page.clock.setFixedTime(new Date("2026-03-08T23:55:00-04:00"));
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await page.clock.setFixedTime(new Date("2026-03-09T09:10:00-04:00"));
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.locator("#practiceV2SolutionQuality").selectOption("expected");
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();

  const state = await (await request.get(`${qa.origin}/api/state`)).json();
  expect(state.problems[0].reviewHistory).toHaveLength(1);
  expect(state.problems[0].reviewHistory[0].date).toBe("2026-03-09");
  expect(errors).toEqual([]);
});

test("stale in-progress rep across reload offers immediate recovery and never permanently traps the tab", async ({ browser, request }) => {
  const seed = {
    ...emptyState,
    problems: [
      { id: "two-sum", title: "Two Sum", titleSlug: "two-sum", topic: "Arrays and Hashing", difficulty: "Easy", listMemberships: ["blind75"] },
      { id: "valid-anagram", title: "Valid Anagram", titleSlug: "valid-anagram", topic: "Arrays and Hashing", difficulty: "Easy", listMemberships: ["blind75"] },
    ],
  };
  qa = await startIsolatedQa(seed);
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();
  const errors = [];
  pageA.on("pageerror", (err) => errors.push(err.message));

  try {
    await pageA.goto(`${qa.origin}/index.html`);
    await expect(pageA.locator("#practiceV2ReadyTitle")).toBeVisible();

    // Tab A begins a rep and reaches Reflect with an unsaved note
    await pageA.getByRole("button", { name: "Begin rep", exact: true }).click();
    await pageA.getByRole("button", { name: "I finished the attempt" }).click();
    await pageA.locator('[data-v2-grade="green"]').click();
    await pageA.getByRole("button", { name: "Continue", exact: true }).click();
    await pageA.locator("#practiceV2SolutionQuality").selectOption("expected");
    await pageA.locator("#practiceV2Note").fill("Keep this draft across reload so I can copy it");

    // Another window/tab edits another problem in Library while Tab A is mid-reflection
    // (leaving Tab A's active problem eligible so reload keeps the reflection draft!)
    await pageB.goto(`${qa.origin}/library`);
    await pageB.getByRole("button", { name: "Log attempt for Valid Anagram" }).click();
    await pageB.locator("#backfillDate").fill("2026-12-03");
    await pageB.locator("#backfillGrade").selectOption("yellow");
    await pageB.locator("#backfillNote").fill("Tab B update");
    await pageB.getByRole("button", { name: "Add past attempt" }).click();
    await expect(pageB.locator("#backfillDialog")).toBeHidden();

    // Tab A tries Save rep -> hits 409 conflict, marks runtime stale, surfaces recovery CTA without losing note
    await pageA.getByRole("button", { name: "Save rep" }).click();
    await expect(pageA.locator("#practiceV2Error")).toContainText("newer tracker data");
    await expect(pageA.locator("#practiceV2StaleBanner")).toBeVisible();
    await expect(pageA.locator("#practiceV2ErrorResetBtn")).toBeVisible();
    await expect(pageA.locator("#practiceV2Note")).toHaveValue("Keep this draft across reload so I can copy it");

    // Reloading Tab A preserves draft to copy, immediately warns, and lets user go Back to ready cleanly
    await pageA.reload();
    await expect(pageA.locator("#practiceV2StaleBanner")).toBeVisible();
    await expect(pageA.locator("#practiceV2Note")).toHaveValue("Keep this draft across reload so I can copy it");
    await pageA.getByRole("button", { name: "Save rep" }).click();
    await expect(pageA.locator("#practiceV2Error")).toContainText("Tracker data changed after this rep started");

    // Navigating backwards manually (Change grade -> Back to attempt -> Back to ready) clears stale lockup
    await pageA.getByRole("button", { name: "Change grade", exact: true }).click();
    await expect(pageA.locator("#practiceV2StaleBanner")).toBeVisible();
    await pageA.getByRole("button", { name: "Back to attempt", exact: true }).click();
    await expect(pageA.locator("#practiceV2StaleBanner")).toBeVisible();
    await pageA.getByRole("button", { name: "Back to ready", exact: true }).click();
    await expect(pageA.locator("#practiceV2StaleBanner")).toBeHidden();
    await expect(pageA.locator("#practiceV2ReadyTitle")).toBeVisible();

    // Now test 1-click Choose fresh recommendation button directly after reload
    await pageA.getByRole("button", { name: "Begin rep", exact: true }).click();
    await pageA.getByRole("button", { name: "I finished the attempt" }).click();
    await pageA.locator('[data-v2-grade="green"]').click();
    await pageA.getByRole("button", { name: "Continue", exact: true }).click();
    await pageB.reload();
    await pageB.getByRole("button", { name: "Log attempt for Two Sum", exact: true }).click();
    await pageB.locator("#backfillDate").fill("2026-12-03");
    await pageB.locator("#backfillGrade").selectOption("green");
    await pageB.getByRole("button", { name: "Add past attempt" }).click();
    await expect(pageB.locator("#backfillDialog")).toBeHidden();

    await pageA.reload();
    await expect(pageA.locator("#practiceV2StaleBanner")).toBeVisible();
    await pageA.locator("#practiceV2ResetStaleBtn").click();
    await expect(pageA.locator("#practiceV2StaleBanner")).toBeHidden();
    await expect(pageA.locator("#practiceV2ReadyTitle")).toBeVisible();

    // Verify new attempt saves cleanly in the previously-stuck tab!
    await pageA.getByRole("button", { name: "Begin rep", exact: true }).click();
    await pageA.getByRole("button", { name: "I finished the attempt" }).click();
    await pageA.locator('[data-v2-grade="green"]').click();
    await pageA.getByRole("button", { name: "Continue", exact: true }).click();
    await pageA.locator("#practiceV2SolutionQuality").selectOption("expected");
    await pageA.getByRole("button", { name: "Save rep" }).click();
    await expect(pageA.locator("#practiceV2CompleteTitle")).toBeVisible();

    const finalState = await (await request.get(`${qa.origin}/api/state`)).json();
    const totalAttempts = finalState.problems.reduce((sum, p) => sum + (p.reviewHistory || []).length, 0);
    expect(totalAttempts).toBe(3);
    expect(errors).toEqual([]);
  } finally {
    await contextA.close();
    await contextB.close();
  }
});
