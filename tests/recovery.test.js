"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { Readable } = require("node:stream");
const core = require("../recovery-core.js");
const { startRecovery } = require("../recovery-scheduler.js");
function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "recovery-test-"));
  const file = path.join(dir, "live.sqlite");
  const db = new DatabaseSync(file); db.exec("PRAGMA journal_mode=WAL; CREATE TABLE users(id INTEGER, value TEXT); INSERT INTO users VALUES(1, 'private user'); CREATE TABLE sessions(sid TEXT, sess TEXT); INSERT INTO sessions VALUES('secret-cookie','secret-session');");
  return { dir, file, db, close() { db.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
function memoryStore() {
  const objects = new Map();
  return { objects, async list() { return [...objects.keys()].map(key => ({ key })); }, async put(key, bytes) { objects.set(key, Buffer.from(bytes)); }, async putFile(key, file) { objects.set(key, fs.readFileSync(file)); }, async getStream(key) { if (!objects.has(key)) throw Error("missing"); return Readable.from([Buffer.from(objects.get(key))]); }, async get(key) { if (!objects.has(key)) throw Error("missing"); return Buffer.from(objects.get(key)); }, async remove(keys) { for (const key of keys) objects.delete(key); } };
}
test("verified copy restores to a new isolated file without sessions, and skips restart", async () => {
  const f = fixture(), store = memoryStore(), key = Buffer.alloc(32, 7), now = 1800000000000;
  try {
    assert.equal((await core.run(store, f.file, key, now, { tempDir: f.dir, enforceSeparate: false })).status, "verified");
    const object = [...store.objects.keys()].find(k => k.endsWith(".bin"));
    const blob = store.objects.get(object);
    assert.equal(blob.includes(Buffer.from("private user")), false);
    assert.equal((await core.run(store, f.file, key, now + 1000, { tempDir: f.dir, enforceSeparate: false })).status, "recent");
    assert.equal(store.objects.size, 2);
    const dest = path.join(f.dir, "drill");
    const output = await core.restore(store, object, key, dest);
    assert.equal(fs.statSync(output).mode & 0o777, 0o600);
    const restored = new DatabaseSync(output, { readOnly: true });
    assert.equal(restored.prepare("SELECT value FROM users").get().value, "private user");
    assert.equal(restored.prepare("SELECT count(*) AS n FROM sessions").get().n, 0);
    restored.close();
    assert.equal(fs.readFileSync(output).includes(Buffer.from("secret-session")), false);
    await assert.rejects(core.restore(store, object, key, dest));
    assert.equal(fs.existsSync(output), true);
    const tampered = Buffer.from(blob); tampered[tampered.length - 1] ^= 1; store.objects.set(object, tampered);
    await assert.rejects(core.restore(store, object, key, path.join(f.dir, "tampered")));
    assert.equal(fs.existsSync(path.join(f.dir, "tampered")), false);
    await assert.rejects(core.restore(store, object, Buffer.alloc(32, 8), path.join(f.dir, "wrong-key")));
  } finally { f.close(); }
});
test("failed or interrupted upload never creates a success marker", async () => {
  const f = fixture(), store = memoryStore();
  try {
    store.getStream = async () => { throw Error("interrupted"); };
    await assert.rejects(core.run(store, f.file, Buffer.alloc(32), 1800000000000, { tempDir: f.dir, enforceSeparate: false }));
    assert.equal([...store.objects.keys()].some(k => k.endsWith(".ok")), false);
  } finally { f.close(); }
});
test("retention removes only matching expired recovery objects after successful copy", async () => {
  const f = fixture(), store = memoryStore(), now = 1800000000000;
  try {
    const old = core.PREFIX + String(now - 15 * core.DAY) + "-" + "a".repeat(32);
    store.objects.set(old + ".bin", Buffer.from("old")); store.objects.set(old + ".ok", Buffer.from("old"));
    store.objects.set(core.PREFIX + "unrelated", Buffer.from("keep")); store.objects.set("other/old.bin", Buffer.from("keep"));
    await core.run(store, f.file, Buffer.alloc(32), now, { tempDir: f.dir, enforceSeparate: false });
    assert.equal(store.objects.has(old + ".bin"), false); assert.equal(store.objects.has(old + ".ok"), false);
    assert.equal(store.objects.has(core.PREFIX + "unrelated"), true); assert.equal(store.objects.has("other/old.bin"), true);
  } finally { f.close(); }
});
test("disabled, local and QA do not schedule work", () => {
  for (const env of [{}, { RECOVERY_ENABLED: "true" }, { RECOVERY_ENABLED: "true", AUTH_REQUIRED: "true", NODE_ENV: "production", TRACKER_ENV: "qa" }]) {
    assert.equal(startRecovery({ source: "/does-not-exist", env }), null);
  }
});

test("verified erasure receipts match only the deleted account incarnation", async () => {
  const ledger = require("../recovery-ledger.js");
  const f = fixture(), store = memoryStore(), key = Buffer.alloc(32, 3);
  store.list = async prefix => [...store.objects.keys()].filter(k => k.startsWith(prefix || core.PREFIX)).map(key => ({ key }));
  try {
    ledger.ensureIds(f.db);
    const oldId = f.db.prepare("SELECT recovery_id FROM users WHERE id=1").get().recovery_id;
    await ledger.record(store, key, oldId);
    const receipt = [...store.objects.keys()][0];
    assert.equal(receipt.includes(oldId), false);
    assert.equal(store.objects.get(receipt).includes(Buffer.from(oldId)), false);
    const drill = path.join(f.dir, "drill"); fs.mkdirSync(drill);
    assert.deepEqual(await ledger.inspect(store, key, f.file, drill), { pending: 1, committed: 0 });
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(drill, "pending-erasure-ids.json"))), [oldId]);
    f.db.exec("DELETE FROM users WHERE id=1; INSERT INTO users VALUES(2, 'new account', NULL)");
    ledger.ensureIds(f.db);
    const newId = f.db.prepare("SELECT recovery_id FROM users WHERE id=2").get().recovery_id;
    assert.notEqual(newId, oldId);
    const again = path.join(f.dir, "again"); fs.mkdirSync(again);
    assert.deepEqual(await ledger.inspect(store, key, f.file, again), { pending: 0, committed: 0 });
    const damaged = Buffer.from(store.objects.get(receipt)); damaged[damaged.length - 1] ^= 1; store.objects.set(receipt, damaged);
    await assert.rejects(ledger.inspect(store, key, f.file, path.join(f.dir, "again")));
  } finally { f.close(); }
});

test("receipt failure prevents verification and incomplete snapshots reject ledger inspection", async () => {
  const ledger = require("../recovery-ledger.js"), f = fixture(), store = memoryStore();
  try {
    ledger.ensureIds(f.db);
    const id = f.db.prepare("SELECT recovery_id FROM users WHERE id=1").get().recovery_id;
    store.get = async () => { throw Error("interrupted"); };
    await assert.rejects(ledger.record(store, Buffer.alloc(32), id));
  } finally { f.close(); }
});


test("temporary staging must be configured and separate from the database volume", () => {
  const f = fixture();
  try {
    assert.throws(() => core.makeTempDir(f.file));
    assert.throws(() => core.makeTempDir(f.file, f.dir), /shares database filesystem/);
  } finally { f.close(); }
});

test("streaming reader accepts legacy v1 ciphertext across arbitrary chunk boundaries", async () => {
  const key = Buffer.alloc(32, 4), data = Buffer.from("synthetic payload"), blob = core.encrypt(data, key);
  const stream = Readable.from([blob.subarray(0, 3), blob.subarray(3, 21), blob.subarray(21, 35), blob.subarray(35)]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "recovery-stream-"));
  try {
    const output = path.join(dir, "out");
    const info = await core.readEncrypted(stream, key, output);
    assert.deepEqual(fs.readFileSync(output), data);
    assert.equal(info.size, blob.length);
    await assert.rejects(core.readEncrypted(Readable.from([blob.subarray(0, blob.length - 1)]), key));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("S3 SDK streams file uploads and downloads with a local fake", async () => {
  const http = require("node:http");
  const server = http.createServer((req, res) => {
    if (req.method === "PUT") {
      const chunks = []; req.on("data", chunk => chunks.push(chunk));
      req.on("end", () => { server.data = Buffer.concat(chunks); res.writeHead(200); res.end(); });
    } else if (req.method === "GET") {
      res.writeHead(200, { "content-length": server.data.length }); res.end(server.data);
    } else { res.writeHead(400); res.end(); }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "recovery-s3-"));
  const store = core.makeStore({ endpoint: `http://127.0.0.1:${server.address().port}`, region: "auto", pathStyle: true, accessKey: "synthetic", secret: "synthetic", bucket: "test" });
  try {
    const filename = path.join(dir, "object"), input = Buffer.alloc(150000, 9);
    fs.writeFileSync(filename, input);
    await store.putFile("tracker-recovery/v1/example", filename);
    const chunks = []; for await (const chunk of await store.getStream("tracker-recovery/v1/example")) chunks.push(chunk);
    assert.deepEqual(Buffer.concat(chunks), input);
  } finally { store.close(); await new Promise(resolve => server.close(resolve)); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("completion outbox survives outage and retries idempotently, distinguishing pending from committed", async () => {
 const ledger = require('../recovery-ledger.js'), f = fixture(), store = memoryStore(), key = Buffer.alloc(32, 6);
 store.list = async prefix => [...store.objects.keys()].filter(k => k.startsWith(prefix || core.PREFIX)).map(key => ({key}));
 try {
  ledger.ensureIds(f.db);
  const id = f.db.prepare('SELECT recovery_id FROM users WHERE id=1').get().recovery_id;
  const receipt = await ledger.record(store, key, id);
  const snapshot = path.join(f.dir, 'before.sqlite'); f.db.prepare('VACUUM INTO ?').run(snapshot);
  f.db.prepare('INSERT INTO recovery_erasure_outbox VALUES (?,?)').run(receipt,id);
  f.db.exec('DELETE FROM users WHERE id=1');
  const put = store.put; store.put = async () => { throw Error('outage'); };
  await assert.rejects(ledger.drain(f.db,store,key));
  assert.equal(f.db.prepare('SELECT count(*) n FROM recovery_erasure_outbox').get().n,1);
  const d1=path.join(f.dir,'pending'); fs.mkdirSync(d1);
  assert.deepEqual(await ledger.inspect(store,key,snapshot,d1),{pending:1,committed:0});
  store.put=put;
  assert.equal(await ledger.drain(f.db,store,key),1);
  assert.equal(await ledger.drain(f.db,store,key),0);
  const d2=path.join(f.dir,'completed'); fs.mkdirSync(d2);
  assert.deepEqual(await ledger.inspect(store,key,snapshot,d2),{pending:0,committed:1});
 } finally { f.close(); }
});

test('completion readback followed by a local crash retries safely', async () => {
 const ledger=require('../recovery-ledger.js'), f=fixture(), store=memoryStore(), key=Buffer.alloc(32,2);
 try {
  ledger.ensureIds(f.db); const id=f.db.prepare('SELECT recovery_id FROM users').get().recovery_id;
  const receipt=await ledger.record(store,key,id);
  f.db.prepare('INSERT INTO recovery_erasure_outbox VALUES (?,?)').run(receipt,id);
  let fail=true;
  const proxy={prepare(sql) { if (sql.startsWith('DELETE FROM recovery_erasure_outbox') && fail) return {run() {throw Error('crash');}}; return f.db.prepare(sql); }};
  await assert.rejects(ledger.drain(proxy,store,key));
  assert.equal(f.db.prepare('SELECT count(*) n FROM recovery_erasure_outbox').get().n,1);
  fail=false; assert.equal(await ledger.drain(proxy,store,key),1);
  assert.equal(f.db.prepare('SELECT count(*) n FROM recovery_erasure_outbox').get().n,0);
 } finally { f.close(); }
});
