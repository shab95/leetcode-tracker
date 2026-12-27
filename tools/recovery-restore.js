"use strict";
const path = require("node:path");
const fs = require("node:fs");
const core = require("../recovery-core.js");
const ledger = require("../recovery-ledger.js");
(async () => {
  if (process.argv.length !== 4) throw Error("usage: node tools/recovery-restore.js OBJECT_KEY NEW_DIRECTORY");
  const config = core.configFromEnv(process.env);
  const store = core.makeStore(config, { bulk: true });
  try {
    const output = await core.restore(store, process.argv[2], config.key, path.resolve(process.argv[3]));
    try {
      const matches = await ledger.inspect(store, config.key, output, path.dirname(output));
      console.log(`Isolated recovery verified at ${output}; ${matches.committed} committed and ${matches.pending} ambiguous erasure matches require reconciliation. Do not connect to the live service.`);
    } catch (error) { fs.rmSync(path.dirname(output), { recursive: true, force: true }); throw error; }
  } finally { store.close(); }
})().catch(() => { console.error("Recovery drill failed. Check configuration, object, key, and destination; no live database was changed."); process.exitCode = 1; });
