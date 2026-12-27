"use strict";
const fs = require("node:fs");
// Signals contain fixed labels and aggregate counts only. They are not notifications.
function createMonitor({ log = value => console.error(JSON.stringify(value)), now = Date.now } = {}) {
  let start = now(), count = 0, lastBurst = -Infinity, lastDisk = -Infinity;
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
        const available = info.bavail * info.bsize;
        if ((available < 512 * 1024 * 1024 || info.bavail / info.blocks < 0.1) && time - lastDisk >= 3600000) {
          lastDisk = time; log({ level: "warn", message: "launch_disk_pressure" });
        }
      });
    },
  };
}
module.exports = { createMonitor };
