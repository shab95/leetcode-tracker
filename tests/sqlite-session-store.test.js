const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const test = require("node:test");
const { promisify } = require("node:util");
const { SqliteSessionStore } = require("../sqlite-session-store");

function createStore(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec("CREATE TABLE sessions (sid TEXT PRIMARY KEY, sess TEXT NOT NULL, expires INTEGER NOT NULL)");
  const store = new SqliteSessionStore(db);
  return Object.fromEntries(["get", "set", "touch", "destroy", "load"].map((method) => [method, promisify(store[method].bind(store))]));
}

test("session touches preserve stored data and do not restore signed-out sessions", async (t) => {
  const store = createStore(t);
  const saved = { passport: { user: 1 }, cookie: { expires: new Date(Date.now() + 600_000).toISOString() } };
  await store.set("test-session", saved);
  await store.touch("test-session", { cookie: saved.cookie });
  assert.deepEqual(await store.get("test-session"), saved);

  await store.destroy("test-session");
  await store.touch("test-session", saved);
  assert.equal(await store.get("test-session"), null);
});

test("expired sessions stay expired when a request finishes late", async (t) => {
  const store = createStore(t);
  await store.set("test-session", { cookie: { expires: new Date(0).toISOString() } });
  await store.touch("test-session", { cookie: { expires: new Date(Date.now() + 600_000).toISOString() } });
  assert.equal(await store.get("test-session"), null);
});

test("a modified session cannot be persisted after the loaded session is revoked", async (t) => {
  const store = createStore(t);
  await store.set("first-session", { passport: { user: 1 }, cookie: {} });
  const loaded = await store.load("first-session");
  loaded.returnTo = "/settings";
  await store.set("first-session", loaded);
  assert.equal((await store.get("first-session")).returnTo, "/settings");
  await store.destroy("first-session");
  await store.set("first-session", loaded);
  assert.equal(await store.get("first-session"), null);
  assert.equal(loaded.req.session, null);

  await store.set("fresh-session", { passport: { user: 2 }, cookie: {} });
  assert.equal((await store.get("fresh-session")).passport.user, 2);
});
