const { PALETTES } = require("../../themes.js");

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

// Your own colors, chosen badly on purpose: the app has to keep them readable.
const custom = { light: { bg: "#fff4c2", ink: "#c9b458", accent: "#ffd400" }, dark: { bg: "#3a0a2a", ink: "#6b3a5a", accent: "#7a1050" } };
const themes = ["light", "dark"].flatMap((kind) => [...PALETTES[kind].map(([id]) => ({ kind, id })), { kind, id: "custom" }]);

// Shows this screen in each theme in turn and lists the text that is hard to read.
async function hardToReadInAnyTheme(page, screen, check = hardToRead) {
  const problems = [];
  for (const { kind, id } of themes) {
    await page.evaluate(([mode, colors]) => SolveThemes.apply(SolveThemes.normalize(colors, mode)), [kind, { [kind]: id, custom }]);
    problems.push(...(await check(page)).map((line) => `${screen}, ${id} ${kind}: ${line}`));
  }
  return problems;
}

module.exports = { hardToReadInAnyTheme };
