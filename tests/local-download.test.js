const assert = require('node:assert/strict');
const test = require('node:test');
const { startIsolatedHosted } = require('./helpers/hosted-server');
const { buildBuffer } = require('../tools/package-local');
const { startIsolatedQa } = require('./helpers/qa-server');

function client(hosted, cookie, binding) {
  return pathname => fetch(hosted.origin + pathname, { headers: {
    'X-Forwarded-Proto': 'https', ...(cookie ? { Cookie: cookie } : {}),
    ...(binding ? { 'X-Tracker-Session': binding } : {})
  }});
}

test('hosted local download is opt-in and fails closed if its bundle is incomplete', async t => {
  for (const options of [{}, { localTrackerDownload: true, omitLocalPackageAsset: true }]) {
    const hosted = await startIsolatedHosted(options);
    try {
      const guest = client(hosted);
      assert.equal((await (await guest('/api/env')).json()).localTrackerDownloadEnabled, false);
      assert.equal((await guest('/api/local-tracker.zip')).status, 404);
      assert.equal((await guest('/api/health')).status, 200);
    } finally { await hosted.close(); }
  }
});

test('enabled local download requires an invited session and returns the prepared archive', async t => {
  const hosted = await startIsolatedHosted({ localTrackerDownload: true });
  t.after(hosted.close);
  const guest = client(hosted);
  assert.equal((await (await guest('/api/env')).json()).localTrackerDownloadEnabled, true);
  assert.equal((await guest('/api/local-tracker.zip')).status, 401);
  const revoked = client(hosted, (await hosted.createSession({ email: 'revoked@example.test' })).cookie);
  assert.equal((await revoked('/api/local-tracker.zip')).status, 403);
  const cookie = (await hosted.createSession()).cookie;
  const noBinding = client(hosted, cookie);
  assert.equal((await noBinding('/api/local-tracker.zip')).status, 409);
  const binding = (await (await noBinding('/api/me')).json()).sessionBinding;
  const allowed = client(hosted, cookie, binding);
  const response = await allowed('/api/local-tracker.zip');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^application\/zip/);
  assert.match(response.headers.get('content-disposition'), /attachment; filename="DSA-Tracker-Local.zip"/);
  assert.match(response.headers.get('cache-control'), /private, no-store/);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), buildBuffer());
  assert.equal((await allowed('/tools/package-local.js')).status, 404);
});

test('the hosted download remains unavailable in unauthenticated local mode', async t => {
  const local = await startIsolatedQa(undefined, { env: { LOCAL_TRACKER_DOWNLOAD_ENABLED: 'true' } });
  t.after(local.close);
  assert.equal((await (await fetch(local.origin + '/api/env')).json()).localTrackerDownloadEnabled, false);
  assert.equal((await fetch(local.origin + '/api/local-tracker.zip')).status, 404);
});
