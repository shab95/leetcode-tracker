const { test, expect } = require("@playwright/test");
const { DatabaseSync } = require("node:sqlite");
const { readFile } = require("node:fs/promises");
const { startIsolatedHosted } = require("../helpers/hosted-server");
const { skipImportTour } = require("../helpers/import-tour");

async function addCookie(context, hosted, cookie) {
  const [name, value] = cookie.split("=");
  await skipImportTour(context);
  return context.addCookies([{ name, value, url: hosted.appOrigin, secure: true, httpOnly: true }]);
}

function request(hosted, pathname, { cookie, binding, body } = {}) {
  return fetch(hosted.origin + pathname, {
    redirect: "manual",
    method: body ? "POST" : "GET",
    headers: {
      "X-Forwarded-Proto": "https",
      ...(cookie ? { Cookie: cookie } : {}),
      ...(binding ? { "X-Tracker-Session": binding } : {}),
      ...(body ? { "Content-Type": "application/json", Origin: hosted.appOrigin } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

async function signInSynthetic(hosted, code) {
  const start = await request(hosted, "/auth/google");
  const state = new URL(start.headers.get("location")).searchParams.get("state");
  const temporary = start.headers.get("set-cookie").split(";")[0];
  const callback = await request(hosted, `/auth/google/callback?${new URLSearchParams({ code, state })}`, { cookie: temporary });
  expect(callback.headers.get("location")).toBe("/index.html");
  const cookie = callback.headers.get("set-cookie").split(";")[0];
  const session = await (await request(hosted, "/api/me", { cookie })).json();
  expect(session).toMatchObject({ authenticated: true, allowed: true });
  const db = new DatabaseSync(hosted.sqlitePath, { readOnly: true });
  try {
    const { id } = db.prepare("SELECT id FROM users WHERE google_sub = ?").get(code);
    return { cookie, binding: session.sessionBinding, id, owner: session.user.email };
  } finally {
    db.close();
  }
}

async function proxyHosted(context, hosted, beforeProxy) {
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== hosted.appOrigin) return route.abort();
    if (await beforeProxy?.(route, url)) return;
    return route.fulfill({ response: await route.fetch({
      url: hosted.origin + url.pathname + url.search,
      headers: { ...await route.request().allHeaders(), "x-forwarded-proto": "https" },
      maxRedirects: 0,
    }) });
  });
}

async function openDeletion(page) {
  await page.getByRole("button", { name: "Delete account", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Permanently delete your account?" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("deletion requires exact confirmation and safely exposes failure, retry and session expiry on mobile", async ({ page, context }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const hosted = await startIsolatedHosted({ recoveryEnabled: true, practiceV2: false });
  let releaseFirst;
  const holdFirst = new Promise((resolve) => { releaseFirst = resolve; });
  let attempts = 0;
  try {
    const { cookie } = await hosted.createSession();
    await addCookie(context, hosted, cookie);
    await proxyHosted(context, hosted, async (route, url) => {
      if (url.pathname !== "/api/account/delete") return false;
      attempts++;
      if (attempts === 1) {
        await holdFirst;
        return false; // Real recovery-offline 503 from the isolated server.
      }
      await route.fulfill({ status: 401, json: { error: "Authentication required" } });
      return true;
    });
    await page.goto(`${hosted.appOrigin}/settings`);
    const card = page.getByRole("article", { name: "Privacy & account" });
    await expect(card.getByRole("link", { name: "Privacy", exact: true })).toHaveAttribute("href", "/privacy");
    await expect(card.getByRole("link", { name: "Terms", exact: true })).toHaveAttribute("href", "/terms");
    await expect(card.getByRole("link", { name: "Contact support" })).toHaveAttribute("href", /^mailto:/);
    const dialog = await openDeletion(page);
    await expect(dialog.getByRole("heading")).toBeFocused();
    const field = dialog.getByRole("textbox", { name: "Type DELETE to confirm" });
    const confirm = dialog.getByRole("button", { name: "Permanently delete account" });
    await field.fill("DELETE NOW");
    await expect(confirm).toBeDisabled();
    await field.fill("delete");
    await expect(confirm).toBeDisabled();
    await field.fill("DELETE");
    await expect(confirm).toBeEnabled();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    expect(attempts).toBe(0);

    await openDeletion(page);
    await expect(field).toHaveValue("");
    const download = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "Export JSON backup" }).click();
    expect(JSON.parse(await readFile(await (await download).path(), "utf8")).problems).toEqual([]);
    await field.fill("DELETE");
    const firstResponse = page.waitForResponse("**/api/account/delete");
    await confirm.click();
    await expect(dialog.getByRole("status")).toContainText("Deleting");
    await expect(confirm).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    expect(attempts).toBe(1);
    releaseFirst();
    expect((await firstResponse).status()).toBe(503);
    await expect(dialog.getByRole("alert")).toContainText("couldn’t verify deletion");
    await expect(confirm).toBeEnabled();
    await expect(field).toHaveValue("DELETE");
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    const me = await (await request(hosted, "/api/me", { cookie })).json();
    expect(me).toMatchObject({ authenticated: true, allowed: true });
    await confirm.click();
    await expect(page.getByRole("heading", { name: "Sign in again to manage your account" })).toBeVisible();
    await expect(page.getByText("Your session expired before we could confirm deletion.")).toBeVisible();
    await expect(dialog).toBeHidden();
    expect(attempts).toBe(2);
  } finally {
    releaseFirst();
    await context.close();
    await hosted.close();
  }
});

test("confirmed deletion signs out same-account tabs and a fresh signup cannot restore old work", async ({ page, context }) => {
  const hosted = await startIsolatedHosted({ publicSignup: true, mockGoogle: true, practiceV2: false });
  try {
    const user = await signInSynthetic(hosted, "deletion-test");
    const separateSession = await signInSynthetic(hosted, "deletion-test");
    expect(separateSession.id).toBe(user.id);
    const initial = await (await request(hosted, "/api/state", user)).json();
    const save = await request(hosted, "/api/state", {
      ...user,
      body: { ...initial, problems: [{ id: "archived-test", title: "Synthetic deleted work", difficulty: "Easy" }] },
    });
    expect(save.ok).toBe(true);
    await addCookie(context, hosted, user.cookie);
    await proxyHosted(context, hosted);
    const secondTab = await context.newPage();
    for (const tab of [page, secondTab]) {
      await tab.goto(`${hosted.appOrigin}/settings`);
      await expect(tab.locator("#accountLabel")).toContainText("deletion-test@example.test");
      await tab.evaluate((owner) => {
        sessionStorage.setItem(`leetcode-tracker.practice-v2-runtime.v1.${owner}`, "deleted draft");
        sessionStorage.setItem("leetcode-tracker.practice-v2-runtime.v1.unrelated", "other draft");
        localStorage.setItem(`leetcode-tracker.seen-release.v1.${owner}.some-release`, "true");
        localStorage.setItem("leetcode-tracker.seen-release.v1.unrelated.some-release", "true");
      }, user.owner);
    }

    const dialog = await openDeletion(page);
    await dialog.getByRole("textbox", { name: "Type DELETE to confirm" }).fill("DELETE");
    const result = page.waitForResponse("**/api/account/delete");
    await dialog.getByRole("button", { name: "Permanently delete account" }).click();
    const response = await result;
    expect(response.ok()).toBe(true);
    expect(response.request().postDataJSON()).toEqual({ confirmation: "DELETE" });
    expect(await response.request().headerValue("X-Tracker-Session")).toBe(user.binding);
    for (const tab of [page, secondTab]) {
      await expect(tab).toHaveURL(hosted.appOrigin + "/");
      await expect(tab.locator("#authAccountDeleted")).toBeVisible();
      await expect(tab.locator("#authAccountDeleted")).toContainText("signed out on all devices");
      await expect(tab.locator("#appTopbar")).toBeHidden();
      expect(await tab.evaluate((owner) => [
        sessionStorage.getItem(`leetcode-tracker.practice-v2-runtime.v1.${owner}`),
        sessionStorage.getItem("leetcode-tracker.practice-v2-runtime.v1.unrelated"),
        localStorage.getItem(`leetcode-tracker.seen-release.v1.${owner}.some-release`),
        localStorage.getItem("leetcode-tracker.seen-release.v1.unrelated.some-release"),
      ], user.owner)).toEqual([null, "other draft", null, "true"]);
    }
    expect((await request(hosted, "/api/state", separateSession)).status).toBe(401);
    const recreated = await signInSynthetic(hosted, "deletion-test");
    expect(recreated.id).not.toBe(user.id);
    const recreatedState = await (await request(hosted, "/api/state", recreated)).json();
    expect(recreatedState.problems).toEqual([]);
    expect(recreatedState.sessions).toEqual([]);
    const db = new DatabaseSync(hosted.sqlitePath, { readOnly: true });
    try {
      expect(db.prepare("SELECT id FROM users WHERE id = ?").get(user.id)).toBeUndefined();
    } finally {
      db.close();
    }
  } finally {
    await context.close();
    await hosted.close();
  }
});

test("an already signed-in former invitee can delete without opening their workspace", async ({ page, context }) => {
  const hosted = await startIsolatedHosted();
  try {
    const user = await hosted.createSession({ email: "previous-invite@example.test" });
    await addCookie(context, hosted, user.cookie);
    await proxyHosted(context, hosted);
    await page.goto(`${hosted.appOrigin}/settings`);
    await expect(page.locator("#notInvitedView")).toBeVisible();
    await expect(page.locator("#appTopbar")).toBeHidden();
    await page.getByRole("button", { name: "Delete this Solve account" }).click();
    const dialog = page.getByRole("dialog", { name: "Permanently delete your account?" });
    await expect(dialog.getByRole("button", { name: "Export JSON backup" })).toBeHidden();
    await dialog.getByRole("textbox", { name: "Type DELETE to confirm" }).fill("DELETE");
    await dialog.getByRole("button", { name: "Permanently delete account" }).click();
    await expect(page.locator("#authAccountDeleted")).toBeVisible();
    await expect(page.locator("#authAccountDeleted")).toContainText("Your account was deleted");
  } finally {
    await context.close();
    await hosted.close();
  }
});

test("a hosted draft survives an offline reload but cannot resume under a recreated account on another device", async ({ browser, page, context }) => {
  const hosted = await startIsolatedHosted({ publicSignup: true, mockGoogle: true, recommendationV4: true });
  const otherDevice = await browser.newContext();
  try {
    const user = await signInSynthetic(hosted, "draft-incarnation-test");
    await addCookie(context, hosted, user.cookie);
    await proxyHosted(context, hosted);
    await page.goto(hosted.appOrigin);
    await page.getByRole("button", { name: "Begin rep", exact: true }).click();
    await page.getByRole("button", { name: "I finished the attempt" }).click();
    await page.locator('[data-v2-grade="green"]').click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.locator("#practiceV2Note").fill("Draft tied to the original hosted practice start");
    const runtimeKey = `leetcode-tracker.practice-v2-runtime.v1.${user.owner}`;
    const draft = await page.evaluate((key) => sessionStorage.getItem(key), runtimeKey);
    expect(draft).toContain("Draft tied to the original hosted practice start");

    await page.route("**/api/state", (route) => route.abort());
    await page.reload();
    await expect(page.locator("#startupError")).toBeVisible();
    expect(await page.evaluate((key) => sessionStorage.getItem(key), runtimeKey)).toBe(draft);
    await page.unroute("**/api/state");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.locator("#practiceV2Note")).toHaveValue("Draft tied to the original hosted practice start");

    await page.getByRole("link", { name: "Settings", exact: true }).click();
    const dialog = await openDeletion(page);
    await dialog.getByRole("textbox", { name: "Type DELETE to confirm" }).fill("DELETE");
    await dialog.getByRole("button", { name: "Permanently delete account" }).click();
    await expect(page.locator("#authAccountDeleted")).toBeVisible();

    const recreated = await signInSynthetic(hosted, "draft-incarnation-test");
    expect(recreated.id).not.toBe(user.id);
    await addCookie(otherDevice, hosted, recreated.cookie);
    await proxyHosted(otherDevice, hosted);
    const staleTab = await otherDevice.newPage();
    await staleTab.addInitScript(({ owner, runtimeKey, draft }) => {
      sessionStorage.setItem(runtimeKey, draft);
      sessionStorage.setItem(`leetcode-tracker.cold-workflow.v1.${owner}`, JSON.stringify({
        owner,
        activeAttempt: { type: "new", problemId: "planned-two-sum", title: "Two Sum" },
      }));
    }, { owner: user.owner, runtimeKey, draft });
    await staleTab.goto(hosted.appOrigin);
    await expect(staleTab.getByRole("button", { name: "Begin rep", exact: true })).toBeVisible();
    await expect(staleTab.locator("#practiceV2Note")).toBeHidden();
    expect(await staleTab.evaluate((key) => JSON.parse(sessionStorage.getItem(key)).phase, runtimeKey)).toBe("ready");
    expect(await staleTab.evaluate((owner) => JSON.parse(sessionStorage.getItem(`leetcode-tracker.cold-workflow.v1.${owner}`)).activeAttempt, user.owner)).toBeNull();
  } finally {
    await context.close();
    await otherDevice.close();
    await hosted.close();
  }
});

test("a legacy planned attempt can resume in its original hosted session", async ({ page, context }) => {
  const hosted = await startIsolatedHosted({ practiceV2: false });
  try {
    await addCookie(context, hosted, (await hosted.createSession()).cookie);
    await proxyHosted(context, hosted);
    await page.goto(hosted.appOrigin);
    await page.locator("#newStartAttemptBtn").click();
    await expect(page.locator("#newAttemptState")).toBeVisible();
    await page.reload();
    await expect(page.locator("#newAttemptState")).toBeVisible();
  } finally {
    await context.close();
    await hosted.close();
  }
});
