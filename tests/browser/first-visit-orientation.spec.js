const { test, expect } = require('@playwright/test');
const { startIsolatedHosted } = require('../helpers/hosted-server');

async function openFresh(browser, options = {}, flags = {}) {
  const hosted = await startIsolatedHosted({ recommendationV4: true, ...flags });
  const context = await browser.newContext(options);
  const [name, value] = (await hosted.createSession()).cookie.split('=');
  await context.addCookies([{ name, value, url: hosted.appOrigin, secure: true, httpOnly: true }]);
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== hosted.appOrigin) return route.abort();
    const headers = { ...await route.request().allHeaders(), 'x-forwarded-proto': 'https' };
    return route.fulfill({ response: await route.fetch({ url: hosted.origin + url.pathname + url.search, headers, maxRedirects: 0 }) });
  });
  const page = await context.newPage();
  await page.goto(hosted.appOrigin);
  await expect(page.locator('#practiceV2BeginBtn')).toBeEnabled();
  return { hosted, context, page, close: async () => { await context.close(); await hosted.close(); } };
}

async function state(page) {
  return page.evaluate(async () => {
    const { sessionBinding } = await (await fetch('/api/me')).json();
    return (await fetch('/api/state', { headers: { 'X-Tracker-Session': sessionBinding } })).json();
  });
}

test('first visit explains practice and offers import without changing progress', async ({ browser }) => {
  const h = await openFresh(browser);
  try {
    const { page } = h;
    await expect.poll(async () => (await state(page)).practiceV2Queue?.recommendation?.problemId).toBeTruthy();
    const before = await state(page);
    await expect(page.locator('#practiceV2Reason')).toContainText('come back to record');
    await expect(page.locator('#practiceV2Reason')).toContainText('future picks and reviews');
    await expect(page.locator('#firstPracticeCopy')).toContainText('reduce repeats');
    await expect(page.locator('#firstPracticeTip')).toContainText('Too easy');
    await expect(page.locator('#firstPracticeImportBtn')).toBeVisible();
    await page.locator('#firstPracticeImportBtn').click();
    await expect(page.locator('#leetcodeImportGuide')).toBeVisible();
    await page.locator('#closeLeetcodeImportDialogBtn').click();
    expect(await state(page)).toEqual(before);
    await page.getByRole('link', { name: 'Practice', exact: true }).click();
    await page.locator('#practiceV2ChangeBtn').click();
    await expect(page.locator('#practiceV2SkipDialog').getByLabel('Too easy')).toBeVisible();
    await expect(page.locator('#practiceV2SkipDialog').getByText('Mark familiar for later review')).toBeVisible();
  } finally { await h.close(); }
});

for (const [label, options] of [
  ['mobile', { viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' }],
  ['desktop Safari', { viewport: { width: 1440, height: 1000 }, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15' }],
  ['desktop Firefox', { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 13.5; rv:120.0) Gecko/20100101 Firefox/120.0' }],
]) {
  test(`${label} explains where to import while practice stays available`, async ({ browser }) => {
    const h = await openFresh(browser, options);
    try {
      await expect(h.page.locator('#firstPracticeCopy')).toContainText('Chrome on a computer');
      await expect(h.page.locator('#firstPracticeImportBtn')).toHaveText('See import instructions →');
      await expect(h.page.locator('#practiceV2BeginBtn')).toBeVisible();
      await expect(h.page.locator('#firstPracticeTip')).toContainText('Choose another');
    } finally { await h.close(); }
  });
}

test('disabled import still gives an available manual option', async ({ browser }) => {
  const h = await openFresh(browser, {}, { leetcodeImport: false });
  try {
    await expect(h.page.locator('#firstPracticeImportBtn')).toBeHidden();
    await expect(h.page.locator('#firstPracticeCopy')).toContainText('Choose another');
    await expect(h.page.locator('#setupImportJsonBtn')).toBeVisible();
  } finally { await h.close(); }
});

test('beginning an attempt removes the first-visit prompt', async ({ browser }) => {
  const h = await openFresh(browser);
  try {
    await h.page.locator('#practiceV2BeginBtn').click();
    await expect(h.page.locator('#firstPracticeSetup')).toBeHidden();
    await expect(h.page.locator('#firstPracticeShortcut')).toBeHidden();
    await expect(h.page.locator('#practiceV2OpenLink')).toBeVisible();
  } finally { await h.close(); }
});

for (const topicChange of [false, true]) {
  test(`Too easy ${topicChange ? 'with topic change' : 'alone'} explains the next selection`, async ({ browser }) => {
    const h = await openFresh(browser);
    try {
      const { page } = h;
      await expect(page.locator('#practiceV2Difficulty')).toHaveText('Easy');
      await page.locator('#practiceV2ChangeBtn').click();
      await page.locator('#practiceV2SkipDialog').getByLabel('Too easy').check();
      if (topicChange) await page.locator('#practiceV2SkipDialog').getByLabel('Wanted a different topic').check();
      await expect(page.locator('#practiceV2SkipFitHint')).toContainText(topicChange ? 'different topic first' : 'harder problem in this topic');
      await page.locator('#practiceV2SkipSubmitBtn').click();
      await expect(page.locator('#practiceV2SkipDialog')).toBeHidden();
      if (!topicChange) await expect(page.locator('#practiceV2Difficulty')).toHaveText('Medium');
      else await expect(page.locator('#practiceV2ReadyTitle')).not.toHaveText('Two Sum');
    } finally { await h.close(); }
  });
}

test('first recommendation fits at mobile and desktop widths in both themes', async ({ browser }) => {
  for (const width of [390, 1440]) {
    const h = await openFresh(browser, { viewport: { width, height: width === 390 ? 844 : 1000 } });
    try {
      for (const theme of ['light', 'dark']) {
        if (theme === 'dark') await h.page.locator('#themeShortcut').click();
        await expect(h.page.locator('html')).toHaveAttribute('data-theme', theme);
        const dimensions = await h.page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
        expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.client);
        await expect(h.page.locator('#practiceV2BeginBtn')).toBeInViewport();
      }
      await h.page.getByRole('link', { name: 'Settings', exact: true }).click();
      await expect(h.page.getByText('Import JSON', { exact: true })).toBeVisible();
    } finally { await h.close(); }
  }
});

test('mobile shortcut focuses history options with the keyboard', async ({ browser }) => {
  const h = await openFresh(browser, { viewport: { width: 390, height: 844 } });
  try {
    const shortcut = h.page.locator('#firstPracticeShortcut');
    await expect(shortcut).toBeVisible();
    await shortcut.focus();
    await expect(shortcut).toBeFocused();
    await h.page.keyboard.press('Enter');
    await expect(h.page.locator('#firstPracticeSetup')).toBeFocused();
    await expect(h.page.locator('#firstPracticeImportBtn')).toBeVisible();
  } finally { await h.close(); }
});
