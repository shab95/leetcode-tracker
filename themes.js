/* Color themes. Loaded in <head> so the saved theme is on the page before it first paints. */
(function attachThemes(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else {
    root.SolveThemes = api;
    // The personal tracker applies its own theme once it knows which profile is open.
    const personal = document.documentElement.hasAttribute("data-tracker-personal-shell");
    api.apply(personal ? api.normalize(null) : api.load());
  }
})(typeof globalThis === "object" ? globalThis : this, () => {
  const MODE_KEY = "leetcode-tracker.theme.v1";
  const COLORS_KEY = "leetcode-tracker.theme-colors.v1";
  const MODES = ["system", "light", "dark"];
  // The colors live in styles.css, under the same ids.
  const PALETTES = {
    light: [["clean", "Clean white"], ["paper", "Warm paper"], ["solarized-light", "Solarized"], ["latte", "Latte"], ["forest-light", "Forest"]],
    dark: [["charcoal", "Charcoal"], ["midnight", "Midnight"], ["solarized-dark", "Solarized"], ["dracula", "Dracula"], ["forest-dark", "Forest"]],
  };
  const CUSTOM_START = {
    light: { bg: "#f7f7f8", ink: "#1b1f27", accent: "#2f5fcb" },
    dark: { bg: "#161616", ink: "#f0f0f0", accent: "#45cf7f" },
  };
  // A little above the 4.5:1 guideline, since some text sits on a tinted patch.
  const READABLE = 5.4;

  const isHex = (value) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  const channels = (hex) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
  const toHex = (rgb) => `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
  const mix = (from, to, amount) => {
    const target = channels(to);
    return toHex(channels(from).map((value, index) => value + (target[index] - value) * amount));
  };
  function luminance(hex) {
    const [r, g, b] = channels(hex).map((value) => {
      const part = value / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function contrast(first, second) {
    const [low, high] = [luminance(first), luminance(second)].sort((a, b) => a - b);
    return (high + 0.05) / (low + 0.05);
  }
  // White or black, whichever reads better on this background. That also decides if the theme is light or dark.
  const kindOf = (bg) => (contrast(bg, "#ffffff") > contrast(bg, "#000000") ? "dark" : "light");
  const farEnd = (bg) => (kindOf(bg) === "dark" ? "#ffffff" : "#000000");

  // Moves a color toward black or white, only as far as needed to be readable on every surface.
  function readable(color, surfaces, end, ratio) {
    for (let step = 0; step < 20; step += 1) {
      const next = mix(color, end, step / 20);
      if (surfaces.every((surface) => contrast(next, surface) >= ratio)) return next;
    }
    return end;
  }

  // The colors to show for the three the person picked.
  function customColors({ bg, ink, accent }) {
    const kind = kindOf(bg);
    const end = farEnd(bg);
    const safeInk = readable(ink, [bg], end, 7);
    // The same card and hover colors as the custom theme in styles.css.
    const card = kind === "dark" ? mix(bg, safeInk, 0.06) : mix(bg, "#ffffff", 0.55);
    const surfaces = [bg, card, mix(card, safeInk, 0.08)];
    const safeAccent = readable(accent, surfaces, end, READABLE);
    const accentInk = contrast(safeAccent, "#ffffff") > contrast(safeAccent, "#10161a") ? "#ffffff" : "#10161a";
    return { kind, bg, ink: safeInk, muted: readable(mix(safeInk, bg, 0.25), surfaces, end, READABLE), accent: safeAccent, accentInk };
  }

  function normalize(value, mode = "system") {
    const colors = (kind) => {
      const custom = value?.custom?.[kind];
      const valid = custom && isHex(custom.bg) && isHex(custom.ink) && isHex(custom.accent) && kindOf(custom.bg) === kind;
      return valid ? { bg: custom.bg, ink: custom.ink, accent: custom.accent } : null;
    };
    const custom = { light: colors("light"), dark: colors("dark") };
    const choice = (kind) => {
      const id = value?.[kind];
      if (id === "custom" && custom[kind]) return id;
      return PALETTES[kind].some(([known]) => known === id) ? id : PALETTES[kind][0][0];
    };
    return { mode: MODES.includes(mode) ? mode : "system", light: choice("light"), dark: choice("dark"), custom };
  }

  function load(suffix = "") {
    let mode = null;
    let colors = null;
    try {
      mode = localStorage.getItem(MODE_KEY + suffix);
      colors = JSON.parse(localStorage.getItem(COLORS_KEY + suffix));
    } catch {
      // Without storage, or with a damaged entry, use the default colors.
    }
    return normalize(colors, mode);
  }

  function save(theme, suffix = "") {
    try {
      localStorage.setItem(MODE_KEY + suffix, theme.mode);
      localStorage.setItem(COLORS_KEY + suffix, JSON.stringify({ light: theme.light, dark: theme.dark, custom: theme.custom }));
    } catch {
      // The theme still applies to this page.
    }
  }

  // Whether this theme is showing its light or its dark side right now.
  function kindShown(theme) {
    if (theme.mode !== "system") return theme.mode;
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function apply(theme) {
    const kind = kindShown(theme);
    const palette = theme[kind];
    const colors = palette === "custom" ? customColors(theme.custom[kind]) : null;
    const { dataset, style } = document.documentElement;
    dataset.themePreference = theme.mode;
    dataset.palette = palette;
    dataset.theme = kind;
    style.colorScheme = kind;
    for (const [name, value] of [["--bg", colors?.bg], ["--ink", colors?.ink], ["--muted", colors?.muted], ["--accent", colors?.accent], ["--accent-ink", colors?.accentInk]]) {
      if (value) style.setProperty(name, value);
      else style.removeProperty(name);
    }
    return kind;
  }

  return { PALETTES, CUSTOM_START, contrast, kindOf, customColors, kindShown, normalize, load, save, apply };
});
