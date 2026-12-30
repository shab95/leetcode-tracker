// Uses the light or dark choice saved by the app, or the system's.
(() => {
  let saved = "";
  try { saved = localStorage.getItem("leetcode-tracker.theme.v1") || ""; } catch { /* Storage is blocked. */ }
  const dark = saved === "dark" || (saved !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
})();
