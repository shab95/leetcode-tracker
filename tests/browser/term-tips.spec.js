const { test, expect, emptyState } = require("./qa-fixture");

const seedState = { ...emptyState, problems: ["two-sum", "valid-anagram", "contains-duplicate", "group-anagrams", "3sum"].map((slug) => ({
  id: slug, title: slug, titleSlug: slug, topic: "Arrays and Hashing", status: "review", difficulty: "Easy", stage: 1, nextReview: "2026-12-20",
  reviewHistory: [{ id: slug, date: "2026-12-01", grade: "green", assistance: "none" }],
})) };
test.use({ seedState });

const tip = (page) => page.getByRole("tooltip");
const about = (page, term) => page.getByRole("button", { name: `What does “${term}” mean?`, exact: true });

test.beforeEach(async ({ page }) => {
  await page.getByRole("link", { name: "Memory", exact: true }).click();
});

test("Solve's words are explained on hover and with the keyboard", async ({ page }) => {
  await about(page, "Velocity").hover();
  await expect(tip(page)).toContainText("in a week");
  // The pointer can move onto the explanation without losing it.
  await tip(page).hover();
  await page.waitForTimeout(250);
  await expect(tip(page)).toBeVisible();
  await page.mouse.move(2, 2);
  await expect(tip(page)).toBeHidden();

  await about(page, "Graded rep").focus();
  await page.keyboard.press("Tab");
  await expect(about(page, "Independent")).toBeFocused();
  await expect(tip(page)).toContainText("on your own");
  await expect(about(page, "Independent")).toHaveAccessibleDescription(/on your own/);
  await page.keyboard.press("Escape");
  await expect(tip(page)).toBeHidden();
  await expect(about(page, "Independent")).toBeFocused();
});

test("tabbing to an explanation further down the page keeps it open", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 420 });
  await page.getByRole("button", { name: "All time", exact: true }).first().focus();
  for (let i = 0; i < 40 && !(await about(page, "Transfer").evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(about(page, "Transfer")).toBeFocused();
  await page.waitForTimeout(300);
  await expect(tip(page)).toBeVisible();
  const [box, owner] = [await tip(page).boundingBox(), await about(page, "Transfer").boundingBox()];
  expect(Math.min(Math.abs(box.y + box.height - owner.y), Math.abs(box.y - owner.y - owner.height))).toBeLessThan(20);
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 700 } });
  test("a tap opens and closes the explanation inside the screen", async ({ page }) => {
    for (const term of ["Graded rep", "Independent", "Newly independent", "Transfer", "Study list progress"]) {
      await about(page, term).tap();
      await expect(tip(page)).toBeVisible();
      const box = await tip(page).boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
      expect(box.y).toBeGreaterThanOrEqual(0);
      await about(page, term).tap();
      await expect(tip(page)).toBeHidden();
    }
  });
});
