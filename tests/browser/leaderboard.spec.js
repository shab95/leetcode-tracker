const { test, expect } = require("./qa-fixture");

test("Settings says when you are still ranked with the tab hidden", async ({ page }) => {
  await page.route("**/api/profile", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), leaderboardOptedIn: true } });
  });
  await page.reload();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page.locator("#leaderboardTabStatus")).toContainText("still listed");
  await page.locator("#leaderboardTabToggle").check();
  await expect(page.locator("#leaderboardTabStatus")).not.toContainText("still listed");
});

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

  const navigation = page.getByRole("navigation", { name: "App sections" });
  await expect(navigation.getByRole("link", { name: "Leaderboard", exact: true })).toHaveAttribute("aria-current", "page");
  for (const width of [768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const targets = await navigation.getByRole("link").evaluateAll((links) => links.map((link) => {
      const { left, right, top, width, height } = link.getBoundingClientRect();
      return { left, right, top, width, height, viewport: document.documentElement.clientWidth };
    }));
    expect(new Set(targets.map(({ top }) => top)).size).toBe(1);
    for (const target of targets) {
      expect(target.left).toBeGreaterThanOrEqual(0);
      expect(target.right).toBeLessThanOrEqual(target.viewport);
      expect(target.width).toBeGreaterThanOrEqual(44);
      expect(target.height).toBeGreaterThanOrEqual(44);
    }
  }
  await page.locator(".leaderboard-settings summary").click();
  await page.getByLabel("Show on leaderboard").uncheck();
  await page.getByRole("button", { name: "Save leaderboard", exact: true }).click();
  await expect(page.locator("#leaderboardVisibility")).toHaveText("Private");
  await expect(page.locator("#leaderboardPosition")).toBeHidden();
  await expect(standings.locator(".leaderboard-current-user")).toHaveCount(0);
  await expect(standings).toContainText("Sam QA");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  await page.locator("html").evaluate((html) => { html.style.fontSize = "150%"; });
  for (const name of ["Practice", "Library", "Memory", "Leaderboard", "Settings"]) {
    const link = navigation.getByRole("link", { name, exact: true });
    await link.focus();
    await expect(link).toBeInViewport({ ratio: 1 });
  }
});

test("Leaderboard and Memory filters fit phone panels at the default and enlarged text sizes", async ({ page }) => {
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.locator("#leaderboardTabToggle").check();
  const leaderboard = page.getByRole("link", { name: "Leaderboard", exact: true });
  const memory = page.getByRole("link", { name: "Memory", exact: true });

  async function selectAllTime(groupName) {
    const group = page.getByRole("group", { name: groupName });
    const allTime = group.getByRole("button", { name: "All time", exact: true });
    await allTime.scrollIntoViewIfNeeded();
    await expect(allTime).toBeInViewport({ ratio: 1 });
    expect(await group.getByRole("button").evaluateAll((buttons) => buttons.every((button) => {
      const target = button.getBoundingClientRect();
      const group = button.parentElement.getBoundingClientRect();
      const panel = button.closest(".panel").getBoundingClientRect();
      return target.left >= Math.max(panel.left, group.left)
        && target.right <= Math.min(panel.right, group.right)
        && target.width >= 44 && target.height >= 44
        && button.scrollWidth <= button.clientWidth && button.scrollHeight <= button.clientHeight;
    }))).toBe(true);
    await allTime.click();
    await expect(allTime).toHaveAttribute("aria-pressed", "true");
  }

  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const fontSize of ["100%", "150%"]) {
      await page.locator("html").evaluate((html, size) => { html.style.fontSize = size; }, fontSize);
      await leaderboard.click();
      await selectAllTime("Leaderboard views");
      await memory.click();
      await selectAllTime("Practice activity date range");
      await selectAllTime("Study list progress date range");
    }
  }
});

test("narrow navigation stays in one row with wide, enlarged text", async ({ page }) => {
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.locator("#leaderboardTabToggle").check();
  await page.setViewportSize({ width: 320, height: 844 });
  await page.locator(".app-tabs a").evaluateAll(links => links.forEach(link => { link.style.fontFamily = "Courier New, monospace"; link.style.fontSize = "1.095rem"; }));
  const links = page.getByRole("navigation", { name: "App sections" }).getByRole("link");
  const boxes = await links.evaluateAll(elements => elements.map(element => {
    const rect = element.getBoundingClientRect();
    return { top: rect.top, left: rect.left, right: rect.right, width: rect.width, height: rect.height, viewport: document.documentElement.clientWidth };
  }));
  expect(new Set(boxes.map(box => box.top)).size).toBe(1);
  for (const box of boxes) {
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(box.viewport);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  for (const link of await links.all()) { await link.focus(); await expect(link).toBeInViewport({ ratio: 1 }); }
});
