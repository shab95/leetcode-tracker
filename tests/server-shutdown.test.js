const assert = require("node:assert/strict");
const { existsSync } = require("node:fs");
const { test } = require("node:test");
const { startIsolatedHosted } = require("./helpers/hosted-server");

// Railway sends SIGTERM on every redeploy and when the service sleeps; a non-zero exit is reported as a crash.
for (const signal of ["SIGTERM", "SIGINT"]) {
  test(`the hosted server exits cleanly on ${signal} and closes SQLite`, async () => {
    const hosted = await startIsolatedHosted();
    try {
      const response = await fetch(`${hosted.origin}/api/health`);
      assert.equal(response.status, 200);
      assert.deepEqual(await hosted.stop(signal), { code: 0, signal: null });
      assert.equal(existsSync(`${hosted.sqlitePath}-wal`), false, "SQLite should checkpoint and remove its WAL on close");
    } finally {
      await hosted.close();
    }
  });
}
