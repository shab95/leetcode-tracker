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
  const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
  server = http.createServer((req, res) => {
    const name = req.url === '/' ? 'index.html' : req.url.slice(1).split('?')[0];
    if (!['index.html', 'styles.css', 'solve-landing.css', 'solve-landing.js', 'solve-landing-data.js', 'instrument-sans.woff2', 'pwa-icon.svg'].includes(name)) { res.writeHead(404); res.end(); return; }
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
const fitsAcross = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
for (const [name, viewport, colorScheme] of [['desktop', { width: 1440, height: 900 }, 'light'], ['mobile', { width: 390, height: 844 }, 'light'], ['mobile dark', { width: 390, height: 844 }, 'dark']]) {
  test(`${name}: the exported page runs on its own and links to production`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, colorScheme, isMobile: viewport.width <= 430, serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = []; const requests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
    await page.route('**/*', route => { requests.push(route.request().url()); return route.request().url().startsWith(url + '/') ? route.continue() : route.abort(); });
    await page.goto(url + '/');
    await page.locator('[data-story].is-live').waitFor();
    if (colorScheme === 'dark') await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('#welcomeOpenSolve')).toHaveAttribute('href', `${ORIGIN}/`);
    await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toHaveCount(0);
    for (const link of await page.locator('[data-landing-signin]').all()) await expect(link).toHaveAttribute('href', `${ORIGIN}/auth/google`);
    await expect(page.locator('#welcomeSignInLink')).toBeInViewport();
    await expect(page.getByRole('link', { name: 'Research', exact: true })).toHaveAttribute('href', `${ORIGIN}/research`);
    for (const label of ['Terms', 'Privacy']) await expect(page.getByRole('link', { name: label, exact: true })).toHaveAttribute('href', `${ORIGIN}/${label.toLowerCase()}`);
    await page.locator('#welcomeImport summary').click();
    await expect(page.locator('#welcomeImportStore')).toBeVisible();
    expect(await fitsAcross(page)).toBeTruthy();
    expect(requests.every(request => request.startsWith(url + '/'))).toBeTruthy();
    expect(errors).toEqual([]);
    await context.close();
  });
}

for (const [name, viewport, fontSize] of [['a small phone', { width: 320, height: 640 }], ['a phone on its side', { width: 844, height: 390 }], ['200% text', { width: 390, height: 844 }, '32px'], ['200% text on a computer', { width: 1280, height: 800 }, '32px']]) {
  test(`the scenes stack instead of overlapping on ${name}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    if (fontSize) await page.addInitScript(size => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = size; }), fontSize);
    await page.goto(url + '/');
    await expect(page.locator('#welcomePace')).toBeEnabled();
    await expect(page.locator('[data-story]')).not.toHaveClass(/is-live/);
    const tops = await page.locator('[data-scene]').evaluateAll(scenes => scenes.map(scene => { const box = scene.getBoundingClientRect(); return [box.top, box.bottom]; }));
    for (let index = 1; index < tops.length; index += 1) expect(tops[index][0]).toBeGreaterThanOrEqual(tops[index - 1][1] - 1);
    expect(await fitsAcross(page)).toBeTruthy();
    await context.close();
  });
}

test('without JavaScript the page is a plain readable article', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 760 } });
  const page = await context.newPage();
  await page.goto(url + '/');
  await expect(page.locator('#welcomeTitle')).toBeVisible();
  await expect(page.locator('[data-mock-code]')).toContainText('return lo');
  await expect(page.locator('#welcomePaceTitle')).toHaveText(/^Get real intuition from about \d+ to \d+ different problems in six months$/);
  await expect(page.locator('#welcomePace')).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await context.close();
});

test('reloading in the middle of the story stays there', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(url + '/');
  await page.locator('[data-story].is-live').waitFor();
  await page.evaluate(() => window.scrollTo(0, 2240));
  await page.waitForTimeout(300);
  await page.reload();
  await page.locator('[data-story].is-live').waitFor();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => Math.round(scrollY))).toBe(2240);
});

for (const [name, options] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['mobile', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
  test(`${name}: scrolling fast right after a reload passes every scene, and none depends on an animation`, async ({ browser }) => {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url + '/');
    // The page has its final height before the drawing's data arrives, so nothing moves under the reader.
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route('**/solve-landing-data.js*', async route => { await gate; await route.continue(); });
    await page.reload({ waitUntil: 'commit' });
    await page.locator('[data-story].is-live').waitFor();
    const pageHeight = () => page.evaluate(() => document.documentElement.scrollHeight);
    const height = await pageHeight();
    const flick = direction => page.evaluate(async way => {
      const scenes = [...document.querySelectorAll('[data-scene]')];
      const seen = scenes.map(() => 0);
      const end = () => (way > 0 ? scenes.at(-1).getBoundingClientRect().bottom < innerHeight * 0.5 : scrollY <= 0);
      for (;;) {
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame); // The page has drawn this position.
        const shown = scenes.map(scene => Number(getComputedStyle(scene.querySelector('.scene-copy')).opacity));
        if (shown.filter(Boolean).length > 1) throw new Error(`Scenes cross: ${shown}`);
        shown.forEach((opacity, index) => { seen[index] = Math.max(seen[index], opacity); });
        if (end()) break;
        scrollBy({ top: way * innerHeight * 0.3, behavior: 'instant' });
      }
      return Math.min(...seen);
    }, direction);
    expect(await flick(1)).toBeGreaterThan(0.95);
    // Partly past the last scene, where a reload once pulled the page back up.
    await page.evaluate(() => window.scrollTo(0, document.querySelector('[data-story]').offsetHeight - innerHeight * 0.9));
    const before = await page.evaluate(() => scrollY);
    release();
    await expect(page.locator('#welcomePace')).toBeEnabled();
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => scrollY)).toBe(before);
    expect(await pageHeight()).toBe(height);
    await page.reload();
    await expect(page.locator('#welcomePace')).toBeEnabled();
    expect(await page.evaluate(() => scrollY)).toBe(before);
    expect(await flick(-1)).toBeGreaterThan(0.95);
    expect(await flick(1)).toBeGreaterThan(0.95);
    expect(errors).toEqual([]);
    await context.close();
  });
}

test('the drawing ends with the story and never covers the sections below', async ({ page }) => {
  await page.setViewportSize({ width: 975, height: 1060 });
  await page.goto(url + '/');
  await expect(page.locator('#welcomePace')).toBeEnabled();
  const past = share => page.evaluate(part => {
    const story = document.querySelector('[data-story]');
    window.scrollTo(0, story.offsetTop + story.offsetHeight - innerHeight * (1 - part));
  }, share);
  const overhang = async () => {
    await page.waitForTimeout(200);
    return page.evaluate(() => {
      const story = document.querySelector('[data-story]');
      if (!story.classList.contains('is-live')) throw new Error('The scenes are stacked');
      return document.querySelector('[data-story-stage]').getBoundingClientRect().bottom - story.getBoundingClientRect().bottom;
    });
  };
  for (const share of [0, 0.4, 0.9, 1.5]) {
    await past(share);
    expect(await overhang()).toBeLessThan(1);
  }
  await past(0.6);
  await page.reload();
  await expect(page.locator('#welcomePace')).toBeEnabled();
  expect(await overhang()).toBeLessThan(1);
  for (const width of [1120, 840, 1280]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(await overhang()).toBeLessThan(1);
  }
});

test('every bit of scrolling through the story moves something', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(url + '/');
  await expect(page.locator('#welcomePace')).toBeEnabled();
  const longestStop = await page.evaluate(async () => {
    const story = document.querySelector('[data-story]'), scenes = [...document.querySelectorAll('[data-scene]')];
    const look = () => scenes.map(scene => [scene.getBoundingClientRect().top, Number(getComputedStyle(scene.querySelector('.scene-copy')).opacity)]);
    let before = look(), stop = 0, longest = 0;
    while (story.getBoundingClientRect().bottom > innerHeight * 0.6) {
      scrollBy({ top: 20, behavior: 'instant' });
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      const now = look();
      const moved = Math.max(...now.map(([top, opacity], index) => Math.max(opacity ? Math.abs(top - before[index][0]) : 0, 20 * Math.abs(opacity - before[index][1]))));
      stop = moved < 1 ? stop + 20 : 0;
      longest = Math.max(longest, stop);
      before = now;
    }
    return longest;
  });
  expect(longestStop).toBeLessThanOrEqual(40);
});

test('the change between two scenes never runs backwards while the reader goes on down', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(url + '/');
  await expect(page.locator('#welcomePace')).toBeEnabled();
  await page.evaluate(() => {
    const title = document.querySelector('[data-flying-title]');
    window.flight = [];
    const look = () => { if (!title.hidden) window.flight.push(title.getBoundingClientRect().left); requestAnimationFrame(look); };
    look();
  });
  // Small scrolls with a rest after each one, as with a trackpad.
  for (let swipe = 0; swipe < 9; swipe += 1) {
    for (let turn = 0; turn < 8; turn += 1) {
      await page.mouse.wheel(0, 20);
      await page.waitForTimeout(16);
    }
    await page.waitForTimeout(260);
  }
  const flight = await page.evaluate(() => window.flight);
  expect(flight.length).toBeGreaterThan(20);
  expect(flight[0] - flight.at(-1)).toBeGreaterThan(50);
  const back = flight.slice(1).reduce((sum, left, index) => sum + Math.max(0, left - flight[index]), 0);
  expect(back).toBeLessThan(2);
});

test('reloading at the very bottom stays there, also when the font arrives late', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(url + '/');
  await expect(page.locator('#welcomePace')).toBeEnabled();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const before = await page.evaluate(() => scrollY);
  await page.route('**/instrument-sans.woff2*', async route => { await new Promise(resolve => setTimeout(resolve, 600)); await route.continue(); });
  await page.reload();
  await expect.poll(() => page.evaluate(place => Math.abs(scrollY - place), before)).toBeLessThan(2);
});

for (const [name, delay] of [['', 0], [' late', 3000]]) test(`reloading keeps the place when the text is too wide to fit until the font arrives${name}`, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.route('**/solve-landing.css*', async route => {
    const css = fs.readFileSync(path.join(temp, 'site/solve-landing.css'), 'utf8');
    await route.fulfill({ contentType: 'text/css', body: css.replace('"Instrument Sans", system-ui, sans-serif', '"Instrument Sans", monospace') });
  });
  let held = false;
  const waiting = [];
  await page.route('**/instrument-sans.woff2*', async route => { if (held) await new Promise(resolve => waiting.push(resolve)); await route.continue(); });
  await page.goto(url + '/');
  await page.locator('[data-story].is-live').waitFor();
  await expect(page.locator('#welcomePace')).toBeEnabled();
  await page.evaluate(() => window.scrollTo(0, 2300));
  held = true;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-history-titles] span').first()).toBeAttached();
  expect(await page.locator('[data-story]').getAttribute('class')).toBe('story'); // It doesn't fit yet.
  await expect.poll(() => waiting.length).toBeGreaterThan(0);
  await page.waitForTimeout(delay);
  held = false;
  waiting.forEach(resolve => resolve());
  await page.locator('[data-story].is-live').waitFor();
  await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(2300);
});
