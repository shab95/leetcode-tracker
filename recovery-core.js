"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { pipeline } = require("node:stream/promises");

const PREFIX = "tracker-recovery/v1/";
const DAY = 86400000;
const MAX_BYTES = 512 * 1024 * 1024;
const TEMP_FREE_BYTES = 1536 * 1024 * 1024;
const MAGIC = Buffer.from("LTRCV001");
const NAME = /^tracker-recovery\/v1\/(\d{13})-([a-f0-9]{32})\.(bin|ok)$/;
function keyBytes(value) {
  if (!/^[a-fA-F0-9]{64}$/.test(value || "")) throw Error("invalid recovery key");
  return Buffer.from(value, "hex");
}
function checkDb(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const r = db.prepare("PRAGMA integrity_check").all();
    if (r.length !== 1 || r[0].integrity_check !== "ok") throw Error("invalid database");
    if (db.prepare("SELECT count(*) AS n FROM sessions").get().n !== 0) throw Error("sessions present");
  } finally { db.close(); }
}
function encrypt(data, key) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(MAGIC);
  const body = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), body]);
}
function decrypt(data, key) {
  if (data.length < 36 || data.length > MAX_BYTES + 36 || !data.subarray(0, 8).equals(MAGIC)) throw Error("invalid recovery object");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, data.subarray(8, 20));
  decipher.setAAD(MAGIC); decipher.setAuthTag(data.subarray(20, 36));
  return Buffer.concat([decipher.update(data.subarray(36)), decipher.final()]);
}
function snapshot(source, dir) {
  const initial = path.join(dir, "initial.sqlite"), clean = path.join(dir, "clean.sqlite");
  fs.closeSync(fs.openSync(initial, "wx", 0o600));
  fs.closeSync(fs.openSync(clean, "wx", 0o600));
  const db = new DatabaseSync(source, { readOnly: true });
  try {
    db.exec("PRAGMA busy_timeout=2000; PRAGMA temp_store=MEMORY");
    const pageCount = db.prepare("PRAGMA page_count").get().page_count;
    const pageSize = db.prepare("PRAGMA page_size").get().page_size;
    if (pageCount * pageSize > MAX_BYTES) throw Error("database exceeds recovery limit");
    db.prepare("VACUUM INTO ?").run(initial);
  } finally { db.close(); }
  fs.chmodSync(initial, 0o600);
  if (fs.statSync(initial).size > MAX_BYTES) throw Error("database exceeds recovery limit");
  const copy = new DatabaseSync(initial);
  try {
    copy.exec("PRAGMA temp_store=MEMORY; PRAGMA secure_delete=ON; DELETE FROM sessions;");
    copy.prepare("VACUUM INTO ?").run(clean);
  } finally { copy.close(); }
  fs.chmodSync(clean, 0o600);
  if (fs.statSync(clean).size > MAX_BYTES) throw Error("database exceeds recovery limit");
  checkDb(clean);
  return clean;
}
function makeStore(config, { bulk = false } = {}) {
  const { S3Client, PutObjectCommand, GetObjectCommand, ListObjectsV2Command, DeleteObjectsCommand } = require("@aws-sdk/client-s3");
  const client = new S3Client({ requestChecksumCalculation: "WHEN_REQUIRED", endpoint: config.endpoint, region: config.region, forcePathStyle: config.pathStyle, credentials: { accessKeyId: config.accessKey, secretAccessKey: config.secret }, maxAttempts: 2, requestHandler: { requestTimeout: bulk ? 240000 : 30000, connectionTimeout: 5000 } });
  const bucket = config.bucket;
  return {
    async put(key, data) { await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: data })); },
    async putFile(key, filename) {
      const size = fs.statSync(filename).size;
      const body = fs.createReadStream(filename, { highWaterMark: 64 * 1024 });
      try { await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentLength: size })); }
      finally { body.destroy(); }
    },
    async getStream(key) {
      const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      if (result.ContentLength != null && result.ContentLength > MAX_BYTES + 36) { result.Body.destroy(); throw Error("object too large"); }
      return result.Body;
    },
    async get(key, limit = MAX_BYTES + 36) {
      const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      if (result.ContentLength != null && result.ContentLength > limit) { result.Body.destroy(); throw Error("object too large"); }
      const parts = []; let size = 0;
      for await (const chunk of result.Body) { size += chunk.length; if (size > limit) { result.Body.destroy(); throw Error("object too large"); } parts.push(chunk); }
      return Buffer.concat(parts);
    },
    async list(prefix = PREFIX) {
      const all = []; let token;
      do {
        const page = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token, MaxKeys: 1000 }));
        all.push(...(page.Contents || []).map(x => ({ key: x.Key, modified: x.LastModified })));
        if (all.length > 10000) throw Error("too many recovery objects");
        token = page.IsTruncated ? page.NextContinuationToken : undefined;
        if (page.IsTruncated && !token) throw Error("incomplete listing");
      } while (token);
      return all;
    },
    async remove(keys) { if (keys.length) await client.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: keys.map(Key => ({ Key })), Quiet: false } })).then(r => { if (r.Errors?.length) throw Error("retention delete failed"); }); },
    close() { client.destroy(); },
  };
}
function configFromEnv(env) {
  const endpoint = new URL(env.RECOVERY_S3_ENDPOINT || "");
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) throw Error("invalid endpoint");
  const c = { endpoint: endpoint.toString(), bucket: env.RECOVERY_S3_BUCKET, region: env.RECOVERY_S3_REGION, accessKey: env.RECOVERY_S3_ACCESS_KEY_ID, secret: env.RECOVERY_S3_SECRET_ACCESS_KEY, pathStyle: env.RECOVERY_S3_PATH_STYLE === "true", tempDir: env.RECOVERY_TEMP_DIR, key: keyBytes(env.RECOVERY_KEY_HEX) };
  if (!c.bucket || !c.region || !c.accessKey || !c.secret) throw Error("incomplete recovery configuration");
  return c;
}
// Stream encrypted files in the original v1 format: magic, IV, tag, ciphertext.
async function encryptFile(source, target, key) {
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(MAGIC);
  const file = await fs.promises.open(target, "wx", 0o600);
  try { await file.writeFile(Buffer.concat([MAGIC, iv, Buffer.alloc(16)])); } finally { await file.close(); }
  await pipeline(fs.createReadStream(source, { highWaterMark: 64 * 1024 }), cipher, fs.createWriteStream(target, { flags: "a", highWaterMark: 64 * 1024 }));
  const result = await fs.promises.open(target, "r+");
  try { await result.write(cipher.getAuthTag(), 0, 16, 20); } finally { await result.close(); }
}
async function hashFile(filename) {
  const hash = crypto.createHash("sha256");
  for await (const chunk of fs.createReadStream(filename, { highWaterMark: 64 * 1024 })) hash.update(chunk);
  return hash.digest("hex");
}
// Do not expose plaintext until GCM final() succeeds. Restore writes to a private,
// newly-created directory, which is removed on any failure.
async function readEncrypted(stream, key, output) {
  let header = Buffer.alloc(0), decipher, size = 0;
  const hash = crypto.createHash("sha256");
  let out;
  try {
    if (output) out = await fs.promises.open(output, "wx", 0o600);
    for await (const part of stream) {
      const chunk = Buffer.from(part);
      size += chunk.length;
      if (size > MAX_BYTES + 36) throw Error("object too large");
      hash.update(chunk);
      let data = chunk;
      if (!decipher) {
        const take = Math.min(36 - header.length, data.length);
        header = Buffer.concat([header, data.subarray(0, take)]);
        data = data.subarray(take);
        if (header.length < 36) continue;
        if (!header.subarray(0, 8).equals(MAGIC)) throw Error("invalid recovery object");
        decipher = crypto.createDecipheriv("aes-256-gcm", key, header.subarray(8, 20));
        decipher.setAAD(MAGIC); decipher.setAuthTag(header.subarray(20, 36));
      }
      if (data.length) {
        const plain = decipher.update(data);
        if (out) await out.writeFile(plain);
      }
    }
    if (!decipher) throw Error("invalid recovery object");
    const final = decipher.final();
    if (out && final.length) await out.writeFile(final);
    return { size, hash: hash.digest("hex") };
  } finally {
    if (out) await out.close();
    if (typeof stream.destroy === "function") stream.destroy();
  }
}
function makeTempDir(source, root, enforceSeparate = true) {
  if (!root || !path.isAbsolute(root)) throw Error("recovery temporary directory is not configured");
  const realRoot = fs.realpathSync(root);
  const rootStat = fs.statSync(realRoot);
  if (!rootStat.isDirectory()) throw Error("invalid recovery temporary directory");
  if (enforceSeparate && rootStat.dev === fs.statSync(source).dev) throw Error("recovery temporary directory shares database filesystem");
  const free = fs.statfsSync(realRoot);
  if (free.bavail * free.bsize < TEMP_FREE_BYTES) throw Error("insufficient recovery temporary space");
  const dir = fs.mkdtempSync(path.join(realRoot, "tracker-recovery-"));
  fs.chmodSync(dir, 0o700);
  return dir;
}
async function run(store, source, key, now = Date.now(), options = {}) {
  const items = await store.list();
  const valid = items.filter(x => NAME.test(x.key));
  const markers = valid.filter(x => x.key.endsWith(".ok") && Number(NAME.exec(x.key)[1]) <= now);
  const latest = markers.sort((a, b) => Number(NAME.exec(b.key)[1]) - Number(NAME.exec(a.key)[1]))[0];
  if (latest && now - Number(NAME.exec(latest.key)[1]) < DAY) {
    const expected = (await store.get(latest.key, 64)).toString("ascii");
    const actual = await readEncrypted(await store.getStream(latest.key.slice(0, -3) + ".bin"), key);
    if (!/^[a-f0-9]{64}$/.test(expected) || expected !== actual.hash) throw Error("recovery verification failed");
    return { status: "recent", ageHours: Math.floor((now - Number(NAME.exec(latest.key)[1])) / 3600000) };
  }
  const dir = makeTempDir(source, options.tempDir, options.enforceSeparate !== false);
  try {
    const clean = snapshot(source, dir), blob = path.join(dir, "encrypted.bin");
    await encryptFile(clean, blob, key);
    const size = fs.statSync(blob).size, hash = await hashFile(blob);
    const base = PREFIX + String(now).padStart(13, "0") + "-" + crypto.randomBytes(16).toString("hex");
    await store.putFile(base + ".bin", blob);
    const readback = await readEncrypted(await store.getStream(base + ".bin"), key);
    if (size !== readback.size || hash !== readback.hash) throw Error("readback failed");
    await store.put(base + ".ok", Buffer.from(hash));
    const expired = valid.filter(x => Number(NAME.exec(x.key)[1]) < now - 14 * DAY).map(x => x.key);
    for (let i = 0; i < expired.length; i += 1000) await store.remove(expired.slice(i, i + 1000));
    return { status: "verified", ageHours: 0 };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
async function restore(store, objectKey, key, newDir) {
  if (!NAME.test(objectKey) || !objectKey.endsWith(".bin")) throw Error("invalid object key");
  fs.mkdirSync(newDir, { mode: 0o700 });
  const output = path.join(newDir, "recovery.sqlite");
  try {
    await readEncrypted(await store.getStream(objectKey), key, output);
    checkDb(output);
    return output;
  } catch (e) { fs.rmSync(newDir, { recursive: true, force: true }); throw e; }
}
module.exports = { PREFIX, DAY, MAX_BYTES, TEMP_FREE_BYTES, NAME, keyBytes, checkDb, encrypt, decrypt, snapshot, encryptFile, readEncrypted, makeTempDir, makeStore, configFromEnv, run, restore };
