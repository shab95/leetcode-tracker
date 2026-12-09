const { ECDH } = require("node:crypto");

const MAX_DEVICES = 8;
const TEST_COOLDOWN_SECONDS = 60;
const MIN_REMINDER_INTERVAL_MS = 60_000;
const MAX_ENDPOINT_LENGTH = 4096;
const PROVIDER_HOSTS = new Set([
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "notify.windows.com",
]);
const PROVIDER_DOMAINS = [".push.apple.com", ".notify.windows.com"];

function reminderInterval(value) {
  const interval = Number(value);
  return Number.isInteger(interval) && interval >= MIN_REMINDER_INTERVAL_MS && interval <= 2_147_483_647
    ? interval
    : MIN_REMINDER_INTERVAL_MS;
}

function parseEndpointFilter(value) {
  if (value == null) return "";
  return typeof value === "string" && value.length <= MAX_ENDPOINT_LENGTH ? value.trim() : null;
}

function providerEndpoint(value) {
  const endpoint = parseEndpointFilter(value);
  if (!endpoint) return "";
  try {
    const url = new URL(endpoint);
    const knownProvider = PROVIDER_HOSTS.has(url.hostname) ||
      PROVIDER_DOMAINS.some((domain) => url.hostname.endsWith(domain));
    if (url.protocol !== "https:" || url.port || url.username || url.password || url.hash || !knownProvider) {
      return "";
    }
    return url.href;
  } catch {
    return "";
  }
}

function normalizeKey(value, length) {
  if (typeof value !== "string" || value.length > 90 || !/^[A-Za-z0-9_-]+={0,2}$/.test(value)) return null;
  const encoded = value.replace(/=+$/, "");
  const bytes = Buffer.from(encoded, "base64url");
  return bytes.length === length && bytes.toString("base64url") === encoded ? bytes : null;
}

function normalizePushSubscription(value) {
  const endpoint = providerEndpoint(value?.endpoint);
  const publicKey = normalizeKey(value?.keys?.p256dh, 65);
  const auth = normalizeKey(value?.keys?.auth, 16);
  if (!endpoint || publicKey?.[0] !== 4 || !auth) return null;
  try {
    ECDH.convertKey(publicKey, "prime256v1");
  } catch {
    return null;
  }
  return { endpoint, keys: { p256dh: publicKey.toString("base64url"), auth: auth.toString("base64url") } };
}

function initializePushReminders(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      endpoint TEXT NOT NULL UNIQUE,
      subscription_json TEXT NOT NULL,
      reminder_time TEXT NOT NULL DEFAULT '20:30',
      timezone TEXT NOT NULL DEFAULT 'America/New_York',
      enabled INTEGER NOT NULL DEFAULT 1,
      last_sent_date TEXT,
      last_attempt_date TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE INDEX IF NOT EXISTS push_subscriptions_user ON push_subscriptions(user_id);
    CREATE TABLE IF NOT EXISTS push_test_cooldowns (
      user_id INTEGER PRIMARY KEY,
      next_test_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);
  const columns = database.prepare("PRAGMA table_info(push_subscriptions)").all();
  if (!columns.some((column) => column.name === "last_attempt_date")) {
    database.exec("ALTER TABLE push_subscriptions ADD COLUMN last_attempt_date TEXT");
  }
}

function registerPushSubscription(database, userId, value, settings, previousEndpoint) {
  const subscription = normalizePushSubscription(value);
  const previous = parseEndpointFilter(previousEndpoint);
  if (!subscription || previous === null) return { status: 400, error: "Invalid or unsupported push subscription" };

  database.exec("BEGIN IMMEDIATE");
  try {
    const owner = database.prepare("SELECT user_id FROM push_subscriptions WHERE endpoint = ?").get(subscription.endpoint);
    if (owner && owner.user_id !== userId) {
      database.exec("ROLLBACK");
      return { status: 409, error: "This device subscription cannot be registered to this account" };
    }
    if (previous && previous !== subscription.endpoint) {
      database.prepare("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?").run(userId, previous);
    }
    const { count } = database.prepare("SELECT COUNT(*) AS count FROM push_subscriptions WHERE user_id = ?").get(userId);
    if (!owner && count >= MAX_DEVICES) {
      database.exec("ROLLBACK");
      return { status: 429, error: `Your account can register up to ${MAX_DEVICES} devices for reminders` };
    }

    const now = new Date().toISOString();
    database.prepare(`
      INSERT INTO push_subscriptions (user_id, endpoint, subscription_json, reminder_time, timezone, enabled, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET
        subscription_json = excluded.subscription_json,
        reminder_time = excluded.reminder_time,
        timezone = excluded.timezone,
        enabled = excluded.enabled,
        updated_at = excluded.updated_at
      WHERE push_subscriptions.user_id = excluded.user_id
    `).run(userId, subscription.endpoint, JSON.stringify(subscription), settings.reminderTime,
      settings.timezone, settings.enabled ? 1 : 0, now, now);
    database.exec("COMMIT");
    return { status: 200, endpoint: subscription.endpoint };
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

function reserveTestSend(database, userId, now = Date.now()) {
  return Boolean(database.prepare(`
    INSERT INTO push_test_cooldowns (user_id, next_test_at)
    VALUES (?, ?)
    ON CONFLICT(user_id) DO UPDATE SET next_test_at = excluded.next_test_at
    WHERE push_test_cooldowns.next_test_at <= ?
  `).run(userId, now + TEST_COOLDOWN_SECONDS * 1000, now).changes);
}

function reserveDailySend(database, row, date) {
  return Boolean(database.prepare(`
    UPDATE push_subscriptions
    SET last_attempt_date = ?
    WHERE id = ? AND user_id = ? AND enabled = 1 AND updated_at = ?
      AND (last_attempt_date IS NULL OR last_attempt_date <> ?)
      AND (last_sent_date IS NULL OR last_sent_date <> ?)
  `).run(date, row.id, row.user_id, row.updated_at, date, date).changes);
}

function scheduledReminderSubscriptions(database) {
  return database.prepare(`
    WITH enabled_devices AS (
      SELECT push_subscriptions.*, users.email,
        ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY updated_at DESC, push_subscriptions.id DESC) AS device_rank
      FROM push_subscriptions
      JOIN users ON users.id = push_subscriptions.user_id
      WHERE push_subscriptions.enabled = 1 AND users.is_allowed = 1
    )
    SELECT * FROM enabled_devices WHERE device_rank <= ?
  `).all(MAX_DEVICES);
}

async function deliverPushSubscription(database, row, payload, send) {
  const removeCurrent = () => database.prepare(`
    DELETE FROM push_subscriptions WHERE id = ? AND user_id = ? AND subscription_json = ?
  `).run(row.id, row.user_id, row.subscription_json);
  let subscription;
  try {
    subscription = normalizePushSubscription(JSON.parse(row.subscription_json));
  } catch {
    subscription = null;
  }
  if (!subscription || subscription.endpoint !== providerEndpoint(row.endpoint)) {
    removeCurrent();
    return { sent: false, stale: true };
  }
  try {
    await send(subscription, JSON.stringify(payload), {
      timeout: 7000,
      TTL: payload.tag === "minimum-practice-test" ? 60 : 3600,
    });
    return { sent: true, stale: false };
  } catch (error) {
    if ([404, 410].includes(error?.statusCode)) {
      removeCurrent();
      return { sent: false, stale: true };
    }
    throw error;
  }
}

module.exports = {
  MAX_DEVICES,
  TEST_COOLDOWN_SECONDS,
  reminderInterval,
  parseEndpointFilter,
  normalizePushSubscription,
  initializePushReminders,
  registerPushSubscription,
  reserveTestSend,
  reserveDailySend,
  scheduledReminderSubscriptions,
  deliverPushSubscription,
};
