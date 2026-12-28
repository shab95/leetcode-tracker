"use strict";
const fs = require("node:fs");
const test = require("node:test");
const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const { EventEmitter } = require("node:events");
const { report } = require("../tools/launch-report.js");
const { createMonitor } = require("../launch-monitor.js");

test("report counts retained aggregates without printing private values", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE users (created_at TEXT, last_login_at TEXT);
    CREATE TABLE tracker_state (practice_telemetry_json TEXT, import_meta_json TEXT, extras_json TEXT, version INTEGER DEFAULT 5);
    CREATE TABLE attempts (user_id INTEGER, entry_kind TEXT, grade TEXT, extras_json TEXT);
    CREATE TABLE state_backups (id INTEGER);`);
  db.prepare("INSERT INTO users VALUES (?,?)").run("2026-01-01", "2026-01-02");
  db.prepare("INSERT INTO tracker_state (practice_telemetry_json, import_meta_json, extras_json) VALUES (?,?,?)").run(JSON.stringify([{kind:"practice-started", problemId:"PRIVATE"},{kind:"choose-another"},{kind:"choose-another", restoredAt:"yes"}]), JSON.stringify({sourceFileName:"PRIVATE"}), "{}");
  db.prepare("INSERT INTO attempts VALUES (?,?,?,?)").run(1, "attempt", "green", JSON.stringify({pickFeedback:{rating:"good",otherExplanation:"PRIVATE"}}));
  const actual = report(db);
  assert.deepEqual(actual.retained_practice, {users_with_start:1, starts:1, active_rotations:1});
  assert.deepEqual(actual.grades, {grades:1, users:1});
  assert.deepEqual(actual.explicit_pick_feedback, {good:1, bad:0});
  assert.equal(actual.returning_login_days, 1);
  assert.equal(actual.imports.users_with_retained_import_metadata, 1);
  assert.equal(JSON.stringify(actual).includes("PRIVATE"), false);
  db.exec("UPDATE tracker_state SET practice_telemetry_json = 'bad'");
  assert.equal(report(db).retained_practice, null);
  db.close();
});

test("5xx signals are bounded and never include request data", () => {
  const logs = []; let time = 0;
  const monitor = createMonitor({log: x => logs.push(x), now: () => time});
  for (let i = 0; i < 100; i++) {
    const response = new EventEmitter(); response.statusCode = 503;
    monitor.middleware({url:"PRIVATE", headers:{authorization:"PRIVATE"}}, response, () => {});
    response.emit("finish");
  }
  assert.deepEqual(logs.map(x => x.message), ["launch_server_error", "launch_5xx_burst"]);
  assert.equal(JSON.stringify(logs).includes("PRIVATE"), false);
  time = 60001;
  const response = new EventEmitter(); response.statusCode = 200;
  monitor.middleware({}, response, () => {}); response.emit("finish");
  assert.equal(logs.length, 2);
});

test("disk warning follows the share of the disk left, whatever its size", t => {
  const logs = []; let info;
  t.mock.method(fs, "statfs", (_path, done) => done(null, info));
  const check = value => { info = value; createMonitor({ log: x => logs.push(x.message) }).checkDisk("/data"); };
  check({ bavail: 390, blocks: 500, bsize: 1048576 });
  check({ bavail: 1100, blocks: 5000, bsize: 1048576 });
  assert.deepEqual(logs, []);
  check({ bavail: 900, blocks: 5000, bsize: 1048576 });
  assert.deepEqual(logs, ["launch_disk_pressure"]);
});

test("backup size warns before copies stop, then reports that they stopped", t => {
  const logs = []; let size = 59, time = 0;
  t.mock.method(fs, "stat", (_path, done) => done(null, { size }));
  const monitor = createMonitor({ log: x => logs.push(x), now: () => time });
  const check = value => { size = value; time += 3600000; monitor.checkBackupSize("db", 100); };
  check(59);
  assert.equal(logs.length, 0);
  check(60);
  monitor.checkBackupSize("db", 100);
  check(101);
  assert.deepEqual(logs.map(x => [x.level, x.message]), [["warn", "launch_backup_size_near_limit"], ["error", "launch_backup_stopped_size"]]);
});
