const { test, expect, fixedTime, readState } = require("./qa-fixture");
const { chooseEfficiency, openReflectDetails } = require("../helpers/reflect");

async function useV22(page) {
  await page.route("**/api/env", async (route) => {
    const response = await route.fetch();
    const env = await response.json();
    env.features.recommendationV3 = false;
    await route.fulfill({ response, json: env });
  });
}

async function waitForQueue(request, origin, expected) {
  await expect.poll(async () => (await readState(request, origin)).practiceV2Queue).toMatchObject(expected);
  return (await readState(request, origin)).practiceV2Queue;
}

test("a saved Ready choice and its exclusions survive falling back to V2.2", async ({ page, context, request, qaOrigin }) => {
  await waitForQueue(request, qaOrigin, { algorithmVersion: "readiness-v3.0" });
  await page.getByRole("button", { name: "Choose another", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Why choose another problem?" });
  await dialog.getByRole("checkbox", { name: "Wanted a different topic" }).check();
  await dialog.getByRole("button", { name: "Skip problem" }).click();
  const previous = await waitForQueue(request, qaOrigin, { recommendation: { title: "Valid Palindrome" } });
  expect(previous.rotationHistory).toHaveLength(1);

  const nextTab = await context.newPage();
  await useV22(nextTab);
  await nextTab.clock.setFixedTime(fixedTime);
  await nextTab.goto(qaOrigin);
  await expect(nextTab.locator("#practiceV2ReadyTitle")).toHaveText(previous.recommendation.title);
  await expect(nextTab.getByRole("button", { name: "Restore previous pick" })).toBeVisible();
  await waitForQueue(request, qaOrigin, {
    algorithmVersion: "readiness-v2.2",
    recommendation: { problemId: previous.recommendation.problemId },
    skippedProblemIds: previous.skippedProblemIds,
    rotationHistory: previous.rotationHistory,
  });
  expect((await readState(request, qaOrigin)).algorithmVersion).toBe("readiness-v2.2");
  await nextTab.getByRole("button", { name: "Begin rep", exact: true }).click();
  await expect(nextTab.getByRole("button", { name: "I finished the attempt" })).toBeVisible();
  const state = await readState(request, qaOrigin);
  expect(state.algorithmVersion).toBe("readiness-v2.2");
  expect(state.practiceTelemetry.find((event) => event.kind === "practice-started")).toMatchObject({
    algorithmVersion: "readiness-v2.2",
    problemId: previous.recommendation.problemId,
  });
});

test("a prior day's Ready choice waits for refresh after a policy change", async ({ page, request, qaOrigin }) => {
  const previous = await waitForQueue(request, qaOrigin, { algorithmVersion: "readiness-v3.0" });
  const { revision } = await readState(request, qaOrigin);
  const overnight = new Date(fixedTime.getTime() + 24 * 60 * 60 * 1000);
  await page.clock.setFixedTime(overnight);
  await useV22(page);
  await page.reload();

  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText(previous.recommendation.title);
  await expect(page.getByRole("button", { name: "Begin rep", exact: true })).toBeHidden();
  const refresh = page.getByRole("button", { name: "Refresh recommendation" });
  await expect(refresh).toBeVisible();
  expect(await readState(request, qaOrigin)).toMatchObject({ revision, practiceV2Queue: previous });

  await refresh.click();
  await waitForQueue(request, qaOrigin, { algorithmVersion: "readiness-v2.2", recommendationDate: "2026-12-06" });
  await expect(page.getByRole("button", { name: "Begin rep", exact: true })).toBeVisible();
});

test("an active V3 reflection keeps its original policy after falling back to V2.2", async ({ page, request, qaOrigin }) => {
  const previous = await waitForQueue(request, qaOrigin, { algorithmVersion: "readiness-v3.0" });
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await chooseEfficiency(page, "expected");

  await useV22(page);
  await page.reload();
  await expect(page.locator("#practiceV2SolutionQuality")).toHaveValue("expected");
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();

  const state = await readState(request, qaOrigin);
  expect(state.problems.find((problem) => problem.title === previous.recommendation.title).reviewHistory).toMatchObject([
    { grade: "green", algorithmVersion: "readiness-v3.0", recommendationId: previous.recommendation.recommendationId },
  ]);
});
