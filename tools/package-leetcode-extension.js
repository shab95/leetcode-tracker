const { execFileSync } = require("node:child_process");
const { mkdtempSync, readFileSync, readdirSync, renameSync, rmSync } = require("node:fs");
const path = require("node:path");

const extensionDir = path.resolve(__dirname, "../extension/leetcode-history");
const manifest = JSON.parse(readFileSync(path.join(extensionDir, "manifest.json"), "utf8"));
const archiveName = `leetcode-history-${manifest.version}.zip`;
const archiveDir = path.dirname(extensionDir);
const stagingDir = mkdtempSync(path.join(archiveDir, ".extension-package-"));
const files = [
  "LICENSE", "README.md", "capture-storage.js", "capture-worker.js", "manifest.json",
  "popup.html", "popup.js", "progress-page.js", "session-history.js", "submission-api.js", "tracker-bridge.js",
  ...readdirSync(path.join(extensionDir, "icons")).filter((file) => file.endsWith(".png")).sort().map((file) => `icons/${file}`),
];

try {
  const stagedArchive = path.join(stagingDir, archiveName);
  execFileSync("zip", ["-X", "-q", stagedArchive, ...files], { cwd: extensionDir });
  renameSync(stagedArchive, path.join(archiveDir, archiveName));
  console.log(`Built extension/${archiveName}`);
} finally {
  rmSync(stagingDir, { recursive: true, force: true });
}
