"use strict";
const fs = require("node:fs");
// Signals contain fixed labels and aggregate counts only. They are not notifications.
function createMonitor({ log = value => console.error(JSON.stringify(value)), now = Date.now } = {}) {
  let start = now(), count = 0, lastBurst = -Infinity, lastDisk = -Infinity, lastBackup = -Infinity;
  return {
    middleware(req, res, next) {
      res.on("finish", () => {
        if (res.statusCode < 500) return;
        const time = now();
        if (time - start >= 60000 || time < start) { start = time; count = 0; }
        count++;
        if (count === 1) log({ level: "error", message: "launch_server_error", status_class: "5xx" });
        if (count >= 5 && time - lastBurst >= 60000) {
          lastBurst = time; log({ level: "error", message: "launch_5xx_burst", count, window_seconds: 60 });
        }
      });
      next();
    },
    checkDisk(directory) {
      fs.statfs(directory, (error, info) => {
        const time = now();
        if (error || !info || !info.blocks) {
          if (time - lastDisk >= 3600000) { lastDisk = time; log({ level: "warn", message: "launch_disk_check_unavailable" }); }
          return;
        }
        // A share of the disk, so the warning means the same on a 500 MB or 5 GB volume.
        if (info.bavail / info.blocks < 0.2 && time - lastDisk >= 3600000) {
          lastDisk = time; log({ level: "warn", message: "launch_disk_pressure" });
        }
      });
    },
    // Recovery copies stop above maxBytes, so say so while there is still room to act.
    checkBackupSize(file, maxBytes) {
      fs.stat(file, (error, info) => {
        const time = now();
        if (error || info.size < maxBytes * 0.6 || time - lastBackup < 3600000) return;
        lastBackup = time;
        log({ level: info.size > maxBytes ? "error" : "warn",
          message: info.size > maxBytes ? "launch_backup_stopped_size" : "launch_backup_size_near_limit",
          size_mb: Math.round(info.size / 1048576), limit_mb: Math.round(maxBytes / 1048576) });
      });
    },
  };
}
module.exports = { createMonitor };
