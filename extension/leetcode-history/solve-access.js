const allow = document.querySelector("#allow");
const decline = document.querySelector("#decline");
const status = document.querySelector("#status");

// Chrome only shows its permission prompt after a click on one of the extension's own pages.
allow.addEventListener("click", async () => {
  allow.disabled = true;
  const granted = await chrome.permissions.request({ origins: ["https://leetcode.com/*"] }).catch(() => false);
  if (granted) return goBack();
  allow.disabled = false;
  status.hidden = false;
  status.textContent = "Chrome didn’t give permission, so nothing changed. You can try again, or keep solving on LeetCode.";
});
decline.addEventListener("click", goBack);

async function goBack() {
  const tab = await chrome.tabs.getCurrent();
  if (tab.openerTabId) await chrome.tabs.update(tab.openerTabId, { active: true }).catch(() => {});
  await chrome.tabs.remove(tab.id);
}
