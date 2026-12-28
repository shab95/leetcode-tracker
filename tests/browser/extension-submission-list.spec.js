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


const at = (iso) => String(Date.parse(iso) / 1000);
const submission = (id, slug, title, statusDisplay, time) => ({ id, title, titleSlug: slug, statusDisplay, lang: "python3", timestamp: at(time) });
const firstList = [
  submission("5003", "sort-an-array", "Sort an Array", "Accepted", "2026-12-08T18:00:00Z"),
  ...Array.from({ length: 19 }, (_, index) => submission(String(4000 - index), "sort-an-array", "Sort an Array", "Wrong Answer", "2026-12-07T18:00:00Z")),
];
const secondList = [
  submission("1002", "two-sum", "Two Sum", "Accepted", "2026-11-03T18:00:00Z"),
  submission("1001", "two-sum", "Two Sum", "Internal Error", "2026-11-03T17:00:00Z"),
];

test("the packaged extension reads LeetCode's submission list and rescans by submission ID", async () => {
  test.setTimeout(60_000);
  const hosted = await startIsolatedHosted({ appOrigin: settingsOrigin });
  const dir = await mkdtemp(path.join(os.tmpdir(), "tracker-browser-submission-list-"));
  let context;
  const importEnabled = true;
  const changeFilter = false;
  const storePublished = true;
  const graphqlBodies = [];
  let listFailure = false;
  let submissionPages = [
    { lastKey: "k1", hasNext: true, submissions: firstList },
    { lastKey: null, hasNext: false, submissions: secondList },
  ];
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
      if (url.origin === "https://leetcode.com" && url.pathname === "/graphql/") {
        const body = route.request().postDataJSON();
        graphqlBodies.push(body);
        if (body.query.includes("dsaTrackerDifficulties")) {
          return route.fulfill({ json: { data: { q0: { titleSlug: "two-sum", difficulty: "Easy" }, q1: { titleSlug: "sort-an-array", difficulty: "Medium" } } } });
        }
        if (listFailure) return route.fulfill({ status: 403, json: {} });
        const page = submissionPages[[null, "k1", "k2"].indexOf(body.variables.lastKey)];
        return route.fulfill({ json: { data: { submissionList: page } } });
      }
      if (url.origin === "https://leetcode.com" && url.pathname === "/progress/") {
        const page = Number(url.searchParams.get("page"));
        if (page >= 1 && page <= 4) return route.fulfill({ contentType: "text/html", body: makeProgressPage(page, changeFilter) });
        return route.abort();
      }
      if (url.origin !== settingsOrigin) return route.abort();

      // Intercept the real destination with an isolated hosted server and synthetic session.
      const headers = { ...await route.request().allHeaders(), "x-forwarded-proto": "https" };
      const response = await route.fetch({ url: `${hosted.origin}${url.pathname}${url.search}`, headers, maxRedirects: 0 });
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
    const storedCapture = () => popup.evaluate(async () => (await LeetcodeCaptureStorage.read()).capture);
    await tracker.goto(progressUrl);
    await tracker.bringToFront();
    await popup.locator("#captureBtn").evaluate((button) => button.click());
    await expect(popup.locator("#statusText")).toHaveText("Scanned 2 problems. Captured 22 submissions.", { timeout: 15_000 });
    const capture = await storedCapture();
    expect(capture.source).toBe("submission-list");
    expect(graphqlBodies.some((request) => /\bcode\b/.test(request.query))).toBe(false);
    expect(graphqlBodies.filter((request) => request.query.includes("submissionList")).map((request) => request.variables))
      .toEqual([{ offset: 0, limit: 20, lastKey: null }, { offset: 20, limit: 20, lastKey: "k1" }]);
    const sortArray = capture.history.find((entry) => entry.slug === "sort-an-array");
    expect(sortArray).toMatchObject({ coverage: "complete", difficulty: "Medium", reportedSubmissions: 20, everAccepted: true, lastAccepted: true });
    expect(sortArray.submissions[0]).toMatchObject({ id: "5003", result: "Accepted", at: "2026-12-08T18:00:00.000Z", lang: "python3" });
    const twoSum = capture.history.find((entry) => entry.slug === "two-sum");
    expect(twoSum.submissions.map((row) => [row.id, row.accepted])).toEqual([["1002", true], ["1001", null]]);

    await tracker.goto(`${settingsOrigin}/settings`);
    await expect(tracker.locator("#leetcodeImportCard")).toBeVisible();
    await tracker.bringToFront();
    await send();
    const review = tracker.locator("#leetcodeImportDialog");
    await review.getByRole("button", { name: "Save import" }).click();
    await expect.poll(storedCapture).toBeUndefined();
    expect((await readHostedState(tracker)).leetcodeImportHistory.find((entry) => entry.slug === "sort-an-array").submissions).toHaveLength(20);

    // A rescan with one new submission adds only that submission.
    submissionPages = [
      { lastKey: "k1", hasNext: true, submissions: [submission("6000", "sort-an-array", "Sort an Array", "Accepted", "2026-12-09T18:00:00Z"), ...firstList.slice(0, 19)] },
      { lastKey: "k2", hasNext: true, submissions: [firstList[19], ...secondList.slice(0, 1)] },
      { lastKey: null, hasNext: false, submissions: secondList.slice(1) },
    ];
    await tracker.goto(progressUrl);
    await tracker.bringToFront();
    await popup.locator("#captureBtn").evaluate((button) => button.click());
    await expect(popup.locator("#statusText")).toHaveText("Scanned 2 problems. Captured 23 submissions.", { timeout: 15_000 });
    await tracker.goto(`${settingsOrigin}/settings`);
    await expect(tracker.locator("#leetcodeImportCard")).toBeVisible();
    await tracker.bringToFront();
    await send();
    await expect(review).toContainText("1 new submission. 22 already saved.");
    await review.getByRole("button", { name: "Save import" }).click();
    await expect.poll(storedCapture).toBeUndefined();
    const saved = (await readHostedState(tracker)).leetcodeImportHistory;
    const ids = saved.flatMap((entry) => entry.submissions.map((row) => row.id));
    expect(ids).toHaveLength(23);
    expect(new Set(ids).size).toBe(23);

    // A broken timestamp and a shorter page must not delete earlier verified history.
    submissionPages = [{ lastKey: null, hasNext: false, submissions: [
      { ...firstList[0], timestamp: null },
      submission("7000", "sort-an-array", "Sort an Array", "Runtime Error", "2026-12-10T20:00:00Z"),
    ] }];
    await tracker.goto(progressUrl);
    await tracker.bringToFront();
    await popup.locator("#captureBtn").evaluate((button) => button.click());
    await expect(popup.locator("#statusText")).toContainText("Some details were missing");
    await tracker.goto(`${settingsOrigin}/settings`);
    await expect(tracker.locator("#leetcodeImportCard")).toBeVisible();
    await tracker.bringToFront();
    await send();
    await expect(review).toContainText("Some submission details were missing");
    await expect(review).toContainText("1 new submission. 0 already saved.");
    // The only submission this scan shares with the saved history lost its time, so it asks first.
    await expect(review.locator("#applyLeetcodeImportBtn")).toBeDisabled();
    await review.locator("#leetcodeImportMismatchConfirm").check();
    await review.getByRole("button", { name: "Save import" }).click();
    await expect.poll(storedCapture).toBeUndefined();
    const rescanned = (await readHostedState(tracker)).leetcodeImportHistory;
    const rows = rescanned.flatMap((entry) => entry.submissions);
    expect(rows).toHaveLength(24);
    expect(rows.find((row) => row.id === "5003")).toMatchObject({ result: "Accepted", lang: "python3" });
    expect(rows.find((row) => row.id === "7000")).toMatchObject({ result: "Runtime Error" });

    // When the list is unavailable, the scan falls back to reading Progress pages.
    listFailure = true;
    await tracker.goto(progressUrl.replace("page=1", "page=4"));
    await tracker.bringToFront();
    await popup.locator("#captureBtn").evaluate((button) => button.click());
    await expect(popup.locator("#statusText")).toContainText("Scanned 4 problems across 4 pages.", { timeout: 15_000 });
    expect((await storedCapture()).source).toBeUndefined();
  } finally {
    await context?.close();
    await hosted.close();
    await rm(dir, { recursive: true, force: true });
  }
});
