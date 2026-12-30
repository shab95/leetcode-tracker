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

const canSubmit = { FEATURE_SOLVE_EDITOR: "true", FEATURE_EXTENSION_SUBMIT_COPY: "true" };
// Scrolls to a scene of the pinned story and waits until its change has finished.
async function openScene(page, scene) {
  await page.locator("[data-story].is-live").waitFor();
  await page.evaluate((number) => {
    const story = document.querySelector("[data-story]");
    const screen = (story.offsetHeight - document.querySelector("[data-story-stage]").offsetHeight) / 4;
    window.scrollTo(0, story.offsetTop + [0, 1.6, 2.2, 3.7][number] * screen);
  }, scene);
  const target = page.locator(`[data-scene="${scene}"]`);
  await expect(target).toHaveAttribute("data-active", "");
  await expect(target).toHaveCSS("opacity", "1");
}
const fitsAcross = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test("public Solve landing walks from a pick to six months of practice", async ({ page, context }) => {
  const hosted = await startIsolatedHosted({ publicSignup: true, extraEnv: canSubmit });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  try {
    const requests = await mirrorHostedOrigin(context, hosted);
    await page.goto(hosted.appOrigin);
    await expect(page).toHaveTitle("Solve · Coding interview practice");
    await expect(page.getByRole("heading", { name: "Your next LeetCode problem, already picked", level: 1 })).toBeVisible();
    await expect(page.getByText("Invitation only")).toBeHidden();
    const signIns = page.getByRole("link", { name: "Continue with Google", exact: true });
    await expect(signIns).toHaveCount(2);
    for (const link of await signIns.all()) await expect(link).toHaveAttribute("href", "/auth/google");
    await expect(page.getByRole("link", { name: "Sign in", exact: true })).toHaveAttribute("href", "/auth/google");
    expect(await page.evaluate(() => document.fonts.check('20px "Instrument Sans"'))).toBe(true);

    await page.locator("[data-story].is-live").waitFor();
    const title = page.locator("[data-dial-title]");
    await expect(title).toHaveText("Koko Eating Bananas");
    await page.getByRole("button", { name: "Choose another" }).click();
    await expect(title).toHaveText("House Robber");
    await expect(page.locator("[data-dial-reason]")).toHaveText("New to you");

    // The editor stays empty until the title has landed in its bar.
    await page.evaluate(() => {
      const flying = document.querySelector("[data-flying-title]"), timer = document.querySelector("[data-mock-timer]");
      window.timesInFlight = new Set();
      new MutationObserver(() => { if (!flying.hidden) window.timesInFlight.add(timer.textContent); }).observe(flying, { attributes: true });
    });
    await openScene(page, 1);
    expect(await page.evaluate(() => [...window.timesInFlight].at(-1))).toBe("01:00");
    await expect(page.locator("[data-flying-title]")).toBeHidden();
    await expect(page.locator("[data-mock-title]")).toHaveCSS("opacity", "1");
    await expect(page.locator("[data-mock-result]")).toHaveAttribute("data-shown", "");
    expect(await page.locator("[data-mock-code]").textContent()).toContain("return lo");

    await openScene(page, 2);
    const result = page.locator("[data-outcome-result]");
    await expect(page.getByRole("radio", { name: "Solved it on my own" })).toBeChecked();
    await expect(result).toContainText("two months, then four months after that, then eight");
    await page.getByRole("radio", { name: "Right idea, but I couldn’t get it working" }).check();
    await expect(result).toContainText("as soon as tomorrow");
    await page.getByRole("radio", { name: "I didn’t see the approach" }).check();
    await expect(result).toContainText("about three weeks");

    await openScene(page, 3);
    const count = page.getByRole("combobox", { name: "Number of problems" });
    const unit = page.getByRole("combobox", { name: "Per day or per week" });
    const heading = page.locator("#welcomePaceTitle");
    await expect(heading).toHaveText("One problem a day covers about 80 to 95 different problems in six months");
    await count.selectOption("3");
    await expect(heading).toHaveText("Three problems a day covers about 205 to 245 different problems in six months");
    await unit.selectOption("a week");
    await expect(count).toHaveValue("14");
    await expect(heading).toHaveText("Fourteen problems a week covers about 145 to 185 different problems in six months");
    await count.selectOption("5");
    await expect(heading).toHaveText("Five problems a week covers about 55 to 75 different problems in six months");
    await expect(page.locator("#welcomePaceNote")).toContainText("68 of the 130 attempts are repeats");
    await unit.selectOption("a day");
    await expect(count).toHaveValue("1");

    const footer = page.locator("#authView > footer:last-child");
    await expect(footer.locator("p")).toHaveText("By continuing, you agree to the Terms. Read the Privacy notice.");
    await page.getByText("How LeetCode import works", { exact: true }).click();
    await expect(page.getByRole("link", { name: "Open Chrome Web Store" })).toHaveAttribute("href", /hfhdijamelapjkljbfahhghnlklfmige$/);
    expect(requests.some(({ url, method }) => url.origin !== hosted.appOrigin || method !== "GET" || url.pathname === "/api/state")).toBe(false);
    expect(errors).toEqual([]);
  } finally {
    await hosted.close();
  }
});

test("a dark phone keeps the sign-in in view and leads to the research page", async ({ page, context }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  const hosted = await startIsolatedHosted({ publicSignup: true, extraEnv: canSubmit });
  try {
    await mirrorHostedOrigin(context, hosted);
    await page.goto(`${hosted.appOrigin}/settings?from=leetcode-import&auth=failed`);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("#welcomeSignInLink")).toBeInViewport();
    await expect(page.locator("#authFailureStatus")).toHaveText("We couldn’t sign you in. Try again in a few minutes, with a Google account that has a verified email.");
    await expect(page.locator("#authLeetcodeImportHint")).toContainText("Review in DSA Tracker");
    expect(await fitsAcross(page)).toBe(true);
    await page.getByRole("link", { name: "Research", exact: true }).click();
    await expect(page.getByRole("heading", { name: "The research behind Solve", level: 1 })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("link", { name: /Rohrer, Dedrick and Stershic/ })).toHaveAttribute("href", "https://eric.ed.gov/?id=EJ1071568");
    expect(await fitsAcross(page)).toBe(true);
    await page.getByRole("link", { name: "Go to Solve" }).click();
    await expect(page.locator("#welcomeSignInLink")).toBeInViewport();
  } finally {
    await hosted.close();
  }
});

for (const [name, block] of [["script", "**/solve-landing.js?*"], ["graph data", "**/solve-landing-data.js*"]]) {
  test(`without the landing ${name}, every section is still readable`, async ({ page, context }) => {
    const hosted = await startIsolatedHosted({ publicSignup: true, extraEnv: canSubmit });
    try {
      await mirrorHostedOrigin(context, hosted);
      await page.route(block, (route) => route.abort());
      await page.goto(hosted.appOrigin);
      for (const heading of ["Your next LeetCode problem, already picked", "Write it here, submit it to LeetCode", "How it went decides when you see it again", "One problem a day covers about 80 to 95 different problems in six months"]) {
        await page.getByRole("heading", { name: heading }).scrollIntoViewIfNeeded();
        await expect(page.getByRole("heading", { name: heading })).toBeInViewport();
      }
      await expect(page.locator("#welcomePace")).toBeDisabled();
      await expect(page.locator("#welcomeSignInLink")).toBeEnabled();
    } finally {
      await hosted.close();
    }
  });
}

test("the keyboard moves through scenes that are not on screen yet", async ({ page, context }) => {
  const hosted = await startIsolatedHosted({ publicSignup: true, extraEnv: canSubmit });
  try {
    await mirrorHostedOrigin(context, hosted);
    await page.goto(hosted.appOrigin);
    await page.locator("[data-story].is-live").waitFor();
    await page.getByRole("button", { name: "Choose another" }).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("radio", { name: "Solved it on my own" })).toBeFocused();
    await expect(page.locator('[data-scene="2"]')).toHaveCSS("opacity", "1");
    await page.keyboard.press("Tab");
    await expect(page.locator("#welcomePace")).toBeFocused();
    await expect(page.locator('[data-scene="3"]')).toHaveCSS("opacity", "1");
  } finally {
    await hosted.close();
  }
});

test("reloading or coming back from the research keeps your place, and rotating keeps the scene", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const hosted = await startIsolatedHosted({ publicSignup: true, extraEnv: canSubmit });
  try {
    await mirrorHostedOrigin(context, hosted);
    await page.goto(hosted.appOrigin);
    await openScene(page, 2);
    const place = await page.evaluate(() => Math.round(window.scrollY));
    const samePlace = () => expect.poll(() => page.evaluate((before) => Math.abs(window.scrollY - before), place)).toBeLessThan(3);
    await page.reload();
    await page.locator("[data-story].is-live").waitFor();
    await samePlace();
    await page.goto(`${hosted.appOrigin}/research`);
    await page.goBack();
    await page.locator("[data-story].is-live").waitFor();
    await samePlace();
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator("[data-story]")).not.toHaveClass(/is-live/);
    await expect(page.getByRole("heading", { name: "How it went decides when you see it again" })).toBeInViewport();
    await expect(page.locator("[data-mock-title]")).toHaveCSS("opacity", "1");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('[data-scene="2"]')).toHaveCSS("opacity", "1");
  } finally {
    await hosted.close();
  }
});

test("nothing is said about submitting from Solve until the released extension can do it", async ({ page, context }) => {
  const hosted = await startIsolatedHosted({ publicSignup: true });
  try {
    await mirrorHostedOrigin(context, hosted);
    await page.goto(hosted.appOrigin);
    await openScene(page, 1);
    await expect(page.getByRole("heading", { name: "Solve it on LeetCode, then say how it went" })).toBeVisible();
    await expect(page.getByText("Our free Chrome extension sends your code")).toBeHidden();
    await expect(page.getByText("Our free Chrome extension can read your LeetCode progress page.")).toBeVisible();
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
