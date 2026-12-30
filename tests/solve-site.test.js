'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { build, render, ORIGIN, ROOT } = require('../tools/build-solve-site');

const input = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
test('public page uses the shared landing and fixed production routes', () => {
  const html = render(input);
  for (const route of ['/auth/google', '/research', '/privacy', '/terms', '/settings?from=leetcode-import']) assert.ok(html.includes(`href="${ORIGIN}${route}"`), route);
  assert.match(html, /<title>Solve · Coding interview practice<\/title>/);
  assert.match(html, /<meta property="og:type" content="website">/);
  assert.match(html, /<meta property="og:title" content="Solve · Coding interview practice">/);
  const description = 'Get your next LeetCode problem for coding interview practice. Start fresh or build on the problems you’ve already solved.';
  assert.ok(html.includes(`<meta name="description" content="${description}">`));
  assert.ok(html.includes(`<meta property="og:description" content="${description}">`));
  assert.match(html, /<meta property="og:url" content="https:\/\/trysolve\.up\.railway\.app\/">/);
  assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="\.\/pwa-icon\.svg">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/trysolve\.up\.railway\.app\/">/);
  assert.doesNotMatch(html, /Same practice\. Different timing|data-lab-day|memoryDay/);
  assert.match(html, /id="authView"(?![^>]*\shidden)/);
  assert.match(html, /id="welcomeImport"(?![^>]*\shidden)/);
  assert.match(html, /id="welcomeImportStore"(?![^>]*\shidden)/);
  const footer = html.match(/<footer class="welcome-footer">([\s\S]*?)<\/footer>\s*<\/section>\s*<\/main>/)?.[1];
  assert.ok(footer);
  for (const policy of ['/terms', '/privacy']) {
    const href = `href="${ORIGIN}${policy}"`;
    assert.ok(footer.includes(href));
    assert.equal(html.split(href).length, 2);
  }
  assert.doesNotMatch(html, /welcomeImportQa|welcomeImportBeta|authFailureStatus|authAccountDeleted|Private beta|QA site|service-worker|manifest\.webmanifest|app\.js/);
  const allowedHosts = new Set([new URL(ORIGIN).host, 'chromewebstore.google.com', 'trysolve.up.railway.app']);
  for (const [, href] of html.matchAll(/href="(https:\/\/[^"]+)"/g)) assert.ok(allowedHosts.has(new URL(href).host), href);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'solve-landing.js'), 'utf8'), /\b(?:fetch|XMLHttpRequest|sendBeacon|localStorage|cookie|serviceWorker)\b/);
  assert.throws(() => render(input.replace('<!-- solve-landing:begin -->', '')), /markers/);
  assert.throws(() => render(input.replace('href="/terms"', 'href="/terms?next=x"')), /terms/);
});
test('export is allowlisted, deterministic, fresh, and outside the checkout', () => {
  const parent = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'solve-site-test-'));
  try {
    const a = path.join(parent, 'a'); const b = path.join(parent, 'b');
    const names = ['index.html', 'styles.css', 'solve-landing.css', 'solve-landing.js', 'solve-landing-data.js', 'instrument-sans.woff2', 'pwa-icon.svg', '_redirects'].sort();
    assert.deepEqual(build(a).sort(), names);
    assert.deepEqual(build(b).sort(), names);
    assert.deepEqual(fs.readdirSync(a).sort(), names);
    assert.equal(fs.readFileSync(path.join(a, '_redirects'), 'utf8').split('\n').filter(Boolean).length, 8);
    const redirects = fs.readFileSync(path.join(a, '_redirects'), 'utf8');
    assert.doesNotMatch(redirects, /\*|:splat/);
    for (const line of redirects.trim().split('\n')) {
      const [from, destination, status] = line.split(' ');
      assert.match(from, /^\/[a-z/]+$/);
      assert.ok(destination.startsWith(`${ORIGIN}/`));
      assert.equal(status, '302');
    }
    for (const name of names) assert.deepEqual(fs.readFileSync(path.join(a, name)), fs.readFileSync(path.join(b, name)));
    assert.throws(() => build(a), /already exists/);
    assert.throws(() => build(path.join(ROOT, 'export-test')), /outside/);
    assert.throws(() => build('relative'), /absolute/);
    fs.symlinkSync(parent, path.join(parent, 'link'));
    assert.throws(() => build(path.join(parent, 'link', 'output')), /symlinks/);
  } finally { fs.rmSync(parent, { recursive: true, force: true }); }
});

test('asset URLs identify the exact exported stylesheet and script bytes', () => {
  const names = ['styles.css', 'solve-landing.css', 'solve-landing.js', 'solve-landing-data.js', 'instrument-sans.woff2', 'pwa-icon.svg'];
  const assets = new Map(names.map(name => [name, fs.readFileSync(path.join(ROOT, name))]));
  const html = render(input, assets);
  for (const name of names.slice(0, 4)) {
    const hash = createHash('sha256').update(assets.get(name)).digest('hex').slice(0, 16);
    assert.ok(html.includes(`./${name}?v=${hash}`));
    const changed = new Map(assets);
    changed.set(name, Buffer.concat([assets.get(name), Buffer.from('\n')]));
    const updated = render(input, changed);
    assert.notEqual(updated, html);
    assert.ok(!updated.includes(`./${name}?v=${hash}`));
    for (const other of names.slice(0, 4).filter(item => item !== name)) {
      const otherHash = createHash('sha256').update(assets.get(other)).digest('hex').slice(0, 16);
      assert.ok(updated.includes(`./${other}?v=${otherHash}`));
    }
  }
});

test('the numbers in the page without its script match the simulated default plan', () => {
  const window = {};
  require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname, '../solve-landing-data.js'), 'utf8'), { window });
  const { days, dayPaces, weekPaces, levels } = window.SOLVE_LANDING_DATA;
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const shown = name => Number(html.match(new RegExp(`data-pace-${name}>([\\d,]+)<`))[1].replace(',', ''));
  const plan = levels.intermediate[21];
  assert.equal(shown('low'), Math.floor(plan.range[0].at(-1) / 5) * 5);
  assert.equal(shown('high'), Math.ceil(plan.range[1].at(-1) / 5) * 5);
  assert.equal(shown('attempts'), 21 * days / 7);
  assert.equal(shown('repeats'), 21 * days / 7 - plan.rows.length);
  for (const level of Object.values(levels)) {
    for (const pace of [...dayPaces.map(item => item * 7), ...weekPaces]) {
      const { rows, range } = level[pace];
      assert.ok(range[0].at(-1) <= rows.length && rows.length <= range[1].at(-1));
      assert.ok(rows.length <= pace * days / 7);
    }
  }
});
