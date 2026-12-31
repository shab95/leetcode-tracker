// The server stores a save, but its reply never reaches the page.
const { test, expect } = require("./qa-fixture");

const stateUrl = "**/api/state";

// A background read can still be running when a test ends and its server stops.
test.afterEach(({ page }) => page.unrouteAll({ behavior: "ignoreErrors" }));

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
  await expect(begin(page)).toBeVisible();
  await expect(begin(page)).toBeEnabled();
  await begin(page).click();
  await page.locator("#practiceV2FinishBtn").click();
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.locator("#practiceV2SolutionQuality").selectOption("expected");
  await page.locator("#practiceV2Note").fill("First try");
}

test("Begin carries on when only the reply was lost", async ({ page, request, qaOrigin }) => {
  await expect(begin(page)).toBeVisible();
  await expect(begin(page)).toBeEnabled();
  await loseReply(page);
  await begin(page).click();
  await expect(page.locator("#practiceV2FinishBtn")).toBeVisible();
  expect(starts(await read(request, qaOrigin))).toBe(1);
});

for (const reload of [false, true]) {
  test(`Begin pressed again after an unconfirmed start records one start${reload ? ", also after a reload" : ""}`, async ({ page, request, qaOrigin }) => {
    await expect(begin(page)).toBeVisible();
  await expect(begin(page)).toBeEnabled();
    const connection = await loseReply(page, { offline: true });
    await begin(page).click();
    await expect(page.getByText("We couldn’t confirm that this was saved.").first()).toBeVisible();
    connection.online();
    if (reload) await page.reload();
    await expect(begin(page)).toBeVisible();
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
  await expect(begin(page)).toBeVisible();
  await expect(begin(page)).toBeEnabled();
  await expect(page.getByText("Your last rep was saved.").first()).toBeVisible();
  expect(reps(await read(request, qaOrigin))).toHaveLength(1);
});

test("a change from another tab is never replaced by a retry", async ({ page, request, qaOrigin }) => {
  await expect(begin(page)).toBeVisible();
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
  await expect(begin(page)).toBeVisible();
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

// Answers each state request in turn: "ok", "lose" (the server gets it, the page doesn't hear back) or "drop".
async function script(page, { post = [], get = [] }) {
  await page.route(stateUrl, async (route) => {
    const mode = (route.request().method() === "POST" ? post : get).shift() || "ok";
    if (mode === "drop") return route.abort("internetdisconnected");
    if (mode === "hang") return undefined;
    const response = await route.fetch();
    return mode === "lose" ? route.abort("connectionreset") : route.fulfill({ response });
  });
}
const save = (page) => page.getByRole("button", { name: "Save rep" });

for (const second of ["drop", "lose"]) {
  test(`a rep survives when its retry is lost too (${second})`, async ({ page, request, qaOrigin }) => {
    await reflect(page);
    // First save lands unheard, the retry finds it, and the replacement gets lost as well.
    await script(page, { post: ["lose", "ok", second], get: ["drop", "ok", "drop"] });
    await save(page).click();
    await expect(page.locator("#practiceV2Error")).toContainText("couldn’t confirm");
    await page.locator("#practiceV2Note").fill("Second try");
    await save(page).click();
    await expect(page.locator("#practiceV2Error")).toContainText("couldn’t confirm");
    expect(reps(await read(request, qaOrigin))).toHaveLength(1);
    await save(page).click();
    await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
    const saved = reps(await read(request, qaOrigin));
    expect(saved).toHaveLength(1);
    expect(JSON.stringify(saved[0])).toContain("Second try");
  });
}

test("no other tab is blamed when the check after a refused retry fails", async ({ page, request, qaOrigin }) => {
  await reflect(page);
  await script(page, { post: ["lose", "ok"], get: ["drop", "drop"] });
  await save(page).click();
  await expect(page.locator("#practiceV2Error")).toContainText("couldn’t confirm");
  await save(page).click();
  await expect(save(page)).toBeEnabled();
  await expect(page.locator("#practiceV2Error")).toContainText("couldn’t confirm");
  await save(page).click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
  expect(reps(await read(request, qaOrigin))).toHaveLength(1);
});

test("a connection that hangs stops saving and lets the user try again", async ({ page, request, qaOrigin }) => {
  await page.route("**/app.js*", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/(_TIMEOUT_MS = )\d+/g, "$13000");
    return route.fulfill({ response, body });
  });
  await page.reload();
  await expect(begin(page)).toBeVisible();
  await expect(begin(page)).toBeEnabled();
  await script(page, { post: ["hang"], get: ["hang"] });
  await begin(page).click();
  await expect(page.getByText("We couldn’t confirm that this was saved.").first()).toBeVisible({ timeout: 12000 });
  await begin(page).click();
  await expect(page.locator("#practiceV2FinishBtn")).toBeVisible();
  expect(starts(await read(request, qaOrigin))).toBe(1);
});

test("changes made after an unconfirmed save are not silently dropped on reload", async ({ page }) => {
  await reflect(page);
  await script(page, { post: ["lose"], get: ["drop"] });
  await save(page).click();
  await expect(page.locator("#practiceV2Error")).toContainText("couldn’t confirm");
  await page.locator("#practiceV2SolutionQuality").selectOption("suboptimal");
  await page.reload();
  await expect(page.getByText(/your latest changes may be missing/).first()).toBeVisible();
});

test("an undo whose reply was lost is reported as unconfirmed, and a reload shows it is gone", async ({ page, request, qaOrigin }) => {
  await reflect(page);
  await save(page).click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
  const messages = [];
  page.on("dialog", (dialog) => { messages.push(dialog.message()); dialog.accept(); });
  await script(page, { post: ["lose"], get: ["drop"] });
  await page.locator("#practiceV2UndoBtn").click();
  await expect.poll(() => messages.join(" ")).toContain("couldn’t confirm");
  expect(reps(await read(request, qaOrigin))).toHaveLength(0);
  await page.reload();
  await expect(begin(page)).toBeVisible();
  await expect(begin(page)).toBeEnabled();
  await expect(page.getByText("Your last rep is no longer in your history.").first()).toBeVisible();
});

test("a pick that was stored behind a server error isn't blamed on another tab", async ({ page, request, qaOrigin }) => {
  let fail = true;
  await page.route("**/api/practice-queue*", async (route) => {
    if (route.request().method() !== "PUT" || !fail) return route.fallback();
    fail = false;
    await route.fetch();
    return route.fulfill({ status: 502, body: "Bad gateway" });
  });
  await page.reload();
  await expect(begin(page)).toBeVisible();
  await expect(begin(page)).toBeEnabled();
  await begin(page).click();
  await expect(page.locator("#practiceV2FinishBtn")).toBeVisible();
  await expect(page.getByText(/Another tab/)).toHaveCount(0);
  expect(starts(await read(request, qaOrigin))).toBe(1);
});
