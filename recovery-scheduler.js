"use strict";
const path = require("node:path");
const { Worker } = require("node:worker_threads");
// This feature assumes a single active app instance for the SQLite volume.
function isRecoveryEnabled(env) { return env.RECOVERY_ENABLED === "true" && env.AUTH_REQUIRED === "true" && env.NODE_ENV === "production" && env.TRACKER_ENV !== "qa"; }
function startRecovery({ source, env = process.env, log = console.log }) {
  if (!isRecoveryEnabled(env)) return null;
  let timer, worker, stopped = false, attempts = 0;
  function schedule(delay) { timer = setTimeout(tick, delay); timer.unref(); }
  function tick() {
    if (stopped) return;
    let status = "failed";
    try {
      worker = new Worker(path.join(__dirname, "recovery-worker.js"), { workerData: { source: path.resolve(source) }, resourceLimits: { maxOldGenerationSizeMb: 128 } });
      const deadline = setTimeout(() => worker.terminate(), 600000);
      deadline.unref();
      worker.on("message", value => { status = value.status; if (status === "verified" || status === "recent") log(`Recovery: ${status}; age_hours=${value.ageHours}`); });
      worker.on("error", () => {});
      worker.on("exit", () => {
        clearTimeout(deadline);
        if (stopped) return;
        if (status === "failed") { log("Recovery: failed; retry bounded; check operator configuration and storage"); attempts++; }
        else attempts = 0;
        schedule(status === "failed" && attempts < 3 ? 15 * 60 * 1000 : 24 * 60 * 60 * 1000);
      });
    } catch (_) { log("Recovery: failed to start"); schedule(24 * 60 * 60 * 1000); }
  }
  schedule(5000);
  return { stop() { stopped = true; clearTimeout(timer); worker?.terminate(); } };
}
module.exports = { startRecovery, isRecoveryEnabled };
