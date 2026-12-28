const { test, expect, chooseFrom, emptyState } = require("./qa-fixture");
const { hardToReadInAnyTheme } = require("../helpers/theme-contrast");
const { chooseEfficiency, openReflectDetails } = require("../helpers/reflect");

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
  await openReflectDetails(page);
  await chooseEfficiency(page, "expected");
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

test("your own colors decide light or dark, stay readable and can be left again", async ({ page }) => {
  const html = page.locator("html");
  const color = (name) => html.evaluate((element, property) => getComputedStyle(element).getPropertyValue(property).trim(), name);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Your colors" })).toHaveCount(0);
  await page.getByText("Pick your own colors").click();
  await page.getByLabel("Accent", { exact: true }).fill("#ff66aa");
  await expect(html).toHaveAttribute("data-palette", "custom");
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(page.locator("#customColorNote")).toContainText("accent color is shown a little darker");
  await expect(page.getByLabel("Accent", { exact: true })).toHaveValue("#ff66aa");

  await page.getByLabel("Background", { exact: true }).fill("#10131f");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("#customColorNote")).toContainText("text color is shown a little lighter");
  expect(await color("--bg")).toBe("#10131f");
  expect(await color("--accent")).toBe("#ff66aa");
  await page.reload();
  await expect(html).toHaveAttribute("data-palette", "custom");
  expect(await color("--bg")).toBe("#10131f");

  await page.getByRole("radiogroup", { name: "Dark theme" }).getByText("Charcoal").click();
  expect(await color("--bg")).toBe("#161616");
  await page.getByRole("radiogroup", { name: "Dark theme" }).getByText("Your colors").click();
  expect(await color("--bg")).toBe("#10131f");
});

test("damaged saved colors fall back to the default theme", async ({ page }) => {
  for (const value of ["{", "null", '{"light":"nope","dark":7,"custom":{"light":{"bg":"red"}}}', '{"light":"custom"}']) {
    await page.evaluate(([key, saved]) => localStorage.setItem(key, saved), [COLORS_KEY, value]);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-palette", "clean");
  }
});
