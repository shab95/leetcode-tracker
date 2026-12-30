const { expect, test } = require("@playwright/test");
const { emptyState, startIsolatedQa } = require("../helpers/qa-server");

test.describe("when the app can't start", () => {
  let qa;
  test.beforeAll(async () => { qa = await startIsolatedQa(emptyState); });
  test.afterAll(async () => { await qa.close(); });

  test("without JavaScript the page says so", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(qa.origin);
    await expect(page.getByRole("heading", { name: "Solve hasn’t started yet" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Reload" })).toBeVisible();
    await context.close();
  });

  test("a missing app script shows a way to reload, but not at once", async ({ page }) => {
    let blocked = true;
    await page.route("**/app.js*", (route) => (blocked ? route.abort() : route.continue()));
    await page.goto(qa.origin);
    const fallback = page.locator("#bootFallback");
    await expect(fallback).toBeHidden();
    await expect(fallback).toBeVisible({ timeout: 12_000 });
    blocked = false;
    await page.getByRole("link", { name: "Reload" }).click();
    await expect(page.locator("#dashboardView")).toBeVisible();
    await expect(fallback).toHaveAttribute("hidden", "");
  });
});
