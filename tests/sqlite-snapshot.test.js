const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const test = require("node:test");
const { createVerifiedSnapshot } = require("../sqlite-snapshot");

test("a named SQLite snapshot is recoverable and validated on reuse", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tracker-snapshot-"));
  const source = path.join(dir, "active.sqlite");
  const destination = path.join(dir, "before-migration.sqlite");
  const db = new DatabaseSync(source);
  t.after(() => { db.close(); fs.rmSync(dir, { force: true, recursive: true }); });
  db.exec("CREATE TABLE sample (note TEXT); INSERT INTO sample VALUES ('Before migration')");
  assert.equal(createVerifiedSnapshot(db, source, destination), true);
  db.exec("UPDATE sample SET note = 'After migration'");
  assert.equal(createVerifiedSnapshot(db, source, destination), false);

  const snapshot = new DatabaseSync(destination, { readOnly: true });
  try {
    assert.equal(snapshot.prepare("SELECT note FROM sample").get().note, "Before migration");
  } finally {
    snapshot.close();
  }

  const sameFile = path.join(dir, "same-file.sqlite");
  fs.linkSync(source, sameFile);
  assert.throws(() => createVerifiedSnapshot(db, source, sameFile), /separate regular file/);
  fs.writeFileSync(destination, "incomplete test snapshot");
  assert.throws(() => createVerifiedSnapshot(db, source, destination));
  assert.equal(fs.readFileSync(destination, "utf8"), "incomplete test snapshot");
  assert.equal(fs.readdirSync(dir).some((name) => name.startsWith(".sqlite-snapshot-")), false);
});
