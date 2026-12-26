const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { build, buildBuffer, safeRead, FILES, PUBLIC } = require('../tools/package-local');

function extractStored(bytes, directory) {
  let offset = 0;
  const names = [];
  while (bytes.readUInt32LE(offset) === 0x04034b50) {
    const method = bytes.readUInt16LE(offset + 8), size = bytes.readUInt32LE(offset + 18);
    const nameLength = bytes.readUInt16LE(offset + 26), extraLength = bytes.readUInt16LE(offset + 28);
    assert.equal(method, 0);
    const name = bytes.subarray(offset + 30, offset + 30 + nameLength).toString();
    assert.ok(name.startsWith('DSA-Tracker-Local/'));
    assert.ok(!name.split('/').includes('..'));
    const content = offset + 30 + nameLength + extraLength;
    const target = path.join(directory, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes.subarray(content, content + size));
    names.push(name.slice('DSA-Tracker-Local/'.length));
    offset = content + size;
  }
  assert.equal(bytes.readUInt32LE(offset), 0x02014b50);
  return names;
}
async function freePort() {
  const socket = net.createServer();
  await new Promise((resolve, reject) => socket.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  return port;
}
test('private archive is deterministic, allowlisted, and runs from an isolated extraction', async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'dsa-local-package-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  assert.throws(() => safeRead('../package.json'), /Unsafe path/);
  assert.throws(() => safeRead('/etc/passwd'), /Unsafe path/);
  assert.throws(() => safeRead('local-preview/missing-asset'), /ENOENT/);
  const link = path.join(__dirname, '..', 'local-preview', `test-symlink-${process.pid}`);
  try {
    fs.symlinkSync(path.join(__dirname, '..', 'index.html'), link);
    try { assert.throws(() => safeRead(`local-preview/${path.basename(link)}`), /Symlink/); } finally { fs.unlinkSync(link); }
  } catch (error) {
    if (process.platform !== 'win32' || !['EPERM', 'EACCES'].includes(error.code)) throw error;
  }
  const one = path.join(temp, 'one.zip'), two = path.join(temp, 'two.zip');
  build(one); build(two);
  assert.deepEqual(fs.readFileSync(one), fs.readFileSync(two));
  assert.deepEqual(fs.readFileSync(one), buildBuffer());
  const files = extractStored(fs.readFileSync(one), temp);
  assert.deepEqual(new Set(files), new Set([...FILES, 'START-HERE.txt']));
  assert.ok(!files.some(name => /(^|\/)(node_modules|\.git|\.personal-profile|personal-state\.json)(\/|$)/.test(name)));
  const app = path.join(temp, 'DSA-Tracker-Local'), home = path.join(temp, 'home'), data = path.join(temp, 'data');
  fs.mkdirSync(home);
  const port = await freePort();
  const child = spawn(process.execPath, ['local-tracker.js'], {
    cwd: app, env: { PATH: process.env.PATH, HOME: home, USERPROFILE: home, DSA_TRACKER_HOME: data, DSA_TRACKER_PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  t.after(() => child.kill());
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) break;
    try { if ((await fetch(base + '/')).ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  assert.ok(ready, `server did not start: ${output}`);
  for (const file of PUBLIC) {
    const response = await fetch(`${base}/${file}`);
    assert.equal(response.status, 200, `${file}: ${response.status}`);
  }
  assert.equal((await fetch(base + '/server.js')).status, 404);
  assert.ok(!fs.existsSync(path.join(app, 'node_modules')));
});
