'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { build, render, ORIGIN, ROOT } = require('../tools/build-solve-site');

const input = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
test('public page uses the shared landing and fixed production routes', () => {
  const html = render(input);
  for (const route of ['/auth/google', '/privacy', '/terms', '/settings?from=leetcode-import']) assert.ok(html.includes(`href="${ORIGIN}${route}"`), route);
  assert.match(html, /id="authView"(?![^>]*\shidden)/);
  assert.match(html, /id="welcomeImportStore"(?![^>]*\shidden)/);
  assert.doesNotMatch(html, /welcomeImportQa|welcomeImportBeta|authFailureStatus|authAccountDeleted|Private beta|QA site|service-worker|manifest\.webmanifest|app\.js/);
  const allowedHosts = new Set([new URL(ORIGIN).host, 'chromewebstore.google.com', 'leetcode.com', 'pubmed.ncbi.nlm.nih.gov', 'eric.ed.gov']);
  for (const [, href] of html.matchAll(/href="(https:\/\/[^"]+)"/g)) assert.ok(allowedHosts.has(new URL(href).host), href);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'solve-landing.js'), 'utf8'), /\b(?:fetch|XMLHttpRequest|sendBeacon|localStorage|cookie|serviceWorker)\b/);
  assert.throws(() => render(input.replace('<!-- solve-landing:begin -->', '')), /markers/);
  assert.throws(() => render(input.replace('href="/auth/google"', 'href="/auth/google?next=x"')), /auth\/google/);
});
test('export is allowlisted, deterministic, fresh, and outside the checkout', () => {
  const parent = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'solve-site-test-'));
  try {
    const a = path.join(parent, 'a'); const b = path.join(parent, 'b');
    const names = ['index.html', 'styles.css', 'solve-landing.css', 'solve-landing.js', 'pwa-icon.svg', '_redirects'].sort();
    assert.deepEqual(build(a).sort(), names);
    assert.deepEqual(build(b).sort(), names);
    assert.deepEqual(fs.readdirSync(a).sort(), names);
    assert.equal(fs.readFileSync(path.join(a, '_redirects'), 'utf8').split('\n').filter(Boolean).length, 7);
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
