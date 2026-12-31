// The server stores a save, but its reply never reaches the page.
const { test, expect } = require("./qa-fixture");

const stateUrl = "**/api/state";

// Lets one save reach the server and drops its reply. With offline, reads fail too until online().
async function loseReply(page, { offline = false } = {}) {
  let lost = false;
  let down = offline;
  await page.route(stateUrl, async (route) => {
    const post = route.request().method() === "POST";
    if (post && !lost) {
      const response = await route.fetch();
      expect(response.status()).toBe(200);
      lost = true;
      return route.abort("connectionreset");
    }
    if (lost && down) return route.abort("internetdisconnected");
    return route.continue();
  });
  return { online: () => { down = false; } };
}

const read = async (request, origin) => (await request.get(`${origin}/api/state`)).json();
const starts = (state) => state.practiceTelemetry.filter((entry) => entry.kind === "practice-started").length;
const reps = (state) => state.problems.flatMap((problem) => problem.reviewHistory || []);
const begin = (page) => page.locator("#practiceV2BeginBtn");

async function reflect(page) {
  await expect(begin(page)).toBeEnabled();
  await begin(page).click();
  await page.locator("#practiceV2FinishBtn").click();
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.locator("#practiceV2SolutionQuality").selectOption("expected");
  await page.locator("#practiceV2Note").fill("First try");
}

test("Begin carries on when only the reply was lost", async ({ page, request, qaOrigin }) => {
  await expect(begin(page)).toBeEnabled();
  await loseReply(page);
  await begin(page).click();
  await expect(page.locator("#practiceV2FinishBtn")).toBeVisible();
  expect(starts(await read(request, qaOrigin))).toBe(1);
});

for (const reload of [false, true]) {
  test(`Begin pressed again after an unconfirmed start records one start${reload ? ", also after a reload" : ""}`, async ({ page, request, qaOrigin }) => {
    await expect(begin(page)).toBeEnabled();
    const connection = await loseReply(page, { offline: true });
    await begin(page).click();
    await expect(page.getByText("We couldn’t confirm that this was saved.").first()).toBeVisible();
    connection.online();
    if (reload) await page.reload();
    await expect(begin(page)).toBeEnabled();
    await begin(page).click();
    await expect(page.locator("#practiceV2FinishBtn")).toBeVisible();
    expect(starts(await read(request, qaOrigin))).toBe(1);
  });
}

test("a rep completes when only the reply was lost", async ({ page, request, qaOrigin }) => {
  await reflect(page);
  await loseReply(page);
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
  expect(reps(await read(request, qaOrigin))).toHaveLength(1);
});

test("saving an unconfirmed rep again keeps one rep with the latest answers", async ({ page, request, qaOrigin }) => {
  await reflect(page);
  const connection = await loseReply(page, { offline: true });
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2Error")).toContainText("couldn’t confirm");
  await expect(page.locator("#practiceV2Note")).toHaveValue("First try");
  connection.online();
  await page.locator("#practiceV2Note").fill("Second try");
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
  const saved = reps(await read(request, qaOrigin));
  expect(saved).toHaveLength(1);
  expect(JSON.stringify(saved[0])).toContain("Second try");
});

test("a reload after an unconfirmed rep says it was saved and moves on", async ({ page, request, qaOrigin }) => {
  await reflect(page);
  const connection = await loseReply(page, { offline: true });
  await page.getByRole("button", { name: "Save rep" }).click();
  await expect(page.locator("#practiceV2Error")).toContainText("couldn’t confirm");
  connection.online();
  await page.reload();
  await expect(begin(page)).toBeEnabled();
  await expect(page.getByText("Your last rep was saved.").first()).toBeVisible();
  expect(reps(await read(request, qaOrigin))).toHaveLength(1);
});

test("a change from another tab is never replaced by a retry", async ({ page, request, qaOrigin }) => {
  await expect(begin(page)).toBeEnabled();
  const connection = await loseReply(page, { offline: true });
  await begin(page).click();
  await expect(page.getByText("We couldn’t confirm that this was saved.").first()).toBeVisible();
  const other = await read(request, qaOrigin);
  other.trainingProfile = { ...other.trainingProfile, defaultSessionMinutes: 60 };
  other.lastSaveId = "another-tab";
  expect((await request.post(`${qaOrigin}/api/state`, { data: other })).status()).toBe(200);
  connection.online();
  await begin(page).click();
  await expect(page.getByText(/Another tab or device changed your tracker/).first()).toBeVisible();
  expect((await read(request, qaOrigin)).revision).toBe(other.revision + 1);
});

test("a save that never arrived is reported as not saved, and a retry works", async ({ page, request, qaOrigin }) => {
  await expect(begin(page)).toBeEnabled();
  let failed = false;
  await page.route(stateUrl, (route) => {
    if (route.request().method() !== "POST" || failed) return route.continue();
    failed = true;
    return route.abort("connectionreset");
  });
  await begin(page).click();
  await expect(page.getByText(/could not be recorded/).first()).toBeVisible();
  await begin(page).click();
  await expect(page.locator("#practiceV2FinishBtn")).toBeVisible();
  expect(starts(await read(request, qaOrigin))).toBe(1);
});
