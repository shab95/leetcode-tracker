const { readFile } = require("node:fs/promises");
const { test, expect } = require("@playwright/test");
const { startIsolatedHosted } = require("../helpers/hosted-server");

async function mirrorHostedOrigin(context, hosted) {
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== hosted.appOrigin) return route.abort();
    const headers = { ...await route.request().allHeaders(), "x-forwarded-proto": "https" };
    const response = await route.fetch({
      url: hosted.origin + url.pathname + url.search,
      headers,
      maxRedirects: 0,
    });
    return route.fulfill({ response });
  });
}

async function setSession(context, hosted, user) {
  const { cookie } = await hosted.createSession(user);
  const [name, value] = cookie.split("=");
  await context.addCookies([{ name, value, url: hosted.appOrigin, secure: true, httpOnly: true }]);
}

test("the local download stays absent from hosted Settings by default", async ({ page, context }) => {
  const hosted = await startIsolatedHosted();
  try {
    await mirrorHostedOrigin(context, hosted);
    await setSession(context, hosted);
    await page.goto(`${hosted.appOrigin}/settings`);
    await expect(page.getByRole("heading", { name: "Tracker preferences" })).toBeVisible();
    await expect(page.getByText("Run on your own computer", { exact: true })).toBeHidden();
    await expect(page.getByRole("button", { name: "How to import" })).toBeVisible();
  } finally {
    await hosted.close();
  }
});

test("eligible hosted users can download the separate tracker when the operator enables it", async ({ page, context }) => {
  const hosted = await startIsolatedHosted({ localTrackerDownload: true });
  try {
    await mirrorHostedOrigin(context, hosted);
    const settings = `${hosted.appOrigin}/settings`;
    const downloadSummary = page.getByText("Run on your own computer", { exact: true });
    await page.goto(settings);
    await expect(page.getByRole("link", { name: "Continue with Google" })).toBeVisible();
    await expect(downloadSummary).toBeHidden();
    await setSession(context, hosted, { email: "revoked@example.test" });
    await page.reload();
    await expect(page.locator("#notInvitedView")).toBeVisible();
    await expect(downloadSummary).toBeHidden();

    await setSession(context, hosted);
    await page.reload();
    await expect(downloadSummary).toBeVisible();
    await expect(page.getByRole("button", { name: "How to import" })).toBeVisible();
    await downloadSummary.click();
    await expect(page.getByText(/Requires Node.js 22.13 or newer/)).toBeVisible();
    await expect(page.getByText(/never syncs with your hosted account/)).toBeVisible();
    const response = page.waitForResponse((result) => result.url().endsWith("/api/local-tracker.zip"));
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download local tracker" }).click();
    const result = await response;
    expect(result.status()).toBe(200);
    expect(await result.request().headerValue("X-Tracker-Session")).toBeTruthy();
    const archive = await downloading;
    expect(archive.suggestedFilename()).toBe("DSA-Tracker-Local.zip");
    const bytes = await readFile(await archive.path());
    expect(bytes.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
    expect(bytes.includes(Buffer.from("DSA-Tracker-Local/START-HERE.txt"))).toBe(true);
    await expect(page.getByText("Download started.", { exact: true })).toBeVisible();
  } finally {
    await hosted.close();
  }
});
