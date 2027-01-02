// End-to-end v4 flows: drive the real app, move the clock forward, and check what Auto serves.
const { test, expect, chooseFrom, emptyState } = require("./qa-fixture");
const { loadStudyCatalog } = require("../../study-catalog.js");

const CATALOG = loadStudyCatalog().catalog;
const topicOf = (title) => CATALOG.find((entry) => entry.title === title)?.topic;
const START = new Date("2026-12-05T17:00:00.000Z");
const dayAfter = (days) => new Date(START.getTime() + days * 86400000);

test.use({ serverEnv: { FEATURE_RECOMMENDATION_V4: "true" }, seedState: emptyState });

const readyTitle = (page) => page.locator("#practiceV2ReadyTitle");

async function currentPick(page) {
  const refresh = page.getByRole("button", { name: "Refresh recommendation" });
  const another = page.getByRole("button", { name: "Do another rep" });
  const begin = page.getByRole("button", { name: "Begin rep", exact: true });
  await expect.poll(async () => (await readyTitle(page).isVisible()) || (await another.isVisible())).toBe(true);
  await expect(readyTitle(page)).not.toHaveText(/Finding the strongest/);
  if (await another.isVisible()) await another.click();
  if (await refresh.isVisible()) await refresh.click();
  await expect(begin).toBeVisible();
  return (await readyTitle(page).textContent()).trim();
}

async function goToDay(page, days) {
  await page.clock.setFixedTime(dayAfter(days));
  await page.reload();
  return currentPick(page);
}

async function logRep(page, grade, answers) {
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await finishRep(page, grade, answers);
}

async function finishRep(page, grade, { blocker = "", assistance = "solution", quality = "expected", note = "" } = {}) {
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await page.locator(`[data-v2-grade="${grade}"]`).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  if (grade !== "green") {
    await chooseFrom(page, "#practiceV2Assistance", assistance);
    await chooseFrom(page, "#practiceV2Blocker", ...[blocker].flat());
  }
  if (grade !== "red") await page.locator("#practiceV2SolutionQuality").selectOption(quality);
  if (note) await page.locator("#practiceV2Note").fill(note);
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
}

test("wrong approach: a similar problem in 2 days, the original 3 weeks after the miss", async ({ page }) => {
  const first = await currentPick(page);
  await logRep(page, "red", { blocker: "wrong-approach" });
  const dayTwo = await goToDay(page, 2);
  expect(dayTwo).not.toBe(first);
  expect(topicOf(dayTwo)).toBe(topicOf(first));
  await logRep(page, "green");
  expect(await goToDay(page, 20)).not.toBe(first);
  expect(await goToDay(page, 21)).toBe(first);
});

test("several reasons: the first one listed guides practice, whichever was clicked first", async ({ page }) => {
  const first = await currentPick(page);
  await logRep(page, "red", { blocker: ["implementation", "wrong-approach"] });
  // The code answer alone would bring it back the next day.
  expect(await goToDay(page, 1)).not.toBe(first);
  const dayTwo = await goToDay(page, 2);
  expect(dayTwo).not.toBe(first);
  expect(topicOf(dayTwo)).toBe(topicOf(first));
  await logRep(page, "green");
  expect(await goToDay(page, 21)).toBe(first);
});

test("code bug: the same problem the next day, then a check-in 2 months after the fix", async ({ page }) => {
  const first = await currentPick(page);
  await logRep(page, "red", { blocker: "implementation" });
  expect(await goToDay(page, 1)).toBe(first);
  await logRep(page, "green");
  await expect(page.locator("#practiceV2CompleteEvidence")).toContainText("Eligible for a check-in from Feb 4");
  await expect(page.locator("#practiceV2CompleteEvidence")).toContainText("about 2 months");
  // The date is said once.
  await expect(page.locator("#practiceV2CompleteReview")).toBeHidden();
  const between = await goToDay(page, 15);
  expect(between).not.toBe(first);
  await logRep(page, "green");
  expect(await goToDay(page, 61)).toBe(first);
});

test("a review is graded against the interview target, with the recall time only as information", async ({ page }) => {
  const first = await currentPick(page);
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await expect(page.locator("#practiceV2GreenTimeHint")).toHaveText("Target: 20 min");
  await expect(page.locator("#practiceV2RecallTarget")).toBeHidden();
  await page.locator('[data-v2-grade="red"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await chooseFrom(page, "#practiceV2Assistance", "solution");
  await chooseFrom(page, "#practiceV2Blocker", "implementation");
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
  expect(await goToDay(page, 1)).toBe(first);
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await page.locator("#practiceV2GradeElapsed").fill("18");
  await expect(page.locator("#practiceV2GreenTimeHint")).toHaveText("Within 20 min target");
  await expect(page.locator("#practiceV2RecallTarget")).toContainText("10 min or less is quick recall. This doesn’t affect your grade.");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.locator("#practiceV2GradeOmitTime").check();
  await expect(page.locator("#practiceV2RecallTarget")).toBeHidden();
});

test("a first try has no earlier tries to list on the Done screen", async ({ page }) => {
  await currentPick(page);
  await logRep(page, "green");
  await expect(page.locator("#practiceV2PastSolves")).toBeHidden();
});

test("the Done screen lists the last 3 tries at this problem, newest first, without the one just saved", async ({ page }) => {
  const first = await currentPick(page);
  await logRep(page, "red", { blocker: "implementation" });
  expect(await goToDay(page, 1)).toBe(first);
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await expect(page.getByRole("button", { name: "I finished the attempt" })).toBeVisible();
  // Older tries, as if this problem had been practiced for months.
  const older = [
    { date: "2025-07-01", grade: "red", assistance: "solution", durationMinutes: 20 },
    { date: "2025-08-20", grade: "green", assistance: "hint", elapsedMinutes: 31 },
    { date: "2026-09-01", grade: "imported" },
    { date: "2026-09-20", grade: "green", assistance: "none", durationMinutes: 18 },
  ].map((entry, index) => ({ id: `older-${index}`, ...entry }));
  await page.route("**/api/state", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const body = await response.json();
    const problem = (body.state || body).problems.find((item) => item.title === first);
    if (!problem.reviewHistory.some((entry) => entry.id === "older-0")) problem.reviewHistory.unshift(...older);
    return route.fulfill({ response, json: body });
  });
  await page.reload();
  await finishRep(page, "green");
  const past = page.locator("#practiceV2PastSolvesList li");
  await expect(past).toHaveCount(3);
  await expect(past.nth(0)).toContainText("Dec 5");
  await expect(past.nth(0)).toContainText("Could not solve");
  await expect(past.nth(1)).toContainText("Sep 20");
  await expect(past.nth(1)).toContainText("18 min");
  await expect(past.nth(2)).toContainText("Aug 20, 2025");
  await expect(past.nth(2)).toContainText("Solved with help");
  await expect(past.nth(2)).toContainText("31 min");
});

test("yellow keeps its solved label and gives a review window without promising a pick", async ({ page }) => {
  const first = await currentPick(page);
  await logRep(page, "yellow", { blocker: "wrong-approach", assistance: "hint" });
  await expect(page.locator("#practiceV2CompleteTitle")).toHaveText("Solved with help.");
  await expect(page.locator("#practiceV2CompleteSummary")).not.toContainText(/miss|partly/i);
  await expect(page.locator("#practiceV2CompleteEvidence")).toContainText("Eligible for review from Dec 26");
  await expect(page.locator("#practiceV2CompleteEvidence")).toContainText("about 3 weeks");
  await page.goto(page.url().replace(/\/[^/]*$/, "/library"));
  await page.locator("#problemRows").getByRole("button", { name: `Open details for ${first}`, exact: true }).click();
  await expect(page.locator("#problemFacts")).toContainText("From Dec 26");
});

test("solved alone but slowly: credit kept, back after 2 months, and shown as its own result", async ({ page }) => {
  const first = await currentPick(page);
  await logRep(page, "yellow", { blocker: "time", assistance: "none" });
  await expect(page.locator("#practiceV2CompleteTitle")).toHaveText("Solved alone, but slowly.");
  await expect(page.locator("#practiceV2CompleteSummary")).toContainText("a similar problem will follow");
  await expect(page.locator("#practiceV2CompleteEvidence")).toContainText("Feb 3");
  await page.goto(page.url().replace(/\/[^/]*$/, "/library"));
  await page.locator("#problemRows").getByRole("button", { name: `Open details for ${first}`, exact: true }).click();
  await expect(page.locator("#problemFacts")).toContainText("Solved alone, but slowly");
});

test("clean solve of an Easy: retired, not back after 2 months", async ({ page }) => {
  const first = await currentPick(page);
  await logRep(page, "green");
  const next = await goToDay(page, 1);
  expect(next).not.toBe(first);
  await logRep(page, "green");
  expect(await goToDay(page, 61)).not.toBe(first);
});

test("brute force counts as too slow: the original comes back 3 weeks later", async ({ page }) => {
  const first = await currentPick(page);
  await logRep(page, "green", { quality: "brute-force" });
  const dayTwo = await goToDay(page, 2);
  expect(dayTwo).not.toBe(first);
  expect(topicOf(dayTwo)).toBe(topicOf(first));
  await logRep(page, "green");
  expect(await goToDay(page, 21)).toBe(first);
});

test("two misses make a problem stubborn: it keeps coming back", async ({ page }) => {
  const first = await currentPick(page);
  await logRep(page, "red", { blocker: "implementation" });
  expect(await goToDay(page, 1)).toBe(first);
  await logRep(page, "red", { blocker: "wrong-approach" });
  const later = await goToDay(page, 3);
  expect(later).not.toBe(first);
  await logRep(page, "green");
  expect(await goToDay(page, 4)).toBe(first);
});

test("Other needs a note, and the note says Required", async ({ page }) => {
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await page.locator('[data-v2-grade="red"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await chooseFrom(page, "#practiceV2Assistance", "solution");
  await expect(page.locator("#practiceV2NoteRequirement")).toHaveText("Optional");
  await chooseFrom(page, "#practiceV2Blocker", "other");
  await expect(page.locator("#practiceV2NoteRequirement")).toHaveText("Required");
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2Error")).toContainText("Add a few words about the problem");
});

test("the changelog leads with what changes for you, with the reasons folded away", async ({ page }) => {
  await page.goto(page.url().replace(/\/[^/]*$/, "/changelog"));
  const release = page.locator("#changelogView .changelog-release")
    .filter({ has: page.getByRole("heading", { level: 2, name: "Smarter practice" }) });
  await expect(release).toHaveCount(1);
  await expect(release.getByRole("heading", { name: "What happens when you practice" })).toBeVisible();
  await expect(release.locator(".release-changes-list dt")).toHaveCount(4);
  // No history yet: a simulated before/after chart with a switch between views.
  const forYou = release.locator(".release-for-you");
  await expect(forYou.getByRole("heading", { name: "What this means for a learner like you" })).toBeVisible();
  await forYou.getByRole("button", { name: "Crammed re-solves" }).click();
  await expect(forYou.locator(".rules-chart-note")).toContainText("Re-solving a problem within 3 days");
  await forYou.getByRole("button", { name: "Now", exact: true }).click();
  await expect(forYou.locator(".rules-chart-old")).toHaveCount(0);
  await expect(forYou.locator(".rules-chart-readout")).toHaveText(/now 23$/);
  // The reasons and the full details open on demand.
  const story = release.locator(".release-story");
  await expect(story).toBeHidden();
  await release.getByText("Why we changed it").click();
  await expect(story.getByRole("heading", { name: "The goal" })).toBeVisible();
  await expect(story.locator(".release-story-stats dt")).toHaveCount(3);
  await release.getByText("All the details").click();
  await expect(release.locator(".release-update-why").first()).toContainText("Why:");
});

test("Library: 'Due for review' filter, no review dates on the list, dates on the details", async ({ page }) => {
  const first = await currentPick(page);
  const practiceUrl = page.url();
  await logRep(page, "red", { blocker: "implementation" });
  const library = () => page.goto(page.url().replace(/\/[^/]*$/, "/library"));
  await library();
  await page.locator("#problemRows").getByRole("button", { name: `Open details for ${first}`, exact: true }).click();
  await expect(page.locator("#problemFacts")).toContainText("Next review");
  await expect(page.locator("#problemFacts")).toContainText("From ");
  await page.goto(practiceUrl);
  await goToDay(page, 1);
  await library();
  const status = page.locator("#statusFilter");
  await expect(status.locator("option", { hasText: "Stale evidence" })).toHaveCount(0);
  await expect(page.locator("#listFilter option[value='due']")).toHaveCount(0);
  await status.selectOption("due");
  await expect(page.locator("#problemRows tr")).toHaveCount(1);
  await expect(page.locator("#problemRows tr", { hasText: first })).toHaveCount(1);
  await expect(page.locator("#problemRows .library-review-cell")).toBeHidden();
  await expect(page.locator("#practiceV2ProblemTableHead th", { hasText: "Exact-title review" })).toBeHidden();
});

test("requesting a different topic changes it on every skip, including after reload", async ({ page }) => {
  let title = await currentPick(page);
  for (let i = 0; i < 4; i++) {
    await page.getByRole("button", { name: "Choose another", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Why choose another problem?" });
    await dialog.getByRole("checkbox", { name: "Wanted a different topic" }).check();
    await dialog.getByRole("button", { name: "Skip problem", exact: true }).click();
    await expect(readyTitle(page)).not.toHaveText(title);
    await expect(page.locator("#saveStatus")).toHaveAttribute("data-status", "saved");
    await page.reload();
    const next = await currentPick(page);
    expect(topicOf(next)).not.toBe(topicOf(title));
    title = next;
  }
});

for (const [grade, expected, next] of [["red", "Dec 26", "Dec 26"], ["green", "Retired", "room for a new problem"]]) {
  test(`v4 ${grade} completion agrees with Library after reload`, async ({ page }) => {
    const first = await currentPick(page);
    await logRep(page, grade, { blocker: "wrong-approach" });
    await expect(page.locator("#practiceV2CompleteEvidence")).toContainText(next);
    await page.goto(page.url().replace(/\/[^/]*$/, "/library"));
    await page.locator("#problemRows").getByRole("button", { name: `Open details for ${first}`, exact: true }).click();
    await expect(page.locator("#problemFacts")).toContainText(expected);
    await expect(page.locator("dialog[open]")).not.toContainText("exact-title recall Dec");
  });
}

test("a familiar deferral hides a due repair until restored", async ({ page }) => {
  const first = await currentPick(page);
  await logRep(page, "red", { blocker: "implementation" });
  expect(await goToDay(page, 1)).toBe(first);
  await page.getByRole("button", { name: "Choose another", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Why choose another problem?" });
  await dialog.getByRole("checkbox", { name: /Mark familiar for later review/ }).check();
  await dialog.getByRole("button", { name: "Skip and review later" }).click();
  await expect(page.locator("#practiceV2ActionStatus")).toContainText("Dec 13");
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await page.locator("#statusFilter").selectOption("due");
  await expect(page.locator("#resultCount")).toHaveText("0 problems");
  await page.locator("#statusFilter").selectOption("all");
  await page.getByRole("button", { name: `Open details for ${first}`, exact: true }).click();
  await expect(page.locator("#problemFacts")).toContainText("Marked familiar");
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Practice", exact: true }).click();
  await page.getByRole("button", { name: "Restore previous pick" }).click();
  await expect(readyTitle(page)).toHaveText(first);
});

async function skipBecause(page, ...reasons) {
  await page.locator("#practiceV2ChangeBtn").click();
  const dialog = page.locator("#practiceV2SkipDialog");
  for (const reason of reasons) await dialog.getByRole("checkbox", { name: reason, exact: true }).check();
  return dialog;
}

async function reachMedium(page) {
  await currentPick(page);
  await logRep(page, "green");
  const title = await goToDay(page, 4);
  await expect(page.locator("#practiceV2Difficulty")).toHaveText("Medium");
  return title;
}

test("Too hard: an easier problem in the same topic, and the skipped one can return a day later", async ({ page }) => {
  const hard = await reachMedium(page);
  const dialog = await skipBecause(page, "Too hard");
  await expect(dialog.getByRole("status")).toHaveText("We’ll look for an easier problem, starting with this topic.");
  await dialog.getByRole("button", { name: "Skip problem" }).click();
  await expect(readyTitle(page)).not.toHaveText(hard);
  await expect(page.locator("#practiceV2Difficulty")).toHaveText("Easy");
  const easier = (await readyTitle(page).textContent()).trim();
  expect(topicOf(easier)).toBe(topicOf(hard));
  await page.reload();
  await expect(readyTitle(page)).toHaveText(easier);
  expect(await goToDay(page, 5)).toBe(hard);
});

test("Too hard can be undone with Restore previous pick", async ({ page }) => {
  const hard = await reachMedium(page);
  await (await skipBecause(page, "Too hard")).getByRole("button", { name: "Skip problem" }).click();
  await expect(page.locator("#practiceV2Difficulty")).toHaveText("Easy");
  await page.getByRole("button", { name: "Restore previous pick" }).click();
  await expect(readyTitle(page)).toHaveText(hard);
  await page.reload();
  await expect(readyTitle(page)).toHaveText(hard);
});

test("Too time-consuming: something shorter", async ({ page }) => {
  await reachMedium(page);
  const dialog = await skipBecause(page, "Too time-consuming");
  await expect(dialog.getByRole("status")).toContainText("something shorter");
  await dialog.getByRole("button", { name: "Skip problem" }).click();
  await expect(page.locator("#practiceV2Difficulty")).toHaveText("Easy");
});

test("nothing easier than an Easy: says so and gives a different one", async ({ page }) => {
  const first = await currentPick(page);
  await (await skipBecause(page, "Too hard")).getByRole("button", { name: "Skip problem" }).click();
  await expect(page.getByText("No easier problem is ready right now. Here’s a different one.")).toBeVisible();
  await expect(page.locator("#practiceV2Difficulty")).toHaveText("Easy");
  await expect(readyTitle(page)).not.toHaveText(first);
});

test("rating a saved rep too hard explains the change and eases the topic's next new problem", async ({ page }) => {
  const medium = await reachMedium(page);
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await page.locator('[data-v2-grade="red"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await chooseFrom(page, "#practiceV2Assistance", "solution");
  await chooseFrom(page, "#practiceV2Blocker", "wrong-approach");
  const hint = page.locator("#practiceV2PickFitHint");
  await expect(hint).toBeHidden();
  await page.getByRole("radio", { name: "Bad pick", exact: true }).check();
  await page.locator('[data-pick-reasons="bad"] input[value="too-hard"]').check();
  await expect(hint).toHaveText("We’ll look for an easier new problem next time this topic comes up.");
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
  const followUp = await goToDay(page, 6);
  expect(topicOf(followUp)).toBe(topicOf(medium));
  await expect(page.locator("#practiceV2Difficulty")).toHaveText("Easy");
});
