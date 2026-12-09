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
    setStatus(result?.ok ? "Your preview is open in DSA Tracker. Choose Save import there when you’re ready." : (result?.reason || "We couldn’t open the preview. Try again from tracker Settings."));
  } catch {
    setStatus("We couldn’t reach the tracker. Reload Settings and try again.");
  }
}

function captureSummary({ rows, history, pages, skipped = 0, partialProblems = 0, stoppedBecause }) {
  if (history?.length) {
    const sessionCount = history.reduce((sum, entry) => sum + entry.sessions.length, 0);
    const datedCount = history.filter((entry) => entry.activity.length && !entry.sessions.length).length;
    const details = [
      sessionCount ? `${sessionCount} timed ${sessionCount === 1 ? "session" : "sessions"}` : "",
      datedCount ? `${datedCount} ${datedCount === 1 ? "problem" : "problems"} with dates only` : "",
    ].filter(Boolean).join(" · ");
    const partial = partialProblems ? ` Some details were missing for ${partialProblems} ${partialProblems === 1 ? "problem" : "problems"}.` : "";
    const pageText = pages ? ` across ${pages} ${pages === 1 ? "page" : "pages"}` : "";
    return `Scanned ${history.length} ${history.length === 1 ? "problem" : "problems"}${pageText}.${details ? ` ${details}.` : ""}${partial}${stoppedBecause ? ` ${stoppedBecause}` : ""}`;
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
