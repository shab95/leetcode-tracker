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

test("public Solve landing has one sign-in and a read-only memory timeline", async ({ page, context }) => {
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
    await expect(page.getByRole("img", { name: "How recall might change over six weeks" })).toBeVisible();
    await expect(page.getByText("Four tries on day 0")).toBeVisible();
    await expect(page.getByText("Days 0, 3, 10 and 21")).toBeVisible();
    const timeline = page.getByRole("group", { name: "Follow a Binary Search example" });
    const story = page.locator(".memory-story");
    await expect(story.getByRole("link", { name: "Binary Search", exact: true })).toBeVisible();
    await timeline.getByRole("radio", { name: "Day 0", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(timeline.getByRole("radio", { name: "Day 3", exact: true })).toBeChecked();
    await expect(story.getByRole("heading", { name: "Rebuild it and fix the miss." })).toBeVisible();
    await expect(page.locator("[data-lab-marker]")).toHaveAttribute("transform", "translate(57 0)");
    await page.keyboard.press("ArrowRight");
    await expect(timeline.getByRole("radio", { name: "Day 10", exact: true })).toBeChecked();
    await expect(story.getByRole("link", { name: "Search Insert Position" })).toBeVisible();
    await timeline.getByRole("radio", { name: "Day 42", exact: true }).check();
    await expect(story.getByRole("link", { name: "Search a 2D Matrix" })).toBeVisible();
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
    await expect(page.getByRole("link", { name: /Rohrer, Dedrick & Stershic/ })).toBeVisible();
  } finally {
    await hosted.close();
  }
});

test("timeline play moves along the curves, pauses at the narrated day, and can replay", async ({ page, context }) => {
  const hosted = await startIsolatedHosted({ publicSignup: true });
  try {
    await mirrorHostedOrigin(context, hosted);
    await page.clock.install();
    await page.goto(hosted.appOrigin);
    const marker = page.locator("[data-lab-marker]");
    await expect(marker).toHaveAttribute("transform", "translate(20 0)");
    await page.getByRole("button", { name: "Play timeline" }).click();
    await page.clock.runFor(6800);
    const x = Number((await marker.getAttribute("transform")).slice("translate(".length).split(" ")[0]);
    expect(x).toBeGreaterThan(20);
    expect(x).toBeLessThan(57);
    await page.getByRole("button", { name: "Pause timeline" }).click();
    await expect(marker).toHaveAttribute("transform", "translate(20 0)");
    await page.clock.runFor(7000);
    await expect(marker).toHaveAttribute("transform", "translate(20 0)");
    await page.getByRole("radio", { name: "Day 42", exact: true }).check();
    await page.getByRole("button", { name: "Replay timeline" }).click();
    await expect(marker).toHaveAttribute("transform", "translate(20 0)");
  } finally {
    await hosted.close();
  }
});

test("with the timeline script unavailable, controls stay disabled and the full example remains readable", async ({ page, context }) => {
  const hosted = await startIsolatedHosted({ publicSignup: true });
  try {
    await mirrorHostedOrigin(context, hosted);
    await page.route("**/solve-landing.js?*", (route) => route.abort());
    await page.goto(hosted.appOrigin);
    await expect(page.getByRole("img", { name: "How recall might change over six weeks" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "From “I get it” to “Can I do it?”" })).toBeVisible();
    for (const control of await page.getByRole("radio").all()) await expect(control).toBeDisabled();
    await expect(page.getByRole("button", { name: "Play timeline" })).toBeDisabled();
    await expect(page.getByRole("link", { name: "Continue with Google" })).toBeEnabled();
  } finally {
    await hosted.close();
  }
});

test("a phone can inspect the plot by touch with reduced-motion playback and stable content height", async ({ browser }) => {
  const hosted = await startIsolatedHosted({ publicSignup: true });
  const context = await browser.newContext({ viewport: { width: 360, height: 780 }, hasTouch: true, reducedMotion: "reduce" });
  try {
    await mirrorHostedOrigin(context, hosted);
    const page = await context.newPage();
    await page.clock.install();
    await page.goto(hosted.appOrigin);
    await page.locator("[data-lab-ready]").waitFor();
    const story = page.locator(".memory-story");
    const initialHeight = (await story.boundingBox()).height;
    const chart = page.getByRole("img", { name: "How recall might change over six weeks" });
    await chart.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await chart.boundingBox();
    await page.touchscreen.tap(x + width * .96, y + height * .45);
    await expect(page.getByRole("radio", { name: "Day 42", exact: true })).toBeChecked();
    await expect(story.getByRole("link", { name: "Search a 2D Matrix" })).toBeVisible();
    expect((await story.boundingBox()).height).toBe(initialHeight);
    await page.getByRole("button", { name: "Replay timeline" }).tap();
    const marker = page.locator("[data-lab-marker]");
    await page.clock.runFor(6200);
    await expect(marker).toHaveAttribute("transform", "translate(20 0)");
    await page.clock.runFor(500);
    await expect(marker).toHaveAttribute("transform", "translate(57 0)");
  } finally {
    await context.close();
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
