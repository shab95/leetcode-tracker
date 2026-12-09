const { readFileSync } = require("node:fs");
const path = require("node:path");
const { expect, test } = require("@playwright/test");

const appHtml = readFileSync(path.join(__dirname, "../../index.html"), "utf8");
const componentPath = path.join(__dirname, "../../practice-ready-layout.js");

async function renderReady(page, overrides = {}) {
  await page.evaluate((props) => window.PracticeReadyLayout.render(props), {
    phase: "ready", hasPick: true, ...overrides,
  });
}

test.beforeEach(async ({ page }) => {
  await page.evaluate((html) => {
    const markup = new DOMParser().parseFromString(html, "text/html");
    const panel = markup.querySelector("#todayPanel");
    panel.querySelector("#practiceV2Experience").hidden = false;
    document.body.replaceChildren(panel, markup.querySelector("#practiceReadyLayoutTemplate"));
    const button = document.querySelector("#practiceV2BeginBtn");
    button.addEventListener("click", () => { button.dataset.clicked = "true"; });
  }, appHtml);
  await page.addScriptTag({ path: componentPath });
});

test("Ready reuses live controls and exposes the current goal", async ({ page }) => {
  await renderReady(page, { isGoalRep: true });
  await expect(page.locator("#practiceV2DismissGoalBtn")).toBeVisible();
  await page.locator("#practiceV2BeginBtn").click();
  await expect(page.locator("#practiceV2BeginBtn")).toHaveAttribute("data-clicked", "true");
  await renderReady(page);
  await expect(page.locator("#practiceV2DismissGoalBtn")).toBeHidden();
  await expect(page.locator("#practiceV2BeginBtn")).toHaveCount(1);
});

test("Ready keeps empty and stale picks distinct and removes Ready styling during attempts", async ({ page }) => {
  await renderReady(page, { refreshRequired: true });
  await expect(page.locator("#practiceV2BeginBtn")).toBeHidden();
  await renderReady(page, { hasPick: false });
  await expect(page.locator("#practiceV2ChangeBtn")).toBeHidden();
  await renderReady(page, { phase: "attempting" });
  await expect(page.locator("#todayPanel")).not.toHaveClass(/pick-ready/);
});
