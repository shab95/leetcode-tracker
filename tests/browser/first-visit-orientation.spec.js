const { test, expect } = require('@playwright/test');
const { startIsolatedHosted } = require('../helpers/hosted-server');
const { skipImportTour } = require('../helpers/import-tour');

async function openFresh(browser, options = {}, { tour = false, ...flags } = {}) {
  const hosted = await startIsolatedHosted({ recommendationV4: true, ...flags });
  const context = await browser.newContext(options);
  const [name, value] = (await hosted.createSession()).cookie.split('=');
  await context.addCookies([{ name, value, url: hosted.appOrigin, secure: true, httpOnly: true }]);
  if (!tour) await skipImportTour(context);
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== hosted.appOrigin) return route.abort();
    const headers = { ...await route.request().allHeaders(), 'x-forwarded-proto': 'https' };
    return route.fulfill({ response: await route.fetch({ url: hosted.origin + url.pathname + url.search, headers, maxRedirects: 0 }) });
  });
  const page = await context.newPage();
  await page.goto(hosted.appOrigin);
  await expect(page.locator('#practiceV2BeginBtn')).toBeEnabled();
  return { hosted, context, page, close: async () => {
    // A background request can still be in flight when a short test ends.
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
    await hosted.close();
  } };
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
    await expect(page.locator('#practiceV2Reason')).toContainText('come back and say how it went');
    await expect(page.locator('#firstPracticeCopy')).toContainText('reduce repeats');
    await expect(page.locator('#practiceV2HarderBtn')).toBeVisible();
    for (const id of ['#minimumPracticePanel', '#recentPracticePanel', '#setupImportJsonBtn']) await expect(page.locator(id)).toBeHidden();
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
      await expect(h.page.locator('#practiceV2ChangeBtn')).toBeVisible();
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

test('one tap swaps the first Easy for something harder', async ({ browser }) => {
  const h = await openFresh(browser);
  try {
    const { page } = h;
    await page.locator('#practiceV2HarderBtn').click();
    await expect(page.locator('#practiceV2Difficulty')).toHaveText('Medium');
    await expect(page.locator('#practiceV2HarderBtn')).toBeHidden();
    await page.locator('#practiceV2RestoreBtn').click();
    await expect(page.locator('#practiceV2ReadyTitle')).toHaveText('Two Sum');
  } finally { await h.close(); }
});

test('reflecting asks for the approach first and remembers whether details are open', async ({ browser }) => {
  const h = await openFresh(browser);
  try {
    const { page } = h;
    const details = page.locator('#practiceV2MoreDetails');
    await page.locator('#practiceV2BeginBtn').click();
    await page.locator('#practiceV2FinishBtn').click();
    await page.locator('[data-v2-grade="green"]').click();
    await page.locator('#practiceV2ContinueGradeBtn').click();
    await expect(details).not.toHaveAttribute('open');
    await expect(page.locator('#practiceV2SolutionQuality')).toBeHidden();
    await page.locator('#practiceV2SaveBtn').click();
    await expect(page.locator('#practiceV2Error')).toHaveText('Choose the approach you used.');
    await details.locator('summary').click();
    await page.reload();
    await expect(details).toHaveAttribute('open');
    await page.locator('#practiceV2LadderPicker button').first().click();
    await expect(page.locator('#practiceV2SolutionQuality')).toBeHidden();
    await page.locator('#practiceV2SaveBtn').click();
    await expect(page.locator('#practiceV2CompleteTitle')).toBeVisible();
    await expect(page.locator('#minimumPracticePanel')).toBeVisible();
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

const tourDialog = (page) => page.getByRole('dialog', { name: 'Already practicing on LeetCode?' });

test('a new account gets the import walkthrough once, and it plays through every step', async ({ browser }) => {
  test.setTimeout(60_000); // The walkthrough itself runs for 20 seconds.
  const h = await openFresh(browser, {}, { tour: true });
  try {
    const { page } = h;
    const tour = tourDialog(page);
    await expect(tour).toBeVisible();
    const before = await state(page);
    await expect(tour.getByText('Example', { exact: true })).toBeVisible();
    for (const [scene, title] of [['install', 'Add the Chrome extension'], ['scan', 'Scan your LeetCode history'], ['save', 'Check it, then save'], ['pick', 'Get picks that fit you']]) {
      await expect(tour.locator('#importTourStepTitle')).toContainText(title, { timeout: 8000 });
      await expect(tour.locator(`[data-tour-scene="${scene}"]`)).toBeVisible();
      await expect(tour.locator('[data-tour-scene]:visible')).toHaveCount(1);
    }
    await expect(tour.getByRole('button', { name: 'Play', exact: true })).toBeVisible({ timeout: 8000 });
    expect(await state(page)).toEqual(before);
    await tour.getByRole('button', { name: 'Start practicing' }).click();
    await page.reload();
    await expect(page.locator('#practiceV2BeginBtn')).toBeEnabled();
    await expect(tour).toBeHidden();
    await page.getByRole('button', { name: 'Watch how it works' }).click();
    await expect(tour).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tour).toBeHidden();
    await page.locator('#practiceV2BeginBtn').click();
    await expect(page.locator('#practiceV2OpenLink')).toBeVisible();
  } finally { await h.close(); }
});

test('the walkthrough can be paused, stepped through and turned into a real import', async ({ browser }) => {
  const h = await openFresh(browser, {}, { tour: true });
  try {
    const { page } = h;
    const tour = tourDialog(page);
    const progress = () => tour.locator('[data-tour-step][aria-current] i').evaluate((bar) => getComputedStyle(bar, '::after').transform);
    await tour.getByRole('button', { name: 'Pause' }).click();
    const paused = await progress();
    await page.waitForTimeout(400);
    expect(await progress()).toBe(paused);
    await tour.getByRole('button', { name: 'Next' }).click();
    await expect(tour.locator('#importTourStepTitle')).toContainText('2. Scan');
    await tour.getByRole('button', { name: /^Step 4/ }).click();
    await expect(tour.locator('#importTourStepTitle')).toContainText('4. Get picks');
    await tour.getByRole('button', { name: 'Bring my LeetCode history' }).click();
    await expect(tour).toBeHidden();
    await expect(page.locator('#leetcodeImportGuide')).toBeVisible();
    await page.locator('#closeLeetcodeImportDialogBtn').click();
    await page.getByRole('button', { name: 'Watch how it works' }).click();
    await expect(tour).toBeVisible();
  } finally { await h.close(); }
});

test('the walkthrough fits a phone, stays still with reduced motion and says where importing works', async ({ browser }) => {
  const h = await openFresh(browser, { viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' }, { tour: true });
  try {
    const tour = tourDialog(h.page);
    // It can't be finished on a phone, so it only opens when asked for.
    await expect(tour).toBeHidden();
    await h.page.getByRole('button', { name: 'Watch how it works' }).click();
    await expect(tour).toContainText('Importing needs Chrome on a computer');
    await expect(tour.getByRole('button', { name: 'Start practicing' })).toBeInViewport({ ratio: 1 });
    await expect(tour.getByRole('button', { name: 'See import instructions' })).toBeInViewport({ ratio: 1 });
    await expect(tour).not.toHaveClass(/is-playing/);
    const size = await tour.evaluate((dialog) => [dialog.scrollWidth, dialog.clientWidth]);
    expect(size[0]).toBeLessThanOrEqual(size[1]);
  } finally { await h.close(); }
});

test('no walkthrough when importing is off', async ({ browser }) => {
  const off = await openFresh(browser, {}, { tour: true, leetcodeImport: false });
  try { await expect(off.page.locator('#importTourDialog')).toBeHidden(); } finally { await off.close(); }
});
