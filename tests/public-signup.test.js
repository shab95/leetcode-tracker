const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const test = require("node:test");
const { startIsolatedHosted } = require("./helpers/hosted-server");

function client(hosted, cookie = "") {
  return (path, { method = "GET", body, binding, origin = hosted.appOrigin } = {}) => fetch(hosted.origin + path, {
    method, redirect: "manual", headers: {
      "X-Forwarded-Proto": "https", ...(cookie ? { Cookie: cookie } : {}),
      ...(binding ? { "X-Tracker-Session": binding } : {}),
      ...(method !== "GET" ? { Origin: origin } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    }, body: body ? JSON.stringify(body) : undefined,
  });
}
async function signIn(hosted, code) {
  const start = await client(hosted)('/auth/google');
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  const cookie = start.headers.get('set-cookie').split(';')[0];
  const result = await client(hosted, cookie)(`/auth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`);
  return { result, cookie: result.headers.get('set-cookie')?.split(';')[0] };
}

test('public signup accepts only verified Google users, defaults to private, and keeps revoked accounts out', async t => {
  const hosted = await startIsolatedHosted({ publicSignup: true, allowedEmails: '', mockGoogle: true });
  t.after(hosted.close);
  const environment = await (await client(hosted)('/api/env')).json();
  assert.equal(environment.publicSignupEnabled, true);
  assert.equal(environment.accountDeletionEnabled, true);
  const denied = await signIn(hosted, 'unverified-synthetic');
  assert.match(denied.result.headers.get('location'), /auth=failed/);
  const ok = await signIn(hosted, 'public-synthetic');
  assert.equal(ok.result.headers.get('location'), '/index.html');
  const api = client(hosted, ok.cookie);
  const me = await (await api('/api/me')).json();
  assert.equal(me.allowed, true);
  const profile = await (await api('/api/leaderboard/profile', { binding: me.sessionBinding })).json();
  assert.equal(profile.leaderboardOptedIn, false);
  assert.equal(profile.pactsOptedIn, false);
  const db = new DatabaseSync(hosted.sqlitePath);
  db.prepare('UPDATE users SET is_allowed = 0 WHERE google_sub = ?').run('public-synthetic');
  db.close();
  assert.equal((await api('/api/state', { binding: me.sessionBinding })).status, 403);
  assert.match((await signIn(hosted, 'public-synthetic')).result.headers.get('location'), /auth=failed/);
});

test('closed and QA modes stay invitation-only', async t => {
  const closed = await startIsolatedHosted({ mockGoogle: true });
  t.after(closed.close);
  assert.equal((await (await client(closed)('/api/env')).json()).publicSignupEnabled, false);
  assert.match((await signIn(closed, 'outsider')).result.headers.get('location'), /auth=failed/);
  const qa = await startIsolatedHosted({ mockGoogle: true, publicSignup: true, importQA: true });
  t.after(qa.close);
  assert.equal((await (await client(qa)('/api/env')).json()).publicSignupEnabled, false);
  assert.match((await signIn(qa, 'outsider')).result.headers.get('location'), /auth=failed/);
});

test('account deletion requires confirmation and current account binding, removes all sessions, and isolates other accounts', async t => {
  const hosted = await startIsolatedHosted({ allowedEmails: 'invited@example.test,second@example.test' });
  t.after(hosted.close);
  const a = await hosted.createSession({ id: 1 });
  const b = await hosted.createSession({ id: 2, email: 'second@example.test' });
  const api = client(hosted, a.cookie), other = client(hosted, b.cookie);
  const me = await (await api('/api/me')).json();
  const otherMe = await (await other('/api/me')).json();
  const data = { confirmation: 'DELETE' };
  assert.equal((await client(hosted)('/api/account/delete', { method: 'POST', body: data })).status, 401);
  assert.equal((await api('/api/account/delete', { method: 'POST', body: data })).status, 409);
  assert.equal((await api('/api/account/delete', { method: 'POST', body: data, binding: otherMe.sessionBinding })).status, 409);
  assert.equal((await api('/api/account/delete', { method: 'POST', body: data, binding: me.sessionBinding, origin: 'https://evil.test' })).status, 403);
  assert.equal((await api('/api/account/delete', { method: 'POST', body: { confirmation: 'delete' }, binding: me.sessionBinding })).status, 400);
  const result = await api('/api/account/delete', { method: 'POST', body: data, binding: me.sessionBinding });
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { ok: true });
  assert.equal((await api('/api/state', { binding: me.sessionBinding })).status, 401);
  assert.equal((await other('/api/state', { binding: otherMe.sessionBinding })).status, 200);
  const db = new DatabaseSync(hosted.sqlitePath);
  assert.equal(db.prepare('SELECT count(*) AS n FROM users WHERE id = 1').get().n, 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM sessions WHERE sid = ?').get(a.sessionId).n, 0);
  db.close();
});

test('new public account creation is bounded per IP without blocking existing sign-ins', async t => {
  const hosted = await startIsolatedHosted({ publicSignup: true, mockGoogle: true });
  t.after(hosted.close);
  for (let i = 0; i < 5; i++) {
    assert.equal((await signIn(hosted, `quota-${i}`)).result.headers.get('location'), '/index.html');
  }
  assert.match((await signIn(hosted, 'quota-sixth')).result.headers.get('location'), /auth=failed/);
  assert.equal((await signIn(hosted, 'quota-0')).result.headers.get('location'), '/index.html');
});

test('a previously admitted user can delete in closed mode, revoking every session', async t => {
  const hosted = await startIsolatedHosted();
  t.after(hosted.close);
  const a = await hosted.createSession({ id: 19, email: 'former@example.test' });
  const db = new DatabaseSync(hosted.sqlitePath);
  const existing = db.prepare('SELECT sess, expires FROM sessions WHERE sid = ?').get(a.sessionId);
  db.prepare('INSERT INTO sessions (sid, sess, expires) VALUES (?, ?, ?)').run('another-session', existing.sess, existing.expires);
  const api = client(hosted, a.cookie);
  const me = await (await api('/api/me')).json();
  assert.equal(me.allowed, false);
  assert.equal((await api('/api/state', { binding: me.sessionBinding })).status, 403);
  assert.equal((await api('/api/account/delete', { method: 'POST', body: { confirmation: 'DELETE' }, binding: me.sessionBinding })).status, 200);
  assert.equal(db.prepare('SELECT count(*) AS n FROM sessions WHERE sid IN (?, ?)').get(a.sessionId, 'another-session').n, 0);
  db.close();
});

test('closed hosted mode refuses an empty allowlist', () => {
  const { spawnSync } = require('node:child_process');
  const path = require('node:path');
  const result = spawnSync(process.execPath, [path.resolve(__dirname, '../server.js')], {
    env: { PATH: process.env.PATH || '', NODE_ENV: 'production', AUTH_REQUIRED: 'true', PORT: '0',
      GOOGLE_CLIENT_ID: 'test', GOOGLE_CLIENT_SECRET: 'test', GOOGLE_CALLBACK_URL: 'https://tracker.test/auth/google/callback',
      SESSION_SECRET: 'synthetic-session-secret-at-least-32-bytes', SQLITE_PATH: '/tmp/unused-tracker-test.sqlite',
      ALLOWED_EMAILS: '', PUBLIC_SIGNUP_ENABLED: 'false' }, encoding: 'utf8', timeout: 3000,
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /requires at least one email in ALLOWED_EMAILS/);
});


test("recovery receipt outage returns 503 and leaves the account active", async t => {
  const hosted = await startIsolatedHosted({ publicSignup: true, allowedEmails: "", mockGoogle: true, recoveryEnabled: true });
  t.after(hosted.close);
  const login = await signIn(hosted, "recovery-test");
  const api = client(hosted, login.cookie);
  const me = await (await api("/api/me")).json();
  const deletion = await api("/api/account/delete", { method: "POST", body: { confirmation: "DELETE" }, binding: me.sessionBinding });
  assert.equal(deletion.status, 503);
  assert.equal((await api("/api/state", { binding: me.sessionBinding })).status, 200);
  const db = new DatabaseSync(hosted.sqlitePath, { readOnly: true });
  assert.match(db.prepare("SELECT recovery_id FROM users WHERE google_sub = ?").get("recovery-test").recovery_id, /^[0-9a-f-]{36}$/);
  db.close();
});

test("a full site turns away new public accounts but keeps existing and invited ones", async t => {
  const hosted = await startIsolatedHosted({ publicSignup: true, allowedEmails: "invited-late@example.test", mockGoogle: true, maxPublicAccounts: 2 });
  t.after(hosted.close);
  const home = "/index.html";
  assert.equal((await signIn(hosted, "first")).result.headers.get("location"), home);
  assert.equal((await signIn(hosted, "second")).result.headers.get("location"), home);
  const refused = await signIn(hosted, "third");
  assert.equal(refused.result.headers.get("location"), "/index.html?auth=full");
  assert.equal((await signIn(hosted, "first")).result.headers.get("location"), home);
  assert.equal((await signIn(hosted, "invited-late")).result.headers.get("location"), home);
  const db = new DatabaseSync(hosted.sqlitePath, { readOnly: true });
  assert.equal(db.prepare("SELECT count(*) AS n FROM users WHERE google_sub = 'third'").get().n, 0);
  assert.equal(db.prepare("SELECT count(*) AS n FROM users").get().n, 3);
  db.close();
});
