const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

test('brand candidate preserves published extension permissions and bridge contracts', () => {
  const old = JSON.parse(execFileSync('unzip', ['-p', path.join(root, 'extension/leetcode-history-0.4.9.zip'), 'manifest.json'], { encoding: 'utf8' }));
  const next = JSON.parse(fs.readFileSync(path.join(root, 'extension/leetcode-history/manifest.json'), 'utf8'));
  assert.equal(next.version, '0.4.10');
  assert.equal(next.name, 'Solve – LeetCode Import');
  for (const field of ['manifest_version', 'permissions', 'host_permissions', 'content_scripts', 'background']) assert.deepEqual(next[field], old[field], field);
  for (const file of ['capture-storage.js', 'submission-api.js', 'session-history.js', 'progress-page.js']) {
    const before = execFileSync('unzip', ['-p', path.join(root, 'extension/leetcode-history-0.4.9.zip'), file], { encoding: 'utf8' });
    assert.equal(fs.readFileSync(path.join(root, 'extension/leetcode-history', file), 'utf8'), before, file);
  }
});
