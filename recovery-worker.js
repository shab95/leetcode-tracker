"use strict";
const { parentPort, workerData } = require("node:worker_threads");
const core = require("./recovery-core.js");
(async () => {
  let store;
  try {
    const config = core.configFromEnv(process.env);
    store = core.makeStore(config, { bulk: true });
    parentPort.postMessage(await core.run(store, workerData.source, config.key, Date.now(), { tempDir: config.tempDir }));
  } catch (_) { parentPort.postMessage({ status: "failed" }); }
  finally { store?.close(); }
})();
