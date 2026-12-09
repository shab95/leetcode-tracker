const { expect, test } = require("@playwright/test");
const { emptyState, startIsolatedQa } = require("../helpers/qa-server");

test("a second browser waits for its worker and keeps its subscription after a failed disable", async ({ page }) => {
  const qa = await startIsolatedQa();
  try {
    const endpoint = "https://fcm.googleapis.com/mock-browser-device";
    await page.addInitScript((endpoint) => {
      const events = [];
      const ready = new Promise((resolve) => { window.activateReminderWorker = () => resolve(registration); });
      let subscription;
      window.restoreOlderReminderSubscription = () => {
        subscription = {
          endpoint: `${endpoint}-old`,
          options: { applicationServerKey: new Uint8Array([7, 8, 9]).buffer },
          async unsubscribe() { events.push("unsubscribe-old"); subscription = null; },
        };
      };
      const registration = { pushManager: {
        async getSubscription() { return subscription; },
        async subscribe() {
          events.push("subscribe");
          subscription = { endpoint, async unsubscribe() { events.push("unsubscribe"); subscription = null; } };
          return subscription;
        },
      } };
      window.reminderEvents = events;
      Object.defineProperty(navigator, "serviceWorker", { value: {
        ready,
        async getRegistration() { return registration; },
        async register() { events.push("register"); return registration; },
      } });
      Notification.requestPermission = async () => "granted";
    }, endpoint);
    await page.route("**/api/env", (route) => route.fulfill({ json: {
      env: "prod", isQa: false, authRequired: true, storageMode: "cloud", features: { phoneReminders: true, practiceV2: false },
    } }));
    await page.route("**/api/me", (route) => route.fulfill({ json: {
      authenticated: true, allowed: true, user: { id: 1, email: "reminders@example.test" }, sessionBinding: "reminders-session",
    } }));
    await page.route("**/api/state", (route) => route.fulfill({ json: emptyState }));
    const settings = { enabled: false, subscriptionCount: 1, reminderTime: "20:30" };
    await page.route("**/api/notifications/config", (route) => route.fulfill({ json: {
      available: true, configured: true, vapidPublicKey: "AQID", settings,
    } }));
    const enrollments = [];
    await page.route("**/api/notifications/subscribe", (route) => {
      const body = route.request().postDataJSON();
      expect(body.subscription.endpoint).toBe(endpoint);
      enrollments.push(body);
      return route.fulfill({ json: { settings: { ...settings, enabled: true, subscriptionCount: 2 } } });
    });
    let refuseDisable = true;
    await page.route("**/api/notifications/unsubscribe", (route) => {
      expect(route.request().postDataJSON().endpoint).toBe(endpoint);
      return refuseDisable ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: { settings } });
    });

    await page.goto(`${qa.origin}/settings`);
    const enable = page.locator("#enableNotificationsBtn");
    const disable = page.locator("#disableNotificationsBtn");
    await expect(enable).toBeVisible();
    await expect(disable).toBeHidden();
    await enable.click();
    await expect.poll(() => page.evaluate(() => window.reminderEvents)).toEqual(["register"]);
    await page.evaluate(() => window.activateReminderWorker());
    await expect(disable).toBeVisible();
    await disable.click();
    await expect(page.locator("#notificationStatus")).toContainText("Could not disable reminders on this device");
    expect(await page.evaluate(() => window.reminderEvents)).toEqual(["register", "subscribe"]);

    refuseDisable = false;
    await disable.click();
    await expect(enable).toBeVisible();
    expect(await page.evaluate(() => window.reminderEvents)).toEqual(["register", "subscribe", "unsubscribe"]);

    await page.evaluate(() => window.restoreOlderReminderSubscription());
    page.once("dialog", (dialog) => dialog.dismiss());
    await enable.click();
    await expect(page.locator("#notificationStatus")).toContainText("Reminder setup cancelled");
    expect(await page.evaluate(() => window.reminderEvents)).not.toContain("unsubscribe-old");

    page.once("dialog", (dialog) => dialog.accept());
    await enable.click();
    await expect(disable).toBeVisible();
    expect(await page.evaluate(() => window.reminderEvents.slice(-2))).toEqual(["unsubscribe-old", "subscribe"]);
    expect(enrollments.at(-1).previousEndpoint).toBe(`${endpoint}-old`);
  } finally {
    await qa.close();
  }
});
