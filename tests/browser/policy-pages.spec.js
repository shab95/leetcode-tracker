const { test, expect } = require('@playwright/test');
const { startIsolatedHosted } = require('../helpers/hosted-server');

test('public policy pages are readable and navigable without sign-in', async ({ page }) => {
  const hosted = await startIsolatedHosted();
  try {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
      await page.setViewportSize(viewport);
      const response = await page.goto(`${hosted.origin}/privacy`);
      expect(response.status()).toBe(200);
      await expect(page.getByRole('heading', { name: 'Privacy', level: 1 })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'LeetCode history import' })).toBeVisible();
      expect(await page.locator('body').evaluate(el => getComputedStyle(el).fontFamily)).toContain('system-ui');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.getByRole('link', { name: 'Terms', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Terms', level: 1 })).toBeVisible();
      await page.getByRole('link', { name: 'privacy notice' }).focus();
      await expect(page.getByRole('link', { name: 'privacy notice' })).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('heading', { name: 'Privacy', level: 1 })).toBeVisible();
    }
  } finally { await hosted.close(); }
});
