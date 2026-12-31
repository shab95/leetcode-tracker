const { test, expect } = require('@playwright/test');
const { startIsolatedHosted } = require('../helpers/hosted-server');

const PHONE = { viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' };

async function openNew(browser, options = {}, extraEnv = {}) {
  const hosted = await startIsolatedHosted({ recommendationV4: true, extraEnv: { FEATURE_SOLVE_EDITOR: 'true', ...extraEnv } });
  const context = await browser.newContext(options);
  const [name, value] = (await hosted.createSession()).cookie.split('=');
  await context.addCookies([{ name, value, url: hosted.appOrigin, secure: true, httpOnly: true }]);
  const flags = { failSaves: false, saveDelay: 0 };
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== hosted.appOrigin) return route.abort();
    if (flags.failSaves && route.request().method() !== 'GET' && url.pathname === '/api/state') return route.fulfill({ status: 503, json: { error: 'down' } });
    if (flags.saveDelay && route.request().method() !== 'GET') await new Promise((resolve) => setTimeout(resolve, flags.saveDelay));
    const headers = { ...await route.request().allHeaders(), 'x-forwarded-proto': 'https' };
    return route.fulfill({ response: await route.fetch({ url: hosted.origin + url.pathname + url.search, headers, maxRedirects: 0 }) });
  });
  const page = await context.newPage();
  await page.goto(hosted.appOrigin);
  const setup = page.locator('#newUserSetup');
  await expect(setup).toBeVisible();
  return { page, setup, flags, tour: page.locator('#importTourDialog'), close: async () => {
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
    await hosted.close();
  } };
}

const savedState = (page) => page.evaluate(async () => {
  const { sessionBinding } = await (await fetch('/api/me')).json();
  return (await fetch('/api/state', { headers: { 'X-Tracker-Session': sessionBinding } })).json();
});
const inDays = (page, days) => page.evaluate((count) => {
  const date = new Date();
  date.setDate(date.getDate() + count);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}, days);

test('answers become a plan, a starting level and a weekly target, then lead to the import walkthrough', async ({ browser }) => {
  const h = await openNew(browser);
  try {
    const { page, setup, tour } = h;
    await expect(setup.getByRole('heading')).toBeFocused();
    await setup.getByRole('button', { name: /^A lot/ }).click();
    await setup.getByRole('button', { name: 'An interview with a date' }).click();
    await setup.getByRole('button', { name: 'Continue' }).click();
    await expect(setup.getByRole('alert')).toHaveText('Choose a date after today.');
    const date = await inDays(page, 28);
    await setup.getByLabel('Interview date').fill(date);
    await setup.getByRole('button', { name: 'Continue' }).click();
    await setup.getByRole('button', { name: /^5/ }).click();
    await setup.getByRole('button', { name: 'Arrays and Hashing' }).click();
    await setup.getByRole('button', { name: 'Continue' }).click();
    await expect(setup.getByRole('heading')).toContainText('20 solves by');
    await expect(setup).toContainText('Blind 75, to cover more topics');
    await setup.getByRole('button', { name: 'Next: bring your history' }).click();
    await expect(tour).toBeVisible();
    await page.locator('#importTourSkipBtn').click();

    await expect(page.locator('#practiceV2Difficulty')).toHaveText('Medium');
    await expect(page.locator('#habitWeek')).toHaveText('0 of 5 problems this week');
    await expect(page.locator('#setupCountdown')).toHaveText('Interview in 28 days');
    const state = await savedState(page);
    expect(state.trainingProfile.setup).toMatchObject({ experience: 'lots', goal: 'dated', targetDate: date, weeklyTarget: 5, mediumTopics: ['arrays-and-hashing'] });
    expect(state.practicePlan.studyListScope).toBe('blind75');
    await page.reload();
    await expect(page.locator('#practiceV2BeginBtn')).toBeEnabled();
    await expect(setup).toBeHidden();
    await expect(tour).toBeHidden();

    await page.getByRole('link', { name: 'Settings', exact: true }).click();
    await expect(page.locator('#setupGoalSummary')).toContainText('5 problems a week');
    await page.getByRole('button', { name: 'Change goal' }).click();
    await expect(setup).toContainText('Question 1 of 2');
    await setup.getByRole('button', { name: 'Staying sharp' }).click();
    await setup.getByRole('button', { name: /^Other/ }).click();
    await setup.getByLabel('Problems a week').fill('7');
    await page.keyboard.press('Enter');
    await setup.getByRole('button', { name: 'Save goal' }).click();
    await expect(page.locator('#setupGoalSummary')).toHaveText('Staying sharp · 7 problems a week');
    expect((await savedState(page)).trainingProfile.setup).toMatchObject({ targetDate: '', weeklyTarget: 7, mediumTopics: ['arrays-and-hashing'] });
    await page.getByRole('button', { name: 'Remove goal' }).click();
    await expect(page.locator('#setupGoalBtn')).toHaveText('Set a goal');
  } finally { await h.close(); }
});

test('someone new to LeetCode goes straight to practice', async ({ browser }) => {
  const h = await openNew(browser);
  try {
    const { page, setup, tour } = h;
    await setup.getByRole('button', { name: /^New to it/ }).click();
    await expect(setup).toContainText('Question 2 of 3');
    await setup.getByRole('button', { name: 'Skip' }).click();
    await setup.getByRole('button', { name: /^3/ }).click();
    await expect(setup.getByRole('heading')).toHaveText('24 solves in 8 weeks');
    await setup.getByRole('button', { name: 'Start practicing' }).click();
    await expect(setup).toBeHidden();
    await expect(page.locator('#practiceV2Difficulty')).toHaveText('Easy');
    await expect(tour).toBeHidden();
    await expect(page.locator('#firstPracticeSetup')).toBeHidden();
  } finally { await h.close(); }
});

test('closing the questions saves nothing and does not ask again', async ({ browser }) => {
  const h = await openNew(browser);
  try {
    const { page, setup, tour } = h;
    await page.keyboard.press('Escape');
    await expect(setup).toBeHidden();
    await expect(tour).toBeHidden();
    await page.reload();
    await expect(tour).toBeVisible();
    await page.locator('#importTourSkipBtn').click();
    await expect(setup).toBeHidden();
    await expect(page.locator('#minimumPracticePanel')).toBeHidden();
    expect((await savedState(page)).trainingProfile?.setup).toBeUndefined();
  } finally { await h.close(); }
});

test('a refresh while the questions close does not open the walkthrough', async ({ browser }) => {
  const h = await openNew(browser);
  try {
    const { page, setup, tour } = h;
    await page.evaluate(() => {
      document.querySelector('#newUserSetup').close();
      window.maybeShowImportTour();
    });
    await expect(setup).toHaveCount(0);
    await expect(tour).toBeHidden();
  } finally { await h.close(); }
});

test('a failed save keeps the answers and can be retried', async ({ browser }) => {
  const h = await openNew(browser);
  try {
    const { page, setup } = h;
    await setup.getByRole('button', { name: /^New to it/ }).click();
    await setup.getByRole('button', { name: 'Staying sharp' }).click();
    await setup.getByRole('button', { name: /^10/ }).click();
    await page.waitForTimeout(500);
    h.flags.failSaves = true;
    await setup.getByRole('button', { name: 'Start practicing' }).click();
    await expect(setup.getByRole('alert')).toContainText('couldn’t be saved', { timeout: 15_000 });
    h.flags.failSaves = false;
    h.flags.saveDelay = 1000;
    await setup.getByRole('button', { name: 'Start practicing' }).click();
    for (let press = 0; press < 4; press += 1) await page.keyboard.press('Escape');
    await expect(setup).toBeVisible();
    await expect(setup).toBeHidden({ timeout: 15_000 });
    expect((await savedState(page)).trainingProfile.setup.weeklyTarget).toBe(10);
  } finally { await h.close(); }
});

test('closing the finished plan keeps the answers, and Settings edits only what changes', async ({ browser }) => {
  const h = await openNew(browser);
  try {
    const { page, setup, tour } = h;
    await setup.getByRole('button', { name: /^Some/ }).click();
    await setup.getByRole('button', { name: 'An interview with a date' }).click();
    const date = await inDays(page, 60);
    await setup.getByLabel('Interview date').fill(date);
    await page.keyboard.press('Enter');
    await setup.getByRole('button', { name: /^3/ }).click();
    await setup.getByRole('button', { name: 'None yet' }).click();
    await setup.getByRole('button', { name: 'Close' }).click();
    await expect(setup).toBeHidden();
    await expect(tour).toBeHidden();
    await expect(page.locator('#habitWeek')).toHaveText('0 of 3 problems this week');

    await page.getByRole('link', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Change goal' }).click();
    await setup.getByRole('button', { name: 'Staying sharp' }).click();
    await setup.getByRole('button', { name: 'Back' }).click();
    await setup.getByRole('button', { name: 'Keep as is' }).click();
    await setup.getByRole('button', { name: /^10/ }).click();
    await setup.getByRole('button', { name: 'Save goal' }).click();
    await expect(page.locator('#setupGoalSummary')).toContainText('10 problems a week');
    expect((await savedState(page)).trainingProfile.setup).toMatchObject({ targetDate: date, weeklyTarget: 10 });

    await page.getByRole('link', { name: 'Practice', exact: true }).click();
    await page.locator('#practiceV2BeginBtn').click();
    await page.getByRole('link', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Change goal' }).click();
    await expect(setup).toHaveCount(0);
    await expect(page.locator('#setupGoalStatus')).toHaveText('Finish the rep you started, then change your goal.');
  } finally { await h.close(); }
});

test('every question fits a phone, which hears where importing works', async ({ browser }) => {
  const h = await openNew(browser, { ...PHONE, reducedMotion: 'reduce' });
  try {
    const { setup, tour } = h;
    const fits = async () => expect(await setup.evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth)).toBe(0);
    await fits();
    await setup.getByRole('button', { name: /^Some/ }).click();
    await setup.getByRole('button', { name: 'Interviews, no date yet' }).click();
    await fits();
    await setup.getByRole('button', { name: /^10/ }).click();
    await fits();
    await expect(setup.getByRole('button', { name: 'None yet' })).toBeInViewport({ ratio: 1 });
    await setup.getByRole('button', { name: 'None yet' }).click();
    await expect(setup).toContainText('open Solve in Chrome on a computer later');
    await fits();
    await setup.getByRole('button', { name: 'Start practicing' }).click();
    await expect(setup).toBeHidden();
    await expect(tour).toBeHidden();
  } finally { await h.close(); }
});

for (const on of [false, true]) {
  test(`submitting through the extension is ${on ? 'mentioned once its switch is on' : 'not promised while only the editor is on'}`, async ({ browser }) => {
    const h = await openNew(browser, {}, on ? { FEATURE_EXTENSION_SUBMIT_COPY: 'true' } : {});
    try {
      const { page, setup, tour } = h;
      const shown = expect.configure({ timeout: 5000 });
      await setup.getByRole('button', { name: 'Close' }).click();
      const copy = shown(page.locator('#firstPracticeCopy'));
      await (on ? copy : copy.not).toContainText('submits your code');
      await page.getByRole('button', { name: 'Watch how it works' }).click();
      await expect(tour.locator('[data-tour-step]')).toHaveCount(on ? 5 : 4);
      await page.locator('#importTourSkipBtn').click();
      await page.getByRole('link', { name: 'Settings', exact: true }).click();
      const card = shown(page.locator('#leetcodeImportCard'));
      await (on ? card : card.not).toContainText('submits your code');
    } finally { await h.close(); }
  });
}
