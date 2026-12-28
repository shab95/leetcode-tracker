const { test, expect } = require('@playwright/test');
const path = require('node:path');
const { startIsolatedHosted } = require('../helpers/hosted-server');
const { skipImportTour } = require('../helpers/import-tour');

async function setup(page, context) {
  const hosted = await startIsolatedHosted({ recommendationV4: true, memoryChecks: true });
  const { cookie } = await hosted.createSession({ id: 1 });
  const [name, value] = cookie.split('=');
  await context.addCookies([{ name, value, url: hosted.appOrigin, secure: true, httpOnly: true }]);
  await skipImportTour(context);
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== hosted.appOrigin) return route.abort();
    const headers = { ...await route.request().allHeaders(), 'x-forwarded-proto': 'https' };
    return route.fulfill({ response: await route.fetch({ url: hosted.origin + url.pathname + url.search, headers, maxRedirects: 0 }) });
  });
  await page.goto(hosted.appOrigin);
  await expect(page.locator('#practiceV2BeginBtn')).toBeEnabled();
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  return hosted;
}

const proof = name => path.join(process.env.IMPORT_GUIDE_PROOF_DIR, name + '.png');

test('desktop guide and anonymous rescan give honest guidance', async ({ page, context }) => {
  const hosted = await setup(page, context);
  try {
    await page.locator('#leetcodeImportReviewBtn').click();
    await expect(page.locator('#leetcodeImportSteps')).toBeVisible();
    await expect(page.locator('#leetcodeImportSteps')).toContainText('return to LeetCode Progress');
    if (process.env.IMPORT_GUIDE_PROOF_DIR) await page.screenshot({ path: proof('desktop-guide'), animations: 'disabled' });
    await page.locator('#cancelLeetcodeImportBtn').click();
    const scan = async dates => {
      await page.evaluate(dates => {
        const history = [window.LeetcodeSessionHistory.fromDetails({ slug: 'two-sum', title: 'Two Sum', difficulty: 'Easy', reportedSubmissions: dates.length }, dates.map(date => ({ date, result: 'Accepted' })), { complete: true })];
        window.postMessage({ source: 'leetcode-progress-extension', type: 'LEETCODE_PROGRESS_CAPTURED', history }, location.origin);
      }, dates);
      await expect(page.locator('#leetcodeImportDialog')).toBeVisible();
    };
    await scan(['2026-12-24']);
    await page.locator('#applyLeetcodeImportBtn').click();
    await expect(page.locator('#leetcodeImportDialog')).toBeHidden();
    await scan(['2026-12-24', '2026-12-25']);
    await expect(page.locator('#leetcodeImportPreview')).toContainText('Exact new counts are unavailable');
    if (process.env.IMPORT_GUIDE_PROOF_DIR) await page.screenshot({ path: proof('desktop-rescan'), animations: 'disabled' });
    await page.locator('#applyLeetcodeImportBtn').click();
    await expect(page.locator('#leetcodeImportStatus')).toContainText('Exact new counts are unavailable');
    await expect(page.locator('#leetcodeImportStatus')).not.toContainText('Nothing new');
    const results = await page.evaluate(() => {
      const mk = (rows, coverage = 'complete') => ({ slug: 'two-sum', submissions: rows, coverage });
      const id = id => ({ id, accepted: true });
      const anon = { accepted: true };
      return [
        describeSavedImport([mk([id('1')])], [mk([id('1'), id('2')])], [mk([id('1'), id('2')])]),
        describeSavedImport([mk([id('1')])], [mk([id('1')])], [mk([id('1')])], true),
        describeSavedImport([mk([id('1')])], [mk([id('1')])], [mk([id('1')], 'partial')], true),
        describeSavedImport([mk([id('1'), anon])], [mk([id('1'), anon])], [mk([id('1'), id('2')])]),
        describeLeetcodeRescan([mk([id('1')], 'summary')], [mk([id('1')])]),
        describeSavedImport([mk([id('1')])], [mk([id('1')])], [mk([id('1')], 'summary')]),
        describeSavedImport([mk([id('1')])], [mk([id('1')])], [mk([id('1')])]),
        describeSavedImport([mk([id('1')])], [mk([id('1')])], [mk([id('1')])], false),
      ];
    });
    expect(results[0]).toContain('1 new submission');
    expect(results[1]).toContain('Nothing new');
    expect(results[2]).toContain('No new submissions in this scan');
    expect(results[3]).toContain('Exact new counts are unavailable');
    for (const text of results.slice(4, 6)) {
      expect(text).toContain('Some records lack details needed to match submissions');
      expect(text).toContain('Exact new counts are unavailable');
      expect(text).not.toContain('no submission ID');
    }
    for (const text of results.slice(6)) {
      expect(text).toContain('No new submissions in this scan');
      expect(text).not.toContain('Nothing new');
    }
  } finally {
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    await hosted.close();
  }
});

test('phone can reach guidance and receive a scan', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1', serviceWorkers: 'block' });
  const page = await context.newPage();
  const hosted = await setup(page, context);
  try {
    await expect(page.locator('#leetcodeImportCardCopy')).toContainText('Chrome on a computer');
    await page.locator('#leetcodeImportReviewBtn').click();
    await expect(page.locator('#leetcodeImportDeviceNote')).toBeVisible();
    await expect(page.locator('#leetcodeImportSteps')).toBeHidden();
    if (process.env.IMPORT_GUIDE_PROOF_DIR) await page.screenshot({ path: proof('phone-guide'), animations: 'disabled' });
    await page.locator('#cancelLeetcodeImportBtn').click();
    await page.evaluate(() => {
      const history = [window.LeetcodeSessionHistory.fromDetails({ slug: 'two-sum', title: 'Two Sum', difficulty: 'Easy', reportedSubmissions: 1 }, [{ date: '2026-12-24', result: 'Accepted' }], { complete: true })];
      window.postMessage({ source: 'leetcode-progress-extension', type: 'LEETCODE_PROGRESS_CAPTURED', history }, location.origin);
    });
    await expect(page.locator('#applyLeetcodeImportBtn')).toBeVisible();
    await page.locator('#applyLeetcodeImportBtn').click();
    await expect(page.locator('#leetcodeImportDialog')).toBeHidden();
    await page.locator('#leetcodeImportReviewBtn').click();
    await expect(page.locator('#removeLeetcodeHistoryBtn')).toBeVisible();
    await page.locator('#removeLeetcodeHistoryBtn').click();
    await page.locator('#confirmRemoveLeetcodeHistoryBtn').click();
    await expect(page.locator('#leetcodeImportDialog')).toBeHidden();
    await expect(page.locator('#leetcodeImportStatus')).toContainText('Imported history removed');
    await page.locator('#leetcodeImportReviewBtn').click();
    await expect(page.locator('#leetcodeImportDeviceNote')).toBeVisible();
    await page.locator('#cancelLeetcodeImportBtn').click();
    await expect(page.locator('#leetcodeImportDialog')).toBeHidden();
  } finally {
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
    await hosted.close();
  }
});

test('unsupported desktop gives a clear next step while a rotated pick is preserved', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15', serviceWorkers: 'block' });
  const page = await context.newPage();
  const hosted = await setup(page, context);
  try {
    await expect(page.locator('#leetcodeImportCardCopy')).toContainText('Chrome on a computer');
    await page.locator('#leetcodeImportReviewBtn').click();
    await expect(page.locator('#leetcodeImportDeviceNote')).toContainText('desktop Chrome');
    await expect(page.locator('#leetcodeImportSteps')).toBeHidden();
    await page.locator('#cancelLeetcodeImportBtn').click();
    const original = await page.evaluate(() => {
      practiceV2Runtime.skippedProblemIds.push('synthetic-skipped');
      return practiceV2Runtime.recommendation.public.title;
    });
    await page.evaluate(() => {
      const history = [window.LeetcodeSessionHistory.fromDetails({ slug: 'two-sum', title: 'Two Sum', difficulty: 'Easy', reportedSubmissions: 1 }, [{ date: '2026-12-24', result: 'Accepted' }], { complete: true })];
      window.postMessage({ source: 'leetcode-progress-extension', type: 'LEETCODE_PROGRESS_CAPTURED', history }, location.origin);
    });
    await expect(page.locator('.import-impact')).toContainText('Your current pick stays the same');
    await expect(page.locator('.import-impact')).toContainText('choose another');
    await page.locator('#applyLeetcodeImportBtn').click();
    await expect(page.locator('#leetcodeImportDialog')).toBeHidden();
    await page.getByRole('link', { name: 'Go to Practice' }).click();
    await expect(page.locator('#practiceV2ReadyTitle')).toHaveText(original);
  } finally {
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
    await hosted.close();
  }
});
