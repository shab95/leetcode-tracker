const { createHash, randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { openPersonalStore, MAX_STATE_BYTES } = require("./local-tracker-store.js");
const { isPlainObject, validatePracticeQueue, validateRevision, validateTrackerState } = require("./server-input-validation.js");
const { STATE_VERSION } = require("./state-v5.js");
const { loadStudyCatalog } = require("./study-catalog.js");
const RELEASE_NOTES = require("./release-notes.js");

const HOST = "127.0.0.1";
const DEFAULT_PORT = 5175;
const INSTANCE_HEADER = "x-tracker-local-instance";
const PUBLIC_FILES = Object.freeze([
  "index.html",
  "app.js",
  "styles.css",
  "themes.js",
  "new-user.css",
  "new-user.js",
  "solve-landing.css",
  "solve-landing.js",
  "manifest.webmanifest",
  "pwa-icon.svg",
  "state-v4.js",
  "state-v5.js",
  "catalog-memberships.js",
  "hard-learning-paths.js",
  "recommendation-engine.js",
  "practice-v2-workflow.js",
  "practice-ready-layout.js",
  "milestone-celebrations.js",
  "data/blind-75.js",
  "data/neetcode-150.js",
  "data/neetcode-250.js",
  "data/leetcode-catalog.js",
  "data/approach-ladders.js",
  "data/problem-kinds.js",
  "data/practice-patterns.js",
  "data/catalog-review.js",
  "extension/leetcode-history/session-history.js",
  "hosted-import-history.js",
]);
const PUBLIC_PATHS = new Set(PUBLIC_FILES.map((filename) => `/${filename}`));
const APP_ROUTES = new Set([
  "/", "/index.html", "/library", "/memory", "/diagnostics", "/settings", "/changelog", "/data-management",
]);
const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};
const FEATURES = Object.freeze({
  friendPulse: false,
  leetcodeImport: false,
  leetcodeImportWebStore: false,
  memoryChecks: false,
  phoneReminders: false,
  practiceV2: true,
  practiceV2Shadow: false,
  recommendationV2: true,
  recommendationV22: true,
  recommendationV22Shadow: false,
  recommendationV3: true,
  recommendationV4: true,
  reviewedOutsidePicks: false,
  followUpRules: false,
  practiceFocus: true,
  listProgress: true,
  recoveryLane: true,
});

function readConfig(env) {
  const trackerEnv = String(env.TRACKER_ENV || "").trim().toLowerCase();
  const authRequired = String(env.AUTH_REQUIRED || "").trim().toLowerCase();
  const nodeEnv = String(env.NODE_ENV || "").trim().toLowerCase();
  if ((trackerEnv && trackerEnv !== "personal") || (authRequired && authRequired !== "false") ||
      nodeEnv === "production" || env.SQLITE_PATH || env.SQLITE_STARTUP_SNAPSHOT) {
    throw new Error("Personal mode requires a shell without hosted, production, or QA tracker settings");
  }
  const portValue = env.DSA_TRACKER_PORT || String(DEFAULT_PORT);
  const port = Number(portValue);
  if (!/^[0-9]+$/.test(portValue) || port < 1 || port > 65535 || port === 5173 || port === 5174) {
    throw new Error("DSA_TRACKER_PORT must be a port from 1 to 65535. Ports 5173 and 5174 are reserved for development and QA");
  }
  return {
    port,
    personalCustomHome: Boolean(env.DSA_TRACKER_HOME),
    directory: path.resolve(env.DSA_TRACKER_HOME || path.join(os.homedir(), ".dsa-tracker")),
  };
}

function send(response, status, body, type = "application/json; charset=utf-8") {
  response.writeHead(status, { "Content-Type": type });
  response.end(type.startsWith("application/json") ? JSON.stringify(body) : body);
}

function reject(status, message) {
  throw Object.assign(new Error(message), { status });
}

async function readJson(request) {
  const type = String(request.headers["content-type"] || "").trim();
  const encoding = request.headers["content-encoding"] || "identity";
  if (!/^application\/json(?:\s*;\s*charset\s*=\s*"?utf-8"?)?$/i.test(type) || encoding.toLowerCase() !== "identity") {
    reject(415, "Send an uncompressed UTF-8 application/json request body");
  }
  if (Number(request.headers["content-length"]) > MAX_STATE_BYTES) reject(413, "Request body is too large");
  let bytes = 0;
  const chunks = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > MAX_STATE_BYTES) reject(413, "Request body is too large");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, bytes)));
  } catch {
    reject(400, "Invalid JSON request body");
  }
}

function buildContentPolicy(html) {
  const scriptHashes = [...html.matchAll(/<script(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi)].map(([, script]) => {
    const hash = createHash("sha256").update(script.replace(/\r\n?/g, "\n")).digest("base64");
    return `'sha256-${hash}'`;
  });
  return [
    "default-src 'self'", "base-uri 'self'", "object-src 'none'", `script-src 'self' ${scriptHashes.join(" ")}`,
    "script-src-attr 'none'", "style-src 'self'", "style-src-attr 'unsafe-inline'", "img-src 'self' data:",
    "form-action 'self'", "frame-ancestors 'none'", "worker-src 'none'",
  ].join("; ");
}

async function serveAsset(response, pathname, appRoot, html) {
  if (APP_ROUTES.has(pathname.replace(/\/$/, "") || "/")) {
    send(response, 200, html, MIME_TYPES[".html"]);
    return;
  }
  if (!PUBLIC_PATHS.has(pathname)) reject(404, "Not found");
  const filename = path.join(appRoot, pathname);
  try {
    if (await fs.realpath(filename) !== filename || !(await fs.lstat(filename)).isFile()) reject(404, "Not found");
    send(response, 200, await fs.readFile(filename), MIME_TYPES[path.extname(filename)]);
  } catch (error) {
    if (error.code === "ENOENT") reject(404, "Not found");
    throw error;
  }
}

function visibleReleaseNotes() {
  return RELEASE_NOTES.filter((release) => !release.feature || FEATURES[release.feature])
    .map((release) => ({
      ...release,
      updates: release.updates.filter((update) => update.personalNote !== false)
        .map((update) => ({ ...update, description: update.personalNote || update.description })),
    })).filter((release) => release.updates.length);
}

async function handleRequest(request, response, runtime, authority, origin) {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  if (request.headers.host !== authority || request.headersDistinct.host.length !== 1) reject(403, "Unexpected host");
  if (!request.url.startsWith("/") || request.url.startsWith("//")) reject(400, "Invalid request path");
  if (request.headers.origin !== undefined && request.headers.origin !== origin) reject(403, "Cross-origin request rejected");
  if (!runtime) reject(503, "Local tracker is starting");

  const { store, personalEnv, appRoot, html, contentPolicy } = runtime;
  response.setHeader("Content-Security-Policy", contentPolicy);
  const url = new URL(request.url, origin);
  if (url.origin !== origin) reject(400, "Invalid request path");
  const { pathname } = url;
  const method = request.method;
  if (!pathname.startsWith("/api/")) {
    if (method !== "GET" && method !== "HEAD") reject(404, "Not found");
    await serveAsset(response, pathname, appRoot, html);
    return;
  }

  const fetchSite = request.headers["sec-fetch-site"];
  if (fetchSite !== undefined && !["same-origin", "none"].includes(fetchSite)) reject(403, "Cross-origin request rejected");
  if (method === "GET" && pathname === "/api/health") return send(response, 200, { ok: true });
  if (method === "GET" && pathname === "/api/env") return send(response, 200, personalEnv);
  if (method === "GET" && pathname === "/api/me") {
    return send(response, 200, { authRequired: false, authenticated: true, allowed: true, user: null });
  }

  const stateRead = method === "GET" && pathname === "/api/state";
  const stateWrite = method === "POST" && pathname === "/api/state";
  const queueWrite = method === "PUT" && pathname === "/api/practice-queue";
  if (!stateRead && !stateWrite && !queueWrite) reject(404, "Not found");
  if (request.headers[INSTANCE_HEADER] !== personalEnv.personalInstance) {
    return send(response, 409, {
      code: "local_instance_changed",
      error: "The local tracker was restarted. Reload this tab before continuing.",
    });
  }
  if (stateRead) return send(response, 200, await store.getState());

  const body = await readJson(request);
  if (!isPlainObject(body)) reject(400, "Invalid tracker write");
  const revision = validateRevision(body.revision, { required: true });
  if (!revision.ok) reject(400, revision.error);
  const validation = queueWrite ? validatePracticeQueue(body.practiceV2Queue) : validateTrackerState(body, STATE_VERSION);
  if (!validation.ok) reject(400, validation.error);
  const payload = queueWrite ? { revision: body.revision, practiceV2Queue: body.practiceV2Queue ?? null } : body;
  const result = await store.save(payload, { queueOnly: queueWrite });
  return send(response, result.status, result.body);
}

async function main() {
  const config = readConfig(process.env);
  const authority = `${HOST}:${config.port}`;
  const origin = `http://${authority}`;
  let runtime;
  const server = http.createServer({ headersTimeout: 10_000, requestTimeout: 30_000 }, (request, response) => {
    handleRequest(request, response, runtime, authority, origin).catch((error) => {
      request.resume();
      if (response.destroyed) return;
      if (error.status) {
        send(response, error.status, { error: error.message });
        return;
      }
      console.error("Personal tracker request failed.", error.message);
      send(response, 500, { error: "Could not access the local tracker data. Check the tracker terminal for details." });
    });
  });

  try {
    await new Promise((resolve, rejectListen) => {
      server.once("error", rejectListen);
      server.listen(config.port, HOST, () => {
        server.removeListener("error", rejectListen);
        resolve();
      });
    });
  } catch (error) {
    if (error.code === "EADDRINUSE") {
      throw new Error(`${origin} is already in use. Stop the other app or choose a port with DSA_TRACKER_PORT`);
    }
    throw error;
  }

  try {
    const appRoot = await fs.realpath(__dirname);
    const html = (await fs.readFile(path.join(appRoot, "index.html"), "utf8")).replace(/<html\b[^>]*>/i, (tag) => `${tag.slice(0, -1)} data-tracker-personal-shell>`);
    const contentPolicy = buildContentPolicy(html);
    const [releaseNotes = null, ...pastReleaseNotes] = visibleReleaseNotes();
    const store = await openPersonalStore(config.directory, appRoot, loadStudyCatalog());
    runtime = {
      appRoot, html, contentPolicy, store,
      personalEnv: {
        env: "personal",
        isQa: false,
        authRequired: false,
        storageMode: "local",
        personalCustomHome: config.personalCustomHome,
        personalProfile: store.profile,
        personalInstance: randomUUID(),
        features: FEATURES,
        releaseNotes,
        pastReleaseNotes,
      },
    };
  } catch (error) {
    server.close();
    throw error;
  }

  const stop = () => {
    server.close(() => runtime.store.close().catch((error) => console.warn("Could not remove the local tracker lock.", error.message)));
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  console.log(`Open Solve at ${origin}/`);
  console.log(`Data folder: ${runtime.store.directory}`);
  console.log("Keep this terminal open while practicing. Press Ctrl+C to stop.");
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Could not start Solve. ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { PUBLIC_FILES };
