const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

function verifySnapshot(snapshotPath, source) {
  const file = fs.lstatSync(snapshotPath, { throwIfNoEntry: false });
  if (!file) return false;
  if (!file.isFile() || file.size === 0 || (file.dev === source.dev && file.ino === source.ino)) {
    throw new Error("SQLite snapshot must be a separate regular file");
  }

  const snapshot = new DatabaseSync(snapshotPath, { readOnly: true });
  try {
    const checks = snapshot.prepare("PRAGMA integrity_check").all();
    if (checks.length !== 1 || checks[0].integrity_check !== "ok") {
      throw new Error("SQLite snapshot failed integrity check");
    }
  } finally {
    snapshot.close();
  }
  return true;
}

function createVerifiedSnapshot(database, sourcePath, snapshotPath) {
  const source = fs.statSync(sourcePath);
  if (verifySnapshot(snapshotPath, source)) return false;

  const stagingDir = fs.mkdtempSync(path.join(path.dirname(snapshotPath), ".sqlite-snapshot-"));
  try {
    const stagingPath = path.join(stagingDir, "snapshot.sqlite");
    database.prepare("VACUUM INTO ?").run(stagingPath);
    fs.chmodSync(stagingPath, 0o600);
    verifySnapshot(stagingPath, source);
    try {
      // Publish the verified file atomically, without replacing another process's snapshot.
      fs.linkSync(stagingPath, snapshotPath);
      return true;
    } catch (error) {
      if (error.code !== "EEXIST" || !verifySnapshot(snapshotPath, source)) throw error;
      return false;
    }
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}

module.exports = { createVerifiedSnapshot };
