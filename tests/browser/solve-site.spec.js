const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { build, ORIGIN } = require('../../tools/build-solve-site');

let temp, server, url;
test.beforeAll(async () => {
  temp = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'solve-browser-'));
  const site = path.join(temp, 'site');
  build(site);
  const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
  server = http.createServer((req, res) => {
    const name = req.url === '/' ? 'index.html' : req.url.slice(1).split('?')[0];
    if (!['index.html', 'styles.css', 'solve-landing.css', 'solve-landing.js', 'pwa-icon.svg'].includes(name)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(name)] });
    res.end(fs.readFileSync(path.join(site, name)));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${server.address().port}`;
});
test.afterAll(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (temp) fs.rmSync(temp, { recursive: true, force: true });
});
for (const [name, viewport, colorScheme] of [['desktop', { width: 1440, height: 900 }, 'light'], ['mobile', { width: 390, height: 844 }, 'light'], ['mobile dark', { width: 390, height: 844 }, 'dark']]) {
  test(`${name}: landing loads and keyboard changes the example`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, colorScheme, serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = []; const requests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
    await page.route('**/*', route => { requests.push(route.request().url()); return route.request().url().startsWith(url + '/') ? route.continue() : route.abort(); });
    await page.goto(url + '/');
    await expect(page.locator('#authView')).toBeVisible();
    if (colorScheme === 'dark') await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('#welcomeOpenSolve')).toHaveAttribute('href', `${ORIGIN}/`);
    await expect(page.locator('#welcomeSignInLink')).toHaveAttribute('href', `${ORIGIN}/auth/google`);
    const slider = page.getByRole('slider', { name: 'Week of practice' });
    await expect(slider).toBeEnabled();
    await expect(slider).toHaveValue('8');
    const initial = await page.locator('[data-progress-tried]').textContent();
    await slider.focus();
    await page.keyboard.press('Home');
    await expect(slider).toHaveValue('0');
    await expect(page.locator('[data-progress-tried]')).not.toHaveText(initial);
    await page.locator('#welcomeImport summary').click();
    await expect(page.locator('#welcomeImportStore')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
    expect(requests.every(request => request.startsWith(url + '/'))).toBeTruthy();
    expect(errors).toEqual([]);
    await context.close();
  });
}

test('touch changes the week on mobile', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.goto(url + '/');
  const slider = page.locator('#practiceProgressWeek');
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  await page.touchscreen.tap(box.x + 4, box.y + box.height / 2);
  await expect(slider).not.toHaveValue('8');
  await context.close();
});

test('without JavaScript the example remains readable and its slider is disabled', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(url + '/');
  await expect(page.locator('#welcomeTitle')).toBeVisible();
  await expect(page.locator('#welcomeOpenSolve')).toHaveAttribute('href', `${ORIGIN}/`);
  await expect(page.getByRole('img', { name: 'Eight weeks of example practice' })).toBeVisible();
  await expect(page.locator('#practiceProgressWeek')).toBeDisabled();
  await context.close();
});

test('slider works with reduced motion', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(url + '/');
  const slider = page.locator('#practiceProgressWeek');
  await slider.focus();
  await page.keyboard.press('Home');
  await expect(slider).toHaveValue('0');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-progress-tried]')).toHaveText('12');
  await expect(page.locator('[data-progress-solo]')).toHaveText('6');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-progress-tried]')).toHaveText('12');
  await expect(page.locator('[data-progress-solo]')).toHaveText('8');
  await page.keyboard.press('End');
  await expect(slider).toHaveValue('8');
  await context.close();
});
