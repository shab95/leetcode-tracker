importScripts("capture-storage.js", "progress-page.js", "session-history.js", "submission-api.js", "solve-worker.js");

const MAX_PAGES = 100;
const PAGE_WAIT_MS = 8_000;
const PAGE_POLL_MS = 250;
const API_REQUESTS_PER_BATCH = 10;
const MAX_API_SUBMISSIONS = 50_000;
const REVIEW_URL = "https://leetcode-tracker-production-4cb5.up.railway.app/settings?from=leetcode-import";
let captureRunning = false;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.url !== chrome.runtime.getURL("popup.html")) return;
  if (message?.type === "OPEN_REVIEW") {
    void openReview().catch(() => ({ ok: false, reason: "Could not open tracker Settings." })).then(async (result) => {
      // The action popup closes when the tracker tab takes focus.
      try {
        await chrome.storage.session.set({ leetcodeReviewFailure: result.ok ? "" : result.reason });
      } finally {
        sendResponse(result);
      }
    }).catch(() => {});
    return true;
  }
  if (message?.type !== "CAPTURE_PROGRESS") return;
  if (!Number.isInteger(message.tabId) || captureRunning) {
    sendResponse({ ok: false, reason: "A scan is already running or the Progress tab is no longer open." });
    return;
  }
  captureRunning = true;
  void captureProgress(message.tabId).catch(() => {
    void saveStatus({ message: "We couldn’t keep this scan. Open LeetCode Progress and try again." });
  }).finally(() => {
    captureRunning = false;
  });
  sendResponse({ ok: true });
});

async function captureProgress(tabId) {
  const visited = new Set();
  const scanned = new Set();
  const history = new Map();
  let scannedProblems = 0;
  let partialProblems = 0;
  let stoppedBecause = "";
  const capturedAt = new Date().toISOString();
  await chrome.storage.session.remove("leetcodeReviewFailure");
  await saveStatus({ running: true, message: "Looking through your LeetCode history…" });
  // The submission list is fast and identifies each submission. Reading Progress pages is the fallback.
  const listed = await captureFromSubmissionList(tabId, capturedAt).catch(() => null);
  if (listed) {
    await LeetcodeCaptureStorage.save(listed);
    await saveStatus({ finished: true });
    return;
  }
  try {
    let page = await waitForPage(tabId);
    const view = page.view;
    rememberProblems(page);

    const backward = new Set([page.fingerprint]);
    while (page.canGoBack && backward.size < MAX_PAGES) {
      const action = page.canGoFirst && page.pageNumber !== 1 ? "first" : "prev";
      page = await move(tabId, page, action, view);
      if (backward.has(page.fingerprint)) throw new Error("Progress repeated a page while returning to the start.");
      backward.add(page.fingerprint);
      rememberProblems(page);
    }

    const forward = new Set([page.fingerprint]);
    await collect(page);
    while (page.canGoNext && visited.size < MAX_PAGES) {
      page = await move(tabId, page, "next", view);
      if (forward.has(page.fingerprint)) throw new Error("Progress repeated a page. The pages already read are available.");
      forward.add(page.fingerprint);
      await collect(page);
    }
    if (page.canGoNext || (page.canGoBack && backward.size === MAX_PAGES)) {
      stoppedBecause = `Stopped at the ${MAX_PAGES}-page limit.`;
    } else if (!page.hasPager) {
      stoppedBecause = "No Progress page controls were recognized.";
    }
  } catch (error) {
    stoppedBecause = error.message;
  }

  if (!history.size) {
    await saveStatus({ message: stoppedBecause || "No readable history. Check that you’re signed in to LeetCode." });
    return;
  }
  const capture = {
    history: [...history.values()],
    capturedAt,
    captureId: crypto.randomUUID(),
    pages: visited.size,
    partialProblems: partialProblems + history.size - scannedProblems,
    stoppedBecause,
  };
  await LeetcodeCaptureStorage.save(capture);
  await saveStatus({ finished: true });

  function rememberProblems(page) {
    for (const problem of page.problems) {
      if (!history.has(problem.slug) && history.size < LeetcodeSessionHistory.maxProblems) {
        history.set(problem.slug, LeetcodeSessionHistory.fromDetails(problem, [], { capturedAt }));
      }
    }
  }

  async function collect(page) {
    if (visited.has(page.fingerprint)) return;
    visited.add(page.fingerprint);
    rememberProblems(page);
    for (const problem of page.problems) {
      if (scanned.has(problem.slug)) continue;
      if (!history.has(problem.slug)) throw new Error("The capture reached its problem limit.");
      const detail = await inspect(tabId, "submission-history", {
        fingerprint: page.fingerprint, pageNumber: page.pageNumber, view: page.view,
        slug: problem.slug, submissions: problem.reportedSubmissions,
      });
      if (!detail || detail.interrupted) throw new Error("The Progress page changed. The activity already read is available.");
      const entry = LeetcodeSessionHistory.fromDetails(problem, detail.events.filter(Boolean), { complete: detail.complete, capturedAt });
      if (entry) history.set(problem.slug, entry);
      scanned.add(problem.slug);
      if (entry?.coverage !== "complete") partialProblems += 1;
      scannedProblems += 1;
      await saveStatus({ running: true,
        message: `Reading submission history · ${scannedProblems} ${scannedProblems === 1 ? "problem" : "problems"} checked · Progress page ${visited.size}` });
    }
  }
}

async function captureFromSubmissionList(tabId, capturedAt) {
  const rows = [];
  let cursor = { offset: 0, lastKey: null };
  while (rows.length < MAX_API_SUBMISSIONS) {
    const result = await runInLeetcodeTab(tabId, readLeetcodeSubmissionPages, [cursor, API_REQUESTS_PER_BATCH]);
    if (!result?.ok || !Array.isArray(result.rows)) return null;
    rows.push(...result.rows);
    if (!result.hasNext) break;
    if (!result.cursor || result.cursor.offset <= cursor.offset) return null;
    cursor = result.cursor;
    await saveStatus({ running: true, message: `Reading submission history · ${rows.length} submissions so far` });
  }
  if (rows.length >= MAX_API_SUBMISSIONS) return null;

  let skipped = 0;
  const byProblem = new Map();
  for (const row of rows) {
    const slug = typeof row.titleSlug === "string" ? row.titleSlug.toLowerCase() : "";
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) { skipped++; continue; }
    const group = byProblem.get(slug) || { title: row.title, rows: [] };
    group.rows.push(row);
    byProblem.set(slug, group);
  }
  const slugs = [...byProblem.keys()].slice(0, LeetcodeSessionHistory.maxProblems);
  const difficulties = {};
  for (let index = 0; index < slugs.length; index += 50) {
    Object.assign(difficulties, await runInLeetcodeTab(tabId, readLeetcodeDifficulties, [slugs.slice(index, index + 50)]).catch(() => ({})) || {});
  }
  const history = slugs.map((slug) => LeetcodeSessionHistory.fromApiSubmissions({
    slug, title: byProblem.get(slug).title, difficulty: difficulties[slug] || "",
  }, byProblem.get(slug).rows, { capturedAt })).filter(Boolean);
  if (!history.length) return null;
  const partialProblems = history.filter((entry) => entry.coverage !== "complete").length;
  const stoppedBecause = skipped || history.length < byProblem.size
    ? "Some problems couldn’t be read. Check your history before saving." : "";
  return { history, capturedAt, captureId: crypto.randomUUID(), pages: 0, partialProblems, stoppedBecause, source: "submission-list" };
}

async function runInLeetcodeTab(tabId, func, args) {
  const tab = await chrome.tabs.get(tabId);
  if (new URL(tab.url).origin !== "https://leetcode.com") return null;
  const [result] = await chrome.scripting.executeScript({ target: { tabId }, func, args });
  return result?.result;
}

async function openReview() {
  const tab = await chrome.tabs.create({ active: false, url: "about:blank" });
  await chrome.tabs.update(tab.id, { active: true, url: REVIEW_URL });
  const deadline = Date.now() + PAGE_WAIT_MS;
  let result;
  while (Date.now() < deadline) {
    try {
      result = await chrome.tabs.sendMessage(tab.id, { type: "SEND_CAPTURE" });
      if (result?.ok || (!result?.retry && !result?.reason?.startsWith("Sign in and wait"))) return result;
    } catch {
      // The content script is registered after the Settings document loads.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return result || { ok: false, reason: "Open tracker Settings and choose Review in Solve again." };
}

async function move(tabId, from, action, view) {
  const expectedPage = {
    fingerprint: from.fingerprint, pageNumber: from.pageNumber, view,
  };
  const deadline = Date.now() + PAGE_WAIT_MS;
  while (Date.now() < deadline) {
    const result = await inspect(tabId, action, expectedPage).catch(() => null);
    if (result?.moved) return waitForMovedPage(tabId, from, action, view);
    if (result?.available && result.view !== view) {
      throw new Error("The Progress filters changed. Capture stopped.");
    }
    // Closing submission details can briefly leave the pager unavailable.
    // The page script checks the original rows before every click.
    await new Promise((resolve) => setTimeout(resolve, PAGE_POLL_MS));
  }
  throw new Error("Couldn’t move to another Progress page. The pages already read are available.");
}

async function waitForMovedPage(tabId, from, action, view) {
  const next = await waitForPage(tabId, from.fingerprint, view);
  if (from.pageNumber && next.pageNumber && next.pageNumber !== from.pageNumber) {
    const expected = action === "first" ? 1 : from.pageNumber + (action === "next" ? 1 : -1);
    if (next.pageNumber !== expected) throw new Error("Progress moved to an unexpected page. Capture stopped.");
  }
  return next;
}

async function waitForPage(tabId, previous = "", view) {
  const deadline = Date.now() + PAGE_WAIT_MS;
  let candidate;
  while (Date.now() < deadline) {
    let page;
    try {
      page = await inspect(tabId);
    } catch {
      // A full navigation may briefly remove the document.
    }
    if (page?.available && view !== undefined && page.view !== view) {
      throw new Error("The Progress filters changed. Capture stopped.");
    }
    if (page?.available && page.fingerprint && page.fingerprint !== previous) {
      if (candidate?.fingerprint === page.fingerprint && candidate.pageNumber === page.pageNumber) return page;
      candidate = page;
    } else {
      candidate = null;
    }
    await new Promise((resolve) => setTimeout(resolve, PAGE_POLL_MS));
  }
  throw new Error(previous
    ? "The next Progress page did not load. The pages already read are available."
    : "No readable Progress page loaded. Check that you’re signed in to LeetCode.");
}

async function inspect(tabId, action = "", expectedPage = null) {
  const tab = await chrome.tabs.get(tabId);
  if (tab.status !== "complete") return null;
  const url = new URL(tab.url);
  if (url.origin !== "https://leetcode.com" || !/^\/progress\/?$/.test(url.pathname)) return null;
  const [result] = await chrome.scripting.executeScript({
    target: { tabId }, func: readLeetcodeProgressPage, args: [action, expectedPage],
  });
  return result?.result;
}

function saveStatus(status) {
  return chrome.storage.session.set({ leetcodeCaptureStatus: status });
}
