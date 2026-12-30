const { test, expect, emptyState } = require("./qa-fixture");

// "Today" is Saturday 2026-12-05, so the week runs from Monday Nov 30.
const practicedOn = (dates) => ({ ...emptyState, problems: [{
  id: "my-two-sum", title: "Two Sum", titleSlug: "two-sum", topic: "Arrays and Hashing", status: "review", difficulty: "Easy",
  stage: 1, nextReview: "2026-12-20", reviewHistory: dates.map((date) => ({ id: date, date, grade: "green", assistance: "none" })),
}] });
const week = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"];

for (const [days, text] of [[4, "4 of 4 practice days"], [5, "5 practice days, goal met"]]) {
  test.describe(`${days} practice days`, () => {
    test.use({ seedState: practicedOn(week.slice(0, days)) });
    test("the weekly total makes sense at and past the goal", async ({ page }) => {
      await expect(page.locator("#habitWeek")).toHaveText(text);
    });
  });
}

test("skip reasons never split a word across lines", async ({ page }) => {
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.getByRole("button", { name: "Choose another", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Why choose another problem?" });
    await expect(dialog).toBeVisible();
    const split = await dialog.locator(".practice-skip-options").evaluate((options) => {
      const words = [];
      const walker = document.createTreeWalker(options, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        for (const match of node.data.matchAll(/[\p{L}]+/gu)) {
          const range = document.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          if (new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size > 1) words.push(match[0]);
        }
      }
      return words;
    });
    expect(split, `at ${width}px`).toEqual([]);
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.keyboard.press("Escape");
  }
});

test("the phone Reflect heading lines up with the form", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await page.locator('[data-v2-grade="yellow"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  const left = async (selector) => (await page.locator(selector).boundingBox()).x;
  const form = await left("#practiceV2OutcomeGroup");
  expect(Math.abs(await left("#practiceV2ReflectionForm .practice-v2-title") - form)).toBeLessThan(2);
  expect(Math.abs(await left("#practiceV2SelectedGrade") - form)).toBeLessThan(2);
});
