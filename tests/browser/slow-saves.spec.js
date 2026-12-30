const { test, expect } = require("./qa-fixture");

// Holds every full save back until release() is called.
async function holdSaves(page) {
  let release;
  const released = new Promise((resolve) => { release = resolve; });
  await page.route("**/api/state", async (route) => {
    if (route.request().method() === "POST") await released;
    await route.continue();
  });
  return release;
}

const starts = async (request, origin) => (await (await request.get(`${origin}/api/state`)).json())
  .practiceTelemetry.filter((entry) => entry.kind === "practice-started").length;

test("Begin pressed during a slow save starts the rep once when the save finishes", async ({ page, request, qaOrigin }) => {
  const begin = page.locator("#practiceV2BeginBtn");
  await expect(begin).toBeEnabled();
  const release = await holdSaves(page);
  await page.locator("#practiceV2Scope").selectOption("neetcode250");
  const title = await page.locator("#practiceV2ReadyTitle").textContent();
  await begin.dblclick();
  await expect(begin).toHaveText("Saving...");
  await expect(begin).toBeDisabled();
  release();
  await expect(page.locator("#practiceV2FinishBtn")).toBeVisible();
  await expect(page.locator("#practiceV2ReadyTitle")).toHaveText(title);
  expect(await starts(request, qaOrigin)).toBe(1);
});

test("a problem skipped during a slow save changes once the save finishes", async ({ page }) => {
  await expect(page.locator("#practiceV2BeginBtn")).toBeEnabled();
  const release = await holdSaves(page);
  await page.locator("#practiceV2Scope").selectOption("neetcode250");
  const title = await page.locator("#practiceV2ReadyTitle").textContent();
  await page.locator("#practiceV2ChangeBtn").click();
  await page.locator('#practiceV2SkipForm input[value="repeated-topic"]').check();
  await page.locator("#practiceV2SkipForm button[type=submit]").click();
  release();
  await expect(page.locator("#practiceV2ReadyTitle")).not.toHaveText(title);
  await expect(page.locator("#practiceV2BeginBtn")).toBeEnabled();
});

test("a backup chosen during a slow save is restored when that save finishes", async ({ page, request, qaOrigin }) => {
  const saved = async () => (await (await request.get(`${qaOrigin}/api/state`)).json()).problems;
  await expect(page.locator("#practiceV2BeginBtn")).toBeEnabled();
  page.on("dialog", (dialog) => dialog.accept());
  // Stands in for an earlier save that is still going out.
  await page.evaluate(() => { enqueueRemoteSave(() => new Promise((resolve) => { window.finishEarlierSave = resolve; })); });
  await page.locator("#jsonImportInput").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ version: 5, sessions: [], problems: [{ title: "Backup marker", titleSlug: "backup-marker", topic: "Stack", difficulty: "Easy" }] })),
  });
  await page.waitForTimeout(300);
  expect((await saved()).some((problem) => problem.titleSlug === "backup-marker")).toBe(false);
  await page.evaluate(() => window.finishEarlierSave());
  await expect.poll(async () => (await saved()).some((problem) => problem.titleSlug === "backup-marker")).toBe(true);
});
