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

test("public Solve landing has one sign-in and an illustrative progress graph", async ({ page, context }) => {
  const hosted = await startIsolatedHosted({ publicSignup: true });
  try {
    const requests = await mirrorHostedOrigin(context, hosted);
    await page.goto(hosted.appOrigin);
    await expect(page).toHaveTitle("Solve · Coding interview practice");
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", "/pwa-icon.svg");
    expect(await page.evaluate(async () => (await fetch('/pwa-icon.svg')).status)).toBe(200);
    await expect(page.getByRole("heading", { name: "Know what to practice next.", level: 1 })).toBeVisible();
    await expect(page.getByText("Start fresh or bring your LeetCode history.", { exact: false })).toBeVisible();
    await expect(page.getByText("Invitation only")).toBeHidden();
    const signIn = page.getByRole("link", { name: "Continue with Google", exact: true });
    await expect(signIn).toHaveCount(1);
    await expect(signIn).toHaveAttribute("href", "/auth/google");
    const preview = page.locator("[data-practice-preview]");
    await expect(preview.getByRole("heading", { name: "Two Sum", exact: true })).toBeVisible();
    await expect(preview.getByRole("link", { name: "View on LeetCode" })).toHaveAttribute("href", "https://leetcode.com/problems/two-sum/");
    const fresh = preview.getByRole("radio", { name: "Starting out" });
    const returning = preview.getByRole("radio", { name: "Already practicing" });
    await expect(fresh).toBeChecked();
    await fresh.focus();
    await page.keyboard.press("ArrowRight");
    await expect(returning).toBeChecked();
    await expect(returning).toBeFocused();
    await expect(preview.getByRole("heading", { name: "Valid Sudoku", exact: true })).toBeVisible();
    await expect(preview.getByRole("status")).toContainText("solved several problems in this topic");
    await expect(preview.getByRole("link", { name: "View on LeetCode" })).toHaveAttribute("href", "https://leetcode.com/problems/valid-sudoku/");
    await page.keyboard.press("ArrowLeft");
    await expect(fresh).toBeChecked();
    await expect(preview.getByRole("heading", { name: "Two Sum", exact: true })).toBeVisible();
    await expect(page.getByRole("img", { name: "Eight weeks of example practice" })).toBeVisible();
    const tried = page.locator("[data-progress-tried]");
    const solo = page.locator("[data-progress-solo]");
    const slider = page.getByRole("slider", { name: "Week of practice" });
    await expect(slider).toHaveValue("8");
    await expect(tried).toHaveText("32");
    await expect(solo).toHaveText("22");
    await expect(page.getByText("By week 8, 22 of the 32 titles tried have a solo solve recorded.")).toBeVisible();
    await expect(page.locator("[data-progress-marker]")).toHaveAttribute("transform", "translate(640 0)");
    await slider.fill("3");
    await expect(solo).toHaveText("6");
    await slider.press("ArrowRight");
    await expect(slider).toHaveValue("4");
    await expect(tried).toHaveText("12");
    await expect(solo).toHaveText("8");
    await expect(slider).toHaveAttribute("aria-valuetext", "Week 4, 12 distinct problems tried and 8 solved on your own");
    await expect(page.locator("[data-progress-marker]")).toHaveAttribute("transform", "translate(320 0)");
    const flatBreadth = page.getByText("Two earlier problems become solo solves this week. The tried total stays at 12.");
    await expect(flatBreadth).toBeVisible();
    await slider.press("Home");
    await expect(tried).toHaveText("0");
    await expect(solo).toHaveText("0");
    await expect(page.getByText("Both totals begin at zero, before the first attempt.")).toBeVisible();
    await expect(flatBreadth).toBeHidden();
    await slider.press("End");
    await expect(tried).toHaveText("32");
    await expect(solo).toHaveText("22");
    const transfer = page.getByRole("region", { name: "Can you spot the pattern?" });
    const readAsList = transfer.getByRole("switch", { name: "Read as a sorted list" });
    const grid = transfer.getByRole("table", { name: "Three rows of numbers" });
    const list = transfer.getByRole("list", { name: "Numbers in sorted order" });
    const binarySearch = transfer.getByRole("link", { name: "Binary Search", exact: true });
    await expect(grid).toBeVisible();
    await expect(list).toBeHidden();
    await expect(binarySearch).toBeHidden();
    const numbers = await grid.getByRole("cell").allTextContents();
    expect(numbers).toEqual(["2", "4", "6", "9", "13", "18", "21", "23", "31"]);
    await readAsList.press("Space");
    await expect(readAsList).toBeChecked();
    await expect(grid).toBeHidden();
    await expect(list.getByRole("listitem")).toHaveText(numbers);
    await expect(binarySearch).toHaveAttribute("href", "https://leetcode.com/problems/binary-search/");
    await expect(transfer.getByRole("link", { name: "Search a 2D Matrix" })).toHaveAttribute("href", "https://leetcode.com/problems/search-a-2d-matrix/");
    await readAsList.press("Space");
    await expect(readAsList).not.toBeChecked();
    await expect(grid).toBeVisible();
    await expect(list).toBeHidden();
    const landing = page.locator("#authView");
    const footer = landing.locator(":scope > footer:last-child");
    await expect(footer).toBeVisible();
    // The terms sit under the sign-in button, where people agree to them.
    const consent = landing.locator(".welcome-consent");
    await expect(consent).toHaveText("By continuing, you agree to the Terms. Read the Privacy notice.");
    for (const label of ["Privacy", "Terms"]) {
      await expect(landing.getByRole("link", { name: label, exact: true })).toHaveCount(1);
      await expect(consent.getByRole("link", { name: label, exact: true })).toHaveAttribute("href", `/${label.toLowerCase()}`);
    }
    await page.getByText("How LeetCode import works", { exact: true }).click();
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
    await expect(page.locator("#authFailureStatus")).toHaveText("We couldn’t sign you in. Try again in a few minutes, with a Google account that has a verified email.");
    await expect(page.locator("#authLeetcodeImportHint")).toContainText("Review in DSA Tracker");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.getByRole("link", { name: "How it works" }).click();
    await expect(page).toHaveURL(/#welcomeScience$/);
    const study = page.getByRole("link", { name: /Rohrer, Dedrick & Stershic/ });
    await expect(study).toBeHidden();
    await page.getByText("Research behind these choices", { exact: true }).click();
    await expect(study).toBeVisible();
    const topLink = page.getByRole("link", { name: "Solve, back to top" });
    await topLink.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${hosted.appOrigin}/settings?from=leetcode-import&auth=failed#welcomeTop`);
    await expect(page.locator("#welcomeTop")).toBeFocused();
    await expect(page.getByRole("link", { name: "Continue with Google" })).toBeInViewport();
  } finally {
    await hosted.close();
  }
});

test("with the landing script unavailable, the sample pick and graph remain readable", async ({ page, context }) => {
  const hosted = await startIsolatedHosted({ publicSignup: true });
  try {
    await mirrorHostedOrigin(context, hosted);
    await page.route("**/solve-landing.js?*", (route) => route.abort());
    await page.goto(hosted.appOrigin);
    await expect(page.getByRole("heading", { name: "Two Sum", exact: true })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Starting out" })).toBeHidden();
    await expect(page.getByRole("link", { name: "View on LeetCode" })).toHaveAttribute("href", "https://leetcode.com/problems/two-sum/");
    await expect(page.getByRole("img", { name: "Eight weeks of example practice" })).toBeVisible();
    await expect(page.locator("[data-progress-tried]")).toHaveText("32");
    await expect(page.locator("[data-progress-solo]")).toHaveText("22");
    await expect(page.getByRole("slider", { name: "Week of practice" })).toBeDisabled();
    await expect(page.getByRole("link", { name: "Continue with Google" })).toBeEnabled();
  } finally {
    await hosted.close();
  }
});

test("a phone can inspect the graph by touch without shifting the section", async ({ browser }) => {
  const hosted = await startIsolatedHosted({ publicSignup: true });
  const context = await browser.newContext({ viewport: { width: 360, height: 780 }, hasTouch: true, reducedMotion: "reduce" });
  try {
    await mirrorHostedOrigin(context, hosted);
    const page = await context.newPage();
    await page.goto(hosted.appOrigin);
    await page.locator("[data-progress-ready]").waitFor();
    const chart = page.getByRole("img", { name: "Eight weeks of example practice" });
    const section = page.locator("[data-practice-progress]");
    const initialHeight = (await section.boundingBox()).height;
    await chart.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await chart.boundingBox();
    await page.touchscreen.tap(x + width / 2, y + height * .45);
    await expect(page.getByRole("slider", { name: "Week of practice" })).toHaveValue("4");
    await expect(page.locator("[data-progress-tried]")).toHaveText("12");
    await expect(page.locator("[data-progress-solo]")).toHaveText("8");
    expect((await section.boundingBox()).height).toBe(initialHeight);
    const viewportFits = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    expect(viewportFits).toBe(true);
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
    await page.getByText("How LeetCode import works", { exact: true }).click();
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
