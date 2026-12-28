const { test, expect } = require("@playwright/test");
const { emptyState, startIsolatedQa } = require("../helpers/qa-server");

let qa;
test.beforeEach(async () => { qa = await startIsolatedQa(emptyState); });
test.afterEach(async () => { await qa.close(); });

for (const endpoint of ["env", "state"]) {
  test(`${endpoint} failure hides the tracker and offers retry without saving`, async ({ page }) => {
    let writes = 0;
    await page.route("**/api/state", async (route) => {
      if (route.request().method() !== "GET") writes++;
      if (endpoint === "state" && route.request().method() === "GET") return route.fulfill({ status: 503, body: "unavailable" });
      return route.continue();
    });
    if (endpoint === "env") await page.route("**/api/env", (route) => route.fulfill({ status: 503, body: "unavailable" }));
    await page.goto(`${qa.origin}/index.html`);
    await expect(page.locator("#startupError")).toBeVisible();
    await expect(page.locator("#appTopbar")).toBeHidden();
    await expect(page.locator("#dashboardView")).toBeHidden();
    expect(writes).toBe(0);
    await page.unroute(`**/api/${endpoint}`);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.locator("#dashboardQaTools")).toBeVisible();
  });
}

test("malformed configuration fails closed", async ({ page }) => {
  await page.route("**/api/env", (route) => route.fulfill({ json: { env: "prod", isQa: false } }));
  await page.goto(`${qa.origin}/index.html`);
  await expect(page.locator("#startupError")).toBeVisible();
  await expect(page.locator("#appTopbar")).toBeHidden();
});

test("legacy library preserves quoted identifiers as a single attribute", async ({ page }) => {
  await page.route("**/api/env", async (route) => {
    const response = await route.fetch();
    const env = await response.json();
    env.features.practiceV2 = false;
    await route.fulfill({ response, json: env });
  });
  await page.route("**/api/state", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const state = await response.json();
    state.problems = [{ id: 'quote " and apostrophe \'', title: "A sample problem", difficulty: "Easy", reviewHistory: [] }];
    await route.fulfill({ response, json: state });
  });
  await page.goto(`${qa.origin}/library`);
  await page.locator("#listFilter").selectOption("other");
  const button = page.locator("#problemRows button[data-edit]").first();
  await expect(button).toHaveAttribute("data-edit", 'quote " and apostrophe \'');
  expect(await button.evaluate((element) => element.attributes.length)).toBe(2);
});

test("hosted session change locks stale state and preserves account drafts", async ({ page }) => {
  let account = "alice";
  let rejectBinding = false;
  const bindings = [];
  await page.route("**/api/env", (route) => route.fulfill({ json: {
    env: "prod", isQa: false, authRequired: true, storageMode: "cloud",
    features: { practiceV2: false, friendPulse: false, phoneReminders: false, leaderboard: false },
  } }));
  await page.route("**/api/me", (route) => route.fulfill({ json: {
    authenticated: true, allowed: true, user: { id: account, email: `${account}@example.test` }, sessionBinding: `binding-${account}`,
  } }));
  await page.route("**/api/state", (route) => {
    bindings.push(route.request().headers()["x-tracker-session"]);
    if (rejectBinding) return route.fulfill({ status: 409, json: { code: "session_changed" } });
    return route.fulfill({ json: { ...emptyState, savedAt: "2026-12-01T00:00:00Z", revision: 1 } });
  });
  await page.goto(`${qa.origin}/index.html`);
  await expect(page.locator("#accountLabel")).toHaveText("alice@example.test");
  expect(bindings[0]).toBe("binding-alice");
  await page.evaluate(() => {
    openDialog();
    sessionStorage.setItem("leetcode-tracker.practice-v2-runtime.v1.alice", "alice draft");
    coldGradeDraft = { problemId: "sample", grade: "green", note: "private draft" };
  });
  rejectBinding = true;
  account = "bob";
  await page.evaluate(() => trackerFetch("/api/state", { method: "POST" }).catch(() => {}));
  await expect(page.locator("#sessionChangedView")).toBeVisible();
  await expect(page.locator("#appTopbar")).toBeHidden();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(bindings.at(-1)).toBe("binding-alice");
  rejectBinding = false;
  await page.getByRole("button", { name: "Reload tracker" }).click();
  await expect(page.locator("#accountLabel")).toHaveText("bob@example.test");
  expect(await page.evaluate(() => sessionStorage.getItem("leetcode-tracker.practice-v2-runtime.v1.alice"))).toBe("alice draft");
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem("leetcode-tracker.cold-workflow.v1.alice")).draft.note)).toBe("private draft");
  expect(bindings.at(-1)).toBe("binding-bob");
});

test("hosted bootstrap requires a session binding", async ({ page }) => {
  await page.route("**/api/env", (route) => route.fulfill({ json: { env: "prod", isQa: false, authRequired: true, storageMode: "cloud" } }));
  await page.route("**/api/me", (route) => route.fulfill({ json: { authenticated: true, allowed: true, user: { id: "alice" } } }));
  let stateRequests = 0;
  await page.route("**/api/state", (route) => { stateRequests++; return route.continue(); });
  await page.goto(`${qa.origin}/index.html`);
  await expect(page.locator("#startupError")).toBeVisible();
  expect(stateRequests).toBe(0);
});

test("custom links are labeled neutrally and credential-bearing links are rejected", async ({ page }) => {
  await page.route("**/api/state", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const state = await response.json();
    state.problems = [
      { id: "custom", title: "Custom challenge", url: "https://example.test/challenge", difficulty: "Easy", reviewHistory: [] },
      { id: "credentials", title: "Another challenge", url: "https://sample@example.test/challenge", difficulty: "Easy", reviewHistory: [] },
    ];
    await route.fulfill({ response, json: state });
  });
  await page.goto(`${qa.origin}/library`);
  await page.locator("#listFilter").selectOption("other");
  const custom = page.locator("#problemRows tr").filter({ hasText: "Custom challenge" });
  await expect(custom.getByRole("link", { name: /Open problem: Custom challenge/ })).toHaveAttribute("href", "https://example.test/challenge");
  const credentials = page.locator("#problemRows tr").filter({ hasText: "Another challenge" });
  await expect(credentials.getByRole("link")).toHaveCount(0);
});

test("denied account logout uses its binding and handles a changed session", async ({ page }) => {
  await page.route("**/api/env", (route) => route.fulfill({ json: { env: "prod", isQa: false, authRequired: true, storageMode: "cloud" } }));
  await page.route("**/api/me", (route) => route.fulfill({ json: { authenticated: true, allowed: false, user: { id: "alice", email: "alice@example.test" }, sessionBinding: "binding-alice" } }));
  let binding;
  await page.route("**/auth/logout", (route) => {
    binding = route.request().headers()["x-tracker-session"];
    return route.fulfill({ status: 409, json: { code: "session_changed" } });
  });
  await page.goto(`${qa.origin}/index.html`);
  await page.getByRole("button", { name: "Sign out" }).click();
  expect(binding).toBe("binding-alice");
  await expect(page.locator("#sessionChangedView")).toBeVisible();
});

async function mockHostedSession(page, session, features = {}) {
  await page.route("**/api/env", (route) => route.fulfill({ json: {
    env: "prod", isQa: false, authRequired: true, storageMode: "cloud", features: { practiceV2: false, ...features },
  } }));
  await page.route("**/api/me", (route) => route.fulfill({ json: session }));
}

test("a failed sign-in shows invitation guidance and an OAuth retry link", async ({ page }) => {
  await mockHostedSession(page, { authenticated: false, allowed: false, user: null });
  await page.goto(`${qa.origin}/index.html?auth=failed`);
  await expect(page.locator("#authFailureStatus")).toContainText("Google account that received your invitation");
  await expect(page.locator("#authFailureStatus")).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue with Google" })).toHaveAttribute("href", "/auth/google");
});

test("a full site tells new people so and still offers sign-in to existing accounts", async ({ page }) => {
  await mockHostedSession(page, { authenticated: false, allowed: false, user: null });
  await page.goto(`${qa.origin}/index.html?auth=full`);
  await expect(page.locator("#authFailureStatus")).toBeVisible();
  await expect(page.locator("#authFailureStatus")).toContainText("isn’t taking new accounts right now");
  await expect(page.getByRole("link", { name: "Continue with Google" })).toBeVisible();
});

test("signing in from an import keeps the scan instructions through a retry and returns to Settings", async ({ page }) => {
  const session = { authenticated: false, allowed: false, user: null };
  await mockHostedSession(page, session, { leetcodeImport: true });
  let signInSucceeds = false;
  await page.route("**/auth/google", (route) => {
    if (!signInSucceeds) return route.fulfill({ status: 302, headers: { location: "/index.html?auth=failed" } });
    Object.assign(session, {
      authenticated: true, allowed: true, user: { id: 1, email: "importer@example.test" }, sessionBinding: "importer-binding",
    });
    return route.fulfill({ status: 302, headers: { location: "/index.html" } });
  });
  await page.goto(`${qa.origin}/settings?from=leetcode-import`);
  const importHint = page.locator("#authLeetcodeImportHint");
  const signIn = page.getByRole("link", { name: "Continue with Google" });
  await expect(importHint).toContainText("Your scan is still in Chrome.");
  await expect(importHint).toBeVisible();
  await signIn.click();
  await expect(page.locator("#authFailureStatus")).toBeVisible();
  await expect(importHint).toBeVisible();
  signInSucceeds = true;
  await signIn.click();
  await expect(page).toHaveURL(`${qa.origin}/settings?from=leetcode-import`);
  await expect(page.locator("#leetcodeImportResumeHint")).toBeVisible();
  await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
  await page.getByRole("link", { name: "Practice", exact: true }).click();
  await page.reload();
  await expect(page.locator("#dashboardView")).toBeVisible();
  await expect(page).toHaveURL(`${qa.origin}/index.html`);
});

test("a local tracker ignores extension captures even if the feature flag is present", async ({ page }) => {
  await page.route("**/api/env", async (route) => {
    const response = await route.fetch();
    const env = await response.json();
    expect(env.features.leetcodeImport).toBe(false);
    await route.fulfill({ response, json: { ...env, features: { ...env.features, leetcodeImport: true } } });
  });
  await page.goto(`${qa.origin}/settings`);
  await expect(page.locator("#dataManagementView")).toBeVisible();
  await page.evaluate(async () => {
    window.postMessage({
      source: "leetcode-progress-extension",
      type: "LEETCODE_PROGRESS_CAPTURED",
      history: [{ slug: "two-sum", title: "Two Sum" }],
    }, window.location.origin);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await expect(page.locator("#leetcodeImportCard")).toBeHidden();
  await expect(page.locator("#leetcodeImportDialog")).toBeHidden();
});

test("a delayed background refresh cannot replace an editor's base revision", async ({ page }) => {
  await mockHostedSession(page, { authenticated: true, allowed: true, user: { id: 1, email: "editor@example.test" }, sessionBinding: "editor-binding" });
  const oldProblem = { id: "editable", title: "Editable Problem", notes: "Initial note" };
  const initialState = { ...emptyState, problems: [oldProblem], revision: 1, savedAt: "2026-12-01T00:00:00Z" };
  const refreshStarted = Promise.withResolvers();
  const releaseRefresh = Promise.withResolvers();
  let holdRefresh = false;
  let savedRevision;
  await page.route("**/api/state", async (route) => {
    if (route.request().method() === "POST") {
      savedRevision = route.request().postDataJSON().revision;
      await route.fulfill({ status: 409, json: { currentRevision: 2 } });
      return;
    }
    if (holdRefresh) {
      refreshStarted.resolve();
      await releaseRefresh.promise;
      await route.fulfill({ json: { ...initialState, revision: 2, problems: [{ ...oldProblem, notes: "A note from another tab" }] } });
      return;
    }
    await route.fulfill({ json: initialState });
  });
  await page.goto(`${qa.origin}/library`);
  await page.locator("#listFilter").selectOption("other");
  const edit = page.getByRole("button", { name: "Edit Editable Problem" });
  await expect(edit).toBeVisible();
  holdRefresh = true;
  const refreshing = page.evaluate(() => {
    lastRemoteStateRefreshAt = 0;
    return refreshHostedStateIfIdle();
  });
  try {
    await refreshStarted.promise;
    await edit.click();
    await expect(page.locator("#notesInput")).toHaveValue("Initial note");
  } finally {
    releaseRefresh.resolve();
    await refreshing;
  }
  await page.locator("#notesInput").fill("My edit");
  await page.locator("#problemForm button[type='submit']").click();
  await expect.poll(() => savedRevision).toBe(1);
  await expect(page.locator("#problemDialog")).toBeVisible();
  await expect(page.locator("#problemDialogStatus")).toBeVisible();
  await expect(page.locator("#problemDialogStatus")).toContainText("Reload before saving this problem");
  await expect(page.locator("#notesInput")).toHaveValue("My edit");
});

test("a new extension capture stays available while the previous capture is saved", async ({ page, request }) => {
  await mockHostedSession(page, {
    authenticated: true, allowed: true, user: { id: 1, email: "importer@example.test" }, sessionBinding: "importer-binding",
  }, { leetcodeImport: true });
  const saving = Promise.withResolvers();
  const releaseSave = Promise.withResolvers();
  await page.route("**/api/state", async (route) => {
    if (route.request().method() === "POST") {
      saving.resolve();
      await releaseSave.promise;
    }
    await route.continue();
  });
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto(`${qa.origin}/settings/`);
  await expect(page.locator("#leetcodeImportCard")).toHaveAttribute("data-ready", "true");
  await page.evaluate(() => {
    window.importAcknowledgments = [];
    window.addEventListener("message", (event) => {
      if (event.data?.type === "LEETCODE_PROGRESS_APPLIED") window.importAcknowledgments.push(event.data.captureId);
    });
  });
  const send = (captureId, title) => page.evaluate(({ captureId, title }) => window.postMessage({
    source: "leetcode-progress-extension",
    type: "LEETCODE_PROGRESS_CAPTURED",
    captureId,
    history: [{
      title,
      slug: title.toLowerCase().replaceAll(" ", "-"),
      lastSubmitted: "2026-12-01",
      lastAccepted: true,
      reportedSubmissions: 1,
    }],
  }, window.location.origin), { captureId, title });
  await send("capture-a", "First imported problem");
  const dialog = page.locator("#leetcodeImportDialog");
  await expect(dialog.getByText("First imported problem")).toBeVisible();
  await dialog.getByRole("button", { name: "Save import" }).click();
  try {
    await saving.promise;
    await send("capture-b", "Second imported problem");
    await expect(dialog.getByText("Second imported problem")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Saving…" })).toBeDisabled();
  } finally {
    releaseSave.resolve();
  }
  await expect.poll(() => page.evaluate(() => window.importAcknowledgments)).toEqual(["capture-a"]);
  await expect(dialog.getByText("Second imported problem")).toBeVisible();
  const state = await (await request.get(`${qa.origin}/api/state`)).json();
  expect(state.leetcodeImportHistory.map((problem) => problem.title)).toEqual(["First imported problem"]);
  expect(state.problems).toEqual([]);
  // The second capture shares nothing with the first, so it asks before saving.
  await dialog.locator("#leetcodeImportMismatchConfirm").check();
  await dialog.getByRole("button", { name: "Save import" }).click();
  await expect.poll(() => page.evaluate(() => window.importAcknowledgments)).toEqual(["capture-a", "capture-b"]);
});
