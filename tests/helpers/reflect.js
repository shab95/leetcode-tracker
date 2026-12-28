// The approach cards set the efficiency; "Other approach" opens the menu for anything else.
async function chooseEfficiency(page, value) {
  const menu = page.locator("#practiceV2SolutionQuality");
  if (!(await menu.isVisible())) await page.locator('#practiceV2LadderPicker [data-ladder-key="custom"]').click();
  await menu.selectOption(value);
}

async function openReflectDetails(page) {
  const details = page.locator("#practiceV2MoreDetails");
  if (await details.evaluate((element) => !element.open)) await details.locator("summary").click();
}

module.exports = { chooseEfficiency, openReflectDetails };
