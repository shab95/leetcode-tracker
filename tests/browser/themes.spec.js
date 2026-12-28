const { test, expect, chooseFrom, emptyState } = require("./qa-fixture");
const { PALETTES } = require("../../themes.js");

const COLORS_KEY = "leetcode-tracker.theme-colors.v1";
const themes = Object.entries(PALETTES).flatMap(([kind, list]) => list.map(([id]) => ({ kind, id })));

const slugs = ["two-sum", "valid-anagram", "contains-duplicate", "group-anagrams", "3sum", "climbing-stairs"];
const seedState = { ...emptyState, problems: slugs.map((slug, index) => ({
  id: slug, title: slug.replaceAll("-", " "), titleSlug: slug, topic: "Arrays and Hashing", status: "review",
  difficulty: ["Easy", "Medium", "Hard"][index % 3], stage: 1, nextReview: index < 2 ? "2026-12-04" : "2026-12-20",
  reviewHistory: [{ id: `r-${index}`, date: `2026-11-${20 + index}`, grade: ["green", "yellow", "red"][index % 3], assistance: index % 3 ? "hint" : "none" }],
})) };

// Visible text that is hard to read: below 4.5:1, or 3:1 when large. Disabled controls are exempt.
const hardToRead = (page) => page.evaluate(() => {
  // Read the final colors, not a color halfway through a transition.
  document.getAnimations().forEach((animation) => { if (animation instanceof CSSTransition) animation.finish(); });
  const context = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const rgba = (color) => {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = (top, under) => top.slice(0, 3).map((value, index) => value * top[3] + under[index] * (1 - top[3]));
  const luminance = (color) => color.map((value) => value / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
  const backgroundOf = (element) => {
    const layers = [];
    for (let node = element; node; node = node.parentElement) layers.push(rgba(getComputedStyle(node).backgroundColor));
    layers.push(rgba(getComputedStyle(document.body).backgroundColor));
    return layers.reverse().reduce((under, layer) => over(layer, under), [255, 255, 255]);
  };
  const scope = document.querySelector("dialog[open]") || document.body;
  const found = new Set();
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const element = walker.currentNode.parentElement;
    if (!walker.currentNode.textContent.trim() || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    if (element.closest("button:disabled, [aria-hidden='true'], option, .workspace-sr-only, script, style, label:has(:disabled)")) continue;
    const style = getComputedStyle(element);
    const background = backgroundOf(element);
    const [low, high] = [luminance(over(rgba(style.color), background)), luminance(background)].sort((a, b) => a - b);
    const ratio = (high + 0.05) / (low + 0.05);
    const size = Number.parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5)) found.add(`${ratio.toFixed(2)} ${element.tagName.toLowerCase()}#${element.id}.${element.className} "${walker.currentNode.textContent.trim().slice(0, 30)}"`);
  }
  return [...found];
});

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
  await check("reflecting");
  await page.locator("#practiceV2SolutionQuality").selectOption("expected");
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
    // Your own colors, chosen badly on purpose: the app has to keep them readable.
    const custom = { light: { bg: "#fff4c2", ink: "#c9b458", accent: "#ffd400" }, dark: { bg: "#3a0a2a", ink: "#6b3a5a", accent: "#7a1050" } };
    const problems = [];
    await visitScreens(page, qaOrigin, async (screen) => {
      for (const { kind, id } of [...themes, { kind: "light", id: "custom" }, { kind: "dark", id: "custom" }]) {
        await page.evaluate(([mode, colors]) => SolveThemes.apply(SolveThemes.normalize(colors, mode)), [kind, { [kind]: id, custom }]);
        await expect(page.locator("html")).toHaveAttribute("data-palette", id);
        problems.push(...(await hardToRead(page)).map((line) => `${screen}, ${id} ${kind}: ${line}`));
      }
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
