#!/usr/bin/env node
// Produce a deterministic, dependency-free private preview with an explicit allowlist.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const PUBLIC = [
  'index.html', 'styles.css', 'themes.js', 'new-user.css', 'new-user.js', 'manifest.webmanifest', 'pwa-icon.svg', 'app.js',
  'solve-landing.css', 'solve-landing.js',
  'data/blind-75.js', 'data/neetcode-150.js', 'data/neetcode-250.js',
  'data/leetcode-catalog.js', 'catalog-memberships.js', 'data/approach-ladders.js',
  'data/problem-kinds.js', 'data/practice-patterns.js', 'data/catalog-review.js',
  'milestone-celebrations.js', 'state-v4.js', 'state-v5.js', 'hard-learning-paths.js',
  'recommendation-engine.js', 'practice-v2-workflow.js', 'practice-ready-layout.js',
  'extension/leetcode-history/session-history.js', 'hosted-import-history.js'
];
const EXTRA = [
  'local-tracker.js', 'local-tracker-store.js', 'server-input-validation.js', 'study-catalog.js', 'release-notes.js',
  'extension/leetcode-history/LICENSE'
];
const FILES = [...PUBLIC, ...EXTRA];
const DEFAULT_OUTPUT = path.join(os.homedir(), 'Documents', 'DSA-release-review-2026-12-26', 'DSA-Tracker-Local.zip');

function safeRead(name) {
  if (typeof name !== 'string' || !name || name.includes('\\') || name.split('/').some(p => !p || p === '.' || p === '..') || path.posix.isAbsolute(name)) throw new Error(`Unsafe path: ${name}`);
  let current = root;
  for (const component of name.split('/')) {
    current = path.join(current, component);
    const stat = fs.lstatSync(current);
    if (stat.isSymbolicLink()) throw new Error(`Symlink is forbidden: ${name}`);
  }
  if (!fs.statSync(current).isFile()) throw new Error(`Not a regular file: ${name}`);
  return fs.readFileSync(current);
}
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let n = 0; n < 8; n++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function zip(entries) {
  const local = [], central = [];
  let offset = 0;
  for (const [name, bytes] of entries) {
    const filename = Buffer.from(`DSA-Tracker-Local/${name}`, 'utf8');
    const crc = crc32(bytes), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6);
    h.writeUInt16LE(33, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(bytes.length, 18); h.writeUInt32LE(bytes.length, 22); h.writeUInt16LE(filename.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x800, 8);
    c.writeUInt16LE(33, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(bytes.length, 20); c.writeUInt32LE(bytes.length, 24); c.writeUInt16LE(filename.length, 28); c.writeUInt32LE(offset, 42);
    local.push(h, filename, bytes); central.push(c, filename); offset += h.length + filename.length + bytes.length;
  }
  const centralData = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(centralData.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, centralData, end]);
}
function buildBuffer() {
  const { PUBLIC_FILES } = require('../local-tracker');
  const expected = [...PUBLIC].sort(), actual = [...PUBLIC_FILES].sort();
  if (JSON.stringify(expected) !== JSON.stringify(actual)) throw new Error(`Local server public files changed; review the allowlist.\nExpected: ${expected.join(', ')}\nActual: ${actual.join(', ')}`);
  if (new Set(FILES).size !== FILES.length) throw new Error('Duplicate allowlist entry');
  const entries = FILES.map(name => [name, safeRead(name)]);
  entries.push(['START-HERE.txt', safeRead('local-preview/START-HERE.txt')]);
  entries.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  return zip(entries);
}
function build(output = DEFAULT_OUTPUT) {
  const archive = buildBuffer();
  const destination = path.resolve(output);
  const relative = path.relative(root, destination);
  if (!relative.startsWith(`..${path.sep}`) && relative !== '..') throw new Error('Output must be outside the repository');
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const actualParent = fs.realpathSync(path.dirname(destination));
  const actualRelative = path.relative(fs.realpathSync(root), actualParent);
  if (!actualRelative.startsWith(`..${path.sep}`) && actualRelative !== '..') throw new Error('Output must be outside the repository');
  try { if (fs.lstatSync(destination).isSymbolicLink()) throw new Error('Output cannot be a symlink'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  fs.writeFileSync(destination, archive);
  return destination;
}
if (require.main === module) {
  if (process.argv.length > 3) throw new Error('Usage: node tools/package-local.js [output.zip]');
  console.log(`Built ${build(process.argv[2])}`);
}
module.exports = { build, buildBuffer, safeRead, zip, FILES, PUBLIC };
