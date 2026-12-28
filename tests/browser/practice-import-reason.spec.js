const { test, expect } = require('@playwright/test');
const { startIsolatedHosted } = require('../helpers/hosted-server');
const { skipImportTour } = require('../helpers/import-tour');
const catalog = require('../../study-catalog').loadStudyCatalog().catalog;

test('a Medium starting explanation requires the import assessment signal', async ({ page, context }) => {
  const hosted = await startIsolatedHosted({ recommendationV4: true, leetcodeImport: true });
  try {
    const { cookie } = await hosted.createSession({ id: 1 });
    const [name, ...value] = cookie.split('=');
    await context.addCookies([{ name, value: value.join('='), url: hosted.appOrigin, secure: true, httpOnly: true }]);
    await skipImportTour(context);
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== hosted.appOrigin) return route.abort();
      return route.fulfill({ response: await route.fetch({ url: hosted.origin + url.pathname + url.search,
        headers: { ...await route.request().allHeaders(), 'x-forwarded-proto': 'https' }, maxRedirects: 0 }) });
    });
    await page.goto(hosted.appOrigin);
    await expect(page.locator('#practiceV2BeginBtn')).toBeVisible();
    await expect(page.locator('#practiceV2Reason')).not.toContainText('You’ve solved problems in this topic');
    await page.getByRole('link', { name: 'Settings', exact: true }).click();
    const records = catalog.filter(plan => plan.listMemberships?.includes('neetcode250')).slice(0, 20);
    await page.evaluate(records => {
      const history = records.map((plan, index) => window.LeetcodeSessionHistory.fromApiSubmissions(
        { slug: plan.slug, title: plan.title, difficulty: plan.difficulty },
        [{ id: String(2000 + index), timestamp: Math.floor(Date.now() / 1000) - 86400, statusDisplay: 'Accepted' }]));
      window.postMessage({ source: 'leetcode-progress-extension', type: 'LEETCODE_PROGRESS_CAPTURED', history }, location.origin);
    }, records);
    await page.getByRole('button', { name: 'Save import' }).click();
    await page.getByRole('link', { name: 'Go to Practice' }).click();
    await expect(page.locator('#practiceV2Difficulty')).toHaveText('Medium');
    await expect(page.locator('#practiceV2Reason')).toContainText('You’ve solved problems in this topic on LeetCode');
  } finally {
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    await hosted.close();
  }
});
