const { test } = require('node:test');
const assert = require('node:assert/strict');
const { encodeBackup, decodeBackup, MAX_BYTES } = require('../backup-codec');
test('legacy and compressed backups restore losslessly and corrupt or oversized data fails closed', () => {
  const state = { version: 5, problems: [{ id: 'a', notes: 'hello'.repeat(100) }], sessions: [], extra: { unicode: '😊' } };
  assert.deepEqual(decodeBackup(JSON.stringify(state)), state);
  const encoded = encodeBackup(state);
  assert.throws(() => JSON.parse(encoded));
  assert.deepEqual(decodeBackup(encoded), state);
  assert.throws(() => decodeBackup(encoded.replace(/(v1:[0-9]+:)[a-f0-9]/, '$1z')));
  assert.throws(() => decodeBackup('tracker-backup:v2:bad'));
  assert.throws(() => decodeBackup(`tracker-backup:v1:${MAX_BYTES + 1}:${'a'.repeat(64)}:AAAA`));
  assert.throws(() => decodeBackup('{}'));
});
test('offline exporter restores compressed and legacy rows and rejects corruption without output', () => {
 const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
 const { DatabaseSync } = require('node:sqlite'); const { spawnSync } = require('node:child_process');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'backup-export-test-'));
 try {
  const dbpath=path.join(dir,'data.sqlite'), db=new DatabaseSync(dbpath);
  db.exec('CREATE TABLE state_backups(id INTEGER PRIMARY KEY, state_json TEXT)');
  const state={version:5,problems:[{id:'synthetic'}],sessions:[]}; const encoded=encodeBackup(state);
  const insert=db.prepare('INSERT INTO state_backups VALUES(?,?)'); insert.run(1,JSON.stringify(state)); insert.run(2,encoded); insert.run(3,encoded.replace(/(v1:[0-9]+:)[a-f0-9]/, '$1z')); db.close();
  for (const id of [1,2,3]) {
   const out=path.join(dir,`${id}.json`);
   const result=spawnSync(process.execPath,[path.join(__dirname,'../tools/export-state-backup.js'),dbpath,String(id),out]);
   if (id===3) { assert.notEqual(result.status,0); assert.equal(fs.existsSync(out),false); }
   else { assert.equal(result.status,0,result.stderr.toString()); assert.deepEqual(JSON.parse(fs.readFileSync(out)),state); }
  }
 } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});
