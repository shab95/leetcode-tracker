const { test, expect, chooseFrom, emptyState, fixedTime, readState } = require("./qa-fixture");

const readyTitle = "#practiceV2ReadyTitle";
const nextRep = "#practiceV2NextBtn";
const efficiency = "#practiceV2SolutionQuality";
const titleFor = (page) => page.locator(readyTitle);
const savedResult = (page) => page.locator("#practiceV2CompleteTitle");

async function chooseAnother(page) {
  await page.getByRole("button", { name: "Choose another", exact: true }).click();
  return page.getByRole("dialog", { name: "Why choose another problem?" });
}

async function reflect(page, grade = "green", finishAt) {
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await expect(page.getByRole("button", { name: "I finished the attempt" })).toBeVisible();
  if (finishAt) await page.clock.setFixedTime(finishAt);
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await page.locator(`[data-v2-grade="${grade}"]`).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save rep" })).toBeVisible();
}

async function saveRep(page) {
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(savedResult(page)).toBeVisible();
}

function recordedAttempts(state) {
  return state.problems.flatMap((problem) => problem.reviewHistory)
    .filter((entry) => entry.attemptId);
}

test("Ready and skip controls fit a narrow viewport, require valid feedback and restore focus", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await expect(titleFor(page)).toHaveText("Contains Duplicate");
  await expect(page.getByRole("heading", { name: "Practice", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Begin rep", exact: true })).toBeInViewport();
  await expect(page.getByLabel("Practice scope")).toBeVisible();
  await expect(page.getByRole("button", { name: /Mark familiar/ })).toHaveCount(0);
  const dialog = await chooseAnother(page);
  const skip = dialog.getByRole("button", { name: "Skip problem" });
  await expect(skip).toBeDisabled();
  await expect(skip).toHaveCSS("background-image", "none");
  const energy = dialog.getByLabel("Energy right now (optional)");
  await energy.selectOption("fresh");
  await expect(skip).toBeDisabled();
  await energy.selectOption({ label: "Feeling mid" });
  await expect(skip).toBeDisabled();
  await energy.selectOption("tired");
  await expect(skip).toBeEnabled();
  await energy.selectOption("");
  await dialog.getByRole("checkbox", { name: "Other", exact: true }).check();
  await expect(skip).toBeDisabled();
  await dialog.getByRole("textbox").fill("  ");
  await expect(skip).toBeDisabled();
  await dialog.getByRole("textbox").fill("Different practice today");
  await expect(skip).toBeEnabled();
  const bounds = await dialog.boundingBox();
  expect(bounds.width).toBeLessThan(390);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Choose another", exact: true })).toBeFocused();
});

test("the workspace reloads on the current route and keeps the selected theme and study list", async ({ page }) => {
  await expect(page.getByLabel("Practice scope")).toHaveValue("auto");
  await page.getByLabel("Practice scope").selectOption("neetcode250");
  await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Library", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: "Library", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("link", { name: "Memory", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Memory", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Practice", exact: true }).click();
  await expect(page.getByLabel("Practice scope")).toHaveValue("neetcode250");
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await expect(page.getByRole("button", { name: "I finished the attempt" })).toBeVisible();
  await expect(page.getByLabel("Practice scope")).toBeDisabled();
  await page.reload();
  await expect(page.getByRole("button", { name: "I finished the attempt" })).toBeVisible();
});

test.describe("a rep already started outside the study catalog", () => {
  test.use({ seedState: { ...emptyState, practicePlan: { studyListScope: "all" }, problems: [{
    id: "my-extra-exercise", title: "My Extra Exercise", titleSlug: "my-extra-exercise", topic: "General",
    difficulty: "Easy", status: "review", stage: 0, nextReview: "2026-12-05",
    reviewHistory: [{ id: "previous-miss", grade: "red", date: "2026-12-04" }],
  }] } });

  test("an Auto scope rollout preserves its draft and original recommendation", async ({ page, request, qaOrigin }) => {
    await expect(titleFor(page)).toHaveText("My Extra Exercise");
    await reflect(page);
    await page.locator("#practiceV2Note").fill("Finish this draft after the scope update");
    await page.locator(efficiency).selectOption("unknown");
    const previous = await readState(request, qaOrigin);
    const update = await request.post(qaOrigin + "/api/state", { data: {
      ...previous,
      migratedFromRevision: previous.revision,
      practicePlan: { ...previous.practicePlan, studyListScope: "auto" },
      practiceV2Queue: null,
    } });
    await expect(update).toBeOK();
    await page.reload();
    await expect(page.getByLabel("Practice scope")).toHaveValue("auto");
    await expect(page.locator("#practiceV2Note")).toHaveValue("Finish this draft after the scope update");
    await saveRep(page);
    expect(recordedAttempts(await readState(request, qaOrigin))).toMatchObject([{
      note: "Finish this draft after the scope update", studyListScope: "all",
    }]);
  });
});

test("Practice keeps the same frame and side rail through every desktop step", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 880 });
  const frame = page.locator("#todayPanel");
  const rail = page.locator(".practice-support");
  const progress = frame.locator('[aria-current="step"]');
  const placement = async (element) => element.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return [rect.left, rect.top + window.scrollY, rect.width].map(Math.round);
  });
  const readyFrame = await placement(frame);
  const readyRail = await placement(rail);
  expect(readyRail[0]).toBeGreaterThan(readyFrame[0] + readyFrame[2]);
  const checkPlacement = async (step) => {
    await expect(progress).toHaveAttribute("data-v2-step", step);
    expect(await placement(frame)).toEqual(readyFrame);
    expect(await placement(rail)).toEqual(readyRail);
  };

  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await checkPlacement("attempting");
  await expect(page.getByLabel("Practice scope")).toBeDisabled();
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await checkPlacement("reflecting");
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await checkPlacement("reflecting");
  await page.locator(efficiency).selectOption("unknown");
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.getByRole("link", { name: "Memory", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Memory", exact: true })).toBeInViewport();
  await page.getByRole("link", { name: "Practice", exact: true }).click();
  await checkPlacement("reflecting");
  await saveRep(page);
  await expect(savedResult(page)).toBeInViewport();
  await checkPlacement("completed");
});

test("different-topic skip changes topic and retains multiple reasons when restored", async ({ page, request, qaOrigin }) => {
  await expect(titleFor(page)).toHaveText("Contains Duplicate");
  const dialog = await chooseAnother(page);
  await dialog.getByRole("checkbox", { name: "Wanted a different topic" }).check();
  await dialog.getByRole("checkbox", { name: "Too similar to recent practice" }).check();
  await dialog.getByLabel("Energy right now (optional)").selectOption({ label: "Feeling mid" });
  await dialog.getByRole("button", { name: "Skip problem" }).click();
  await expect(titleFor(page)).toHaveText("Valid Palindrome");
  await page.reload();
  await expect(titleFor(page)).toHaveText("Valid Palindrome");
  await page.getByRole("button", { name: "Restore previous pick" }).click();
  await expect(titleFor(page)).toHaveText("Contains Duplicate");
  await expect.poll(async () => (await readState(request, qaOrigin)).practiceTelemetry
    .find((event) => event.kind === "choose-another")?.restoredAt).toBeTruthy();
  const state = await readState(request, qaOrigin);
  const skip = state.practiceTelemetry.find((event) => event.kind === "choose-another");
  expect(skip).toMatchObject({
    skipReasons: ["repeated-topic", "too-similar"], priorTaskType: "learn",
    skipFeedback: { energy: "mid", formVersion: 3, localTime: "12:00:00", timeZone: "America/New_York" },
    restoredAt: expect.any(String),
  });
  expect(skip.restoredAt).not.toBe("");
  expect(recordedAttempts(state)).toHaveLength(0);
});

test("Too easy explains the adjustment and can move Auto to a different Easy", async ({ page, request, qaOrigin }) => {
  await expect(titleFor(page)).toHaveText("Contains Duplicate");
  const dialog = await chooseAnother(page);
  const hint = dialog.getByRole("status");
  const tooEasy = dialog.getByRole("checkbox", { name: "Too easy", exact: true });
  await expect(hint).toBeHidden();
  await tooEasy.check();
  await expect(hint).toContainText("look for a better next pick");
  await tooEasy.uncheck();
  await expect(hint).toBeHidden();
  await tooEasy.check();
  await dialog.getByRole("button", { name: "Skip problem" }).click();
  await expect(titleFor(page)).toHaveText("Valid Palindrome");
  await expect(page.locator("#practiceV2Difficulty")).toHaveText("Easy");
  await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
  await page.reload();
  await expect(titleFor(page)).toHaveText("Valid Palindrome");
  const state = await readState(request, qaOrigin);
  expect(state.practiceTelemetry.find((item) => item.kind === "choose-another").skipReasons).toEqual(["too-easy"]);
  expect(recordedAttempts(state)).toHaveLength(0);
});

test("familiarity is a reversible, ungraded deferral across reloads", async ({ page, request, qaOrigin }) => {
  const dialog = await chooseAnother(page);
  await dialog.getByRole("checkbox", { name: /Mark familiar for later review/ }).check();
  await dialog.getByRole("button", { name: "Skip and review later" }).click();
  await expect(page.getByText(/Marked familiar. Contains Duplicate can come back from/)).toBeVisible();
  await page.reload();
  await expect(titleFor(page)).not.toHaveText("Contains Duplicate");
  await page.getByRole("button", { name: "Restore previous pick" }).click();
  await expect(page.getByText(/Familiarity mark undone/)).toBeVisible();
  const state = await readState(request, qaOrigin);
  const entry = state.problems[0].reviewHistory[0];
  const event = state.practiceTelemetry.find((item) => item.kind === "choose-another-familiar");
  expect(entry).toMatchObject({ kind: "familiarity", id: event.id, revokedAt: event.restoredAt });
  expect(entry.grade).toBeUndefined();
  expect(entry.revokedAt).toBeTruthy();
});

test("keyboard approach selection keeps focus and changing efficiency clears the old preset", async ({ page, request, qaOrigin }) => {
  await reflect(page);
  const brute = page.getByRole("button", { name: /Nested pairwise comparison/ });
  await brute.focus();
  await brute.press("Space");
  await expect(brute).toBeFocused();
  await expect(brute).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(efficiency)).toHaveValue("brute-force");
  await page.locator(efficiency).selectOption("unknown");
  await expect(brute).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#practiceV2SaveGoalBox")).toBeHidden();
  await page.getByRole("button", { name: /Other approach/ }).click();
  await expect(page.getByLabel("Approach name (optional)")).toBeFocused();
  await page.getByLabel("Approach name (optional)").fill("My approach");
  await page.getByRole("textbox", { name: "Time complexity", exact: true }).fill("O(n log n)");
  await page.getByRole("textbox", { name: "Space complexity", exact: true }).fill("O(n)");
  await page.getByRole("button", { name: "Change grade", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("button", { name: /Other approach/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("textbox", { name: "Time complexity", exact: true })).toHaveValue("O(n log n)");
  await page.getByRole("radio", { name: "Good pick", exact: true }).check();
  await page.getByRole("checkbox", { name: "Right challenge" }).check();
  await saveRep(page);
  const [entry] = recordedAttempts(await readState(request, qaOrigin));
  expect(entry).toMatchObject({
    grade: "green", attemptType: "new", solutionQuality: "unknown", approachTier: "",
    approachTitle: "My approach", timeComplexity: "O(n log n)", spaceComplexity: "O(n)",
    pickFeedback: { rating: "good", reasons: ["right-challenge"] },
  });
});

test("a new title starts clean after abandoning a reflection while back keeps the same attempt", async ({ page }) => {
  await reflect(page);
  await page.getByRole("button", { name: /Other approach/ }).click();
  await page.getByLabel("Approach name (optional)").fill("First attempt approach");
  await page.locator("#practiceV2Note").fill("First attempt note");
  await page.getByRole("radio", { name: "Good pick", exact: true }).check();
  await page.getByRole("checkbox", { name: "Right challenge" }).check();
  await page.getByRole("button", { name: "Change grade", exact: true }).click();
  await page.getByRole("button", { name: "Back to attempt" }).click();
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await expect(page.locator('[data-v2-grade="green"]')).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator("#practiceV2Note")).toHaveValue("First attempt note");
  await expect(page.getByLabel("Approach name (optional)")).toHaveValue("First attempt approach");
  await expect(page.getByRole("checkbox", { name: "Right challenge" })).toBeChecked();

  await page.getByRole("button", { name: "Change grade", exact: true }).click();
  await page.getByRole("button", { name: "Back to attempt" }).click();
  await page.getByRole("button", { name: "Back to ready" }).click();
  const firstTitle = await titleFor(page).textContent();
  const dialog = await chooseAnother(page);
  await dialog.getByRole("checkbox", { name: "Wanted a different topic" }).check();
  await dialog.getByRole("button", { name: "Skip problem" }).click();
  await expect(titleFor(page)).not.toHaveText(firstTitle);
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await expect(page.locator('[data-v2-grade="green"]')).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeDisabled();
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator("#practiceV2Note")).toHaveValue("");
  await expect(page.locator("#practiceV2SolutionQuality")).toHaveValue("");
  await expect(page.locator("#practiceV2ApproachTitle")).toHaveValue("");
  await expect(page.getByRole("radio", { name: "No rating" })).toBeChecked();
});

test("a failed save keeps the reflection and a retry records one attempt", async ({ page, request, qaOrigin }) => {
  await reflect(page, "yellow");
  await page.locator(efficiency).selectOption("suboptimal");
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2Error")).toContainText("Choose whether you used help");
  await chooseFrom(page, "#practiceV2Assistance", "hint");
  await chooseFrom(page, "#practiceV2Blocker", "wrong-approach");
  await page.getByRole("radio", { name: "Bad pick", exact: true }).check();
  await page.getByRole("checkbox", { name: "Too time-consuming" }).check();
  await page.route("**/api/state", async (route) => {
    if (route.request().method() === "POST") await route.fulfill({ status: 503, body: "" });
    else await route.continue();
  });
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2Error")).toContainText("Your reflection is still here");
  await expect(page.getByRole("checkbox", { name: "Too time-consuming" })).toBeChecked();
  expect(recordedAttempts(await readState(request, qaOrigin))).toHaveLength(0);
  await page.unroute("**/api/state");
  await saveRep(page);
  expect(recordedAttempts(await readState(request, qaOrigin))).toMatchObject([{
    grade: "yellow", assistance: "hint", blocker: "wrong-approach",
    pickFeedback: { rating: "bad", reasons: ["too-time-consuming"] },
  }]);
});

test("each reason has an example that opens by hover and keyboard without choosing or closing", async ({ page }) => {
  await reflect(page, "yellow");
  const group = page.locator("#practiceV2Blocker");
  const options = group.locator(".multi-select-options");
  const tip = page.locator("#termTip");
  await group.locator(".multi-select-button").click();
  await expect(options.locator(".term-tip")).toHaveCount(6);
  await options.locator(".term-tip").nth(2).hover();
  await expect(tip).toContainText("how to tell when two overlap");
  await options.locator(".term-tip").nth(3).click();
  await expect(tip).toContainText("before coding");
  await expect(options).toBeVisible();
  await expect(options.locator("input:checked")).toHaveCount(0);
  // Escape closes the example first, then the answers.
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();
  await expect(options).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(options).toBeHidden();

  await group.locator(".multi-select-button").press("ArrowDown");
  await expect(options.locator('input[value="no-start"]')).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(tip).toContainText("sorting them first");
  await page.keyboard.press("ArrowDown");
  await expect(options.locator('input[value="wrong-approach"]')).toBeFocused();
  await page.keyboard.press("Space");
  // It stays open for more answers, and Enter closes it.
  await expect(options).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(options).toBeHidden();
  await expect(group.locator(".multi-select-button")).toHaveText("My approach was wrong or not efficient enough");
});

test("just slow is offered only for a solve past the target or without a time", async ({ page }) => {
  await reflect(page, "yellow", new Date(fixedTime.getTime() + 12 * 60_000));
  const slow = page.locator('#practiceV2Blocker input[value="time"]');
  const row = page.locator("#practiceV2Blocker .choice-row").filter({ has: page.locator('input[value="time"]') });
  const minutes = page.locator("#practiceV2Elapsed");
  await page.locator("#practiceV2Blocker .multi-select-button").click();
  await expect(page.locator("#practiceV2Blocker .choice-row:visible")).toHaveCount(5);
  // The arrow keys skip it.
  await page.locator('#practiceV2Blocker input[value="implementation"]').focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('#practiceV2Blocker input[value="other"]')).toBeFocused();
  await page.keyboard.press("Escape");

  await minutes.fill("21");
  await expect(row).not.toHaveAttribute("hidden");
  await minutes.fill("20");
  await expect(row).toHaveAttribute("hidden");
  await page.getByRole("checkbox", { name: "Don’t save elapsed time" }).check();
  await expect(row).not.toHaveAttribute("hidden");
  await page.getByRole("checkbox", { name: "Don’t save elapsed time" }).uncheck();

  // A new time doesn't clear the answer, but a problem that wasn't solved does.
  await minutes.fill("31");
  await chooseFrom(page, "#practiceV2Blocker", "time");
  await minutes.fill("3");
  await expect(slow).toBeChecked();
  await expect(row).not.toHaveAttribute("hidden");
  await page.getByRole("button", { name: "Change grade" }).click();
  await page.locator('[data-v2-grade="red"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(row).toHaveAttribute("hidden");
  await expect(page.locator("#practiceV2Blocker .multi-select-button")).toHaveText("Select all that apply");
});

test("just slow stands alone: choosing it clears the other reasons, and the other way around", async ({ page, request, qaOrigin }) => {
  await reflect(page, "yellow", new Date(fixedTime.getTime() + 31 * 60_000));
  const checked = page.locator("#practiceV2Blocker input:checked");
  const values = () => checked.evaluateAll((inputs) => inputs.map((input) => input.value));
  await chooseFrom(page, "#practiceV2Blocker", "no-start", "other", "time");
  expect(await values()).toEqual(["time"]);
  await chooseFrom(page, "#practiceV2Blocker", "implementation", "wrong-approach");
  expect(await values()).toEqual(["wrong-approach", "implementation"]);
  await chooseFrom(page, "#practiceV2Blocker", "time");
  await chooseFrom(page, "#practiceV2Assistance", "none");
  await page.locator(efficiency).selectOption("expected");
  await saveRep(page);
  const [saved] = recordedAttempts(await readState(request, qaOrigin));
  expect(saved.blocker).toBe("time");
  expect(saved).not.toHaveProperty("blockerTypes");
});

test("unticking just slow keeps the keyboard focus in the list, even when it is no longer offered", async ({ page }) => {
  await reflect(page, "yellow", new Date(fixedTime.getTime() + 31 * 60_000));
  await chooseFrom(page, "#practiceV2Blocker", "time");
  await page.locator("#practiceV2Elapsed").fill("5");
  await page.locator("#practiceV2Blocker .multi-select-button").press("ArrowDown");
  const slow = page.locator('#practiceV2Blocker input[value="time"]');
  await expect(slow).toBeFocused();
  await page.keyboard.press("Space");
  await expect(slow).not.toBeChecked();
  await expect(slow).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('#practiceV2Blocker input[value="other"]')).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.locator("#practiceV2Blocker .choice-row:visible")).toHaveCount(5);
});

test("a rep can record several kinds of help and several reasons", async ({ page, request, qaOrigin }) => {
  await reflect(page, "red");
  const help = page.locator("#practiceV2Assistance");
  const helpButton = page.getByRole("button", { name: /^Assistance used/ });
  const wrongButton = page.getByRole("button", { name: /^What went wrong\?/ });
  await expect(helpButton).toHaveText("Select all that apply");
  await chooseFrom(page, "#practiceV2Assistance", "hint", "none");
  await expect(helpButton).toHaveText("None");
  await chooseFrom(page, "#practiceV2Assistance", "hint", "ai");
  await expect(helpButton).toHaveText("Hint or small nudge, Asked AI");
  await expect(wrongButton).toHaveText("Select all that apply");
  // Clicked from the bottom up: the first one in the list still comes first.
  await chooseFrom(page, "#practiceV2Blocker", "other", "implementation", "plan-steps");
  await expect(wrongButton).toBeFocused();
  await expect(page.locator("#practiceV2NoteRequirement")).toHaveText("Required");
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2Error")).toContainText("Add a few words");
  await wrongButton.click();
  await expect(page.locator("#practiceV2BlockerOptions p")).toHaveText("Select all that apply. The first selected reason in this list guides your next practice.");
  await page.locator('#practiceV2Blocker input[value="other"]').uncheck();
  await page.keyboard.press("Escape");
  await expect(page.locator("#practiceV2NoteRequirement")).toHaveText("Optional");
  const reasons = "I had the right idea, but working out the exact steps was hard; I knew the steps, but getting the code right was hard";
  await page.reload();
  await expect(helpButton).toHaveText("Hint or small nudge, Asked AI");
  await expect(wrongButton).toHaveText(reasons);
  await expect(help.locator(".multi-select-options")).toBeHidden();
  await saveRep(page);
  expect(recordedAttempts(await readState(request, qaOrigin))).toMatchObject([{
    grade: "red", assistance: "ai", assistanceTypes: ["hint", "ai"],
    blocker: "plan-steps", blockerTypes: ["plan-steps", "implementation"],
  }]);
  // Undo brings every answer back, and saving again can change them.
  await page.getByRole("button", { name: "Undo this rep" }).click();
  await expect(wrongButton).toHaveText(reasons);
  await chooseFrom(page, "#practiceV2Blocker", "no-start");
  await saveRep(page);
  expect(recordedAttempts(await readState(request, qaOrigin))).toMatchObject([{
    blocker: "no-start", blockerTypes: ["no-start", "plan-steps", "implementation"],
  }]);
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await page.getByRole("button", { name: "Open details for Contains Duplicate", exact: true }).click();
  await page.getByRole("tab", { name: "History", exact: true }).click();
  for (const label of ["Used a hint", "Asked AI", "Finding an approach was hard", "Working out the exact steps was hard", "Getting the code right was hard"]) {
    await expect(page.locator("#historyList")).toContainText(label);
  }
});

test("the multi-select dropdown works by keyboard, stays on screen and never submits the rep", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await reflect(page, "red");
  const button = page.getByRole("button", { name: /^Assistance used/ });
  const options = page.locator("#practiceV2AssistanceOptions");
  await button.focus();
  await page.keyboard.press("ArrowDown");
  await expect(options.getByRole("checkbox", { name: "None" })).toBeFocused();
  const box = await options.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(740);
  for (const _ of [1, 2, 3, 4]) {
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Space");
  }
  // The list moves down as the chosen answers wrap onto more lines.
  const tallButton = await button.boundingBox();
  expect((await options.boundingBox()).y).toBeGreaterThanOrEqual(tallButton.y + tallButton.height);
  await page.keyboard.press("Enter");
  await expect(options).toBeHidden();
  await expect(button).toBeFocused();
  await expect(button).toHaveText("Hint or small nudge, Viewed a solution, Read the editorial, Asked AI");
  await expect(page.locator("#practiceV2Error")).toBeEmpty();
  await button.click();
  await page.getByRole("heading", { name: "What happened?" }).click();
  await expect(options).toBeHidden();
});

test("passive time and the same rep survive grading reload, completion reload and undo", async ({ page, request, qaOrigin }) => {
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await expect(page.getByRole("button", { name: "I finished the attempt" })).toBeVisible();
  await page.clock.setFixedTime(new Date(fixedTime.getTime() + 6 * 60_000));
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await expect(page.locator("#practiceV2GradeTiming")).toBeVisible();
  await expect(page.locator("#practiceV2GradeTiming")).toContainText("6 min");
  await expect(page.locator("#practiceV2GreenTimeHint")).toContainText("Within 20 min target");
  await expect(page.locator("#practiceV2YellowTimeHint")).toContainText("Over 25 min");
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save rep" })).toBeVisible();
  await page.locator(efficiency).selectOption("expected");
  await page.reload();
  await expect(page.locator("#practiceV2ElapsedAutoHint")).toContainText("6 min");
  await saveRep(page);
  const [first] = recordedAttempts(await readState(request, qaOrigin));
  expect(first.attemptDurationSeconds).toBe(360);
  await page.reload();
  await page.getByRole("button", { name: "Undo this rep" }).click();
  await expect(page.locator("#practiceV2AttemptTitle")).toHaveText("Contains Duplicate");
  await expect(page.locator(efficiency)).toHaveValue("expected");
  await expect.poll(async () => recordedAttempts(await readState(request, qaOrigin))).toHaveLength(0);
  await saveRep(page);
  expect(recordedAttempts(await readState(request, qaOrigin))).toMatchObject([{
    attemptId: first.attemptId, attemptDurationSeconds: 360,
  }]);
});

test("grading lets the user enter elapsed time against yellow and green target minutes and syncs to reflection", async ({ page, request, qaOrigin }) => {
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await expect(page.locator("#practiceV2GreenTimeHint")).toContainText("Target: 20 min");
  await expect(page.locator("#practiceV2YellowTimeHint")).toContainText("Over 25 min");
  await page.locator('[data-v2-grade="yellow"]').click();
  await page.locator("#practiceV2GradeElapsed").fill("250");
  await expect(page.locator("#practiceV2ContinueGradeBtn")).toBeDisabled();
  await page.locator("#practiceV2GradeElapsed").fill("25.25");
  await expect(page.locator("#practiceV2GradeTiming")).toContainText("25.25 min entered");
  await expect(page.locator("#practiceV2YellowTimeHint")).toContainText("Well past the 20 min target (+5.3 min)");
  await expect(page.locator("#practiceV2YellowTimeHint")).toHaveAttribute("data-pace-match", "true");
  await page.reload();
  await expect(page.locator("#practiceV2GradeElapsed")).toHaveValue("25.25");
  await expect(page.locator("#practiceV2YellowTimeHint")).toContainText("Well past the 20 min target (+5.3 min)");
  // Up to a quarter over the target still counts as on time.
  await page.locator("#practiceV2GradeElapsed").fill("25");
  await expect(page.locator("#practiceV2GreenTimeHint")).toHaveText("Close to the 20 min target");
  await expect(page.locator("#practiceV2YellowTimeHint")).toHaveAttribute("data-pace-match", "false");
  await page.locator("#practiceV2GradeElapsed").fill("25.25");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator("#practiceV2Elapsed")).toHaveValue("25.25");
  await page.getByRole("button", { name: "Change grade", exact: true }).click();
  await expect(page.locator("#practiceV2GradeElapsed")).toHaveValue("25.25");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await chooseFrom(page, "#practiceV2Assistance", "hint");
  await chooseFrom(page, "#practiceV2Blocker", "wrong-approach");
  await page.locator(efficiency).selectOption("suboptimal");
  await saveRep(page);
  expect(recordedAttempts(await readState(request, qaOrigin))).toMatchObject([{
    grade: "yellow", durationMinutes: 25.25, elapsedMinutes: 25.25,
  }]);
});

test("one rep can leave elapsed time blank across grading, reflection, and reload", async ({ page, request, qaOrigin }) => {
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await page.clock.setFixedTime(new Date(fixedTime.getTime() + 6 * 60_000));
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await expect(page.locator("#practiceV2GradeTiming")).toContainText("6 min");
  await page.locator('[data-v2-grade="green"]').click();
  await page.locator("#practiceV2GradeElapsed").fill("250");
  await page.getByRole("checkbox", { name: "Don’t save elapsed time" }).check();
  await expect(page.locator("#practiceV2GradeElapsed")).toBeDisabled();
  await expect(page.locator("#practiceV2GradeTiming")).toContainText("left blank");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.reload();
  const omitTime = page.getByRole("checkbox", { name: "Don’t save elapsed time" });
  await expect(omitTime).toBeChecked();
  await expect(page.locator("#practiceV2Elapsed")).toBeDisabled();
  await omitTime.uncheck();
  await expect(page.locator("#practiceV2Elapsed")).toHaveValue("250");
  await omitTime.check();
  await page.locator(efficiency).selectOption("expected");
  await saveRep(page);
  const [entry] = recordedAttempts(await readState(request, qaOrigin));
  expect(entry).toMatchObject({ grade: "green", timeTracked: false, timingSource: "untracked" });
  expect(entry.durationMinutes ?? null).toBeNull();
  expect(entry.attemptDurationSeconds).toBeUndefined();
  expect(entry.attemptEndedAt).toBeUndefined();
  await page.locator(nextRep).click();
  await reflect(page);
  await expect(omitTime).not.toBeChecked();
});

test("a revision conflict keeps reflection notes until the user starts fresh", async ({ page, request, qaOrigin }) => {
  await reflect(page);
  await page.locator(efficiency).selectOption("expected");
  await page.locator("#practiceV2Note").fill("Remember the duplicate case");
  const concurrentState = await readState(request, qaOrigin);
  const concurrentSave = await request.post(`${qaOrigin}/api/state`, { data: concurrentState });
  expect(concurrentSave.ok()).toBe(true);
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2Error")).toContainText("newer tracker data");
  await expect(page.locator("#practiceV2Note")).toHaveValue("Remember the duplicate case");
  expect(recordedAttempts(await readState(request, qaOrigin))).toHaveLength(0);
  const startFresh = page.locator("#practiceV2ErrorResetBtn");
  await page.route("**/api/state", (route) => route.fulfill({ status: 503, body: "Unavailable" }), { times: 1 });
  await startFresh.click();
  await expect(page.getByText("Couldn’t load the latest tracker data. Your rep is still here.")).toBeVisible();
  await expect(page.locator("#practiceV2Note")).toHaveValue("Remember the duplicate case");
  await startFresh.click();
  await reflect(page);
  await expect(page.locator("#practiceV2Note")).toHaveValue("");
  await page.locator(efficiency).selectOption("expected");
  await saveRep(page);
  expect(recordedAttempts(await readState(request, qaOrigin))).toHaveLength(1);
});

test("stale recovery keeps the latest shared pick and its restore history after a reload", async ({ page, browser, request, qaOrigin }) => {
  await reflect(page);
  const other = await browser.newContext({ timezoneId: "America/New_York" });
  try {
    const second = await other.newPage();
    await second.clock.setFixedTime(fixedTime);
    await second.goto(`${qaOrigin}/index.html`);
    const dialog = await chooseAnother(second);
    await dialog.getByRole("checkbox", { name: "Wanted a different topic", exact: true }).check();
    await dialog.getByRole("button", { name: "Skip problem" }).click();
    await expect(titleFor(second)).toHaveText("Valid Palindrome");
    // The new pick shows before its save reaches the server.
    await expect.poll(async () => (await readState(request, qaOrigin)).practiceV2Queue.skippedProblemIds)
      .toEqual(["planned-contains-duplicate"]);
    const before = (await readState(request, qaOrigin)).practiceV2Queue;

    await page.reload();
    await page.locator("#practiceV2ResetStaleBtn").click();
    await expect(titleFor(page)).toHaveText("Valid Palindrome");
    const recovered = (await readState(request, qaOrigin)).practiceV2Queue;
    expect(recovered.skippedProblemIds).toEqual(before.skippedProblemIds);
    expect(recovered.rotationHistory).toEqual(before.rotationHistory);
    await page.getByRole("button", { name: "Restore previous pick" }).click();
    await expect(titleFor(page)).toHaveText("Contains Duplicate");
  } finally {
    await other.close();
  }
});

test("a cached pick from yesterday requires a fresh recommendation", async ({ page }) => {
  await expect(titleFor(page)).toHaveText("Contains Duplicate");
  await page.clock.setFixedTime(new Date(fixedTime.getTime() + 86_400_000));
  await page.reload();
  await expect(page.getByRole("button", { name: "Begin rep", exact: true })).toBeHidden();
  await expect(page.getByRole("button", { name: "Choose another", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Refresh recommendation" }).click();
  await expect(page.getByRole("button", { name: "Begin rep", exact: true })).toBeEnabled();
});

test("Begin waits for a pending shared recommendation save", async ({ page, request, qaOrigin }) => {
  await expect(titleFor(page)).toHaveText("Contains Duplicate");
  await expect.poll(async () => (await readState(request, qaOrigin)).practiceV2Queue?.recommendation?.problemId)
    .toBe("planned-contains-duplicate");
  let releaseQueue;
  const pendingQueue = new Promise((resolve) => { releaseQueue = resolve; });
  let queueReleased = false;
  const overlappingWrites = [];
  await page.route("**/api/practice-queue", async (route) => {
    await pendingQueue;
    await route.continue();
  });
  await page.route("**/api/state", async (route) => {
    if (route.request().method() === "POST" && !queueReleased) overlappingWrites.push(route.request().method());
    await route.continue();
  });
  const queueRequested = page.waitForRequest((request) => request.method() === "PUT" && request.url().endsWith("/api/practice-queue"));
  try {
    await page.getByLabel("Practice scope").selectOption("neetcode150");
    await queueRequested;
    await page.getByRole("button", { name: "Begin rep", exact: true }).click();
    await expect(page.getByRole("button", { name: "I finished the attempt" })).toBeHidden();
  } finally {
    queueReleased = true;
    releaseQueue();
  }
  await expect(page.getByRole("button", { name: "I finished the attempt" })).toBeVisible();
  expect(overlappingWrites).toHaveLength(0);
  expect((await readState(request, qaOrigin)).practiceTelemetry.filter((event) => event.kind === "practice-started"))
    .toHaveLength(1);
});

const previousLis = {
  id: "test-lis", title: "Longest Increasing Subsequence", titleSlug: "longest-increasing-subsequence",
  url: "https://leetcode.com/problems/longest-increasing-subsequence/", difficulty: "Medium",
  topic: "1-D Dynamic Programming", status: "review", stage: 3, completionCount: 1,
  firstAttemptAt: "2026-11-10", nextReview: "2026-12-04", lastGrade: "green",
  listMemberships: ["blind75", "neetcode150", "neetcode250"],
  reviewHistory: [
    { id: "lis-imported", date: "2026-10-30", grade: "imported", source: "csv" },
    { id: "lis-old", date: "2026-11-10", grade: "green", solutionQuality: "expected", newStage: 3 },
  ],
};

test.describe("a due review", () => {
  test.use({ seedState: { ...emptyState, problems: [previousLis] } });

  test("History shows the repeat, approach, feedback, follow-up and older imported context", async ({ page, request, qaOrigin }) => {
    await expect(titleFor(page)).toHaveText(previousLis.title);
    await reflect(page);
    await page.getByRole("button", { name: /Bottom-up quadratic DP/ }).click();
    await page.getByRole("checkbox", { name: /Review the faster approach/ }).check();
    await page.getByRole("radio", { name: "Good pick", exact: true }).check();
    await page.getByRole("checkbox", { name: "Right challenge" }).check();
    await page.locator("#practiceV2PickEnergy").selectOption({ label: "Feeling mid" });
    await saveRep(page);
    const state = await readState(request, qaOrigin);
    const [entry] = recordedAttempts(state);
    expect(entry).toMatchObject({
      taskType: "retention", attemptType: "review", saveGoalForRecall: true,
      pickFeedback: { energy: "mid", formVersion: 3, localTime: "12:00:00", timeZone: "America/New_York" },
    });
    expect(state.practiceGoals).toMatchObject([{ sourceAttemptId: entry.attemptId, status: "active" }]);
    await page.getByRole("link", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: `Open details for ${previousLis.title}`, exact: true }).click();
    await page.getByRole("tab", { name: "History", exact: true }).click();
    const history = page.locator("#historyList");
    for (const text of [/Repeat attempt/, /Bottom-up quadratic DP/, /Time O\(n\^2\)/, /Space O\(n\)/, /Right challenge/, /Follow-up goal/, /Imported/]) {
      await expect(history).toContainText(text);
    }
    page.once("dialog", (dialog) => dialog.accept());
    await history.locator(".history-row").filter({ hasText: "Right challenge" }).getByRole("button", { name: "Delete" }).click();
    await expect(history).not.toContainText("Right challenge");
    const saved = await readState(request, qaOrigin);
    expect(recordedAttempts(saved)).toHaveLength(0);
    expect(saved.sessions.some((session) => session.historyEntryId === entry.id)).toBe(false);
    expect(saved.problems[0].reviewHistory.map((item) => item.id)).toEqual(["lis-imported", "lis-old"]);
  });

  test("a familiar due title returns with its original review date after restoration", async ({ page, request, qaOrigin }) => {
    await expect(titleFor(page)).toHaveText(previousLis.title);
    const before = await readState(request, qaOrigin);
    const dialog = await chooseAnother(page);
    await dialog.getByRole("checkbox", { name: /Mark familiar for later review/ }).check();
    await dialog.getByRole("button", { name: "Skip and review later" }).click();
    await expect(page.locator("#practiceV2ActionStatus")).toContainText("Marked familiar");
    await page.reload();
    await page.getByRole("button", { name: "Restore previous pick" }).click();
    await expect(titleFor(page)).toHaveText(previousLis.title);
    const after = await readState(request, qaOrigin);
    expect(after.problems.find((problem) => problem.id === previousLis.id).nextReview)
      .toBe(before.problems.find((problem) => problem.id === previousLis.id).nextReview);
  });
});

test.describe("a NeetCode 250-only review", () => {
  const problem = {
    id: "window-review",
    title: "Minimum Size Subarray Sum",
    titleSlug: "minimum-size-subarray-sum",
    url: "https://leetcode.com/problems/minimum-size-subarray-sum/",
    difficulty: "Medium",
    topic: "Sliding Window",
    status: "review",
    stage: 2,
    completionCount: 1,
    firstAttemptAt: "2026-11-10",
    nextReview: "2026-12-04",
    lastGrade: "green",
    reviewHistory: [{ id: "window-old", date: "2026-11-10", grade: "green", solutionQuality: "expected" }],
  };
  test.use({ seedState: {
    ...emptyState,
    practicePlan: { ...emptyState.practicePlan, studyListScope: "neetcode250" },
    problems: [problem],
  } });

  test("saves the named approach and a faster recall target to History", async ({ page, request, qaOrigin }) => {
    await expect(titleFor(page)).toHaveText(problem.title);
    await reflect(page);
    await page.getByRole("button", { name: /Binary search on increasing prefix sums/ }).click();
    await expect(page.locator("#practiceV2SaveGoalTarget")).toContainText("O(n) time, O(1) space");
    await page.getByRole("checkbox", { name: /Review the faster approach/ }).check();
    await saveRep(page);
    const state = await readState(request, qaOrigin);
    expect(recordedAttempts(state)).toMatchObject([{
      approachTitle: "Binary search on increasing prefix sums", timeComplexity: "O(n log n)", spaceComplexity: "O(n)",
    }]);
    expect(state.practiceGoals).toMatchObject([{
      targetComplexity: "O(n) time, O(1) space", status: "active",
    }]);

    await page.getByRole("link", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: "Open details for " + problem.title, exact: true }).click();
    await page.getByRole("tab", { name: "History", exact: true }).click();
    await expect(page.locator("#historyList")).toContainText("Binary search on increasing prefix sums");
    await expect(page.locator("#historyList")).toContainText("Follow-up goal");
  });
});

test.describe("a due approach goal", () => {
  test.use({ seedState: {
    ...emptyState,
    problems: [previousLis],
    practiceGoals: [{
      id: "lis-target", problemId: previousLis.id, status: "active", dueDate: "2026-12-04",
      goalType: "optimize", targetTier: "stretch", targetComplexity: "O(n log n) time, O(n) space",
    }],
  } });

  test("choosing an approach preserves an explicit goal dismissal", async ({ page, request, qaOrigin }) => {
    await expect(titleFor(page)).toHaveText(previousLis.title);
    await reflect(page);
    const outcome = page.locator("#practiceV2GoalOutcome");
    await outcome.selectOption("skipped");
    await page.getByRole("button", { name: /Bottom-up quadratic DP/ }).click();
    await expect(outcome).toHaveValue("skipped");
    await saveRep(page);
    const state = await readState(request, qaOrigin);
    expect(state.practiceGoals).toMatchObject([{ id: "lis-target", status: "dismissed" }]);
    expect(recordedAttempts(state)).toMatchObject([{ goalOutcome: "skipped" }]);
  });
});

test.describe("legacy History entries", () => {
  const date = "2026-11-10";
  test.use({ seedState: {
    ...emptyState,
    problems: [{
      ...previousLis, nextReview: "2026-12-20",
      reviewHistory: [
        { id: "morning", date, grade: "green", note: "Remove only this attempt" },
        { id: "evening", date: `${date}T20:00:00.000Z`, grade: "green", note: "Keep this attempt" },
      ],
    }],
    sessions: [
      { historyEntryId: "morning", problemId: previousLis.id, date, grade: "green" },
      { historyEntryId: "evening", problemId: previousLis.id, date, grade: "green" },
      { problemId: previousLis.id, date, grade: "green" },
    ],
  } });

  test("deleting one attempt preserves a same-day sibling and the legacy session", async ({ page, request, qaOrigin }) => {
    await page.getByRole("link", { name: "Library", exact: true }).click();
    await page.getByRole("button", { name: `Open details for ${previousLis.title}`, exact: true }).click();
    await page.getByRole("tab", { name: "History", exact: true }).click();
    const history = page.locator("#historyList");
    page.once("dialog", (dialog) => dialog.accept());
    await history.locator(".history-row").filter({ hasText: "Remove only this attempt" }).getByRole("button", { name: "Delete" }).click();
    await expect(history).toContainText("Keep this attempt");
    await expect(history).not.toContainText("Remove only this attempt");
    const state = await readState(request, qaOrigin);
    expect(state.problems[0].reviewHistory.map((entry) => entry.id)).toEqual(["evening"]);
    expect(state.sessions).toHaveLength(2);
    expect(state.sessions.some((session) => session.historyEntryId === "morning")).toBe(false);
  });
});

test.describe("Memory efficiency", () => {
  test.use({ seedState: {
    ...emptyState,
    problems: [{
      ...previousLis,
      lastGrade: "red",
      reviewHistory: [{ id: "lis-missed", date: "2026-11-10", grade: "red" }],
      approaches: [{
        id: "lis-manual", tier: "interview-optimal", title: "A manually recorded approach", achieved: true,
      }],
    }],
  } });

  test("a red-only problem with a manual approach earns no solved efficiency credit", async ({ page }) => {
    await page.getByRole("link", { name: "Memory", exact: true }).click();
    await expect(page.locator("#approachDepthCount")).toHaveText("0/0");
  });
});
