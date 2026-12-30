const { expect, test } = require("@playwright/test");
const { startIsolatedHosted } = require("../helpers/hosted-server");
// Releases tied to a feature flag only show where the flag is on; the default test server has them off.
const releaseNotes = require("../../release-notes").filter((release) => !release.feature || release.feature === "leetcodeImport");

test("a fresh hosted account can finish its first rep and read it back in the Library", async ({ page, context }) => {
  const hosted = await startIsolatedHosted();
  const latestUpdateTitle = releaseNotes[0].updates[0].title;
  let laterRelease = null;
  try {
    const { cookie } = await hosted.createSession({ id: 1 });
    const [name, ...value] = cookie.split("=");
    await context.addCookies([{ name, value: value.join("="), url: hosted.appOrigin, secure: true, httpOnly: true }]);
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== hosted.appOrigin) return route.abort();
      // The browser uses a disposable HTTPS origin and the test server runs on loopback.
      const headers = { ...await route.request().allHeaders(), "x-forwarded-proto": "https" };
      const response = await route.fetch({ url: `${hosted.origin}${url.pathname}${url.search}`, headers, maxRedirects: 0 });
      if (url.pathname === "/api/env" && laterRelease) {
        const env = await response.json();
        return route.fulfill({ response, json: {
          ...env,
          releaseNotes: laterRelease,
          pastReleaseNotes: [env.releaseNotes, ...env.pastReleaseNotes],
        } });
      }
      return route.fulfill({ response });
    });
    await page.goto(`${hosted.appOrigin}/`);
    await expect(page.locator("#accountLabel")).toHaveText("invited@example.test");
    await expect(page.getByLabel("Practice scope")).toHaveValue("auto");
    const setup = page.getByRole("dialog", { name: "How much LeetCode have you done?" });
    await setup.getByRole("button", { name: "Close" }).click();
    await expect(setup).toBeHidden();
    await page.reload();
    const importTour = page.getByRole("dialog", { name: "Already practicing on LeetCode?" });
    await expect(importTour).toBeVisible();
    await importTour.getByRole("button", { name: "Start practicing" }).click();
    await expect(importTour).toBeHidden();
    await expect(page.getByRole("heading", { name: "Already practicing on LeetCode?" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Restore a tracker backup" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Bring my LeetCode history" })).toBeVisible();
    const releaseDialog = page.getByRole("dialog", { name: "What’s new" });
    await expect(releaseDialog).toBeHidden();
    const picked = page.locator("#practiceV2ReadyTitle");
    await expect(picked).toBeVisible();
    const title = (await picked.textContent()).trim();
    const begin = page.getByRole("button", { name: "Begin rep", exact: true });
    await expect(begin).toBeEnabled();
    await begin.click();
    await page.getByRole("button", { name: "I finished the attempt" }).click();
    await page.locator('[data-v2-grade="green"]').click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.locator("#practiceV2SolutionQuality").selectOption("expected");
    await page.locator("#practiceV2Note").fill("Hosted first rep reflection");
    await page.getByRole("button", { name: "Save rep" }).click();
    await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
    await page.reload();
    await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
    await expect(releaseDialog).toBeHidden();
    await page.getByRole("button", { name: "Do another rep" }).click();
    await page.reload();
    await expect(begin).toBeEnabled();
    // A new account isn't told what changed before it signed up.
    await expect(releaseDialog).toBeHidden();
    await expect(page.locator("#firstPracticeSetup")).toBeHidden();

    await page.goto(`${hosted.appOrigin}/library`);
    await page.getByRole("button", { name: `Open details for ${title}` }).click();
    await page.getByRole("tab", { name: "History" }).click();
    const history = page.locator("#historyList");
    await expect(history).toContainText("Hosted first rep reflection");
    await expect(history.locator(".history-row")).toHaveCount(1);

    await page.goto(`${hosted.appOrigin}/settings`);
    const releaseButton = page.getByRole("button", { name: "What’s new", exact: true });
    await page.setViewportSize({ width: 360, height: 540 });
    await releaseButton.click();
    await expect(releaseDialog.getByText(latestUpdateTitle)).toBeVisible();
    await expect(releaseDialog.getByRole("button", { name: "Got it" })).toBeInViewport();
    await page.keyboard.press("Escape");
    await expect(releaseButton).toBeFocused();
    await releaseButton.click();
    await releaseDialog.getByRole("link", { name: "View changelog" }).click();
    await expect(page).toHaveURL(`${hosted.appOrigin}/changelog`);
    await expect(page.getByRole("heading", { name: "Changelog", level: 1 })).toBeFocused();
    const changelog = page.locator("#changelogView");
    await expect(changelog.getByText(latestUpdateTitle)).toBeVisible();
    await expect(changelog.getByRole("heading", { name: "Practice for problems you haven’t seen" })).toBeVisible();
    await expect(changelog.getByRole("heading", { name: "See how spaced practice works" })).toBeVisible();
    await expect(changelog.getByRole("heading", { name: "Welcome to Solve" })).toBeVisible();
    await expect(changelog.getByText("Your account and privacy")).toBeVisible();
    await expect(changelog.getByText(/Recovery copies may remain temporarily/)).toBeVisible();
    await page.goBack();
    await expect(changelog).toBeHidden();

    laterRelease = { id: "test-later-release", label: "Later release", updates: [
      { area: "Practice", title: "Newer update", description: "Only this release’s update appears here." },
      ...Array.from({ length: 5 }, (_, index) => ({
        area: "Library", title: `Library change ${index + 1}`, description: "Another update in the same release.",
      })),
    ] };
    await page.goto(`${hosted.appOrigin}/index.html`);
    await expect(releaseDialog.getByText("Newer update")).toBeVisible();
    await expect(releaseDialog.getByText(latestUpdateTitle)).toHaveCount(0);
    const list = releaseDialog.getByRole("list", { name: "Release updates" });
    expect(await list.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
    await expect(releaseDialog.getByRole("button", { name: "Got it" })).toBeInViewport();
    await releaseDialog.getByRole("link", { name: "View changelog" }).click();
    await expect(releaseDialog).toBeHidden();
    await expect(page).toHaveURL(`${hosted.appOrigin}/changelog`);
    await expect(changelog.getByRole("heading", { level: 2 })).toHaveText(["Later release", ...releaseNotes.map(({ label }) => label)]);
    await page.reload();
    await expect(changelog.getByText(latestUpdateTitle)).toBeVisible();
    await page.getByRole("navigation", { name: "App sections" }).getByRole("link", { name: "Practice" }).click();
    await expect(begin).toBeEnabled();
    await expect(releaseDialog).toBeHidden();
  } finally {
    await hosted.close();
  }
});
