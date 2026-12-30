#!/usr/bin/env node
'use strict';

// The public site is a deliberately small, allowlisted export of the app's landing page.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const ROOT = path.resolve(__dirname, '..');
const ORIGIN = 'https://leetcode-tracker-production-4cb5.up.railway.app';
const REDIRECTS = ['/practice /', '/app /', '/library /library', '/settings /settings', '/research /research', '/privacy /privacy', '/terms /terms', '/auth/google /auth/google'].map(line => { const [from, to] = line.split(' '); return `${from} ${ORIGIN}${to} 302`; }).join('\n') + '\n';
const ASSETS = ['styles.css', 'solve-landing.css', 'solve-landing.js', 'solve-landing-data.js', 'instrument-sans.woff2', 'pwa-icon.svg'];

function readSource(name) {
  const file = path.join(ROOT, name);
  if (!fs.lstatSync(file).isFile()) throw new Error(`Source must be a regular file: ${name}`);
  return fs.readFileSync(file);
}
function onceReplace(input, regex, replacement, label) {
  const matches = [...input.matchAll(new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : regex.flags + 'g'))];
  if (matches.length !== 1) throw new Error(`Expected exactly one ${label}; found ${matches.length}`);
  return input.replace(regex, replacement);
}
function render(source, assets = new Map(ASSETS.map(name => [name, readSource(name)]))) {
  const description = source.match(/<meta name="description" content="([^"]+)"\s*\/?>/)?.[1];
  if (!description) throw new Error('Page description missing');
  const version = name => createHash('sha256').update(assets.get(name)).digest('hex').slice(0, 16);
  const begin = '<!-- solve-landing:begin -->';
  const end = '<!-- solve-landing:end -->';
  if (source.split(begin).length !== 2 || source.split(end).length !== 2) throw new Error('Expected one pair of landing markers');
  let landing = source.split(begin)[1].split(end)[0];
  if (!landing.includes('id="authView"')) throw new Error('Landing section missing');
  landing = landing.replace(/<!-- solve-app-only:begin -->[\s\S]*?<!-- solve-app-only:end -->/g, '');
  if (/solve-app-only:/.test(landing)) throw new Error('Unbalanced app-only markers');
  landing = onceReplace(landing, /(<section class="welcome-view" id="authView"[^>]*?)\s+hidden(?=>)/, '$1', 'hidden landing section');
  landing = onceReplace(landing, /(<section id="welcomeImport"[^>]*?)\s+hidden(?=>)/, '$1', 'hidden import section');
  landing = onceReplace(landing, /(<a id="welcomeImportStore"[^>]*?)\s+hidden(?=>)/, '$1', 'hidden store link');
  landing = onceReplace(landing, /(<a id="welcomeOpenSolve" href=")\/"\s+hidden(?=>)/, `$1${ORIGIN}/"`, 'Open Solve link');
  for (const route of ['/terms', '/privacy', '/settings?from=leetcode-import']) {
    const escaped = route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    landing = onceReplace(landing, new RegExp(`href="${escaped}"`), `href="${ORIGIN}${route}"`, route);
  }
  // The sign-in and research links appear more than once.
  for (const route of ['/auth/google', '/research']) {
    if (!landing.includes(`href="${route}"`)) throw new Error(`Expected a link to ${route}`);
    landing = landing.replaceAll(`href="${route}"`, `href="${ORIGIN}${route}"`);
  }
  landing = onceReplace(landing, /data-landing-data="\/solve-landing-data\.js"/, `data-landing-data="./solve-landing-data.js?v=${version('solve-landing-data.js')}"`, 'landing data');
  if (/\b(?:authFailureStatus|authAccountDeleted|welcomeInviteStatus|authLeetcodeImportHint|welcomeImportQa|welcomeImportBeta)\b/.test(landing)) throw new Error('App-only status leaked into landing');
  if (/\b(?:src|href)="\/(?!\/)/.test(landing)) throw new Error('Unexpected relative-root URL in landing');
  if (/<(?:script|iframe|object|embed)\b|\bon[a-z]+\s*=|(?:href|src)="(?:javascript:|\/\/)/i.test(landing)) throw new Error('Unexpected active or protocol-relative content in landing');
  return `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <meta name="theme-color" content="#226a5f">\n  <title>Solve · Coding interview practice</title>\n  <meta name="description" content="${description}">\n  <meta property="og:type" content="website">\n  <meta property="og:title" content="Solve · Coding interview practice">\n  <meta property="og:description" content="${description}">\n  <meta property="og:url" content="https://trysolve.up.railway.app/">\n  <meta name="twitter:card" content="summary">\n  <link rel="canonical" href="https://trysolve.up.railway.app/">\n  <link rel="icon" type="image/svg+xml" href="./pwa-icon.svg">\n  <script>if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) { document.documentElement.dataset.theme = 'dark'; document.documentElement.style.colorScheme = 'dark'; }</script>\n  <link rel="stylesheet" href="./styles.css?v=${version('styles.css')}">\n  <link rel="stylesheet" href="./solve-landing.css?v=${version('solve-landing.css')}">\n  <script defer src="./solve-landing.js?v=${version('solve-landing.js')}"></script>\n</head>\n<body>\n  <main class="app-shell">${landing}\n  </main>\n</body>\n</html>\n`;
}
function build(destination) {
  if (!destination || !path.isAbsolute(destination)) throw new Error('Provide an absolute path to a new output directory');
  const output = path.resolve(destination);
  if (output === ROOT || output.startsWith(ROOT + path.sep) || ROOT.startsWith(output + path.sep)) throw new Error('Output must be outside the checkout');
  if (fs.existsSync(output)) throw new Error('Output directory already exists');
  const parent = path.dirname(output);
  if (fs.realpathSync(parent) !== parent) throw new Error('Output parent must exist and contain no symlinks');
  const assets = new Map(ASSETS.map(name => [name, readSource(name)]));
  const files = new Map([['index.html', Buffer.from(render(readSource('index.html').toString('utf8'), assets))], ...assets]);
  files.set('_redirects', Buffer.from(REDIRECTS));
  fs.mkdirSync(output);
  try {
    for (const [name, data] of files) fs.writeFileSync(path.join(output, name), data, { flag: 'wx' });
  } catch (error) {
    fs.rmSync(output, { recursive: true, force: true });
    throw error;
  }
  return [...files.keys()];
}
if (require.main === module) {
  try {
    if (process.argv.length !== 3) throw new Error('Usage: node tools/build-solve-site.js /absolute/path/to/new-directory');
    console.log(`Created ${build(process.argv[2]).join(', ')} in ${process.argv[2]}`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { build, render, ORIGIN, ROOT };
