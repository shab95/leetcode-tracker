// Runs and submits code from the Solve page. It needs access to leetcode.com, which people turn on in solve-access.html.
importScripts("solve-requests.js");

const SOLVE_APP_ORIGIN = "https://leetcode-tracker-production-4cb5.up.railway.app";
const SOLVE_LEETCODE = { origins: ["https://leetcode.com/*"] };
const SOLVE_CHECK_EVERY_MS = 1_000;
const SOLVE_CHECK_LIMIT_MS = 60_000;
const SOLVE_MAX_CODE = 100_000;
let solveSending = false;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "SOLVE_EDITOR_REQUEST") return;
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.url || new URL(sender.url).origin !== SOLVE_APP_ORIGIN) return;
  handleSolveRequest(message.action, message.payload || {}, sender.tab)
    .catch(() => ({ ok: false, reason: "leetcode-tab" })).then(sendResponse);
  return true;
});

async function handleSolveRequest(action, payload, tab) {
  const allowed = await chrome.permissions.contains(SOLVE_LEETCODE);
  if (action === "hello") return { ok: true, allowed };
  if (action === "allow") {
    await chrome.tabs.create({ url: chrome.runtime.getURL("solve-access.html"), openerTabId: tab.id, index: tab.index + 1 });
    return { ok: true };
  }
  if (!allowed) return { ok: false, reason: "no-access" };
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.slug || "")) return { ok: false, reason: "invalid" };
  if (action === "load") return inSolveLeetcodeTab(solveLoadProblem, payload.slug);
  if (action !== "run" && action !== "submit") return { ok: false, reason: "invalid" };
  const { slug, questionId, lang, code, input = "" } = payload;
  if (!/^\d{1,8}$/.test(questionId || "") || !/^[a-z0-9]{1,20}$/.test(lang || "") || typeof code !== "string" || !code.trim() ||
      code.length > SOLVE_MAX_CODE || typeof input !== "string" || input.length > SOLVE_MAX_CODE) return { ok: false, reason: "invalid" };
  if (solveSending) return { ok: false, reason: "busy" };
  solveSending = true;
  try {
    const sent = await inSolveLeetcodeTab(solveSendCode, action, { slug, questionId, lang, code, input });
    if (!sent.ok) return sent;
    const deadline = Date.now() + SOLVE_CHECK_LIMIT_MS;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, SOLVE_CHECK_EVERY_MS));
      // One missed check doesn't mean the run failed, so keep asking until the deadline.
      const result = await inSolveLeetcodeTab(solveCheckResult, sent.id).catch(() => null);
      if (result?.done) return result;
    }
    return { ok: false, reason: "no-result" };
  } finally {
    solveSending = false;
  }
}

async function inSolveLeetcodeTab(func, ...args) {
  const [open] = await chrome.tabs.query({ url: "https://leetcode.com/*", status: "complete", discarded: false });
  const tabId = open?.id ?? await openSolveLeetcodeTab();
  const [answer] = await chrome.scripting.executeScript({ target: { tabId }, func, args });
  if (!answer?.result) throw new Error("The LeetCode tab did not answer.");
  return answer.result;
}

async function openSolveLeetcodeTab() {
  const tab = await chrome.tabs.create({ url: "https://leetcode.com/problemset/", active: false });
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if ((await chrome.tabs.get(tab.id)).status === "complete") return tab.id;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("LeetCode did not finish loading.");
}
