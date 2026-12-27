const { test, expect } = require("@playwright/test");
const { startIsolatedHosted } = require("../helpers/hosted-server");

async function mirrorHostedOrigin(context, hosted) {
  const requests = [];
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    requests.push({ url, method: route.request().method() });
    if (url.origin !== hosted.appOrigin) return route.abort();
    return route.fulfill({ response: await route.fetch({
      url: hosted.origin + url.pathname + url.search,
      headers: { ...await route.request().allHeaders(), "x-forwarded-proto": "https" },
      maxRedirects: 0,
    }) });
  });
  return requests;
}

test("public Solve landing has one sign-in and a read-only recommendation sample", async ({ page, context }) => {
  const hosted = await startIsolatedHosted({ publicSignup: true });
  try {
    const requests = await mirrorHostedOrigin(context, hosted);
    await page.goto(hosted.appOrigin);
    await expect(page).toHaveTitle("Solve · Coding interview practice");
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", "/pwa-icon.svg");
    expect(await page.evaluate(async () => (await fetch('/pwa-icon.svg')).status)).toBe(200);
    await expect(page.getByRole("heading", { name: "Let’s get you interview ready.", level: 1 })).toBeVisible();
    await expect(page.getByText("Invitation only")).toBeHidden();
    const signIn = page.getByRole("link", { name: "Continue with Google", exact: true });
    await expect(signIn).toHaveCount(1);
    await expect(signIn).toHaveAttribute("href", "/auth/google");
    await expect(page.getByRole("heading", { name: "Group Anagrams" })).toBeVisible();
    const outcomes = page.getByRole("group", { name: "How did your last attempt go?" });
    await outcomes.getByLabel("Solved cleanly").focus();
    await page.keyboard.press("ArrowRight");
    await expect(outcomes.getByLabel("Hit a code bug")).toBeChecked();
    await expect(page.locator("#welcomePick")).toContainText("Binary Search");
    await page.keyboard.press("ArrowRight");
    await expect(outcomes.getByLabel("Unsure of approach")).toBeChecked();
    await expect(page.locator("#welcomePick")).toContainText("Min Stack");
    await expect(page.getByRole("link", { name: "Privacy", exact: true })).toHaveAttribute("href", "/privacy");
    await expect(page.getByRole("link", { name: "Terms", exact: true })).toHaveAttribute("href", "/terms");
    await page.getByText("LeetCode history import", { exact: true }).click();
    await expect(page.getByText("DSA Tracker LeetCode Import", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Open Chrome Web Store" })).toHaveAttribute("href", /hfhdijamelapjkljbfahhghnlklfmige$/);
    expect(requests.some(({ url, method }) => url.origin !== hosted.appOrigin || method !== "GET" || url.pathname === "/api/state")).toBe(false);
  } finally {
    await hosted.close();
  }
});

test("narrow public landing in dark mode preserves the sign-in and preserves import retry guidance", async ({ page, context }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  const hosted = await startIsolatedHosted({ publicSignup: true });
  try {
    await mirrorHostedOrigin(context, hosted);
    await page.goto(`${hosted.appOrigin}/settings?from=leetcode-import&auth=failed`);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("link", { name: "Continue with Google" })).toBeInViewport();
    await expect(page.locator("#authFailureStatus")).toContainText("verified email");
    await expect(page.locator("#authLeetcodeImportHint")).toContainText("Review in DSA Tracker");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.getByRole("link", { name: "How it works" }).click();
    await expect(page).toHaveURL(/#welcomeScience$/);
    await expect(page.getByRole("link", { name: /Research on mixed practice/ })).toBeVisible();
  } finally {
    await hosted.close();
  }
});

test("invitation-only QA retains recovery and the signed-in workspace", async ({ page, context }) => {
  const hosted = await startIsolatedHosted({ importQA: true, publicSignup: true });
  try {
    await mirrorHostedOrigin(context, hosted);
    await page.goto(`${hosted.appOrigin}/?auth=failed`);
    expect(await page.evaluate(async () => (await fetch('/pwa-icon.svg')).status)).toBe(200);
    await expect(page.getByText("QA preview · Invitation only")).toBeVisible();
    await expect(page.locator("#authFailureStatus")).toContainText("received your invitation");
    await page.getByText("LeetCode history import", { exact: true }).click();
    await expect(page.locator("#welcomeImportQa")).toBeVisible();
    await expect(page.locator("#welcomeImportStore")).toBeHidden();

    for (const email of ["uninvited@example.test", "invited@example.test"]) {
      const { cookie } = await hosted.createSession({ email });
      const [name, value] = cookie.split("=");
      await context.addCookies([{ name, value, url: hosted.appOrigin, secure: true, httpOnly: true }]);
      await page.reload();
      if (email === "uninvited@example.test") {
        await expect(page.getByRole("heading", { name: "This Google account needs an invitation." })).toBeVisible();
        await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
      } else {
        await expect(page.locator("#appTopbar .brand-lockup")).toContainText("Solve");
        await expect(page.getByRole("button", { name: "Begin rep" })).toBeVisible();
        await expect(page.locator("#authView")).toBeHidden();
      }
    }
  } finally {
    await hosted.close();
  }
});
