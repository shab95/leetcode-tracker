const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const test = require("node:test");
const { isEmailAllowed, parseAllowedEmails, verifiedGoogleEmail } = require("../auth-policy");
const { startIsolatedHosted } = require("./helpers/hosted-server");

function client(hosted, cookie) {
  return (pathname, { method = "GET", binding, body, origin = hosted.appOrigin, headers = {} } = {}) => fetch(`${hosted.origin}${pathname}`, {
    method,
    redirect: "manual",
    headers: {
      "X-Forwarded-Proto": "https",
      ...(cookie ? { Cookie: cookie } : {}),
      ...(binding ? { "X-Tracker-Session": binding } : {}),
      ...(method !== "GET" ? { Origin: origin } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

test("hosted access requires a verified Google email on the current allowlist", () => {
  const allowed = parseAllowedEmails(" Invited@Example.Test, second@example.test, ");
  const profile = { emails: [{ value: "first@example.test" }, { value: " INVITED@Example.Test ", verified: true }] };
  assert.equal(verifiedGoogleEmail(profile), "invited@example.test");
  assert.equal(verifiedGoogleEmail({ emails: [{ value: "invited@example.test", verified: false }] }), "");
  assert.equal(isEmailAllowed(verifiedGoogleEmail(profile), allowed), true);
  assert.equal(isEmailAllowed("first@example.test", allowed), false);
});

test("the hosted entry point refuses to start in unauthenticated production mode", () => {
  const result = spawnSync(process.execPath, [path.resolve(__dirname, "../server.js")], {
    env: { PATH: process.env.PATH || "", NODE_ENV: "production", PORT: "0" },
    encoding: "utf8",
    timeout: 3_000,
  });
  assert.ifError(result.error);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Production mode requires AUTH_REQUIRED=true/);
});

for (const [key, value] of Object.entries({ MAX_STATE_BYTES: "5mb", BACKUP_RETENTION: "many" })) {
  test(`invalid ${key} stops the server at startup`, () => {
    const result = spawnSync(process.execPath, [path.resolve(__dirname, "../server.js")], {
      env: { PATH: process.env.PATH || "", PORT: "0", [key]: value },
      encoding: "utf8",
      timeout: 3_000,
    });
    assert.ifError(result.error);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, new RegExp(`${key} must be`));
  });
}

test("hosted state stays account-scoped through writes, account changes, revocation, and sign-out", { timeout: 15_000 }, async (t) => {
  const hosted = await startIsolatedHosted({ allowedEmails: "first@example.test, second@example.test" });
  t.after(hosted.close);
  const guest = client(hosted);
  assert.equal((await guest("/api/state")).status, 401);
  assert.equal((await guest("/api/state", { method: "POST", body: {} })).status, 401);
  assert.equal((await guest("/server.js")).status, 404);
  assert.equal((await guest("/api/reset-qa", { method: "POST" })).status, 404);
  const index = await guest("/index.html");
  assert.equal(index.status, 200);
  assert.match(index.headers.get("content-security-policy"), /frame-ancestors 'none'/);

  const first = client(hosted, (await hosted.createSession({ id: 1, email: "first@example.test" })).cookie);
  const second = client(hosted, (await hosted.createSession({ id: 2, email: "second@example.test" })).cookie);
  const revoked = client(hosted, (await hosted.createSession({ id: 3, email: "former@example.test" })).cookie);
  const me = await first("/api/me");
  assert.match(me.headers.get("cache-control"), /no-store/);
  const firstAccount = await me.json();
  const secondAccount = await (await second("/api/me")).json();
  const revokedAccount = await (await revoked("/api/me")).json();
  const firstBinding = firstAccount.sessionBinding;
  const secondBinding = secondAccount.sessionBinding;
  assert.equal(firstAccount.allowed, true);
  assert.ok(firstBinding && secondBinding);
  assert.notEqual(firstBinding, secondBinding);
  assert.equal(revokedAccount.allowed, false);
  assert.equal((await revoked("/api/state", { binding: revokedAccount.sessionBinding })).status, 403);
  assert.equal((await first("/api/state")).status, 409);

  const firstState = await (await first("/api/state", { binding: firstBinding })).json();
  const body = { ...firstState, problems: [{ id: "synthetic-problem", title: "Synthetic Problem" }] };
  const wrongOrigin = await first("/api/state", { method: "POST", binding: firstBinding, body, origin: "https://other.example.test" });
  assert.equal(wrongOrigin.status, 403);
  const switched = await second("/api/state", { method: "POST", binding: firstBinding, body });
  assert.equal(switched.status, 409);
  assert.equal((await switched.json()).code, "session_changed");

  const saved = await first("/api/state", { method: "POST", binding: firstBinding, body });
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).revision, firstState.revision + 1);
  assert.equal((await first("/api/state", { method: "POST", binding: firstBinding, body })).status, 409);
  const firstAfter = await (await first("/api/state", { binding: firstBinding })).json();
  const secondAfter = await (await second("/api/state", { binding: secondBinding })).json();
  assert.equal(firstAfter.problems[0].title, "Synthetic Problem");
  assert.equal(secondAfter.revision, 0);
  assert.deepEqual(secondAfter.problems, []);

  const signedOut = await first("/auth/logout", { method: "POST", binding: firstBinding });
  assert.equal(signedOut.status, 200);
  assert.equal((await first("/api/state", { binding: firstBinding })).status, 401);
});

test("OAuth starts use a browser session, unique state, PKCE, and a bounded sign-in rate", { timeout: 15_000 }, async (t) => {
  const hosted = await startIsolatedHosted();
  t.after(hosted.close);
  const guest = client(hosted);
  const states = new Set();
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const response = await guest("/auth/google");
    assert.equal(response.status, 302);
    const cookie = response.headers.get("set-cookie");
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /Secure/i);
    assert.match(cookie, /SameSite=Lax/i);
    const redirect = new URL(response.headers.get("location"));
    assert.equal(redirect.origin, "https://accounts.google.com");
    assert.equal(redirect.searchParams.get("code_challenge_method"), "S256");
    assert.ok(redirect.searchParams.get("code_challenge"));
    const state = redirect.searchParams.get("state");
    assert.ok(state && !states.has(state));
    states.add(state);
  }
  const limited = await guest("/auth/google");
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get("retry-after")) > 0);
});

test("too many writes slow one account without blocking another", { timeout: 15_000 }, async (t) => {
  const hosted = await startIsolatedHosted({ allowedEmails: "invited@example.test, second@example.test" });
  t.after(hosted.close);
  const first = client(hosted, (await hosted.createSession({ id: 1 })).cookie);
  const second = client(hosted, (await hosted.createSession({ id: 2, email: "second@example.test" })).cookie);
  const { sessionBinding: binding } = await (await first("/api/me")).json();
  const { sessionBinding: secondBinding } = await (await second("/api/me")).json();
  const save = (api, session, revision) => api("/api/state", { method: "POST", binding: session, body: { version: 5, revision, problems: [], sessions: [] } });
  for (let revision = 0; revision < 120; revision += 1) {
    assert.equal((await save(first, binding, revision)).status, 200);
  }
  const limited = await save(first, binding, 120);
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get("retry-after")) > 0);
  assert.equal((await save(second, secondBinding, 0)).status, 200);
});

test("turning off reminders affects only the requested device", { timeout: 15_000 }, async (t) => {
  const hosted = await startIsolatedHosted({ phoneReminders: true });
  t.after(hosted.close);
  const account = client(hosted, (await hosted.createSession({ id: 1 })).cookie);
  const { sessionBinding: binding } = await (await account("/api/me")).json();
  const firstEndpoint = "https://fcm.googleapis.com/mock-device-one";
  const secondEndpoint = "https://fcm.googleapis.com/mock-device-two";
  const db = new DatabaseSync(hosted.sqlitePath);
  try {
    const enroll = db.prepare("INSERT INTO push_subscriptions (user_id, endpoint, subscription_json, created_at, updated_at) VALUES (1, ?, '{}', ?, ?)");
    for (const endpoint of [firstEndpoint, secondEndpoint]) enroll.run(endpoint, "2026-12-01", "2026-12-01");
  } finally {
    db.close();
  }
  const readSettings = async (endpoint) => {
    const headers = endpoint ? { "X-Tracker-Push-Endpoint": endpoint } : {};
    return (await (await account("/api/notifications/config", { binding, headers })).json()).settings;
  };
  assert.equal((await readSettings()).enabled, false);
  assert.equal((await readSettings(firstEndpoint)).enabled, true);
  const disable = (body) => account("/api/notifications/unsubscribe", { method: "POST", binding, body });
  assert.equal((await disable({})).status, 400);
  assert.equal((await readSettings()).subscriptionCount, 2);
  assert.equal((await disable({ endpoint: firstEndpoint })).status, 200);
  assert.equal((await readSettings(firstEndpoint)).enabled, false);
  const second = await readSettings(secondEndpoint);
  assert.equal(second.enabled, true);
  assert.equal(second.subscriptionCount, 1);
});
