const { test, expect, chooseFrom, emptyState } = require("./qa-fixture");
const { hardToReadInAnyTheme } = require("../helpers/theme-contrast");

const COLORS_KEY = "leetcode-tracker.theme-colors.v1";

const slugs = ["two-sum", "valid-anagram", "contains-duplicate", "group-anagrams", "3sum", "climbing-stairs"];
const seedState = { ...emptyState, problems: slugs.map((slug, index) => ({
  id: slug, title: slug.replaceAll("-", " "), titleSlug: slug, topic: "Arrays and Hashing", status: "review",
  difficulty: ["Easy", "Medium", "Hard"][index % 3], stage: 1, nextReview: index < 2 ? "2026-12-04" : "2026-12-20",
  reviewHistory: [{ id: `r-${index}`, date: `2026-11-${20 + index}`, grade: ["green", "yellow", "red"][index % 3], assistance: index % 3 ? "hint" : "none" }],
})) };

async function visitScreens(page, qaOrigin, check) {
  for (const route of ["library", "memory", "settings"]) {
    await page.goto(`${qaOrigin}/${route}`);
    await expect(page.locator("#workspaceTitle")).toBeVisible();
    await check(route);
  }
  await page.goto(`${qaOrigin}/changelog`);
  await check("changelog");
  await page.goto(`${qaOrigin}/`);
  await expect(page.locator("#practiceV2BeginBtn")).toBeEnabled();
  await check("practice");
  await page.locator("#practiceV2ChangeBtn").click();
  await check("choose another");
  await page.keyboard.press("Escape");
  await page.locator("#practiceV2BeginBtn").click();
  await check("solving");
  await page.locator("#practiceV2FinishBtn").click();
  await check("rating");
  await page.locator('[data-v2-grade="yellow"]').click();
  await check("rated");
  await page.locator("#practiceV2ContinueGradeBtn").click();
  await chooseFrom(page, "#practiceV2Assistance", "hint");
  await chooseFrom(page, "#practiceV2Blocker", "time");
  await page.locator("#practiceV2SolutionQuality").selectOption("expected");
  await check("reflecting");
  await page.locator("#practiceV2Complexity").selectOption("explained");
  await page.locator("#practiceV2SaveBtn").click();
  await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
  await check("done");
}

test.describe("with some history", () => {
  test.use({ seedState });
  test("text is readable in every theme on every screen", async ({ page, qaOrigin }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const problems = [];
    await visitScreens(page, qaOrigin, async (screen) => {
      problems.push(...await hardToReadInAnyTheme(page, screen));
    });
    expect(problems).toEqual([]);
  });
});

test("a theme applies at once, survives a reload and switches between light and dark", async ({ page }) => {
  const html = page.locator("html");
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(html).toHaveAttribute("data-palette", "clean");
  await page.getByRole("radiogroup", { name: "Light theme" }).getByText("Solarized").click();
  await expect(html).toHaveAttribute("data-palette", "solarized-light");
  await expect(html).toHaveAttribute("data-theme-preference", "system");

  // Picking a dark theme from light shows it, and the light choice is kept for later.
  await page.getByRole("radiogroup", { name: "Dark theme" }).getByText("Dracula").click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(html).toHaveAttribute("data-palette", "dracula");
  await page.reload();
  await expect(html).toHaveAttribute("data-palette", "dracula");
  await expect(page.getByRole("radio", { name: "Dracula" })).toBeChecked();
  await page.locator("#themeShortcut").click();
  await expect(html).toHaveAttribute("data-palette", "solarized-light");
});

test("light and dark mode each keep your own colors, editable from either one", async ({ page }) => {
  const html = page.locator("html");
  const color = (name) => html.evaluate((element, property) => getComputedStyle(element).getPropertyValue(property).trim(), name);
  const own = (kind) => page.getByRole("group", { name: `Your own ${kind} colors` });
  const note = (kind) => page.locator(`[data-own-colors-note="${kind}"]`);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Yours" })).toHaveCount(0);
  await expect(own("light").getByLabel("Background")).toHaveValue("#f7f7f8");
  await expect(own("dark").getByLabel("Background")).toHaveValue("#161616");

  // Dark colors can be set while light mode is on screen, which stays as it was.
  await own("dark").getByLabel("Background").fill("#10131f");
  await own("dark").getByLabel("Accent").fill("#ff66aa");
  await expect(html).toHaveAttribute("data-palette", "clean");
  await expect(html).toHaveAttribute("data-theme-preference", "system");
  await expect(page.getByRole("radiogroup", { name: "Dark theme" }).getByRole("radio", { name: "Yours" })).toBeChecked();

  await own("light").getByLabel("Accent").fill("#ff66aa");
  await expect(html).toHaveAttribute("data-palette", "custom");
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(note("light")).toHaveText("Links use a darker shade of your accent so they stay readable.");
  await expect(own("light").getByLabel("Accent")).toHaveValue("#ff66aa");

  // A dark background can't work in light mode, so it is lightened and light mode stays light.
  await own("light").getByLabel("Background").fill("#10131f");
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(note("light")).toContainText("Your background is shown lighter to suit light mode.");
  await own("light").getByLabel("Background").fill("#fff4e0");

  await page.reload();
  expect(await color("--bg")).toBe("#fff4e0");
  await page.locator("#themeShortcut").click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  expect(await color("--bg")).toBe("#10131f");
  expect(await color("--accent-fill")).toBe("#ff66aa");

  // A ready-made theme leaves your colors saved.
  await page.getByRole("radiogroup", { name: "Dark theme" }).getByText("Charcoal").click();
  expect(await color("--bg")).toBe("#161616");
  await expect(own("dark").getByLabel("Background")).toHaveValue("#10131f");
  await page.getByRole("radiogroup", { name: "Dark theme" }).getByText("Yours").click();
  expect(await color("--bg")).toBe("#10131f");
});

test("damaged saved colors fall back to the default theme", async ({ page }) => {
  for (const value of ["{", "null", '{"light":"nope","dark":7,"custom":{"light":{"bg":"red"}}}', '{"light":"custom"}']) {
    await page.evaluate(([key, saved]) => localStorage.setItem(key, saved), [COLORS_KEY, value]);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-palette", "clean");
  }
});
