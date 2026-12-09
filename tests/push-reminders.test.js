const assert = require("node:assert/strict");
const { createECDH, randomBytes } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { DatabaseSync } = require("node:sqlite");
const { resolve } = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const {
  MAX_DEVICES, TEST_COOLDOWN_SECONDS, reminderInterval, normalizePushSubscription, initializePushReminders,
  registerPushSubscription, reserveTestSend, reserveDailySend, scheduledReminderSubscriptions, deliverPushSubscription,
} = require("../push-reminders.js");

const device = createECDH("prime256v1");
device.generateKeys();
const keys = { p256dh: device.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url") };
const settings = { reminderTime: "20:30", timezone: "America/New_York", enabled: true };
const subscription = (suffix) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${suffix}`, keys });

function databaseFor(t) {
  const database = new DatabaseSync(":memory:");
  t.after(() => database.close());
  database.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT, is_allowed INTEGER);
    INSERT INTO users VALUES (1, 'one@example.org', 1), (2, 'two@example.org', 0);
  `);
  initializePushReminders(database);
  return database;
}

test("accepts supported browser push destinations and keeps only required subscription fields", () => {
  for (const endpoint of [
    subscription("example").endpoint,
    "https://updates.push.services.mozilla.com/wpush/v2/example",
    "https://web.push.apple.com/example",
    "https://channel.notify.windows.com/?token=example",
  ]) {
    assert.deepEqual(normalizePushSubscription({ endpoint, expirationTime: null, keys }), { endpoint, keys });
  }
  assert.equal(normalizePushSubscription({ endpoint: "https://example.org/reminders", keys }), null);
  assert.equal(normalizePushSubscription({ endpoint: "http://fcm.googleapis.com/fcm/send/example", keys }), null);
  assert.equal(normalizePushSubscription({ ...subscription("example"), keys: { p256dh: "incomplete" } }), null);
});

test("only the subscription owner can update it and the device cap permits replacing a registered device", (t) => {
  const database = databaseFor(t);
  const one = subscription("first-device");
  assert.equal(registerPushSubscription(database, 1, one, settings).status, 200);
  assert.equal(registerPushSubscription(database, 2, one, settings).status, 409);
  assert.equal(database.prepare("SELECT user_id FROM push_subscriptions WHERE endpoint = ?").get(one.endpoint).user_id, 1);
  for (let index = 1; index < MAX_DEVICES; index++) {
    assert.equal(registerPushSubscription(database, 1, subscription(index), settings).status, 200);
  }
  assert.equal(registerPushSubscription(database, 1, subscription("over-limit"), settings).status, 429);
  assert.equal(registerPushSubscription(database, 1, subscription("replacement"), settings, one.endpoint).status, 200);
  const count = database.prepare("SELECT COUNT(*) AS count FROM push_subscriptions WHERE user_id = 1").get().count;
  assert.equal(count, MAX_DEVICES);
  assert.equal(database.prepare("SELECT id FROM push_subscriptions WHERE endpoint = ?").get(one.endpoint), undefined);
});

test("test sends and scheduled sends each use durable per-account or per-device reservations", (t) => {
  const database = databaseFor(t);
  assert.equal(reserveTestSend(database, 1, 100_000), true);
  assert.equal(reserveTestSend(database, 1, 100_001), false);
  assert.equal(reserveTestSend(database, 2, 100_001), true);
  assert.equal(reserveTestSend(database, 1, 100_000 + TEST_COOLDOWN_SECONDS * 1000), true);

  registerPushSubscription(database, 1, subscription("scheduled"), settings);
  const row = database.prepare("SELECT * FROM push_subscriptions").get();
  assert.equal(reserveDailySend(database, row, "2026-12-06"), true);
  assert.equal(reserveDailySend(database, row, "2026-12-06"), false);
  assert.equal(reserveDailySend(database, row, "2026-12-07"), true);
  assert.equal(reserveDailySend(database, { ...row, updated_at: "earlier revision" }, "2026-12-08"), false);
});

test("the scheduler bounds legacy devices and skips disabled accounts", (t) => {
  const database = databaseFor(t);
  const insert = database.prepare(`
    INSERT INTO push_subscriptions (user_id, endpoint, subscription_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  for (let index = 0; index <= MAX_DEVICES; index++) {
    const value = subscription(`legacy-device-${index}`);
    insert.run(1, value.endpoint, JSON.stringify(value), "2026-12-06", "2026-12-06");
  }
  registerPushSubscription(database, 2, subscription("revoked-account"), settings);
  const eligible = scheduledReminderSubscriptions(database);
  assert.equal(eligible.length, MAX_DEVICES);
  assert.ok(eligible.every((row) => row.user_id === 1));
  assert.ok(eligible.every((row) => row.endpoint !== subscription("legacy-device-0").endpoint));
  assert.equal(reminderInterval("0"), 60_000);
  assert.equal(reminderInterval("90000"), 90_000);
});

test("legacy subscription rows are checked again before sending and valid sends have a timeout", async (t) => {
  const database = databaseFor(t);
  const endpoint = "https://example.org/legacy-reminder";
  database.prepare(`
    INSERT INTO push_subscriptions (user_id, endpoint, subscription_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(1, endpoint, JSON.stringify({ endpoint, keys }), "2026-12-06", "2026-12-06");
  const legacy = database.prepare("SELECT * FROM push_subscriptions").get();
  const send = t.mock.fn(async () => {});
  assert.deepEqual(await deliverPushSubscription(database, legacy, { title: "Practice" }, send), { sent: false, stale: true });
  assert.equal(send.mock.callCount(), 0);
  assert.equal(database.prepare("SELECT id FROM push_subscriptions WHERE id = ?").get(legacy.id), undefined);

  const approved = subscription("approved");
  registerPushSubscription(database, 1, approved, settings);
  const row = database.prepare("SELECT * FROM push_subscriptions").get();
  const payload = { title: "Practice", tag: "minimum-practice-test" };
  assert.deepEqual(await deliverPushSubscription(database, row, payload, send), { sent: true, stale: false });
  assert.deepEqual(send.mock.calls[0].arguments, [approved, JSON.stringify(payload), { timeout: 7000, TTL: 60 }]);
});

test("a transient push error keeps registration and a stale response cannot remove a renewed subscription", async (t) => {
  const database = databaseFor(t);
  const approved = subscription("renewable");
  registerPushSubscription(database, 1, approved, settings);
  const readRow = () => database.prepare("SELECT * FROM push_subscriptions").get();
  const oldRow = readRow();

  await assert.rejects(deliverPushSubscription(database, oldRow, { title: "Practice" }, async () => {
    throw Object.assign(new Error("Unsuccessful delivery"), { statusCode: 401 });
  }), /Unsuccessful delivery/);
  assert.equal(readRow().id, oldRow.id);

  const renewed = { ...approved, keys: { ...keys, auth: randomBytes(16).toString("base64url") } };
  assert.deepEqual(await deliverPushSubscription(database, oldRow, { title: "Practice" }, async () => {
    registerPushSubscription(database, 1, renewed, settings);
    throw Object.assign(new Error("Expired subscription"), { statusCode: 410 });
  }), { sent: false, stale: true });
  assert.deepEqual(JSON.parse(readRow().subscription_json), renewed);
});

test("the notification worker handles empty payloads and opens only the tracker", async () => {
  const handlers = new Map();
  const opened = [];
  let message;
  const self = {
    location: { origin: "https://tracker.example" },
    addEventListener: (name, callback) => handlers.set(name, callback),
    registration: { showNotification: async (title) => { message = title; } },
    clients: { matchAll: async () => [], openWindow: async (url) => { opened.push(url); } },
  };
  vm.runInNewContext(readFileSync(resolve(__dirname, "../service-worker.js"), "utf8"), { self, URL });
  let result;
  const waitUntil = (promise) => { result = promise; };
  handlers.get("push")({ data: { json: () => null }, waitUntil });
  await result;
  assert.equal(message, "DSA Tracker");
  handlers.get("notificationclick")({
    notification: { close() {}, data: { url: "https://example.org/information" } },
    waitUntil,
  });
  await result;
  assert.deepEqual(opened, ["https://tracker.example/index.html"]);
});
