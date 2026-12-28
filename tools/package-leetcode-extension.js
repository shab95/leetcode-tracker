// Builds the Chrome Web Store package, or with --qa a side-loadable QA build.
//
//   npm run package:extension            -> extension/leetcode-history-<version>.zip (Web Store)
//   npm run package:extension:qa         -> extension/qa-build/leetcode-history-<version>-qa/ (Load unpacked)
//   node tools/package-leetcode-extension.js --qa https://other-host.up.railway.app
//
// The QA build is never uploaded to the Web Store: it rewrites the tracker origin to the QA
// environment, marks the name "(QA)" and is written to a git-ignored folder.
const { execFileSync } = require("node:child_process");
const { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } = require("node:fs");
const path = require("node:path");

const PROD_ORIGIN = "https://leetcode-tracker-production-4cb5.up.railway.app";
const DEFAULT_QA_ORIGIN = "https://leetcode-tracker-qa.up.railway.app";
const ORIGIN_FILES = ["manifest.json", "popup.js", "capture-worker.js"];

// The in-app editor needs standing access to leetcode.com, so it stays out of the Web Store package until it is approved.
const EDITOR_FILES = ["solve-bridge.js", "solve-requests.js", "solve-worker.js"];
const EDITOR_ORIGIN_FILE = "solve-worker.js";

const editorDir = path.resolve(__dirname, "../extension/solve-editor");
const extensionDir = path.resolve(__dirname, "../extension/leetcode-history");
const archiveDir = path.dirname(extensionDir);
const manifest = JSON.parse(readFileSync(path.join(extensionDir, "manifest.json"), "utf8"));
const files = [
  "LICENSE", "README.md", "capture-storage.js", "capture-worker.js", "manifest.json",
  "popup.html", "popup.js", "progress-page.js", "session-history.js", "submission-api.js", "tracker-bridge.js",
  ...readdirSync(path.join(extensionDir, "icons")).filter((file) => file.endsWith(".png")).sort().map((file) => `icons/${file}`),
];

function assertOnlyProdOrigin(dir) {
  for (const file of files.filter((name) => name.endsWith(".js") || name.endsWith(".json"))) {
    const text = readFileSync(path.join(dir, file), "utf8");
    const origins = text.match(/https:\/\/[a-z0-9.-]+\.up\.railway\.app/g) || [];
    const stray = origins.filter((origin) => origin !== PROD_ORIGIN);
    if (stray.length) throw new Error(`${file} points at ${stray[0]}; the Web Store package must only use ${PROD_ORIGIN}.`);
  }
  for (const file of ORIGIN_FILES) {
    if (!readFileSync(path.join(dir, file), "utf8").includes(PROD_ORIGIN)) {
      throw new Error(`${file} no longer contains ${PROD_ORIGIN}; update PROD_ORIGIN in this script.`);
    }
  }
}

function buildStorePackage() {
  assertOnlyProdOrigin(extensionDir);
  const archiveName = `leetcode-history-${manifest.version}.zip`;
  const stagingDir = mkdtempSync(path.join(archiveDir, ".extension-package-"));
  try {
    const stagedArchive = path.join(stagingDir, archiveName);
    execFileSync("zip", ["-X", "-q", stagedArchive, ...files], { cwd: extensionDir });
    renameSync(stagedArchive, path.join(archiveDir, archiveName));
    console.log(`Built extension/${archiveName}`);
  } finally {
    rmSync(stagingDir, { recursive: true, force: true });
  }
}

function buildQaPackage(qaOrigin, outDir) {
  const origin = new URL(qaOrigin);
  if (origin.protocol !== "https:" || origin.pathname !== "/" || origin.search || origin.username) {
    throw new Error("The QA origin must be a bare https:// origin.");
  }
  if (origin.origin === PROD_ORIGIN) throw new Error("The QA origin must not be the production tracker.");
  assertOnlyProdOrigin(extensionDir);

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  for (const file of files) cpSync(path.join(extensionDir, file), path.join(outDir, file));
  for (const file of EDITOR_FILES) cpSync(path.join(editorDir, file), path.join(outDir, file));
  const workerPath = path.join(outDir, "capture-worker.js");
  writeFileSync(workerPath, `${readFileSync(workerPath, "utf8")}\nimportScripts("solve-worker.js");\n`);

  const originFiles = [...ORIGIN_FILES, EDITOR_ORIGIN_FILE];
  for (const file of originFiles) {
    const target = path.join(outDir, file);
    writeFileSync(target, readFileSync(target, "utf8").split(PROD_ORIGIN).join(origin.origin));
  }
  const qaManifestPath = path.join(outDir, "manifest.json");
  const qaManifest = JSON.parse(readFileSync(qaManifestPath, "utf8"));
  qaManifest.name = `${qaManifest.name} (QA)`;
  qaManifest.action.default_title = `${qaManifest.action.default_title} (QA)`;
  qaManifest.host_permissions.push("https://leetcode.com/*");
  qaManifest.content_scripts[0].js.push("solve-bridge.js");
  qaManifest.version_name = `${qaManifest.version} QA`;
  writeFileSync(qaManifestPath, `${JSON.stringify(qaManifest, null, 2)}\n`);

  const leftover = originFiles.filter((file) => readFileSync(path.join(outDir, file), "utf8").includes(PROD_ORIGIN));
  if (leftover.length) throw new Error(`QA build still points at production in ${leftover.join(", ")}.`);
  console.log(`Built ${path.relative(process.cwd(), outDir)} for ${origin.origin}`);
  console.log("Load it in Chrome: chrome://extensions > Developer mode > Load unpacked.");
}

const qaIndex = process.argv.indexOf("--qa");
if (qaIndex === -1) {
  buildStorePackage();
} else {
  const next = process.argv[qaIndex + 1];
  const outIndex = process.argv.indexOf("--out");
  buildQaPackage(
    next && !next.startsWith("--") ? next : DEFAULT_QA_ORIGIN,
    outIndex === -1 ? path.join(archiveDir, "qa-build", `leetcode-history-${manifest.version}-qa`) : path.resolve(process.argv[outIndex + 1]),
  );
}
