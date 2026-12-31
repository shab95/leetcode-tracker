const { test, expect } = require('./qa-fixture');

test.use({ serverEnv: { FEATURE_RECOMMENDATION_V4: 'true' } });

test('wide Practice keeps recent activity directly beneath the rep', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 880 });
  // Recent practice appears once there is a rep to show.
  await page.getByRole('button', { name: 'Begin rep', exact: true }).click();
  await page.getByRole('button', { name: 'I finished the attempt' }).click();
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.locator('#practiceV2SolutionQuality').selectOption('expected');
  await page.getByRole('button', { name: 'Save rep' }).click();
  await expect(page.locator('#recentPracticeRows li')).toHaveCount(1);
  const main = await page.locator('#todayPanel').boundingBox();
  const recent = await page.locator('.recent-practice').boundingBox();
  const rail = await page.locator('.practice-support').boundingBox();
  expect(recent.y - (main.y + main.height)).toBeGreaterThanOrEqual(0);
  expect(recent.y - (main.y + main.height)).toBeLessThan(30);
  expect(recent.x).toBe(main.x);
  expect(rail.x).toBeGreaterThan(main.x + main.width);
});

test('skip choices remain multi-selectable and describe the pick restored', async ({ page }) => {
  const previous = await page.locator('#practiceV2ReadyTitle').innerText();
  await page.getByRole('button', { name: 'Choose another', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Why choose another problem?' });
  const tooEasy = dialog.getByRole('checkbox', { name: 'Too easy', exact: true });
  await tooEasy.focus();
  await page.keyboard.press('Space');
  await expect(tooEasy).toBeChecked();
  await dialog.getByRole('checkbox', { name: 'Wanted a different topic' }).check();
  await expect(dialog.getByRole('status')).toBeVisible();
  await dialog.getByRole('button', { name: 'Skip problem' }).click();
  await expect(page.locator('#practiceV2ActionStatus')).toContainText(`return to ${previous}`);
  await page.reload();
  await page.getByRole('button', { name: 'Restore previous pick' }).click();
  await expect(page.locator('#practiceV2ReadyTitle')).toHaveText(previous);
});

test('mobile reflection keeps actions reachable while preserving fields and validation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Begin rep', exact: true }).click();
  await page.getByRole('button', { name: 'I finished the attempt' }).click();
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  const save = page.getByRole('button', { name: 'Save rep' });
  await expect(save).toBeInViewport();
  await save.click();
  await expect(page.locator('#practiceV2Error')).toContainText('efficiency');
  await page.locator('#practiceV2SolutionQuality').selectOption('expected');
  await page.locator('#practiceV2Note').fill('Remember the invariant');
  await page.locator('#practiceV2OmitTime').check();
  await page.locator('#practiceV2Note').scrollIntoViewIfNeeded();
  await expect(page.locator('#practiceV2Note')).toBeInViewport();
  await save.click();
  await expect(page.locator('#practiceV2CompleteEvidence')).toContainText('room for a new problem');
  await expect(page.locator('#practiceV2CompleteEvidence')).not.toContainText('Retired');
  await page.getByRole('button', { name: 'Undo this rep' }).click();
  await expect(page.locator('#practiceV2Note')).toHaveValue('Remember the invariant');
  await expect(page.locator('#practiceV2OmitTime')).toBeChecked();
});

test('a previous-day pick is clearly labeled and refreshed before starting', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-06T17:00:00Z'));
  await page.reload();
  await expect(page.locator('#practiceV2ActionStatus')).toContainText('previous pick');
  await expect(page.getByRole('button', { name: 'Refresh recommendation' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Begin rep', exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Refresh recommendation' }).click();
  await expect(page.getByRole('button', { name: 'Begin rep', exact: true })).toBeVisible();
});

test('320px skip tiles have usable touch targets and selected styling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const steps = page.locator('.practice-v2-progress li');
  const rows = await Promise.all((await steps.all()).map(async step => (await step.boundingBox()).y));
  expect(new Set(rows).size).toBe(1);
  await page.getByRole('button', { name: 'Choose another', exact: true }).click();
  const labels = page.locator('#practiceV2SkipDialog .practice-skip-options label:visible');
  for (const label of await labels.all()) expect((await label.boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect((await labels.nth(0).boundingBox()).y).toBe((await labels.nth(1).boundingBox()).y);
  const label = page.locator('#practiceV2SkipDialog label').filter({ has: page.getByRole('checkbox', { name: 'Too easy', exact: true }) });
  const before = await label.evaluate(el => getComputedStyle(el).backgroundColor);
  await label.click();
  expect(await label.evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe(before);
  await page.getByRole('button', { name: 'Skip problem' }).click();
  await expect(page.getByRole('dialog', { name: 'Why choose another problem?' })).toBeHidden();
});

for (const font of ['system', 'wide']) {
test(`enlarged text reflows skip choices and reflection actions on a narrow phone (${font})`, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => document.documentElement.style.setProperty('font-size', '200%', 'important'));
  await page.getByRole('button', { name: 'Choose another', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Why choose another problem?' });
  const options = dialog.locator('.practice-skip-options label:visible');
  const first = await options.nth(0).boundingBox();
  const second = await options.nth(1).boundingBox();
  expect(second.y).toBeGreaterThanOrEqual(first.y + first.height);
  for (const label of await options.all()) {
    const fits = await label.evaluate(el => el.scrollWidth <= el.clientWidth + 1);
    expect(fits).toBe(true);
  }
  await dialog.getByRole('checkbox', { name: 'Too easy', exact: true }).check();
  await dialog.getByRole('button', { name: 'Skip problem' }).click();
  await page.getByRole('button', { name: 'Begin rep', exact: true }).click();
  await page.getByRole('button', { name: 'I finished the attempt' }).click();
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  const steps = page.locator('.practice-v2-progress li');
  const stepBoxes = await Promise.all((await steps.all()).map(step => step.boundingBox()));
  expect(stepBoxes[0].y).toBe(stepBoxes[1].y);
  expect(stepBoxes[2].y).toBe(stepBoxes[3].y);
  expect(stepBoxes[2].y).toBeGreaterThan(stepBoxes[0].y);
  for (const step of await steps.all()) expect(await step.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  if (font === 'wide') await page.locator('body *').evaluateAll(els => els.forEach(el => el.style.setProperty('font-family', 'Courier New, monospace', 'important')));
  const note = page.locator('#practiceV2Note');
  await note.focus();
  const overflow = await page.evaluate(() => [...document.querySelectorAll('body *')].map(el => {
    const rect = el.getBoundingClientRect();
    return { tag: el.tagName, id: el.id, className: String(el.className), left: rect.left, right: rect.right };
  }).filter(el => el.right > innerWidth + 0.5 || el.left < -0.5).slice(0, 20));
  expect(await page.evaluate(() => document.documentElement.scrollWidth), JSON.stringify(overflow)).toBeLessThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth));
  const gradeFits = await page.locator('#practiceV2SelectedGrade').evaluate(el => el.scrollWidth <= el.clientWidth + 1);
  expect(gradeFits).toBe(true);
  const save = page.getByRole('button', { name: 'Save rep' });
  const change = page.getByRole('button', { name: 'Change grade' });
  await expect(note).toBeInViewport({ ratio: 1 });
  await expect(save).toBeInViewport({ ratio: 1 });
  await expect(change).toBeInViewport({ ratio: 1 });
  for (const control of [note, save, change]) {
    const box = await control.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
  await expect(page.locator('.practice-reflection-actions')).toHaveCSS('position', 'sticky');
  await page.setViewportSize({ width: 320, height: 500 });
  await expect(page.locator('.practice-reflection-actions')).toHaveCSS('position', 'static');
  await save.scrollIntoViewIfNeeded();
  await expect(save).toBeInViewport({ ratio: 1 });
});

}

test('finishing a rep does not create a restore action on the next rep or reload', async ({ page, request, qaOrigin }) => {
  const completedTitle = await page.locator('#practiceV2ReadyTitle').innerText();
  const completedId = await page.evaluate(() => practiceV2Runtime.recommendation.public.problemId);
  await expect(page.getByRole('button', { name: 'Restore previous pick' })).toBeHidden();
  await page.getByRole('button', { name: 'Begin rep', exact: true }).click();
  await page.getByRole('button', { name: 'I finished the attempt' }).click();
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.locator('#practiceV2SolutionQuality').selectOption('expected');
  await page.getByRole('button', { name: 'Save rep' }).click();
  await page.getByRole('button', { name: 'Do another rep' }).click();
  await expect(page.getByRole('button', { name: 'Restore previous pick' })).toBeHidden();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Restore previous pick' })).toBeHidden();
  const state = await (await request.get(`${qaOrigin}/api/state`)).json();
  expect(state.problems.find(problem => problem.title === completedTitle).reviewHistory).toHaveLength(1);
  expect(state.practiceV2Queue.rotationHistory).toEqual([]);
  expect(state.practiceV2Queue.skippedProblemIds).toContain(completedId);
});

test('an unavailable previous pick leaves the current pick and history intact and removes the unusable action', async ({ page, request, qaOrigin }) => {
  await page.getByRole('button', { name: 'Choose another', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Why choose another problem?' });
  await dialog.getByRole('checkbox', { name: 'Wanted a different topic' }).check();
  await dialog.getByRole('button', { name: 'Skip problem' }).click();
  await expect(page.getByRole('button', { name: 'Restore previous pick' })).toBeVisible();
  const currentTitle = await page.locator('#practiceV2ReadyTitle').innerText();
  await page.evaluate(() => { practiceV2Runtime.rotationHistory.at(-1).problemId = 'no-longer-in-catalog'; });
  const before = await (await request.get(`${qaOrigin}/api/state`)).json();
  await page.getByRole('button', { name: 'Restore previous pick' }).click();
  await expect(page.locator('#practiceV2ActionStatus')).toContainText('no longer available');
  await expect(page.getByRole('button', { name: 'Restore previous pick' })).toBeHidden();
  await expect(page.locator('#practiceV2ReadyTitle')).toHaveText(currentTitle);
  const after = await (await request.get(`${qaOrigin}/api/state`)).json();
  expect(after.problems).toEqual(before.problems);
  expect(after.practiceTelemetry).toEqual(before.practiceTelemetry);
  await expect.poll(async () => (await (await request.get(`${qaOrigin}/api/state`)).json()).practiceV2Queue.rotationHistory).toEqual([]);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Restore previous pick' })).toBeHidden();
});

test('a previous day rotation cannot be restored after refreshing the recommendation', async ({ page }) => {
  await page.getByRole('button', { name: 'Choose another', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Why choose another problem?' });
  await dialog.getByRole('checkbox', { name: 'Wanted a different topic' }).check();
  await dialog.getByRole('button', { name: 'Skip problem' }).click();
  await expect(page.getByRole('button', { name: 'Restore previous pick' })).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-12-06T17:00:00Z'));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Restore previous pick' })).toBeHidden();
  await page.getByRole('button', { name: 'Refresh recommendation' }).click();
  await expect(page.getByRole('button', { name: 'Restore previous pick' })).toBeHidden();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Restore previous pick' })).toBeHidden();
});

test('a familiar mark can still be undone after the next day\'s refresh', async ({ page }) => {
  const marked = await page.locator('#practiceV2ReadyTitle').innerText();
  await page.getByRole('button', { name: 'Choose another', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Why choose another problem?' });
  await dialog.getByRole('checkbox', { name: /Mark familiar for later review/ }).check();
  await dialog.getByRole('button', { name: 'Skip and review later' }).click();
  await expect(page.getByRole('button', { name: 'Restore previous pick' })).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-12-06T17:00:00Z'));
  await page.reload();
  await page.getByRole('button', { name: 'Refresh recommendation' }).click();
  await page.getByRole('button', { name: 'Restore previous pick' }).click();
  await expect(page.getByText(/Familiarity mark undone/)).toBeVisible();
  await expect(page.locator('#practiceV2ReadyTitle')).toHaveText(marked);
});
