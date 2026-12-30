const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { copyFile, mkdir, mkdtemp, readdir, rm, symlink, writeFile } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
const emptyState = { version: 5, problems: [], sessions: [], practicePlan: { studyListScope: "auto" } };

async function copyAppFiles(from, to, extensions) {
  const entries = await readdir(from, { withFileTypes: true });
  await Promise.all(entries
    .filter((entry) => entry.isFile() && extensions.includes(path.extname(entry.name)))
    .map((entry) => copyFile(path.join(from, entry.name), path.join(to, entry.name))));
}

function startServer(checkout, extraEnv = {}) {
  const server = spawn(process.execPath, ["server.js"], {
    cwd: checkout,
    env: { TRACKER_ENV: "qa", PORT: "0", HOST: "127.0.0.1", TZ: "America/New_York", ...extraEnv },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  const collect = (data) => { output = (output + data).slice(-4000); };
  server.stdout.on("data", collect);
  server.stderr.on("data", collect);
  const origin = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`QA server timed out\n${output}`)), 5000);
    server.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    server.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`QA server exited with ${code}\n${output}`));
    });
    server.stdout.on("data", () => {
      const match = output.match(/DSA Tracker running at (http:\/\/127\.0\.0\.1:\d+)\/index\.html/);
      if (!match) return;
      clearTimeout(timer);
      resolve(match[1]);
    });
  });
  return { server, origin };
}

async function startIsolatedQa(seedState = emptyState, { env = {} } = {}) {
  const checkout = await mkdtemp(path.join(os.tmpdir(), "tracker-test-"));
  let server;
  async function close() {
    if (server && server.exitCode == null && server.signalCode == null && server.pid) {
      const exited = once(server, "exit");
      server.kill();
      await exited;
    }
    await rm(checkout, { recursive: true, force: true });
  }

  try {
    const data = path.join(checkout, "data");
    await mkdir(path.join(data, "fixtures"), { recursive: true });
    const extension = "extension/leetcode-history";
    await mkdir(path.join(checkout, extension), { recursive: true });
    await Promise.all([
      copyAppFiles(root, checkout, [".js", ".html", ".css", ".svg", ".webmanifest", ".woff2", ".py"]),
      copyAppFiles(path.join(root, "data"), data, [".js"]),
      copyFile(path.join(root, extension, "session-history.js"), path.join(checkout, extension, "session-history.js")),
      symlink(path.join(root, "node_modules"), path.join(checkout, "node_modules"), "junction"),
      writeFile(path.join(data, "fixtures", "qa-state.json"), JSON.stringify(seedState)),
    ]);
    const started = startServer(checkout, env);
    server = started.server;
    return { origin: await started.origin, close };
  } catch (error) {
    await close();
    throw error;
  }
}

module.exports = { emptyState, startIsolatedQa };
