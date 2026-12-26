const { randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { createEmptyState, migrateStateToV5, STATE_VERSION } = require("./state-v5.js");
const { mergeEntries } = require("./hosted-import-history.js");
const { validateTrackerState } = require("./server-input-validation.js");

const MAX_STATE_BYTES = 5_000_000;
const BACKUP_RETENTION = 20;
const STATE_NAME = "personal-state.json";
const PROFILE_NAME = ".personal-profile";
const UUID_PATTERN = "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const PROFILE_PATTERN = new RegExp(`^${UUID_PATTERN}$`);
const CLAIM_PATTERN = new RegExp(`^\\.personal-lock-([1-9][0-9]*)-${UUID_PATTERN}$`);

function assertPrivate(stats, filename, directory = false) {
  if (directory ? !stats.isDirectory() : !stats.isFile()) {
    throw new Error(`Expected a ${directory ? "directory" : "regular file"} at ${filename}`);
  }
  if (typeof process.getuid === "function" && (stats.uid !== process.getuid() || (stats.mode & 0o077))) {
    throw new Error(`Make sure you own ${filename} and give it ${directory ? "700" : "600"} permissions`);
  }
}

function isInside(candidate, directory) {
  const relative = path.relative(directory, candidate);
  return relative === "" || (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

async function resolveMissingPath(candidate) {
  try {
    return await fs.realpath(candidate);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    const parent = await resolveMissingPath(path.dirname(candidate));
    return path.join(parent, path.basename(candidate));
  }
}

async function prepareDirectory(directory, appRoot) {
  const canonicalDirectory = await resolveMissingPath(directory);
  if (isInside(canonicalDirectory, appRoot)) {
    throw new Error("DSA_TRACKER_HOME must be outside the tracker app folder");
  }
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const stats = await fs.lstat(directory);
  assertPrivate(stats, directory, true);
  return { directory: canonicalDirectory, stats };
}

function processIsRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error.code === "ESRCH") return false;
    if (error.code === "EPERM") return true;
    throw error;
  }
}

async function claimDirectory(directory, assertSameDirectory) {
  const claimFile = `.personal-lock-${process.pid}-${randomUUID()}`;
  const claimPath = path.join(directory, claimFile);
  await fs.writeFile(claimPath, "", { flag: "wx", mode: 0o600 });
  const release = async () => {
    await assertSameDirectory();
    await fs.rm(claimPath, { force: true });
  };

  try {
    // Publish our uniquely named claim before scanning. Simultaneous launches can
    // both decline, but neither can proceed without seeing an earlier live claim.
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      if (entry.name === claimFile) continue;
      const match = CLAIM_PATTERN.exec(entry.name);
      if (!entry.isFile() || !match) continue;
      const pid = Number(match[1]);
      if (!Number.isInteger(pid) || pid > 0x7fffffff) continue;
      if (processIsRunning(pid)) throw new Error(`This data folder is already in use by process ${pid}. Stop that tracker and try again`);
      await fs.rm(path.join(directory, entry.name), { force: true });
    }
  } catch (error) {
    await release().catch(() => {});
    throw error;
  }
  return release;
}

async function readPrivateFile(filename, maxBytes) {
  let stats;
  try {
    stats = await fs.lstat(filename);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
  assertPrivate(stats, filename);
  if (stats.size > maxBytes) throw new Error(`File exceeds the size limit: ${filename}`);
  return fs.readFile(filename, "utf8");
}

async function writeAtomically(filename, contents) {
  const temporary = path.join(path.dirname(filename), `.personal-write-${randomUUID()}.tmp`);
  try {
    const file = await fs.open(temporary, "wx", 0o600);
    try {
      await file.writeFile(contents);
      await file.sync();
    } finally {
      await file.close();
    }
    await fs.rename(temporary, filename);
  } finally {
    await fs.rm(temporary, { force: true }).catch(() => {});
  }
}

async function readProfile(directory) {
  const filename = path.join(directory, PROFILE_NAME);
  const saved = await readPrivateFile(filename, 128);
  if (saved !== null) {
    const profile = saved.trim();
    if (!PROFILE_PATTERN.test(profile)) throw new Error(`Invalid tracker profile at ${filename}`);
    return { profile, created: false };
  }
  const profile = randomUUID();
  await writeAtomically(filename, `${profile}\n`);
  return { profile, created: true };
}

async function openPersonalStore(requestedDirectory, appRoot, catalog) {
  const { directory, stats } = await prepareDirectory(requestedDirectory, appRoot);
  const assertSameDirectory = async () => {
    const current = await fs.lstat(directory);
    assertPrivate(current, directory, true);
    if (current.dev !== stats.dev || current.ino !== stats.ino) {
      throw new Error("The tracker data folder changed. Restart the local tracker");
    }
  };
  const close = await claimDirectory(directory, assertSameDirectory);
  const statePath = path.join(directory, STATE_NAME);
  const backupPath = path.join(directory, "backups");
  let profile;
  let backupNamePattern;
  let legacyBackupNamePattern;
  let backupSequence = 0;

  function normalize(state) {
    const normalized = migrateStateToV5(state, { catalog });
    if (state.leetcodeImportHistory !== undefined) {
      normalized.leetcodeImportHistory = mergeEntries([], state.leetcodeImportHistory);
    }
    return normalized;
  }

  async function readState() {
    await assertSameDirectory();
    const serialized = await readPrivateFile(statePath, MAX_STATE_BYTES);
    if (serialized === null) {
      throw new Error(`Tracker state is missing at ${statePath}. Restore a snapshot or use a new data folder to restore an exported JSON backup`);
    }
    try {
      const state = JSON.parse(serialized);
      const validation = validateTrackerState(state, STATE_VERSION);
      if (!validation.ok) throw new Error(validation.error);
      return { serialized, state };
    } catch (error) {
      throw new Error(`Could not read ${statePath}: ${error.message}`);
    }
  }

  async function backupEntries() {
    assertPrivate(await fs.lstat(backupPath), backupPath, true);
    const owned = [];
    for (const entry of await fs.readdir(backupPath, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const match = backupNamePattern.exec(entry.name);
      const legacy = legacyBackupNamePattern.exec(entry.name);
      if (!match && !legacy) continue;
      const filename = path.join(backupPath, entry.name);
      const stats = await fs.lstat(filename);
      assertPrivate(stats, filename);
      const sequence = match ? Number(match[1]) : 0;
      if (!Number.isSafeInteger(sequence)) continue;
      backupSequence = Math.max(backupSequence, sequence);
      owned.push({ name: entry.name, sequence, modified: stats.mtimeMs });
    }
    return owned;
  }

  function sortBackups(owned) {
    return owned.sort((left, right) => right.sequence - left.sequence ||
      (left.modified === right.modified ? right.name.localeCompare(left.name) : left.modified > right.modified ? -1 : 1));
  }

  async function trimBackups() {
    const owned = sortBackups(await backupEntries());
    for (const backup of owned.slice(BACKUP_RETENTION)) {
      await fs.unlink(path.join(backupPath, backup.name));
    }
  }

  async function writeBackup(serialized, revision) {
    const [latest] = sortBackups(await backupEntries());
    if (latest) {
      // Check the on-disk bytes every time: a user may delete or edit a snapshot.
      const existing = await readPrivateFile(path.join(backupPath, latest.name), MAX_STATE_BYTES);
      if (existing === serialized) return null;
    }
    if (!Number.isSafeInteger(backupSequence + 1)) throw new Error("Tracker backup sequence exceeded the supported range");
    const filename = path.join(backupPath, `personal-state-${profile}-s${++backupSequence}-r${revision}-${randomUUID()}.json`);
    await writeAtomically(filename, serialized);
    return filename;
  }

  try {
    const profileInfo = await readProfile(directory);
    profile = profileInfo.profile;
    // Only rotate backups carrying the UUID owned by this data folder.
    backupNamePattern = new RegExp(`^personal-state-${profile}-s([0-9]+)-r[0-9]+-${UUID_PATTERN}\\.json$`);
    legacyBackupNamePattern = new RegExp(`^personal-state-${profile}-r[0-9]+-${UUID_PATTERN}\\.json$`);
    if (profileInfo.created) {
      // A new profile always starts with an actual state file. Once the profile
      // exists, a missing state is an error rather than an implicit reset.
      const existing = await readPrivateFile(statePath, MAX_STATE_BYTES);
      if (existing === null) await writeAtomically(statePath, `${JSON.stringify(createEmptyState())}\n`);
    }
    await readState();
    await fs.mkdir(backupPath, { mode: 0o700, recursive: true });
    await trimBackups();
  } catch (error) {
    await close().catch(() => {});
    throw error;
  }

  let writeTail = Promise.resolve();
  function save(payload, { queueOnly = false } = {}) {
    const operation = writeTail.then(() => writeState(payload, queueOnly));
    writeTail = operation.catch(() => {});
    return operation;
  }

  async function writeState(payload, queueOnly) {
    const { serialized: previous, state } = await readState();
    const currentRevision = state.revision ?? 0;
    if (payload.revision !== currentRevision) {
      return { status: 409, body: { error: "Tracker state changed in another tab", currentRevision } };
    }
    if (!queueOnly && Number(payload.version || 0) < STATE_VERSION && Number(state.version) >= STATE_VERSION) {
      return { status: 409, body: { error: "Reload the app to sync this tracker version", currentRevision, requiresReload: true } };
    }
    const savedAt = new Date().toISOString();
    const revision = currentRevision + 1;
    if (!Number.isSafeInteger(revision)) throw new Error("Tracker revision exceeded the supported range");
    const next = queueOnly ? { ...state, practiceV2Queue: payload.practiceV2Queue } : payload;
    const normalized = normalize({ ...next, savedAt, revision });
    const queueAlgorithm = queueOnly ? payload.practiceV2Queue?.algorithmVersion?.trim() : "";
    if (queueAlgorithm) normalized.algorithmVersion = queueAlgorithm;
    const serialized = `${JSON.stringify(normalized)}\n`;
    if (Buffer.byteLength(serialized) > MAX_STATE_BYTES) {
      return { status: 413, body: { error: "Tracker state exceeds the size limit" } };
    }

    let backup;
    if (previous !== null && (!queueOnly || Number(state.version) < STATE_VERSION)) {
      assertPrivate(await fs.lstat(backupPath), backupPath, true);
      backup = await writeBackup(previous, currentRevision);
    }
    try {
      await writeAtomically(statePath, serialized);
    } catch (error) {
      if (backup) await fs.rm(backup, { force: true }).catch(() => {});
      throw error;
    }
    if (!queueOnly) {
      // The committed state itself is a recovery point, including the first grade.
      // A snapshot failure after the commit must not report the successful save as failed.
      await writeBackup(serialized, revision).catch((error) => console.warn("Could not create a current personal tracker backup.", error.message));
    }
    if (backup || !queueOnly) await trimBackups().catch((error) => console.warn("Could not rotate personal tracker backups.", error.message));
    return { status: 200, body: { ok: true, savedAt, revision } };
  }

  return {
    directory,
    profile,
    close,
    save,
    getState: async () => normalize((await readState()).state),
  };
}

module.exports = { openPersonalStore, MAX_STATE_BYTES };
