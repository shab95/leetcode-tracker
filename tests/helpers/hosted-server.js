const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { copyFile, mkdir, mkdtemp, readdir, rm, symlink, writeFile } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const signature = require("cookie-signature");

const root = path.resolve(__dirname, "../..");
const testSessionSecret = "synthetic-test-session-secret-not-for-production-2026";
const defaultAppOrigin = "https://tracker.test";

async function copyAppFiles(from, to, extensions) {
  const entries = await readdir(from, { withFileTypes: true });
  await Promise.all(entries
    .filter((entry) => entry.isFile() && extensions.includes(path.extname(entry.name)))
    .map((entry) => copyFile(path.join(from, entry.name), path.join(to, entry.name))));
}

function startServer(checkout, env) {
  const server = spawn(process.execPath, ["server.js"], {
    cwd: checkout,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  const collect = (data) => { output = (output + data).slice(-6000); };
  server.stdout.on("data", collect);
  server.stderr.on("data", collect);
  const address = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Hosted test server timed out\n${output}`)), 7000);
    server.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    server.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Hosted test server exited with ${code}\n${output}`));
    });
    server.stdout.on("data", () => {
      const match = output.match(/DSA Tracker running at http:\/\/127\.0\.0\.1:(\d+)\/index\.html/);
      if (!match) return;
      clearTimeout(timer);
      resolve(`http://127.0.0.1:${match[1]}`);
    });
  });
  return { server, address };
}

async function startIsolatedHosted({ allowedEmails = "invited@example.test", phoneReminders = false, appOrigin = defaultAppOrigin,
  leetcodeImport = true, importQA = false, recommendationV4 = importQA, practiceV2 = true, memoryChecks = false,
  localTrackerDownload = false, omitLocalPackageAsset = false, publicSignup = false, publicSignupQa = false, mockGoogle = false, recoveryEnabled = false, maxPublicAccounts, extraEnv = {} } = {}) {
  const checkout = await mkdtemp(path.join(os.tmpdir(), "tracker-hosted-test-"));
  const sqlitePath = path.join(checkout, "hosted-test.sqlite");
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
    await Promise.all([
      mkdir(path.join(checkout, "data"), { recursive: true }),
      mkdir(path.join(checkout, "extension/leetcode-history"), { recursive: true }),
    ]);
    await Promise.all([
      copyAppFiles(root, checkout, [".js", ".html", ".css", ".svg", ".webmanifest", ".woff2", ".py"]),
      copyAppFiles(path.join(root, "data"), path.join(checkout, "data"), [".js"]),
      copyFile(path.join(root, "extension/leetcode-history/session-history.js"), path.join(checkout, "extension/leetcode-history/session-history.js")),
      copyFile(path.join(root, "extension/leetcode-history-0.4.9.zip"), path.join(checkout, "extension/leetcode-history-0.4.9.zip")),
      symlink(path.join(root, "node_modules"), path.join(checkout, "node_modules"), "junction"),
    ]);
    if (localTrackerDownload) {
      await Promise.all([
        mkdir(path.join(checkout, "tools"), { recursive: true }),
        mkdir(path.join(checkout, "local-preview"), { recursive: true }),
      ]);
      await Promise.all([
        copyFile(path.join(root, "tools/package-local.js"), path.join(checkout, "tools/package-local.js")),
        copyFile(path.join(root, "extension/leetcode-history/LICENSE"), path.join(checkout, "extension/leetcode-history/LICENSE")),
        ...(!omitLocalPackageAsset ? [copyFile(path.join(root, "local-preview/START-HERE.txt"), path.join(checkout, "local-preview/START-HERE.txt"))] : []),
      ]);
    }
    if (mockGoogle) await writeFile(path.join(checkout, "mock-google.js"), `
      const OAuth2 = require("oauth").OAuth2;
      OAuth2.prototype.getOAuthAccessToken = function(code, params, cb) { cb(null, code, "", {}); };
      require("passport-google-oauth20").Strategy.prototype.userProfile = function(code, cb) {
        const verified = !code.startsWith("unverified-");
        cb(null, { id: code, displayName: "Synthetic", emails: [{value: code + "@example.test", verified}] });
      };
    `);
    const env = {
      PATH: process.env.PATH || "",
      ...(mockGoogle ? { NODE_OPTIONS: "--require " + path.join(checkout, "mock-google.js") } : {}),
      RECOVERY_ENABLED: String(recoveryEnabled),
      PUBLIC_SIGNUP_ENABLED: String(publicSignup),
      ...(maxPublicAccounts === undefined ? {} : { MAX_PUBLIC_ACCOUNTS: String(maxPublicAccounts) }),
      PUBLIC_SIGNUP_QA_ENABLED: String(publicSignupQa),
      TZ: "UTC",
      TRACKER_ENV: importQA ? "qa" : "prod",
      AUTH_REQUIRED: "true",
      NODE_ENV: "production",
      PORT: "0",
      HOST: "127.0.0.1",
      GOOGLE_CLIENT_ID: "synthetic-client-id.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "synthetic-client-secret-not-real",
      GOOGLE_CALLBACK_URL: new URL("/auth/google/callback", appOrigin).href,
      SESSION_SECRET: testSessionSecret,
      ALLOWED_EMAILS: allowedEmails,
      SQLITE_PATH: sqlitePath,
      FEATURE_LEETCODE_IMPORT: String(leetcodeImport),
      FEATURE_RECOMMENDATION_V4: String(recommendationV4),
      FEATURE_PRACTICE_V2: String(practiceV2),
      FEATURE_MEMORY_CHECKS: String(memoryChecks),
      FEATURE_PHONE_REMINDERS: String(phoneReminders),
      LOCAL_TRACKER_DOWNLOAD_ENABLED: String(localTrackerDownload),
      ...extraEnv,
    };
    const started = startServer(checkout, env);
    server = started.server;
    const origin = await started.address;

    async function createSession({
      id,
      email = "invited@example.test",
      isAllowed = true,
      name = "Synthetic User",
    } = {}) {
      const userId = id ?? Math.floor(Math.random() * 1_000_000_000) + 1;
      const now = new Date().toISOString();
      const sessionId = `synthetic-${cryptoRandomId()}`;
      const expires = Date.now() + 1000 * 60 * 60;
      const sessionData = {
        cookie: {
          originalMaxAge: 1000 * 60 * 60,
          expires: new Date(expires).toISOString(),
          secure: true,
          httpOnly: true,
          sameSite: "lax",
          path: "/",
        },
        passport: { user: userId },
      };
      const database = new DatabaseSync(sqlitePath);
      try {
        database.prepare(`
          INSERT INTO users (id, google_sub, email, name, picture_url, is_allowed, created_at, last_login_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(userId, `synthetic-google-${userId}`, email, name, "", isAllowed ? 1 : 0, now, now);
        database.prepare("INSERT INTO sessions (sid, sess, expires) VALUES (?, ?, ?)")
          .run(sessionId, JSON.stringify(sessionData), expires);
      } finally {
        database.close();
      }
      const signed = signature.sign(sessionId, testSessionSecret);
      return {
        userId,
        sessionId,
        cookie: `dsa_tracker.sid=${encodeURIComponent(`s:${signed}`)}`,
      };
    }

    async function stop(signal = "SIGTERM") {
      const exited = once(server, "exit");
      server.kill(signal);
      const [code, signalCode] = await exited;
      return { code, signal: signalCode };
    }

    return {
      origin,
      appOrigin,
      stop,
      sqlitePath,
      sessionSecret: testSessionSecret,
      createSession,
      close,
    };
  } catch (error) {
    await close();
    throw error;
  }
}

function cryptoRandomId() {
  return require("node:crypto").randomUUID();
}

module.exports = { startIsolatedHosted };
