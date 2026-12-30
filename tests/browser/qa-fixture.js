const { expect, test: base } = require("@playwright/test");
const { emptyState, startIsolatedQa } = require("../helpers/qa-server");

const fixedTime = new Date("2026-12-05T17:00:00.000Z");
const test = base.extend({
  seedState: [emptyState, { option: true }],
  serverEnv: [{}, { option: true }],
  pageErrors: [async ({ page }, use) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await use(errors);
    expect(errors).toEqual([]);
  }, { auto: true }],
  qaOrigin: async ({ seedState, serverEnv }, use) => {
    const qa = await startIsolatedQa(seedState, { env: serverEnv });
    try {
      await use(qa.origin);
    } finally {
      await qa.close();
    }
  },
  qaPage: [async ({ page, qaOrigin, pageErrors: _ }, use) => {
    await page.clock.setFixedTime(fixedTime);
    await page.goto(`${qaOrigin}/index.html`);
    await expect(page.locator("#dashboardQaTools")).toBeVisible();
    await use(page);
  }, { auto: true }],
});

async function readState(request, qaOrigin) {
  const response = await request.get(`${qaOrigin}/api/state`);
  await expect(response).toBeOK();
  return response.json();
}

// Picks answers in a dropdown, such as #practiceV2Assistance, by their saved values. One with a single answer closes by itself.
async function chooseFrom(page, id, ...values) {
  const group = page.locator(id);
  await group.locator(".multi-select-button").click();
  for (const value of values) await group.locator(`input[value="${value}"]`).check();
  if (await group.locator(".multi-select-options").isVisible()) await page.keyboard.press("Escape");
  await expect(group.locator(".multi-select-options")).toBeHidden();
}

module.exports = { expect, test, chooseFrom, emptyState, readState, fixedTime };
