const { test, expect } = require("./qa-fixture");

test("Leaderboard views, ranking and profile visibility stay usable across layouts", async ({ page }) => {
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.locator("#leaderboardTabToggle").check();
  await page.getByRole("link", { name: "Leaderboard", exact: true }).click();
  const standings = page.getByRole("table", { name: "Standings" });
  await expect(standings.locator(".leaderboard-current-user")).toContainText("QA You");
  await expect(page.locator("#leaderboardPositionRank")).toHaveText(await standings.locator(".leaderboard-current-user .leaderboard-rank").innerText());
  await page.getByRole("button", { name: "Readiness", exact: true }).click();
  await expect(page.getByRole("button", { name: "Readiness", exact: true })).toHaveAttribute("aria-pressed", "true");
  const sort = page.getByLabel("Rank leaderboard by");
  await sort.selectOption("transferSkills");
  const transfer = standings.getByRole("button", { name: "Transfer skills", exact: true });
  await expect(standings.locator("th[aria-sort=descending]")).toContainText("Transfer skills");
  const infoBtn = standings.locator("th .leaderboard-info-btn").first();
  await expect(infoBtn).not.toHaveAttribute("tabindex", "-1");
  await infoBtn.click();
  await expect(infoBtn).toHaveAttribute("aria-expanded", "true");
  expect(await infoBtn.evaluate((el) => getComputedStyle(el, "::after").visibility)).toBe("visible");
  await page.keyboard.press("Escape");
  await expect(infoBtn).toHaveAttribute("aria-expanded", "false");
  expect(await infoBtn.evaluate((el) => getComputedStyle(el, "::after").visibility)).toBe("hidden");
  await transfer.press("Enter");
  await expect(transfer).toBeFocused();
  await expect(standings.locator("th[aria-sort=ascending]")).toContainText("Transfer skills");
  await expect(page.locator("#leaderboardPositionRank")).toHaveText(await standings.locator(".leaderboard-current-user .leaderboard-rank").innerText());
  await page.getByRole("button", { name: "All time", exact: true }).click();
  await expect(sort).toHaveValue("uniqueGradedProblems");

  await page.setViewportSize({ width: 390, height: 844 });
  const navFits = await page.locator(".app-tabs a:visible").evaluateAll((links) => (
    links.every((link) => {
      const rect = link.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= window.innerWidth;
    })
  ));
  expect(navFits).toBe(true);
  await page.locator(".leaderboard-settings summary").click();
  await page.getByLabel("Show on leaderboard").uncheck();
  await page.getByRole("button", { name: "Save leaderboard", exact: true }).click();
  await expect(page.locator("#leaderboardVisibility")).toHaveText("Private");
  await expect(page.locator("#leaderboardPosition")).toBeHidden();
  await expect(standings.locator(".leaderboard-current-user")).toHaveCount(0);
  await expect(standings).toContainText("Sam QA");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});
