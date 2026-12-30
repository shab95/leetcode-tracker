const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const source = path.join(root, 'extension/leetcode-history');
const published = path.join(root, 'extension/leetcode-history-0.4.9.zip');
const fromPublished = (file) => execFileSync('unzip', ['-p', published, file], { encoding: 'utf8' });

test('an update from the published extension asks current users for nothing new', () => {
  const old = JSON.parse(fromPublished('manifest.json'));
  const next = JSON.parse(fs.readFileSync(path.join(source, 'manifest.json'), 'utf8'));
  assert.equal(next.version, '0.5.0');
  assert.equal(next.name, 'Solve – LeetCode Import');
  // Chrome turns an extension off until people accept a new required permission, so leetcode.com stays optional.
  for (const field of ['manifest_version', 'permissions', 'host_permissions', 'background']) assert.deepEqual(next[field], old[field], field);
  assert.deepEqual(next.content_scripts.map(({ matches }) => matches), old.content_scripts.map(({ matches }) => matches));
  assert.deepEqual(next.optional_host_permissions, ['https://leetcode.com/*']);
  assert.ok(next.description.length <= 132);
  for (const file of ['capture-storage.js', 'submission-api.js', 'session-history.js', 'progress-page.js']) {
    assert.equal(fs.readFileSync(path.join(source, file), 'utf8'), fromPublished(file), file);
  }
});

test('the extension package holds every file it uses', (t) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'solve-extension-'));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  execFileSync(process.execPath, [path.join(root, 'tools/package-leetcode-extension.js'), '--qa', 'https://solve.test', '--out', out]);
  const all = fs.readdirSync(source, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
    .map((entry) => path.relative(source, path.join(entry.parentPath, entry.name))).sort();
  const packed = fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
    .map((entry) => path.relative(out, path.join(entry.parentPath, entry.name))).sort();
  assert.deepEqual(packed, all);
  assert.match(fs.readFileSync(path.join(out, 'README.md'), 'utf8'), /https:\/\/solve\.test\/privacy#watcher/);
});
