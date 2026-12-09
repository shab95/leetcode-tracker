const sentCaptureKeys = new Map();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || message?.type !== "SEND_CAPTURE") return;
  (async () => {
    if (window.location.protocol !== "https:") return { ok: false, reason: "Open your hosted DSA Tracker account to review the scan." };
    const { capture, key } = await LeetcodeCaptureStorage.read();
    const modern = Array.isArray(capture?.history);
    if (!modern && !Array.isArray(capture?.rows)) return { ok: false, reason: "No capture is available. Scan history first." };
    if (document.querySelector("#appTopbar")?.hidden !== false) return { ok: false, reason: "Sign in and wait for your tracker to finish loading before sending." };
    const initialOrigin = window.location.origin;
    const initialPath = window.location.pathname;
    if (!/^\/(settings|data-management)\/?$/.test(initialPath)) {
      return { ok: false, reason: "Open tracker Settings before sending." };
    }
    const importCard = document.querySelector("#leetcodeImportCard");
    if (modern && importCard?.dataset.ready !== "true") {
      return { ok: false, retry: true, reason: "Sign in and wait for your tracker to finish loading before sending." };
    }
    if (importCard?.hidden !== false) {
      return { ok: false, reason: "LeetCode history import is unavailable in this tracker." };
    }
    const account = document.querySelector("#accountLabel")?.textContent?.trim();
    async function verifiedSession() {
      if (window.location.origin !== initialOrigin || window.location.pathname !== initialPath ||
          document.querySelector("#appTopbar")?.hidden !== false ||
          document.querySelector("#accountLabel")?.textContent?.trim() !== account ||
          document.documentElement.classList.contains("session-changed")) return null;
      const response = await fetch("/api/me", { cache: "no-store", credentials: "same-origin" });
      if (!response.ok) return null;
      const session = await response.json();
      if (!account || !session.authenticated || !session.allowed || session.user?.email !== account ||
          typeof session.sessionBinding !== "string" || !session.sessionBinding) return null;
      return session;
    }
    const before = await verifiedSession();
    if (!before) return { ok: false, reason: "The signed-in account could not be verified. Reload the tracker and try again." };
    if (!modern && !window.confirm(`Open a preview of ${capture.rows.length} captured LeetCode history rows for ${account}?`)) {
      return { ok: false, reason: "Transfer cancelled." };
    }
    const after = await verifiedSession();
    if (!after || after.sessionBinding !== before.sessionBinding || window.location.origin !== initialOrigin ||
        window.location.pathname !== initialPath) {
      return { ok: false, reason: "The destination or signed-in session changed. Reload the tracker and try again." };
    }
    const captureId = capture.captureId || capture.capturedAt || "";
    const transferId = crypto.randomUUID();
    const accepted = waitForTrackerAcceptance(transferId, initialOrigin);
    window.postMessage({
      source: "leetcode-progress-extension",
      type: "LEETCODE_PROGRESS_CAPTURED",
      ...(modern ? { history: capture.history, pages: capture.pages, stoppedBecause: capture.stoppedBecause } : { rows: capture.rows }),
      captureId,
      transferId,
      capturedAt: capture.capturedAt || new Date().toISOString(),
    }, window.location.origin);
    if (!await accepted) return { ok: false, reason: "The tracker did not accept the capture. Reload Settings and try again." };
    if (captureId) sentCaptureKeys.set(captureId, key);
    return { ok: true };
  })().then(sendResponse, () => sendResponse({ ok: false, reason: "Transfer failed." }));
  return true;
});

function waitForTrackerAcceptance(transferId, origin) {
  return new Promise((resolve) => {
    const finish = (accepted) => {
      clearTimeout(timer);
      window.removeEventListener("message", receive);
      resolve(accepted);
    };
    const receive = (event) => {
      if (event.source !== window || event.origin !== origin) return;
      if (event.data?.source === "dsa-tracker" && event.data.type === "LEETCODE_PROGRESS_ACCEPTED" &&
          event.data.transferId === transferId) finish(true);
    };
    const timer = setTimeout(() => finish(false), 3000);
    window.addEventListener("message", receive);
  });
}

window.addEventListener("message", (event) => {
  if (event.source !== window || event.origin !== window.location.origin) return;
  if (event.data?.source !== "dsa-tracker" || event.data?.type !== "LEETCODE_PROGRESS_APPLIED") return;
  const key = sentCaptureKeys.get(event.data.captureId);
  if (!key) return;
  sentCaptureKeys.delete(event.data.captureId);
  chrome.storage.local.remove(key).catch(() => {});
});
