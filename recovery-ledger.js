"use strict";
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const core = require("./recovery-core.js");
const PREFIX = "tracker-erasure/v1/";
const COMMITTED = "tracker-erasure-committed/v1/";
const RECEIPT = /^tracker-erasure\/v1\/[a-f0-9]{32}\.bin$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function ledgerKey(key) { return Buffer.from(crypto.hkdfSync("sha256", key, Buffer.alloc(0), Buffer.from("tracker-erasure-v1"), 32)); }
function ensureIds(db) {
  db.exec("BEGIN IMMEDIATE");
  try {
    if (!db.prepare("PRAGMA table_info(users)").all().some(c => c.name === "recovery_id")) db.exec("ALTER TABLE users ADD COLUMN recovery_id TEXT");
    const missing = db.prepare("SELECT id FROM users WHERE recovery_id IS NULL OR recovery_id = ''").all();
    const update = db.prepare("UPDATE users SET recovery_id = ? WHERE id = ?");
    for (const row of missing) update.run(crypto.randomUUID(), row.id);
    db.exec("CREATE TABLE IF NOT EXISTS recovery_erasure_outbox (receipt_key TEXT PRIMARY KEY, recovery_id TEXT NOT NULL)");
    db.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_recovery_id_unique ON users(recovery_id) WHERE recovery_id IS NOT NULL");
    db.exec("COMMIT");
  } catch (error) { db.exec("ROLLBACK"); throw error; }
}
async function record(store, masterKey, id) {
  if (!UUID.test(id || "")) throw Error("invalid account incarnation");
  const object = PREFIX + crypto.randomBytes(16).toString("hex") + ".bin";
  const data = core.encrypt(Buffer.from(id, "ascii"), ledgerKey(masterKey));
  await store.put(object, data);
  const read = await store.get(object, 256);
  if (!data.equals(read) || core.decrypt(read, ledgerKey(masterKey)).toString("ascii") !== id) throw Error("receipt verification failed");
  return object;
}
async function recordConfigured(id) {
  const config = core.configFromEnv(process.env);
  const store = core.makeStore(config);
  try { return await record(store, config.key, id); } finally { store.close(); }
}
async function drain(db, store, masterKey) {
  const rows = db.prepare("SELECT receipt_key, recovery_id FROM recovery_erasure_outbox ORDER BY rowid LIMIT 20").all();
  for (const row of rows) {
    if (!RECEIPT.test(row.receipt_key) || !UUID.test(row.recovery_id)) throw Error("invalid outbox entry");
    const pending = core.decrypt(await store.get(row.receipt_key, 256), ledgerKey(masterKey)).toString("ascii");
    if (pending !== row.recovery_id) throw Error("receipt mismatch");
    const key = COMMITTED + row.receipt_key.slice(PREFIX.length);
    const data = core.encrypt(Buffer.from(row.recovery_id, "ascii"), ledgerKey(masterKey));
    await store.put(key, data);
    const read = await store.get(key, 256);
    if (!read.equals(data) || core.decrypt(read, ledgerKey(masterKey)).toString("ascii") !== row.recovery_id) throw Error("completion verification failed");
    db.prepare("DELETE FROM recovery_erasure_outbox WHERE receipt_key = ? AND recovery_id = ?").run(row.receipt_key, row.recovery_id);
  }
  return rows.length;
}
function startDrain(db, log = console.log) {
  let stopped = false, timer;
  async function tick() {
    let store;
    try {
      const config = core.configFromEnv(process.env);
      store = core.makeStore(config);
      const count = await drain(db, store, config.key);
      if (count) log("Recovery erasure outbox: progress");
    } catch (_) { log("Recovery erasure outbox: failed; retry scheduled"); }
    finally { store?.close(); if (!stopped) { timer = setTimeout(tick, 60000); timer.unref(); } }
  }
  timer = setTimeout(tick, 1000); timer.unref();
  return { stop() { stopped = true; clearTimeout(timer); } };
}
async function inspect(store, masterKey, databaseFile, dir) {
  const objects = await store.list(PREFIX), completed = await store.list(COMMITTED);
  if (objects.some(x => !RECEIPT.test(x.key)) || completed.some(x => !RECEIPT.test(PREFIX + x.key.slice(COMMITTED.length)))) throw Error("unexpected receipt object");
  const commits = new Map();
  for (const object of completed) {
    const value = core.decrypt(await store.get(object.key, 256), ledgerKey(masterKey)).toString("ascii");
    if (!UUID.test(value)) throw Error("invalid completion");
    commits.set(PREFIX + object.key.slice(COMMITTED.length), value);
  }
  const pending = new Set(), committed = new Set();
  for (const object of objects) {
    const value = core.decrypt(await store.get(object.key, 256), ledgerKey(masterKey)).toString("ascii");
    if (!UUID.test(value)) throw Error("invalid receipt");
    if (commits.has(object.key)) {
      if (commits.get(object.key) !== value) throw Error("completion mismatch");
      committed.add(value); commits.delete(object.key);
    } else pending.add(value);
  }
  if (commits.size) throw Error("completion without pending receipt");
  const db = new DatabaseSync(databaseFile, { readOnly: true });
  let ambiguous, confirmed;
  try {
    if (!db.prepare("PRAGMA table_info(users)").all().some(c => c.name === "recovery_id")) throw Error("snapshot lacks incarnation ids");
    const rows = db.prepare("SELECT recovery_id FROM users").all();
    if (rows.some(x => !UUID.test(x.recovery_id || ""))) throw Error("snapshot has missing incarnation ids");
    ambiguous = rows.map(x => x.recovery_id).filter(id => pending.has(id));
    confirmed = rows.map(x => x.recovery_id).filter(id => committed.has(id));
  } finally { db.close(); }
  fs.writeFileSync(path.join(dir, "pending-erasure-ids.json"), JSON.stringify(ambiguous, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  fs.writeFileSync(path.join(dir, "committed-erasure-ids.json"), JSON.stringify(confirmed, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  return { pending: ambiguous.length, committed: confirmed.length };
}
module.exports = { PREFIX, COMMITTED, ensureIds, record, recordConfigured, drain, startDrain, inspect };
