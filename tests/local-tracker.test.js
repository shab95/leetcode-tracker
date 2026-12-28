const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const fs = require("node:fs/promises");
const http = require("node:http");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { PUBLIC_FILES } = require("../local-tracker.js");

const ROOT = path.resolve(__dirname, "..");

async function unusedPort() {
  const socket = net.createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const { port } = socket.address();
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

async function fixture(t) {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), "tracker-personal-test-"));
  const stopped = [];
  t.after(async () => {
    await Promise.all(stopped.map((stop) => stop()));
    await fs.rm(temp, { recursive: true, force: true });
  });

  function launch(port, env = {}) {
    const child = spawn(process.execPath, ["local-tracker.js"], {
      cwd: ROOT,
      env: { HOME: temp, USERPROFILE: temp, DSA_TRACKER_PORT: String(port), ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
    child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
    const exit = once(child, "close");
    const stop = async (signal = "SIGTERM") => {
      if (child.exitCode === null && child.signalCode === null) child.kill(signal);
      return exit;
    };
    stopped.push(stop);
    const origin = `http://127.0.0.1:${port}`;
    return {
      exit,
      stop,
      output: () => `${stdout}${stderr}`,
      async ready() {
        await new Promise((resolve, reject) => {
          const cancel = setTimeout(() => reject(new Error(`Personal tracker timed out: ${stdout}${stderr}`)), 5000);
          const started = () => {
            if (!stdout.includes(`Open Solve at ${origin}/`)) return;
            clearTimeout(cancel);
            resolve();
          };
          child.stdout.on("data", started);
          started();
          exit.then(([code]) => {
            clearTimeout(cancel);
            reject(new Error(`Personal tracker exited with ${code}: ${stdout}${stderr}`));
          }, reject);
        });
        const environment = await (await fetch(`${origin}/api/env`)).json();
        const headers = { "X-Tracker-Local-Instance": environment.personalInstance };
        const api = (name, options) => fetch(`${origin}/api/${name}`, {
          ...options, headers: { ...headers, ...options?.headers },
        });
        const save = (revision, title = "Two Sum", extra = {}) => api("state", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version: 5, problems: [{ id: "practice", title }], sessions: [], revision, ...extra }),
        });
        return { origin, environment, api, save };
      },
    };
  }
  return { temp, launch };
}

function requestWithHost(origin, host) {
  return new Promise((resolve, reject) => {
    http.get(`${origin}/api/env`, { headers: { Host: host } }, (response) => {
      response.resume();
      resolve(response.statusCode);
    }).on("error", reject);
  });
}

test("personal launcher serves core features and scopes access to its loopback origin", { timeout: 15_000 }, async (t) => {
  const { temp, launch } = await fixture(t);
  const started = launch(await unusedPort(), { HOST: "0.0.0.0", PORT: "5173", FEATURE_PHONE_REMINDERS: "true" });
  const { origin, environment, api } = await started.ready();
  assert.match(started.output(), /Press Ctrl\+C to stop/);
  assert.ok(started.output().includes(path.join(await fs.realpath(temp), ".dsa-tracker")));
  assert.equal(environment.env, "personal");
  assert.equal(environment.storageMode, "local");
  assert.equal(environment.personalCustomHome, false);
  assert.equal(environment.isQa, false);
  assert.equal(environment.authRequired, false);
  assert.equal(environment.features.recommendationV4, true);
  assert.equal(environment.features.recoveryLane, true);
  assert.equal(environment.features.practiceV2, true);
  assert.equal(environment.features.listProgress, true);
  assert.equal(environment.features.leetcodeImport, false);
  assert.equal(environment.features.phoneReminders, false);
  assert.equal(environment.dataDirectory, undefined);
  assert.equal(environment.releaseNotes.id, "2026-12-28-clearer-practice");
  assert.ok(environment.releaseNotes.updates.some((update) => update.title === "Save without losing your place"));
  assert.ok(!environment.releaseNotes.updates.some((update) => update.title === "Try a sample recommendation"));
  const welcome = environment.pastReleaseNotes.find((release) => release.id === "2026-12-27-solve");
  assert.match(welcome.updates.find((update) => update.title === "Keep a copy of your practice").description, /active local folder/);
  assert.ok(!welcome.updates.some((update) => update.title === "Your account and privacy"));
  assert.ok(!environment.pastReleaseNotes.some((release) => release.id === "2026-12-27-memory-example"));
  assert.ok(!environment.pastReleaseNotes.some((release) => release.id === "2026-12-28-practice-progress"));
  assert.match(environment.pastReleaseNotes.find((release) => release.id === "2026-12-26-first-practice").updates[0].description, /Auto picks a problem/);
  assert.ok(environment.pastReleaseNotes.some(({ feature }) => feature === "recommendationV4"));
  assert.doesNotMatch(JSON.stringify([environment.releaseNotes, ...environment.pastReleaseNotes]), /Chrome extension|Scan again|import from desktop Chrome/i);
  const backupNote = environment.pastReleaseNotes.flatMap((release) => release.updates).find((update) => update.title === "Safer restores");
  assert.match(backupNote.description, /replaces the data in your active local folder/);
  assert.deepEqual(await (await api("me")).json(), { authRequired: false, authenticated: true, allowed: true, user: null });

  const home = await fetch(`${origin}/settings/`);
  assert.equal(home.status, 200);
  const html = await home.text();
  assert.match(html, /<html[^>]*data-tracker-personal-shell>/i);
  assert.match(html, /rel="icon"[^>]*href="\/pwa-icon\.svg"/);
  const icon = await fetch(`${origin}/pwa-icon.svg`);
  assert.equal(icon.status, 200);
  assert.match(icon.headers.get("content-type"), /^image\/svg\+xml\b/);
  assert.equal(await icon.text(), await fs.readFile(path.join(ROOT, "pwa-icon.svg"), "utf8"));
  assert.equal(home.headers.get("cache-control"), "no-store");
  assert.match(home.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.equal((await fetch(`${origin}/app.js`)).status, 200);
  assert.equal((await fetch(`${origin}/hosted-import-history.js`)).status, 200);
  assert.ok(PUBLIC_FILES.includes("extension/leetcode-history/session-history.js"));

  for (const route of ["/api/notifications/config", "/api/leaderboard", "/api/reset-qa", "/auth/google",
    "/server.js", "/service-worker.js", "/data/tracker-state.json", "/data/fixtures/qa-state.json", "/extension/leetcode-history/manifest.json"]) {
    assert.equal((await fetch(`${origin}${route}`)).status, 404, route);
  }
  assert.equal(await requestWithHost(origin, "unexpected.test"), 403);
  assert.equal(await requestWithHost(origin, `localhost:${new URL(origin).port}`), 403);
  assert.equal((await api("state", { headers: { Origin: "https://unexpected.test" } })).status, 403);
  assert.equal((await api("state", { headers: { "Sec-Fetch-Site": "same-site" } })).status, 403);
  assert.equal((await api("env", { headers: { Origin: "null" } })).status, 403);
  const state = await (await api("state", { headers: { Origin: origin } })).json();
  assert.deepEqual(state.problems, []);
  assert.equal(state.trainingProfile.studyListScope, "auto");
  assert.equal(state.practicePlan.studyListScope, "auto");
});

test("personal revisions and profiles stay isolated when a port is reused", { timeout: 15_000 }, async (t) => {
  const { temp, launch } = await fixture(t);
  const port = await unusedPort();
  const homePath = path.join(temp, "profile-a");
  const otherPath = path.join(temp, "profile-b");
  const home = { DSA_TRACKER_HOME: homePath };
  const other = { DSA_TRACKER_HOME: otherPath };
  const first = launch(port, home);
  const initial = await first.ready();
  assert.equal(initial.environment.personalCustomHome, true);
  assert.equal((await initial.save(0)).status, 200);

  const duplicatePort = launch(port, other);
  assert.equal((await duplicatePort.exit)[0], 1);
  assert.match(duplicatePort.output(), /already in use.*DSA_TRACKER_PORT/);
  await assert.rejects(fs.access(otherPath), { code: "ENOENT" });
  const duplicateHome = launch(await unusedPort(), home);
  assert.equal((await duplicateHome.exit)[0], 1);
  assert.match(duplicateHome.output(), /data folder is already in use by process/);

  await first.stop("SIGKILL");
  const restart = launch(port, home);
  const restarted = await restart.ready();
  assert.equal(restarted.environment.personalProfile, initial.environment.personalProfile);
  assert.notEqual(restarted.environment.personalInstance, initial.environment.personalInstance);
  const staleRead = await initial.api("state");
  assert.equal(staleRead.status, 409);
  assert.equal((await staleRead.json()).code, "local_instance_changed");
  assert.equal((await initial.save(1)).status, 409);
  assert.equal((await restarted.api("state").then((response) => response.json())).revision, 1);
  assert.equal((await fs.readdir(homePath)).filter((name) => name.startsWith(".personal-lock-")).length, 1);
  await restart.stop();

  const swapped = await launch(port, other).ready();
  assert.notEqual(swapped.environment.personalProfile, restarted.environment.personalProfile);
  assert.equal((await restarted.save(0)).status, 409);
  assert.equal((await restarted.api("practice-queue", { method: "PUT" })).status, 409);
  const clean = await (await swapped.api("state")).json();
  assert.equal(clean.revision, 0);
  assert.deepEqual(clean.problems, []);
  assert.equal((await fetch(`${swapped.origin}/api/state`)).status, 409);
  assert.equal(JSON.parse(await fs.readFile(path.join(otherPath, "personal-state.json"))).revision, 0);
});

test("personal writes validate, serialize revisions, and rotate private backups", { timeout: 15_000 }, async (t) => {
  const { temp, launch } = await fixture(t);
  const home = path.join(temp, "private home");
  const { api, save } = await launch(await unusedPort(), { DSA_TRACKER_HOME: home }).ready();
  const requests = await Promise.all([save(0), save(0, "Valid Parentheses")]);
  assert.deepEqual(requests.map(({ status }) => status).sort(), [200, 409]);
  const statePath = path.join(home, "personal-state.json");
  const beforeFailure = await fs.readFile(statePath, "utf8");
  const backups = path.join(home, "backups");
  await fs.rename(backups, `${backups}-hold`);
  await fs.writeFile(backups, "temporary obstacle", { mode: 0o600 });
  assert.equal((await save(1, "Valid Anagram")).status, 500);
  assert.equal(await fs.readFile(statePath, "utf8"), beforeFailure);
  await fs.unlink(backups);
  await fs.rename(`${backups}-hold`, backups);

  const queue = {
    algorithmVersion: "readiness-v4.0", recommendationDate: "2026-12-26",
    recommendation: { problemId: "practice", title: "Two Sum" },
  };
  const putQueue = (practiceV2Queue) => api("practice-queue", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ practiceV2Queue, revision: 1 }),
  });
  assert.equal((await putQueue([])).status, 400);
  assert.equal((await putQueue(queue)).status, 200);
  const queued = await (await api("state")).json();
  assert.equal(queued.revision, 2);
  assert.equal(queued.practiceV2Queue.recommendation.title, queue.recommendation.title);
  assert.equal(queued.problems[0].title, JSON.parse(beforeFailure).problems[0].title);

  for (const [type, body, status] of [
    ["text/plain", "{}", 415], ["application/json", "{", 400], ["application/json", "x".repeat(5_000_001), 413],
  ]) {
    const response = await api("state", { method: "POST", headers: { "Content-Type": type }, body });
    assert.equal(response.status, status);
  }
  assert.equal((await save(2, "Two Sum", { revision: undefined })).status, 400);

  const userNote = path.join(backups, "keep-me.txt");
  await fs.writeFile(userNote, "Synthetic non-backup file");
  for (let revision = 2; revision < 26; revision += 1) {
    assert.equal((await save(revision)).status, 200, `revision ${revision}`);
  }
  assert.equal(JSON.parse(await fs.readFile(statePath)).revision, 26);
  const names = (await fs.readdir(backups)).filter((name) => name.endsWith(".json"));
  assert.equal(names.length, 20);
  const revisions = await Promise.all(names.map(async (name) => JSON.parse(await fs.readFile(path.join(backups, name))).revision));
  assert.deepEqual(revisions.sort((a, b) => a - b), Array.from({ length: 20 }, (_, index) => index + 7));
  assert.equal(await fs.readFile(userNote, "utf8"), "Synthetic non-backup file");
  if (typeof process.getuid === "function") {
    for (const filename of [home, backups]) assert.equal((await fs.stat(filename)).mode & 0o777, 0o700);
    for (const filename of [statePath, path.join(home, ".personal-profile"), path.join(backups, names[0])]) {
      assert.equal((await fs.stat(filename)).mode & 0o777, 0o600);
    }
  }
});

test("personal launcher rejects hosted flags and invalid or in-checkout storage", { timeout: 15_000 }, async (t) => {
  const { temp, launch } = await fixture(t);
  const home = path.join(temp, "must-not-exist");
  const port = await unusedPort();
  for (const env of [{ AUTH_REQUIRED: "true" }, { TRACKER_ENV: "qa" }, { NODE_ENV: "production" }, { SQLITE_PATH: "legacy.sqlite" }]) {
    const forbidden = launch(port, { DSA_TRACKER_HOME: home, ...env });
    assert.equal((await forbidden.exit)[0], 1);
    assert.match(forbidden.output(), /without hosted, production, or QA tracker settings/);
  }
  await assert.rejects(fs.access(home), { code: "ENOENT" });
  const devPort = launch(5173, { DSA_TRACKER_HOME: home });
  assert.equal((await devPort.exit)[0], 1);
  assert.match(devPort.output(), /reserved for development and QA/);
  const forbiddenPath = launch(port, { DSA_TRACKER_HOME: path.join(ROOT, "data", "test-home") });
  assert.equal((await forbiddenPath.exit)[0], 1);
  assert.match(forbiddenPath.output(), /must be outside the tracker app folder/);
  const corrupted = path.join(temp, "bad-data");
  await fs.mkdir(corrupted, { mode: 0o700 });
  await fs.writeFile(path.join(corrupted, "personal-state.json"), "invalid saved data", { mode: 0o600 });
  const invalidState = launch(port, { DSA_TRACKER_HOME: corrupted });
  assert.equal((await invalidState.exit)[0], 1);
  assert.match(invalidState.output(), /Could not read .*personal-state\.json/);
  assert.equal(await fs.readFile(path.join(corrupted, "personal-state.json"), "utf8"), "invalid saved data");
});


test("missing state fails closed and older snapshot restores keep recent backups", { timeout: 15_000 }, async (t) => {
  const { temp, launch } = await fixture(t);
  const home = path.join(temp, "recovery-home");
  const port = await unusedPort();
  const first = launch(port, { DSA_TRACKER_HOME: home });
  const { api, save } = await first.ready();
  const statePath = path.join(home, "personal-state.json");
  const backupDir = path.join(home, "backups");
  const profile = (await fs.readFile(path.join(home, ".personal-profile"), "utf8")).trim();
  const legacyName = `personal-state-${profile}-r0-00000000-0000-4000-8000-000000000000.json`;
  await fs.copyFile(statePath, path.join(backupDir, legacyName));
  assert.equal((await save(0, "First saved grade")).status, 200);
  let snapshots = await fs.readdir(backupDir);
  assert.ok((await Promise.all(snapshots.map(async (name) => JSON.parse(await fs.readFile(path.join(backupDir, name)))))).some((state) => state.revision === 1 && state.problems[0]?.title === "First saved grade"));
  for (let revision = 1; revision < 24; revision++) assert.equal((await save(revision, `Save ${revision}`)).status, 200);
  snapshots = await fs.readdir(backupDir);
  assert.ok(!snapshots.includes(legacyName), "legacy snapshots participate in retention");
  const states = await Promise.all(snapshots.map(async (name) => ({ name, state: JSON.parse(await fs.readFile(path.join(backupDir, name))) })));
  const older = states.find(({ state }) => state.revision === 6);
  assert.ok(older);
  await fs.unlink(statePath);
  assert.equal((await api("state")).status, 500);
  assert.equal((await save(24, "Must not overwrite")).status, 500);
  await assert.rejects(fs.access(statePath), { code: "ENOENT" });
  await first.stop();
  const missing = launch(port, { DSA_TRACKER_HOME: home });
  assert.equal((await missing.exit)[0], 1);
  assert.match(missing.output(), /Tracker state is missing/);
  await fs.copyFile(path.join(backupDir, older.name), statePath);
  const recovered = launch(port, { DSA_TRACKER_HOME: home });
  const resumed = await recovered.ready();
  assert.equal((await (await resumed.api("state")).json()).revision, 6);
  assert.equal((await resumed.save(6, "After recovery")).status, 200);
  snapshots = await fs.readdir(backupDir);
  assert.equal(snapshots.length, 20);
  const recoveredStates = await Promise.all(snapshots.map(async (name) => JSON.parse(await fs.readFile(path.join(backupDir, name)))));
  assert.ok(recoveredStates.some((state) => state.revision === 7 && state.problems[0]?.title === "After recovery"));
});


test("snapshot deduplication checks saved bytes after edits and deletion", { timeout: 15_000 }, async (t) => {
  const { temp, launch } = await fixture(t);
  const home = path.join(temp, "dedup-home");
  const { save } = await launch(await unusedPort(), { DSA_TRACKER_HOME: home }).ready();
  const backups = path.join(home, "backups");
  assert.equal((await save(0, "Original")).status, 200);
  const names = await fs.readdir(backups);
  const current = names.find((name) => name.includes("-r1-"));
  const snapshotPath = path.join(backups, current);
  const edited = JSON.parse(await fs.readFile(snapshotPath, "utf8"));
  edited.problems[0].title = "Edited copy";
  await fs.writeFile(snapshotPath, JSON.stringify(edited));
  assert.equal((await save(1, "Second")).status, 200);
  let states = await Promise.all((await fs.readdir(backups)).map(async (name) => JSON.parse(await fs.readFile(path.join(backups, name)))));
  assert.ok(states.some((state) => state.revision === 1 && state.problems[0]?.title === "Original"));
  assert.ok(states.some((state) => state.revision === 1 && state.problems[0]?.title === "Edited copy"));
  const newest = (await fs.readdir(backups)).find((name) => name.includes("-r2-"));
  await fs.unlink(path.join(backups, newest));
  assert.equal((await save(2, "Third")).status, 200);
  states = await Promise.all((await fs.readdir(backups)).map(async (name) => JSON.parse(await fs.readFile(path.join(backups, name)))));
  assert.ok(states.some((state) => state.revision === 2 && state.problems[0]?.title === "Second"));
  assert.ok(states.some((state) => state.revision === 3 && state.problems[0]?.title === "Third"));
});
