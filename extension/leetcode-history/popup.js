const PROGRESS_URL = "https://leetcode.com/progress/";
const TRACKER_ORIGIN = "https://leetcode-tracker-production-4cb5.up.railway.app";
const captureBtn = document.querySelector("#captureBtn");
const statusText = document.querySelector("#statusText");
const openProgressLink = document.querySelector("#openProgressLink");
const openTrackerLink = document.querySelector("#openTrackerLink");
const reviewActions = document.querySelector("#reviewActions");

captureBtn.addEventListener("click", capturePracticeHistory);
openTrackerLink.addEventListener("click", reviewCapture);
openProgressLink.href = PROGRESS_URL;

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    return { id: tab?.id, url: new URL(tab.url) };
  } catch {
    return { id: tab?.id };
  }
}

function isProgressPage(url) {
  return url?.origin === new URL(PROGRESS_URL).origin && /^\/progress\/?$/.test(url.pathname);
}

async function capturePracticeHistory() {
  captureBtn.disabled = true;
  setStatus("Getting your scan started…");
  try {
    const { id, url } = await activeTab();
    if (!id || !isProgressPage(url)) {
      captureBtn.disabled = false;
      setStatus("Open your signed-in LeetCode Progress tab, then try again.");
      return;
    }
    const result = await chrome.runtime.sendMessage({ type: "CAPTURE_PROGRESS", tabId: id });
    if (!result?.ok) {
      captureBtn.disabled = false;
      setStatus(result?.reason || "The scan couldn’t start. Open the extension from your LeetCode Progress tab and try again.");
    }
  } catch {
    captureBtn.disabled = false;
    setStatus("We couldn’t read this tab. Open LeetCode Progress, then try again.");
  }
}

async function reviewCapture() {
  try {
    const { id, url } = await activeTab();
    const alreadyOpen = id && url?.origin === TRACKER_ORIGIN && /^\/(settings|data-management)\/?$/.test(url.pathname);
    if (!alreadyOpen) {
      const result = await chrome.runtime.sendMessage({ type: "OPEN_REVIEW" });
      if (!result?.ok) setStatus(result?.reason || "We couldn’t open the review. Open tracker Settings and try again.");
      return;
    }
    const result = await chrome.tabs.sendMessage(id, { type: "SEND_CAPTURE" });
    await chrome.storage.session.set({ leetcodeReviewFailure: result?.ok ? "" : result?.reason || "" });
    setStatus(result?.ok ? "Your preview is open in Solve. Choose Save import there when you’re ready." : (result?.reason || "We couldn’t open the preview. Try again from tracker Settings."));
  } catch {
    setStatus("We couldn’t reach the tracker. Reload Settings and try again.");
  }
}

function captureSummary({ rows, history, pages, skipped = 0, partialProblems = 0, stoppedBecause }) {
  if (history?.length) {
    const submissions = history.reduce((sum, entry) => sum + (entry.submissions?.length || 0), 0);
    const details = submissions ? ` Captured ${submissions} ${submissions === 1 ? "submission" : "submissions"}.` : "";
    const partial = partialProblems ? ` Some details were missing for ${partialProblems} ${partialProblems === 1 ? "problem" : "problems"}.` : "";
    const pageText = pages ? ` across ${pages} ${pages === 1 ? "page" : "pages"}` : "";
    return `Scanned ${history.length} ${history.length === 1 ? "problem" : "problems"}${pageText}.${details}${partial}${stoppedBecause ? ` ${stoppedBecause}` : ""}`;
  }
  const titles = new Set(rows.map((row) => row.slug || row.title)).size;
  const detailCount = rows
    .filter((row) => row.observation === "submission-day")
    .reduce((sum, row) => sum + row.submissions, 0);
  const details = detailCount ? ` and ${detailCount} visible submissions` : "";
  const skippedText = skipped ? ` ${skipped} ${skipped === 1 ? "row" : "rows"} could not be read.` : "";
  const pageText = pages ? ` from ${pages} ${pages === 1 ? "page" : "pages"}` : "";
  const stopText = stoppedBecause ? ` ${stoppedBecause}` : "";
  return `Captured ${titles} ${titles === 1 ? "problem" : "problems"}${details}${pageText}.${skippedText}${stopText} Open tracker Settings to review.`;
}

function setStatus(message) {
  statusText.textContent = message;
  statusText.hidden = !message;
}

async function renderCaptureStatus(status) {
  captureBtn.disabled = Boolean(status?.running);
  const { capture } = await LeetcodeCaptureStorage.read();
  const hasCapture = Boolean(capture?.history?.length || capture?.rows?.length);
  openTrackerLink.disabled = Boolean(status?.running) || !hasCapture;
  reviewActions.hidden = !hasCapture || Boolean(status?.running);
  captureBtn.textContent = status?.running ? "Scanning…" : hasCapture ? "Scan again" : "Scan my history";
  captureBtn.classList.toggle("primary", !hasCapture);
  openProgressLink.classList.toggle("primary", !hasCapture);
  if (status?.message) {
    setStatus(!status.running && hasCapture ? `${status.message} Your previous scan is still here.` : status.message);
    return;
  }
  const { leetcodeReviewFailure } = await chrome.storage.session.get("leetcodeReviewFailure");
  setStatus(hasCapture ? leetcodeReviewFailure || captureSummary(capture) : "");
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "session" && changes.leetcodeCaptureStatus) {
    void renderCaptureStatus(changes.leetcodeCaptureStatus.newValue);
  }
});

// Solving needs leetcode.com, and importing doesn't. Turning it off gives that permission back.
const SOLVING_ACCESS = { origins: ["https://leetcode.com/*"] };
const solvingBtn = document.querySelector("#solvingBtn");
const solvingText = document.querySelector("#solvingText");

async function showSolving() {
  const on = await chrome.permissions.contains(SOLVING_ACCESS);
  solvingBtn.hidden = false;
  solvingBtn.textContent = on ? "Turn off" : "Turn on";
  solvingBtn.setAttribute("aria-label", `${solvingBtn.textContent} solving in Solve`);
  solvingText.textContent = on
    ? "On. Solve can load problems and send the code you run or submit to LeetCode."
    : "Off. The extension can’t run or submit code. Importing your history still works.";
  return on;
}

solvingBtn.addEventListener("click", async () => {
  if (await chrome.permissions.contains(SOLVING_ACCESS)) {
    await chrome.permissions.remove(SOLVING_ACCESS).catch(() => {});
    if (await showSolving()) solvingText.textContent = "Chrome couldn’t turn this off. Try again.";
    return;
  }
  const { id } = await activeTab();
  await chrome.tabs.create({ url: chrome.runtime.getURL("solve-access.html"), ...(id ? { openerTabId: id } : {}) });
  window.close();
});
void showSolving().catch(() => {});

void (async () => {
  const { url } = await activeTab();
  const onProgress = isProgressPage(url);
  openProgressLink.hidden = onProgress;
  document.querySelector("#signInHint").hidden = onProgress;
  captureBtn.hidden = !onProgress;
  document.querySelector("#scanHint").hidden = !onProgress;
  const { leetcodeCaptureStatus } = await chrome.storage.session.get("leetcodeCaptureStatus");
  await renderCaptureStatus(leetcodeCaptureStatus);
})().catch(() => {});
