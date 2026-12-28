const { chromium, expect, test } = require("@playwright/test");
const { execFile } = require("node:child_process");
const { createHash, generateKeyPairSync } = require("node:crypto");
const { mkdtemp, readFile, rm, writeFile } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { promisify } = require("node:util");
const { startIsolatedHosted } = require("../helpers/hosted-server");
const { skipImportTour } = require("../helpers/import-tour");

const unzip = promisify(execFile);
const settingsOrigin = "https://leetcode-tracker-production-4cb5.up.railway.app";
const reviewUrl = `${settingsOrigin}/settings?from=leetcode-import`;
const progressUrl = "https://leetcode.com/progress/?page=1";
const firstPage = `
  <a href="/problems/daily-noise/">Daily question</a>
  <div role="table">
    <div role="row"><div role="columnheader">Last Submitted</div><div role="columnheader">Problem</div><div role="columnheader">Last Result</div><div role="columnheader">Submissions</div></div>
    <div role="row">
      <div>
        <div role="cell">2026.12.03</div>
        <div role="cell"><div><a href="/problems/synthetic-imported-problem/">123. Synthetic imported problem</a></div><div>Med.</div></div>
        <div role="cell">table.undefined</div><div role="cell">4 <div title="Toggle Row Expanded" onclick="toggleDetails()"><svg width="12" height="12" aria-hidden="true"></svg></div></div>
      </div>
      <div id="detail" hidden>
        <div role="table">
          <div role="row"><div role="columnheader">Date</div><div role="columnheader">Result</div></div>
          <div role="row" class="d1"><div role="cell">2026.12.03</div><div role="cell">table.undefined</div></div>
          <div role="row" class="d1"><div role="cell">2026.12.02</div><div role="cell">Output Limit Exceeded</div></div>
          <div role="row" class="d2" hidden><div role="cell">2026.12.02</div><div role="cell">Accepted</div></div>
          <div role="row" class="d2" hidden><div role="cell">2026.12.01</div><div role="cell">Runtime Error</div></div>
        </div>
        <nav>
          <button aria-label="prev" disabled onclick="setNestedPage(1)">‹</button>
          <span id="nestedPage">1/2</span>
          <button aria-label="next" onclick="setNestedPage(2)">›</button>
        </nav>
      </div>
    </div>
  </div>
  <script>
    function toggleDetails() {
      const detail = document.querySelector('#detail');
      detail.hidden = !detail.hidden;
      if (detail.hidden) {
        // Progress can briefly disable its pager while the expanded row collapses.
        const next = document.querySelector('#progress-next');
        next.setAttribute('aria-disabled', 'true');
        history.replaceState(null, '', '/progress/?page=7');
        setTimeout(() => next.setAttribute('aria-disabled', 'false'), 750);
      }
    }
    function setNestedPage(page) {
      document.querySelector('#nestedPage').textContent = page + '/2';
      document.querySelector('#detail button[aria-label="prev"]').disabled = page === 1;
      document.querySelector('#detail button[aria-label="next"]').disabled = page === 2;
      setTimeout(() => {
        document.querySelectorAll('.d1').forEach(row => row.hidden = page !== 1);
        document.querySelectorAll('.d2').forEach(row => row.hidden = page !== 2);
      }, 650);
    }
  </script>`;

const repeatedDates = `<div id="paged-detail">
    <div role="table">
      <div role="row"><div role="columnheader">Date</div><div role="columnheader">Result</div></div>
      <div role="row" data-submission><div role="cell">2026.11.03</div><div role="cell">Wrong Answer</div></div>
    </div>
    <nav><button aria-label="prev" disabled>‹</button><span>1/3</span><button aria-label="next" onclick="nextDatePage()">›</button></nav>
  </div>
  <script>
    let detailPage = 1;
    function nextDatePage() {
      detailPage += 1;
      const detail = document.querySelector('#paged-detail');
      detail.querySelector('nav span').textContent = detailPage + '/3';
      detail.querySelector('button[aria-label="prev"]').disabled = false;
      detail.querySelector('button[aria-label="next"]').disabled = detailPage === 3;
      setTimeout(() => {
        const current = detail.querySelector('[data-submission]');
        const replacement = current.cloneNode(true);
        replacement.lastElementChild.textContent = detailPage === 3 ? 'Accepted' : 'Wrong Answer';
        current.replaceWith(replacement);
      }, 450);
    }
  </script>`;

function makeProgressPage(number, changeFilter) {
  const pager = `<nav>
    <button aria-label="prev" onclick="location.href='?page=${number - 1}'" ${number === 1 ? "disabled" : ""}>‹</button>
    <button onclick="location.href='?page=1'">1</button>
    <button id="progress-next" aria-label="next" onclick="location.href='?page=${number + 1}${changeFilter && number === 2 ? "&difficulty=changed" : ""}'" ${number === 4 ? "disabled" : ""}>›</button>
  </nav>`;
  const row = (slug, title) => `<div role="row"><div role="cell">${number === 2 ? "Mon" : "2026.11.03"}</div><div role="cell">${number === 4 ? "" : '<svg class="fa-check" role="img"></svg>'}<a href="/problems/${slug}/">${title}</a> Easy</div><div role="cell">Wrong Answer</div><div role="cell">${number === 4 ? 3 : 2}</div>
    ${number === 4 ? repeatedDates : number === 3 ? `<div role="table">
      <div role="row"><div role="columnheader">Date</div><div role="columnheader">Result</div></div>
      <div role="row"><div role="cell">2026.11.03</div><div role="cell">Accepted</div></div>
      <div role="row"><div role="cell">2026.11.03</div><div role="cell">Wrong Answer</div></div>
    </div>` : ""}</div>`;
  if (number === 1) return `<section>${firstPage}${pager}</section>`;
  return `<section><div role="table">
    <div role="row"><div role="columnheader">Last Submitted</div><div role="columnheader">Problem</div><div role="columnheader">Last Result</div><div role="columnheader">Submissions</div></div>
    ${number === 2 ? row("two-sum", "Two Sum") : number === 3 ? row("example-later", "Example later") : row("same-date-pages", "Same date pages")}
  </div>${pager}</section>`;
}

test("the packaged extension captures multiple pages and safely imports to a hosted account", async () => {
  test.setTimeout(60_000);
  const hosted = await startIsolatedHosted({ appOrigin: settingsOrigin });
  const dir = await mkdtemp(path.join(os.tmpdir(), "tracker-browser-extension-"));
  let context;
  let importEnabled = false;
  let changeFilter = false;
  let storePublished = false;
  let nextSaveError = 0;
  try {
    const sourceDir = path.resolve(__dirname, "../../extension/leetcode-history");
    const sourceManifest = JSON.parse(await readFile(path.join(sourceDir, "manifest.json"), "utf8"));
    const packagePath = path.resolve(sourceDir, `../leetcode-history-${sourceManifest.version}.zip`);
    const extensionDir = path.join(dir, "extension");
    await unzip("unzip", ["-q", packagePath, "-d", extensionDir]);
    const { stdout } = await unzip("unzip", ["-Z1", packagePath]);
    for (const entry of stdout.trim().split("\n")) {
      expect(await readFile(path.join(extensionDir, entry))).toEqual(await readFile(path.join(sourceDir, entry)));
    }
    expect(sourceManifest.host_permissions).toEqual([`${settingsOrigin}/*`]);
    expect(sourceManifest.content_scripts.flatMap((script) => script.matches)).toEqual([`${settingsOrigin}/*`]);
    // A test-only public key makes the ID predictable in a fresh Chrome profile.
    const { publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "der" } });
    const manifestPath = path.join(extensionDir, "manifest.json");
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    // The test opens the popup as a page, which doesn't grant the action's activeTab permission.
    await writeFile(manifestPath, JSON.stringify({
      ...manifest,
      key: publicKey.toString("base64"),
      host_permissions: [...manifest.host_permissions, "https://leetcode.com/*"],
    }));
    const id = [...createHash("sha256").update(publicKey).digest("hex").slice(0, 32)]
      .map((digit) => "abcdefghijklmnop"[Number.parseInt(digit, 16)]).join("");

    context = await chromium.launchPersistentContext(path.join(dir, "profile"), {
      channel: "chromium",
      headless: true,
      args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`],
    });
    const { cookie } = await hosted.createSession({ id: 1 });
    const [name, value] = cookie.split("=");
    await context.addCookies([{ name, value, url: settingsOrigin, secure: true, httpOnly: true }]);
    await skipImportTour(context);
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "chrome-extension:" && url.hostname === id) return route.continue();
      if (url.origin === "https://leetcode.com" && url.pathname === "/progress/") {
        const page = Number(url.searchParams.get("page"));
        if (page >= 1 && page <= 4) return route.fulfill({ contentType: "text/html", body: makeProgressPage(page, changeFilter) });
        return route.abort();
      }
      if (url.origin !== settingsOrigin) return route.abort();

      if (nextSaveError && url.pathname === "/api/state" && route.request().method() === "POST") {
        const status = nextSaveError;
        nextSaveError = 0;
        return route.fulfill({ status });
      }
      // Intercept the real destination with an isolated hosted server and synthetic session.
      const headers = { ...await route.request().allHeaders(), "x-forwarded-proto": "https" };
      // A reused local connection can reset between scans. Only retry static GETs.
      const staticGet = route.request().method() === "GET" && !url.pathname.startsWith("/api/");
      const response = await route.fetch({
        url: `${hosted.origin}${url.pathname}${url.search}`, headers, maxRedirects: 0, maxRetries: staticGet ? 1 : 0,
      });
      if (url.pathname === "/api/env") {
        const env = await response.json();
        return route.fulfill({ response, json: { ...env, features: { ...env.features, leetcodeImport: importEnabled, leetcodeImportWebStore: storePublished } } });
      }
      return route.fulfill({ response });
    });

    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${id}/popup.html`);
    const send = () => popup.locator("#openTrackerLink").evaluate((button) => button.click());
    const readHostedState = (page) => page.evaluate(async () => {
      const session = await (await fetch("/api/me")).json();
      const response = await fetch("/api/state", { headers: { "X-Tracker-Session": session.sessionBinding } });
      if (!response.ok) throw new Error(`Could not read hosted state (${response.status})`);
      return response.json();
    });
    const tracker = context.pages()[0];
    await tracker.goto(progressUrl.replace("page=1", "page=4"));
    await tracker.bringToFront();
    await popup.locator("#captureBtn").evaluate((button) => button.click());
    await expect(popup.locator("#statusText")).toContainText("Scanned 4 problems across 4 pages. Captured 9 submissions.", { timeout: 15_000 });
    await expect(popup.locator("#statusText")).toContainText("Some details were missing for 1 problem.");
    await expect(popup.getByRole("button", { name: "Review in Solve" })).toBeVisible();
    const storedCapture = () => popup.evaluate(async () => (await LeetcodeCaptureStorage.read()).capture);
    const capture = await storedCapture();
    const candidate = capture.history.find((entry) => entry.slug === "synthetic-imported-problem");
    expect(candidate).toMatchObject({ lastSubmitted: "2026-12-03", lastAccepted: null, everAccepted: true, coverage: "complete" });
    const monday = await tracker.evaluate(() => {
      const date = new Date();
      date.setDate(date.getDate() - ((date.getDay() + 6) % 7 || 7));
      return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
    });
    expect(capture.history.find((entry) => entry.slug === "two-sum")).toMatchObject({
      lastSubmitted: monday, lastAccepted: false, everAccepted: true, coverage: "summary", submissions: [],
    });
    expect(capture.history.find((entry) => entry.slug === "example-later")).toMatchObject({
      lastAccepted: false, everAccepted: true, coverage: "complete",
      submissions: [{ date: "2026-11-03", accepted: false, result: "Wrong Answer" }, { date: "2026-11-03", accepted: true, result: "Accepted" }],
    });
    expect(capture.history.find((entry) => entry.slug === "same-date-pages")).toMatchObject({
      lastAccepted: false, everAccepted: true, coverage: "complete",
      submissions: [
        { date: "2026-11-03", accepted: false, result: "Wrong Answer" },
        { date: "2026-11-03", accepted: false, result: "Wrong Answer" },
        { date: "2026-11-03", accepted: true, result: "Accepted" },
      ],
    });
    expect(candidate.submissions).toEqual([
      { date: "2026-12-03", accepted: null },
      { date: "2026-12-02", accepted: false, result: "Output Limit Exceeded" },
      { date: "2026-12-02", accepted: true, result: "Accepted" },
      { date: "2026-12-01", accepted: false, result: "Runtime Error" },
    ]);
    expect(candidate.sessions).toBeUndefined();
    expect(candidate.difficulty).toBe("Medium");
    expect(capture.stoppedBecause).toBe("");
    expect(await popup.getByRole("button", { name: "Review on this device" }).count()).toBe(0);
    const openingBlockedReview = context.waitForEvent("page");
    await send();
    const blockedReview = await openingBlockedReview;
    await expect(blockedReview).toHaveURL(reviewUrl);
    await expect(popup.locator("#statusText")).toHaveText("LeetCode history import is unavailable in this tracker.");
    await popup.reload();
    await expect(popup.locator("#statusText")).toHaveText("LeetCode history import is unavailable in this tracker.");
    await blockedReview.close();
    await tracker.goto(`${settingsOrigin}/settings`);
    await expect(tracker.locator("#dataManagementView")).toBeVisible();
    await tracker.bringToFront();

    importEnabled = true;
    await tracker.reload();
    await expect(tracker.locator("#leetcodeImportCard")).toBeVisible();
    await tracker.bringToFront();

    const review = tracker.locator("#leetcodeImportDialog");
    const storePage = review.getByRole("link", { name: "Open Chrome Web Store" });
    await expect(review).toBeHidden();
    await expect(tracker.getByRole("button", { name: "How to import" })).toBeVisible();
    await tracker.getByRole("link", { name: "Practice", exact: true }).click();
    const firstRunImport = tracker.getByRole("button", { name: "Bring my LeetCode history" });
    const initialPick = await tracker.locator("#practiceV2ReadyTitle").textContent();
    const originalViewport = tracker.viewportSize();
    await tracker.setViewportSize({ width: 390, height: 844 });
    // Begin rep must fit on the first phone screen. The import card sits right under the Ready card,
    // so whether it also fits depends on fonts and title length; it only has to be one scroll away.
    await expect(tracker.getByRole("button", { name: "Begin rep", exact: true })).toBeInViewport({ ratio: 1 });
    await expect(firstRunImport).toBeVisible();
    await firstRunImport.scrollIntoViewIfNeeded();
    await expect(firstRunImport).toBeInViewport({ ratio: 1 });
    await firstRunImport.click();
    await expect(tracker).toHaveURL(`${settingsOrigin}/settings`);
    await expect(review.getByRole("heading", { name: "Bring your LeetCode history" })).toBeVisible();
    await review.getByRole("button", { name: "Done" }).click();
    await expect(tracker.getByRole("button", { name: "How to import" })).toBeFocused();
    if (originalViewport) await tracker.setViewportSize(originalViewport);
    await tracker.getByRole("link", { name: "Library", exact: true }).click();
    await tracker.getByRole("button", { name: "Import LeetCode history" }).click();
    await expect(tracker).toHaveURL(`${settingsOrigin}/settings`);
    const download = review.getByRole("link", { name: "Get the Chrome extension" });
    await expect(download).toBeVisible();
    await expect(download).toHaveAttribute("href", "/extension/leetcode-history-0.4.9.zip");
    const downloadResponse = await tracker.evaluate(async () => {
      const response = await fetch(document.querySelector("[data-install='beta'][download]").href);
      return { type: response.headers.get("content-type"), bytes: Array.from(new Uint8Array(await response.arrayBuffer())) };
    });
    expect(downloadResponse.type).toBe("application/zip");
    const publishedBetaPackage = await readFile(path.resolve(sourceDir, "../leetcode-history-0.4.9.zip"));
    expect(Buffer.from(downloadResponse.bytes).equals(publishedBetaPackage)).toBe(true);
    await expect(review.getByRole("listitem")).toHaveCount(3);
    await expect(review.getByRole("link", { name: "Open LeetCode Progress" })).toHaveAttribute("href", "https://leetcode.com/progress/");
    await expect(review.getByText("Review in DSA Tracker", { exact: true }).first()).toBeVisible();
    await expect(review.getByText("Review in Solve", { exact: true }).first()).toBeVisible();
    const desktopViewport = tracker.viewportSize();
    await tracker.setViewportSize({ width: 390, height: 650 });
    await expect(review.getByRole("button", { name: "Done" })).toBeInViewport();
    expect(await review.locator("#leetcodeImportBody").evaluate((body) => body.scrollHeight > body.clientHeight && body.scrollWidth <= body.clientWidth)).toBe(true);
    if (desktopViewport) await tracker.setViewportSize(desktopViewport);
    await expect(review.locator(".leetcode-import-summary")).toBeHidden();
    await expect(review.getByRole("button", { name: "Save import" })).toBeHidden();
    await review.getByRole("button", { name: "Done" }).click();
    storePublished = true;
    await tracker.reload();
    await tracker.getByRole("button", { name: "How to import" }).click();
    await expect(storePage).toHaveAttribute(
      "href", "https://chromewebstore.google.com/detail/hfhdijamelapjkljbfahhghnlklfmige",
    );
    await expect(review.getByText("Add to Chrome", { exact: true }).filter({ visible: true }).last()).toBeVisible();
    await expect(download).toBeHidden();
    await expect(review.getByText("Developer mode", { exact: true }).first()).toBeHidden();
    await review.getByRole("button", { name: "Done" }).click();
    await tracker.goto(reviewUrl);
    await expect(tracker.locator("#leetcodeImportResumeHint")).toBeVisible();
    await send();
    const summaryCount = (label) => review.locator(".leetcode-import-summary > div")
      .filter({ has: tracker.getByText(label, { exact: true }) }).locator("strong");
    await expect(summaryCount("Problems")).toHaveText("4");
    await expect(summaryCount("Submission records")).toHaveText("9");
    await expect(summaryCount("Accepted submissions")).toHaveText("3");
    await expect(summaryCount("Summary only")).toHaveText("1");
    await expect(review.getByText("LeetCode didn’t show a result for 1 submission.")).toBeVisible();
    await expect(review.getByText(/add this history to your Solve account.*invited@example.test/)).toBeVisible();
    await expect(review.getByText("Synthetic imported problem", { exact: true })).toHaveCount(1);
    expect(await storedCapture()).toEqual(capture);
    const original = await readHostedState(tracker);
    expect(original.leetcodeImportHistory).toBeUndefined();
    await review.getByRole("button", { name: "Cancel" }).click();
    await expect(review).toBeHidden();
    expect(await storedCapture()).toEqual(capture);
    await send();

    nextSaveError = 413;
    await review.getByRole("button", { name: "Save import" }).click();
    await expect(review.getByText("This import exceeds the tracker’s save limit. The scan is still available.")).toBeVisible();
    expect(await storedCapture()).toEqual(capture);
    expect((await readHostedState(tracker)).leetcodeImportHistory).toBeUndefined();

    nextSaveError = 503;
    await review.getByRole("button", { name: "Save import" }).click();
    await expect(review.getByText("Could not save the import. The scan is still available.")).toBeVisible();
    expect(await storedCapture()).toEqual(capture);
    expect((await readHostedState(tracker)).leetcodeImportHistory).toBeUndefined();
    await review.getByRole("button", { name: "Save import" }).click();
    await expect.poll(storedCapture).toBeUndefined();
    const state = await readHostedState(tracker);
    expect(state.problems).toEqual(original.problems);
    expect(state.sessions).toEqual(original.sessions);
    expect(state.leetcodeImportHistory.find((entry) => entry.slug === candidate.slug)).toEqual(candidate);
    await expect(tracker).toHaveURL(`${settingsOrigin}/settings`);
    await expect(tracker.locator("#leetcodeImportResumeHint")).toBeHidden();
    await expect(tracker.locator("#leetcodeImportCard").getByRole("link", { name: "Open Library" })).toBeVisible();
    await tracker.getByRole("link", { name: "Go to Practice" }).click();
    await expect(tracker.locator("#practiceV2ReadyTitle")).toHaveText(initialPick);
    await expect(firstRunImport).toBeHidden();
    await expect(tracker.locator("#firstPracticeSetup")).toBeHidden();
    await tracker.getByRole("link", { name: "Settings", exact: true }).click();
    await tracker.getByRole("button", { name: "Import instructions" }).click();
    await expect(storePage).toBeVisible();
    await expect(review.getByRole("button", { name: "Save import" })).toBeHidden();
    await review.getByRole("button", { name: "Done" }).click();

    const viewport = tracker.viewportSize();
    await tracker.setViewportSize({ width: 487, height: 854 });
    await tracker.reload();
    await tracker.getByRole("button", { name: "View saved history" }).click();
    await expect(review.getByRole("heading", { name: "Saved LeetCode history" })).toBeVisible();
    await expect(summaryCount("Saved problems")).toHaveText("4");
    await expect(summaryCount("Submission records")).toHaveText("9");
    await expect(summaryCount("Accepted submissions")).toHaveText("3");
    await expect(summaryCount("Summary only")).toHaveText("1");
    await expect(review.getByRole("button", { name: "Save import" })).toBeHidden();
    await expect(review.getByRole("link", { name: "Open Library" })).toBeInViewport();
    await review.getByRole("link", { name: "Open Library" }).click();
    if (viewport) await tracker.setViewportSize(viewport);

    await tracker.locator("#listFilter").selectOption("other");
    await expect(tracker.locator("#problemRows").getByRole("button", { name: "Two Sum", exact: true })).toHaveCount(0);
    await tracker.locator("#statusFilter").selectOption("unseen");
    await expect(tracker.getByRole("button", { name: candidate.title, exact: true })).toBeHidden();
    await tracker.locator("#statusFilter").selectOption("unverified");
    await tracker.getByRole("button", { name: candidate.title, exact: true }).click();
    const detail = tracker.locator("#importedLeetcodeProblemDialog");
    await expect(detail.getByText(/4 total submissions reported/)).toBeVisible();
    await expect(detail.locator("summary.history-row").filter({ hasText: "Dec 2, 2026" })
      .getByText("1 accepted · order unavailable", { exact: true })).toBeVisible();
    const runtimeDate = detail.locator("summary.history-row").filter({ hasText: "Dec 1, 2026" });
    await expect(runtimeDate).toContainText("Runtime Error");
    await runtimeDate.click();
    const runtimeError = detail.getByRole("listitem").filter({ hasText: "Runtime Error" });
    await expect(runtimeError.locator("time")).toHaveAttribute("datetime", "2026-12-01");
    await expect(runtimeError.locator("strong")).toHaveText("Runtime Error");
    const unknownDate = detail.locator("summary.history-row").filter({ hasText: "Dec 3, 2026" });
    await unknownDate.click();
    await expect(detail.getByRole("listitem").filter({ hasText: "Result unavailable" }).locator("time"))
      .toHaveAttribute("datetime", "2026-12-03");
    await detail.getByRole("button", { name: "Done" }).click();
    await tracker.getByRole("button", { name: "Example later", exact: true }).click();
    await expect(detail.getByText("Accepted at least once on LeetCode", { exact: true })).toBeVisible();
    const dateRow = detail.locator("summary.history-row").filter({ hasText: "2 submissions" });
    await expect(dateRow).toContainText("1 accepted");
    await expect(detail.getByRole("listitem").first()).toBeHidden();
    await dateRow.press("Enter");
    await expect(detail.getByRole("listitem").locator("strong")).toHaveText(["Wrong Answer", "Accepted"]);
    await expect(detail.getByRole("listitem").first()).toBeVisible();
    await dateRow.press("Space");
    await expect(detail.getByRole("listitem").first()).toBeHidden();
    await detail.getByRole("button", { name: "Done" }).click();
    await tracker.locator("#listFilter").selectOption("neetcode250");
    await tracker.getByRole("button", { name: "Two Sum", exact: true }).click();
    await expect(detail.getByText(/We found this problem’s Progress summary/)).toBeVisible();
    await detail.getByRole("button", { name: "Done" }).click();

    await tracker.goto(progressUrl);
    await tracker.bringToFront();
    await popup.locator("#captureBtn").evaluate((button) => button.click());
    await expect(popup.locator("#statusText")).toContainText("Scanned 4 problems", { timeout: 15_000 });
    await tracker.goto(`${settingsOrigin}/settings`);
    await expect(tracker.locator("#leetcodeImportCard")).toBeVisible();
    await tracker.bringToFront();
    await send();
    await expect(review).toContainText("Exact new counts are unavailable.");
    await review.getByRole("button", { name: "Save import" }).click();
    await expect.poll(storedCapture).toBeUndefined();
    const repeated = await readHostedState(tracker);
    expect(repeated.leetcodeImportHistory).toHaveLength(4);
    for (const entry of capture.history) {
      expect(repeated.leetcodeImportHistory.find(({ slug }) => slug === entry.slug).submissions).toEqual(entry.submissions);
    }

    changeFilter = true;
    await tracker.goto(progressUrl);
    await tracker.bringToFront();
    await popup.locator("#captureBtn").evaluate((button) => button.click());
    await expect(popup.locator("#statusText")).toContainText("Scanned 2 problems across 2 pages");
    await expect(popup.locator("#statusText")).toContainText("The Progress filters changed. Capture stopped.");
    expect((await storedCapture()).history.find((entry) => entry.slug === "example-later")).toBeUndefined();
    const openedReview = context.waitForEvent("page");
    await send();
    const previewTab = await openedReview;
    await expect(previewTab.locator("#leetcodeImportDialog")).toBeVisible();
    await expect(previewTab.getByText("The Progress filters changed. Capture stopped.", { exact: true })).toBeVisible();
  } finally {
    await context?.close();
    await hosted.close();
    await rm(dir, { recursive: true, force: true });
  }
});
