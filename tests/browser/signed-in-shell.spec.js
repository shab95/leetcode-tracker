const { test, expect } = require("@playwright/test");
const { startIsolatedHosted } = require("../helpers/hosted-server");

test("the hosted phone shell keeps a long identity and logout reachable", async ({ page, context }) => {
  const email = "practice-review-and-notifications-for-synthetic-testing@example.test";
  const hosted = await startIsolatedHosted({ allowedEmails: email });
  try {
    const { cookie } = await hosted.createSession({ email });
    const [name, ...value] = cookie.split("=");
    await context.addCookies([{ name, value: value.join("="), url: hosted.appOrigin, secure: true, httpOnly: true }]);
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== hosted.appOrigin) return route.abort();
      const headers = { ...await route.request().allHeaders(), "x-forwarded-proto": "https" };
      const response = await route.fetch({ url: `${hosted.origin}${url.pathname}${url.search}`, headers, maxRedirects: 0 });
      return route.fulfill({ response });
    });

    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto(`${hosted.appOrigin}/settings`);
    const account = page.getByRole("button", { name: "Account", exact: true });
    const logout = page.getByRole("button", { name: "Logout", exact: true });
    await expect(account).toBeInViewport({ ratio: 1 });
    await expect(logout).toBeHidden();
    await expect(page.locator("#accountLabel")).toBeHidden();
    await account.press("Enter");
    await expect(page.locator("#accountLabel")).toHaveText(email);
    await expect(page.locator("#accountLabel")).toBeInViewport({ ratio: 1 });
    await expect(logout).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Tab");
    await expect(logout).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(logout).toBeHidden();
    await expect(account).toBeFocused();

    await account.click();
    await page.getByRole("heading", { level: 1, name: "Settings" }).click();
    await expect(logout).toBeHidden();

    await page.getByRole("link", { name: "Library", exact: true }).click();
    await account.click();
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    await expect(logout).toBeHidden();

    await page.getByRole("button", { name: "Switch to dark mode" }).press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("button", { name: "Switch to light mode" })).toBeFocused();
    await account.click();
    await logout.click();
    await expect(page.locator("#authView")).toBeVisible();
    await expect(page.locator("#appTopbar")).toBeHidden();
  } finally {
    await hosted.close();
  }
});
