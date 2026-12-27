#!/usr/bin/env node
'use strict';
// Read-only DB, one backup row, exclusive new output file. Never mutates the DB.
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const { decodeBackup } = require('../backup-codec');
const [databasePath, idText, outputPath] = process.argv.slice(2);
if (!databasePath || !/^[1-9][0-9]*$/.test(idText || '') || !Number.isSafeInteger(Number(idText)) || !outputPath) throw new Error('Usage: node tools/export-state-backup.js DB BACKUP_ID NEW_OUTPUT_JSON');
const db = new DatabaseSync(databasePath, { readOnly: true });
try {
  const row = db.prepare('SELECT state_json FROM state_backups WHERE id = ?').get(Number(idText));
  if (!row) throw new Error('Backup not found');
  const state = decodeBackup(row.state_json);
  fs.writeFileSync(outputPath, JSON.stringify(state, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
} finally { db.close(); }
