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
for (const [name, viewport, colorScheme] of [['desktop', { width: 1440, height: 900 }, 'light'], ['mobile narrow', { width: 320, height: 760 }, 'light'], ['mobile', { width: 390, height: 844 }, 'light'], ['mobile dark', { width: 390, height: 844 }, 'dark']]) {
  test(`${name}: landing loads and keyboard changes the example`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, colorScheme, isMobile: viewport.width <= 430, serviceWorkers: 'block' });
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
    const preview = page.locator('[data-practice-preview]');
    const fresh = preview.getByRole('radio', { name: 'Starting out' });
    await expect(fresh).toBeChecked();
    await expect(preview.getByRole('heading', { name: 'Two Sum' })).toBeInViewport();
    await fresh.focus();
    await page.keyboard.press('ArrowRight');
    await expect(preview.getByRole('heading', { name: 'Valid Sudoku' })).toBeInViewport();
    await expect(preview.getByRole('link', { name: 'View on LeetCode' })).toHaveAttribute('href', 'https://leetcode.com/problems/valid-sudoku/');
    const landing = page.locator('#authView');
    const footer = landing.locator(':scope > footer:last-child');
    await expect(footer.locator('p')).toHaveText('By continuing, you agree to the Terms. Read the Privacy notice.');
    for (const label of ['Terms', 'Privacy']) {
      await expect(landing.getByRole('link', { name: label, exact: true })).toHaveCount(1);
      await expect(footer.getByRole('link', { name: label, exact: true })).toHaveAttribute('href', `${ORIGIN}/${label.toLowerCase()}`);
    }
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

for (const [name, font] of [['default', 'font-size: 22px'], ['wide fallback', 'font: 22px "Courier New", monospace']]) {
test(`guest navigation fits with enlarged mobile text (${name})`, async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 844 } });
  const page = await context.newPage();
  await page.goto(url + '/');
  // A wide fallback font exercises platforms where both links cannot fit on one row.
  await page.addStyleTag({ content: `.welcome-header nav a { ${font} !important; }` });
  const header = page.locator('.welcome-header');
  const brand = header.locator('.welcome-brand');
  const nav = header.locator('nav');
  await expect(nav.getByRole('link', { name: 'Open Solve' })).toBeVisible();
  const bounds = await page.evaluate(() => {
    const header = document.querySelector('.welcome-header').getBoundingClientRect();
    const nav = document.querySelector('.welcome-header nav').getBoundingClientRect();
    const brand = document.querySelector('.welcome-brand').getBoundingClientRect();
    const overflowing = [...document.querySelectorAll('.welcome-header *')].filter(node => node.getBoundingClientRect().right > innerWidth).map(node => node.outerHTML.slice(0, 120));
    return { width: document.documentElement.scrollWidth, viewport: innerWidth, headerBottom: header.bottom, navRight: nav.right, navBottom: nav.bottom, navTop: nav.top, brandBottom: brand.bottom, overflowing };
  });
  expect(bounds.overflowing).toEqual([]);
  expect(bounds.width).toBeLessThanOrEqual(bounds.viewport);
  expect(bounds.navRight).toBeLessThanOrEqual(bounds.viewport);
  expect(bounds.navBottom).toBeLessThanOrEqual(bounds.headerBottom);
  expect(bounds.navTop).toBeGreaterThanOrEqual(bounds.brandBottom);
  for (const link of await nav.getByRole('link').all()) {
    await expect(link).toBeVisible();
    const box = await link.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(bounds.viewport);
    expect(box.y + box.height).toBeLessThanOrEqual(bounds.headerBottom);
  }
  await expect(brand).toBeVisible();
  await context.close();
});
}

test('touch changes the sample pick without shifting the page and still scrubs the chart', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.goto(url + '/');
  const measure = () => page.evaluate(() => ({
    cardHeight: document.querySelector('.welcome-pick').offsetHeight,
    chartTop: document.querySelector('.practice-progress').getBoundingClientRect().top + window.scrollY,
    pageHeight: document.documentElement.scrollHeight,
  }));
  const initialLayout = await measure();
  await page.getByText('Already practicing', { exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Valid Sudoku' })).toBeVisible();
  expect(await measure()).toEqual(initialLayout);
  const slider = page.locator('#practiceProgressWeek');
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  await page.touchscreen.tap(box.x + 4, box.y + box.height / 2);
  await expect(slider).not.toHaveValue('8');
  await context.close();
});

test('without JavaScript the chart stays readable and the transfer switch works at 320px', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.goto(url + '/');
  await expect(page.locator('#welcomeTitle')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Two Sum' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Starting out' })).toBeHidden();
  await expect(page.locator('#welcomeOpenSolve')).toHaveAttribute('href', `${ORIGIN}/`);
  await expect(page.getByRole('img', { name: 'Eight weeks of example practice' })).toBeVisible();
  await expect(page.locator('#practiceProgressWeek')).toBeDisabled();
  const transfer = page.getByRole('region', { name: 'Can you spot the pattern?' });
  const grid = transfer.getByRole('table');
  const list = transfer.getByRole('list');
  const switchLabel = transfer.getByText('Read as a sorted list');
  await expect(grid).toBeVisible();
  const initialHeight = (await transfer.boundingBox()).height;
  const initialPageHeight = await page.locator('html').evaluate(element => element.scrollHeight);
  await switchLabel.tap();
  await expect(list).toBeVisible();
  await expect(grid).toBeHidden();
  await expect(transfer.getByText('The numbers keep increasing', { exact: false })).toBeVisible();
  expect((await transfer.boundingBox()).height).toBe(initialHeight);
  expect(await page.locator('html').evaluate(element => element.scrollHeight)).toBe(initialPageHeight);
  expect(await page.locator('html').evaluate(element => element.scrollWidth)).toBeLessThanOrEqual(320);
  await switchLabel.tap();
  await expect(grid).toBeVisible();
  await expect(list).toBeHidden();
  await page.getByRole('link', { name: 'Solve, back to top' }).click();
  await expect(page).toHaveURL(url + '/#welcomeTop');
  await expect(page.locator('#welcomeTop')).toBeFocused();
  await expect(page.locator('#welcomeTitle')).toBeInViewport();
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

for (const width of [320, 390, 480, 481, 1440]) {
  test(`focus ring clears nearby content at ${width}px`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    await page.goto(url + '/');
    const slider = page.locator('#practiceProgressWeek');
    await slider.focus();
    const metrics = await slider.evaluate(element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const extent = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
      const ring = { left: rect.left - extent, right: rect.right + extent, top: rect.top - extent, bottom: rect.bottom + extent };
      const controls = element.closest('.practice-progress-inner').getBoundingClientRect();
      const border = element.closest('.practice-progress-controls').getBoundingClientRect().bottom;
      const neighbors = [...element.closest('.practice-progress-controls').querySelectorAll('label, .practice-progress-week')].map(node => {
        const r = node.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      });
      return { extent, border, outlineStyle: style.outlineStyle, ring, controls: { left: controls.left, right: controls.right, top: controls.top, bottom: controls.bottom }, neighbors };
    });
    expect(metrics.outlineStyle).toBe('solid');
    expect(metrics.extent).toBeGreaterThanOrEqual(6);
    for (const neighbor of metrics.neighbors) {
      expect(metrics.ring.right <= neighbor.left || metrics.ring.left >= neighbor.right || metrics.ring.bottom <= neighbor.top || metrics.ring.top >= neighbor.bottom).toBeTruthy();
    }
    expect(metrics.ring.left).toBeGreaterThanOrEqual(metrics.controls.left);
    expect(metrics.ring.right).toBeLessThanOrEqual(metrics.controls.right);
    expect(metrics.ring.top).toBeGreaterThanOrEqual(metrics.controls.top);
    expect(metrics.ring.bottom).toBeLessThan(metrics.border);
    await context.close();
  });
}
