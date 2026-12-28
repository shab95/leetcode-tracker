const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { mkdtemp, readFile, rm } = require("node:fs/promises");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { test, expect } = require("@playwright/test");
const { startIsolatedQa } = require("../helpers/qa-server");
const { chooseEfficiency, openReflectDetails } = require("../helpers/reflect");

const root = path.resolve(__dirname, "../..");
const instanceHeader = "X-Tracker-Local-Instance";

async function freePort() {
  const listener = net.createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const { port } = listener.address();
  listener.close();
  await once(listener, "close");
  return port;
}

async function setupTracker() {
  const port = await freePort();
  const rootDir = await mkdtemp(path.join(os.tmpdir(), "tracker-personal-browser-"));
  const origin = `http://127.0.0.1:${port}`;
  let child;
  let output = "";

  async function stop() {
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      const stopped = once(child, "exit");
      child.kill();
      await stopped;
    }
    child = undefined;
  }

  async function start(profile = "first") {
    output = "";
    const folder = path.join(rootDir, profile);
    child = spawn(process.execPath, ["local-tracker.js"], {
      cwd: root,
      env: { DSA_TRACKER_HOME: folder, DSA_TRACKER_PORT: String(port) },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (data) => { output += data; });
    child.stderr.on("data", (data) => { output += data; });
    try {
      await expect.poll(async () => {
        try {
          return (await fetch(`${origin}/api/health`)).status;
        } catch {
          return 0;
        }
      }, { timeout: 5000 }).toBe(200);
      const response = await fetch(`${origin}/api/env`);
      const env = await response.json();
      expect(env).toMatchObject({ env: "personal", authRequired: false, isQa: false, storageMode: "local" });
      return { env, folder };
    } catch (error) {
      throw new Error(`Personal tracker did not start.\n${output}`, { cause: error });
    }
  }

  async function state(env) {
    const response = await fetch(`${origin}/api/state`, { headers: { [instanceHeader]: env.personalInstance } });
    expect(response.ok).toBe(true);
    return response.json();
  }

  async function close() {
    await stop();
    await rm(rootDir, { recursive: true, force: true });
  }

  return { origin, start, stop, state, close };
}

async function separateNetwork(context, origin) {
  const outbound = [];
  const apiCalls = [];
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      outbound.push(url.href);
      return route.abort();
    }
    if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) apiCalls.push(url.pathname);
    return route.continue();
  });
  return { outbound, apiCalls };
}

async function startReflection(page, note) {
  await page.getByRole("button", { name: "Begin rep", exact: true }).click();
  await page.getByRole("button", { name: "I finished the attempt" }).click();
  await page.locator('[data-v2-grade="green"]').click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await chooseEfficiency(page, "expected");
  await page.locator("#practiceV2Note").fill(note);
}

async function exportBackup(page) {
  const started = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  const download = await started;
  expect(download.suggestedFilename()).toBe("dsa-anti-forgetting-tracker.json");
  return readFile(await download.path());
}

async function restoreBackup(page, buffer, accept) {
  const prompts = [];
  const handleDialog = async (dialog) => {
    prompts.push(dialog.message());
    if (dialog.type() === "confirm" && !accept) await dialog.dismiss();
    else await dialog.accept();
  };
  page.on("dialog", handleDialog);
  try {
    // The button must open a file picker, including for keyboard users.
    const selecting = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Restore backup", exact: true }).press("Enter");
    const selected = await selecting;
    await selected.setFiles({ mimeType: "application/json", name: "tracker.json", buffer });
    await expect.poll(() => prompts).toContain("Restore this tracker backup? It will replace the data in the active local folder.");
    if (accept) await expect.poll(() => prompts).toContain("Tracker backup restored to the active local folder.");
  } finally {
    page.off("dialog", handleDialog);
  }
}

test("a private tracker starts with one rep and keeps grades and manual backups on disk", async ({ page, context }) => {
  const tracker = await setupTracker();
  try {
    const first = await tracker.start();
    const requests = await separateNetwork(context, tracker.origin);
    await page.goto(tracker.origin);
    await expect(page.getByText("Personal · Local")).toBeVisible();
    await expect(page.getByRole("button", { name: "Begin rep", exact: true })).toHaveCount(1);
    await expect(page.locator("#personalFirstVisitTip")).toContainText("Mark familiar for later review");
    await expect(page.getByRole("link", { name: "Restore a tracker backup" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Continue with Google" })).toBeHidden();

    const original = await page.locator("#practiceV2ReadyTitle").textContent();
    await page.getByRole("button", { name: "Choose another" }).click();
    await page.locator("#practiceV2SkipDialog").getByLabel("Too easy").check();
    await page.locator("#practiceV2SkipDialog").getByRole("button", { name: "Skip problem" }).click();
    await expect(page.locator("#practiceV2ReadyTitle")).not.toHaveText(original);
    const title = await page.locator("#practiceV2ReadyTitle").textContent();

    await page.getByRole("link", { name: "Restore a tracker backup" }).click();
    await expect(page.getByRole("heading", { name: "Your tracker on this computer" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Privacy & account" })).toBeHidden();
    await expect(page.getByText("Run on your own computer", { exact: true })).toBeHidden();
    await expect(page.locator("#personalProfileLocation")).toHaveText("$DSA_TRACKER_HOME");
    await expect(page.getByRole("button", { name: "How to import" })).toBeHidden();
    await expect(page.getByRole("heading", { name: "Daily practice nudge" })).toBeHidden();
    await expect(page.getByRole("heading", { name: "Leaderboard tab" })).toBeHidden();
    await expect(page.getByRole("link", { name: "Leaderboard" })).toBeHidden();
    await expect(page.getByRole("link", { name: "Pacts" })).toBeHidden();
    const beforePractice = await exportBackup(page);
    expect(JSON.parse(beforePractice).sessions).toEqual([]);

    await page.getByRole("link", { name: "Practice", exact: true }).click();
    await startReflection(page, "A synthetic local practice note");
    await page.getByRole("button", { name: "Save rep" }).click();
    await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
    const saved = await tracker.state(first.env);
    expect(saved.sessions).toHaveLength(1);
    expect(saved.sessions[0].grade).toBe("green");
    expect(JSON.parse(await readFile(path.join(first.folder, "personal-state.json"))).sessions).toEqual(saved.sessions);
    await page.reload();
    await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
    await tracker.stop();
    const restarted = await tracker.start();
    expect(restarted.env.personalInstance).not.toBe(first.env.personalInstance);
    expect(restarted.env.personalProfile).toBe(first.env.personalProfile);
    // A fresh tab after restart reads the note from the file without the original sessionStorage.
    const fresh = await context.newPage();
    await fresh.goto(`${tracker.origin}/library`);
    await fresh.getByRole("button", { name: `Open details for ${title}` }).click();
    await fresh.getByRole("tab", { name: "History" }).click();
    await expect(fresh.locator("#historyList")).toContainText("A synthetic local practice note");
    await fresh.close();

    await page.goto(`${tracker.origin}/settings`);
    await expect(page.locator("#personalSaveStatus")).toContainText("Saved on this device");
    const populated = await exportBackup(page);
    expect(JSON.parse(populated).sessions).toHaveLength(1);
    await restoreBackup(page, beforePractice, false);
    expect((await tracker.state(restarted.env)).sessions).toHaveLength(1);
    await restoreBackup(page, beforePractice, true);
    expect((await tracker.state(restarted.env)).sessions).toEqual([]);
    await restoreBackup(page, populated, true);
    expect((await tracker.state(restarted.env)).sessions).toEqual(saved.sessions);
    expect(requests.outbound).toEqual([]);
    expect([...new Set(requests.apiCalls)].sort()).toEqual(["/api/env", "/api/practice-queue", "/api/state"]);
  } finally {
    await tracker.close();
  }
});

test("same-origin folders isolate browser data and an open tab cannot save into a replacement", async ({ page }) => {
  const tracker = await setupTracker();
  const seeded = { id: "legacy-seed", title: "Legacy browser problem", difficulty: "Easy" };
  await page.addInitScript((problem) => {
    localStorage.setItem("leetcode-tracker.problems.v3", JSON.stringify([problem]));
    localStorage.setItem("leetcode-tracker.theme.v1", "dark");
    sessionStorage.setItem("leetcode-tracker.cold-workflow.v1", JSON.stringify({ owner: "local", selectedProblemId: problem.id }));
  }, seeded);
  try {
    const first = await tracker.start();
    await page.goto(tracker.origin);
    await expect(page.locator("html")).toHaveAttribute("data-theme-preference", "system");
    expect((await tracker.state(first.env)).problems).toEqual([]);
    await page.locator("#themeShortcut").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme-preference", "dark");
    await startReflection(page, "Draft belonging to the original folder");
    await tracker.stop();
    await page.getByRole("button", { name: "Save rep" }).click();
    await expect(page.locator("#saveStatus")).toContainText("Check that the local tracker is running");
    await expect(page.locator("#practiceV2Note")).toHaveValue("Draft belonging to the original folder");

    const second = await tracker.start("other");
    expect(second.env.personalProfile).not.toBe(first.env.personalProfile);
    const secondBefore = await tracker.state(second.env);
    const staleWrite = page.waitForResponse((response) => response.url().endsWith("/api/state")
      && response.request().method() === "POST");
    await page.getByRole("button", { name: "Save rep" }).click();
    const refused = await staleWrite;
    expect(refused.status()).toBe(409);
    expect((await refused.json()).code).toBe("local_instance_changed");
    expect((await refused.request().allHeaders())[instanceHeader.toLowerCase()]).toBe(first.env.personalInstance);
    await expect(page.getByRole("heading", { name: "Your local tracker restarted" })).toBeVisible();
    await expect(page.locator("#appTopbar")).toBeHidden();
    expect(await tracker.state(second.env)).toEqual(secondBefore);

    await tracker.stop();
    await page.getByRole("button", { name: "Reload tracker" }).click();
    await expect(page.locator("#personalSessionChangedStatus")).toContainText("Run node local-tracker.js");
    const secondAgain = await tracker.start("other");
    await page.getByRole("button", { name: "Reload tracker" }).click();
    await expect(page.getByRole("button", { name: "Begin rep" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme-preference", "system");
    await expect(page.locator("#practiceV2Note")).toBeHidden();
    expect((await tracker.state(secondAgain.env)).problems).toEqual([]);
    expect((await tracker.state(secondAgain.env)).sessions).toEqual([]);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("leetcode-tracker.problems.v3")))).toEqual([seeded]);

    await tracker.stop();
    const firstAgain = await tracker.start();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme-preference", "dark");
    await expect(page.locator("#practiceV2Note")).toHaveValue("Draft belonging to the original folder");
    await page.getByRole("button", { name: "Save rep" }).click();
    await expect(page.locator("#practiceV2CompleteTitle")).toBeVisible();
    expect((await tracker.state(firstAgain.env)).sessions).toHaveLength(1);
  } finally {
    await tracker.close();
  }
});

test("an unavailable personal environment stays closed and retries on a narrow phone layout", async ({ page }) => {
  const tracker = await setupTracker();
  try {
    await tracker.start();
    await page.setViewportSize({ width: 360, height: 740 });
    const apiCalls = [];
    page.on("request", (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.startsWith("/api/")) apiCalls.push(pathname);
    });
    await page.route("**/api/env", (route) => route.fulfill({
      json: { env: "prod", storageMode: "local", authRequired: false, isQa: false },
    }));
    await page.goto(tracker.origin);
    await expect(page.locator("#startupErrorMessage")).toContainText("Run node local-tracker.js");
    await expect(page.getByRole("button", { name: "Begin rep" })).toBeHidden();
    expect(apiCalls).toEqual(["/api/env"]);
    await page.unroute("**/api/env");
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("button", { name: "Begin rep" })).toBeInViewport();
    const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    expect(await noOverflow()).toBe(true);
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Your tracker on this computer" })).toBeVisible();
    await page.getByText("Stop, restart, or locate your files").click();
    await expect(page.getByText("node local-tracker.js", { exact: true })).toBeVisible();
    await page.locator("#themeShortcut").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await noOverflow()).toBe(true);
  } finally {
    await tracker.close();
  }
});

test("the legacy tracker rejects an explicit personal instance on each file endpoint", async () => {
  const qa = await startIsolatedQa();
  try {
    const before = await (await fetch(`${qa.origin}/api/state`)).json();
    for (const [endpoint, method] of [["/api/state", "GET"], ["/api/state", "POST"], ["/api/practice-queue", "PUT"]]) {
      const response = await fetch(qa.origin + endpoint, {
        method,
        headers: { [instanceHeader]: "stale-test-instance" },
      });
      expect(response.status).toBe(409);
      expect((await response.json()).code).toBe("local_instance_changed");
    }
    expect(await (await fetch(`${qa.origin}/api/state`)).json()).toEqual(before);
  } finally {
    await qa.close();
  }
});
