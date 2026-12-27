const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { deleteAccount, saveUserState } = require('../db-store');
const { createEmptyState } = require('../state-v5');
function setup() {
 const db = new DatabaseSync(':memory:');
 db.exec('CREATE TABLE users (id INTEGER PRIMARY KEY); INSERT INTO users VALUES(1),(2); CREATE TABLE sessions (sid TEXT PRIMARY KEY, sess TEXT, expires INTEGER); CREATE TABLE friend_pacts(requester_id INTEGER, receiver_id INTEGER);');
 for (const table of ['attempts','problem_approaches','practice_goals','problems','push_subscriptions','push_test_cooldowns','leaderboard_weekly_baselines','leaderboard_profiles','state_backups','tracker_state']) db.exec(`CREATE TABLE ${table}(user_id INTEGER, revision INTEGER); INSERT INTO ${table} VALUES(1,0),(2,0)`);
 db.exec('ALTER TABLE tracker_state ADD COLUMN version INTEGER DEFAULT 5');
 db.exec(`INSERT INTO sessions VALUES('a','{"passport":{"user":1}}',99),('b','{"passport":{"user":"1"}}',99),('c','{"passport":{"user":2}}',99); INSERT INTO friend_pacts VALUES(1,2),(2,2);`);
 return db;
}
test('delete removes only account data and revokes all matching sessions', () => {
 const db=setup(); assert.equal(deleteAccount(db,1),true); assert.equal(deleteAccount(db,1),false);
 for (const table of ['users','attempts','problem_approaches','practice_goals','problems','push_subscriptions','push_test_cooldowns','leaderboard_weekly_baselines','leaderboard_profiles','state_backups','tracker_state']) {
  const col=table==='users'?'id':'user_id'; assert.deepEqual(db.prepare(`SELECT ${col} AS id FROM ${table}`).all().map(x=>x.id),[2]);
 }
 assert.deepEqual(db.prepare('SELECT sid FROM sessions').all().map(x=>x.sid),['c']);
 assert.equal(db.prepare('SELECT count(*) AS n FROM friend_pacts').get().n,1);
 assert.equal(saveUserState(db,1,createEmptyState(),{}).status,404); db.close();
});
test('malformed session aborts the entire deletion', () => {
 const db=setup(); db.prepare('INSERT INTO sessions VALUES(?,?,?)').run('bad','{',99);
 assert.throws(()=>deleteAccount(db,1)); assert.equal(db.prepare('SELECT count(*) AS n FROM users').get().n,2); assert.equal(db.prepare('SELECT count(*) AS n FROM sessions').get().n,4); db.close();
});
test('deletion outbox commits atomically and rolls back with malformed session', () => {
 const crypto = require('node:crypto'), ledger = require('../recovery-ledger');
 const db=setup(); ledger.ensureIds(db);
 const id = db.prepare('SELECT recovery_id FROM users WHERE id=1').get().recovery_id;
 const key = ledger.PREFIX + crypto.randomBytes(16).toString('hex') + '.bin';
 db.prepare('INSERT INTO sessions VALUES(?,?,?)').run('bad','{',99);
 assert.throws(() => deleteAccount(db, 1, {recoveryReceipt:{id,key}}));
 assert.equal(db.prepare('SELECT count(*) n FROM recovery_erasure_outbox').get().n, 0);
 assert.equal(db.prepare('SELECT count(*) n FROM users WHERE id=1').get().n, 1);
 db.prepare('DELETE FROM sessions WHERE sid=?').run('bad');
 assert.equal(deleteAccount(db,1,{recoveryReceipt:{id,key}}),true);
 assert.equal(db.prepare('SELECT recovery_id FROM recovery_erasure_outbox').get().recovery_id,id);
 db.close();
});
