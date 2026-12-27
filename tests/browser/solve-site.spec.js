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
  test(`${name}: public landing loads and the memory example responds`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, colorScheme, serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = []; const requests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
    await page.route('**/*', route => {
      requests.push(route.request().url());
      return route.request().url().startsWith(url + '/') ? route.continue() : route.abort();
    });
    await page.goto(url + '/');
    await expect(page.locator('#authView')).toBeVisible();
    if (colorScheme === 'dark') await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('#welcomeOpenSolve')).toHaveAttribute('href', `${ORIGIN}/`);
    await expect(page.locator('#welcomeSignInLink')).toHaveAttribute('href', `${ORIGIN}/auth/google`);
    await expect(page.locator('#welcomeImportStore')).toHaveAttribute('href', /chromewebstore\.google\.com/);
    await expect(page.locator('#welcomeImport')).toBeVisible();
    await page.locator('input[name=memoryDay][value="10"]').check();
    await expect(page.locator('[data-lab-day="10"]')).toBeVisible();
    await expect(page.locator('[data-lab-day="0"]')).toBeHidden();
    await expect(page.locator('[data-lab-marker]')).toHaveAttribute('transform', 'translate(144 0)');
    await page.locator('[data-lab-play]').click();
    await expect(page.locator('[data-lab-play]')).toHaveAccessibleName('Pause timeline');
    await page.locator('[data-lab-play]').click();
    await expect(page.locator('[data-lab-play]')).toHaveAccessibleName('Play timeline');
    await page.locator('#welcomeImport summary').click();
    await expect(page.locator('#welcomeImportStore')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
    expect(requests.every(request => request.startsWith(url + '/'))).toBeTruthy();
    expect(errors).toEqual([]);
    await context.close();
  });
}

test('play advances smoothly and plot click selects a narrated day', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.clock.install();
  await page.goto(url + '/');
  await page.locator('[data-lab-play]').click();
  await page.clock.runFor(6900);
  const transform = await page.locator('[data-lab-marker]').getAttribute('transform');
  const x = Number(transform.match(/translate\(([\d.]+)/)[1]);
  expect(x).toBeGreaterThan(20);
  expect(x).toBeLessThan(57);
  await page.clock.runFor(600);
  await expect(page.locator('[data-lab-day="3"]')).toBeVisible();
  await page.locator('.memory-chart').click({ position: { x: (await page.locator('.memory-chart').boundingBox()).width - 3, y: 60 } });
  await expect(page.locator('[data-lab-day="42"]')).toBeVisible();
  await expect(page.locator('[data-lab-play]')).toHaveAccessibleName('Replay timeline');
  await context.close();
});

test('without JavaScript, the landing remains readable and inert controls are disabled', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(url + '/');
  await expect(page.locator('#welcomeTitle')).toBeVisible();
  await expect(page.locator('#welcomeOpenSolve')).toHaveAttribute('href', `${ORIGIN}/`);
  await expect(page.locator('[data-lab-day="0"]')).toBeVisible();
  await expect(page.locator('[data-lab-play]')).toBeDisabled();
  await expect(page.locator('input[name=memoryDay]')).toHaveCount(5);
  for (const input of await page.locator('input[name=memoryDay]').all()) await expect(input).toBeDisabled();
  await context.close();
});

test('reduced motion advances directly to the next narrated day', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.clock.install();
  await page.goto(url + '/');
  await page.locator('[data-lab-play]').click();
  await page.clock.runFor(6600);
  await expect(page.locator('[data-lab-day="3"]')).toBeVisible();
  await expect(page.locator('[data-lab-marker]')).toHaveAttribute('transform', 'translate(57 0)');
  await context.close();
});
