const assert = require("node:assert/strict");
const test = require("node:test");
const { DatabaseSync } = require("node:sqlite");

const { ensureLeaderboardOptInColumn, ensureFriendPactPairUnique } = require("../server-db-migrations.js");

test("legacy opt-in is copied once and later opt-outs remain off", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE leaderboard_profiles (
      user_id INTEGER PRIMARY KEY,
      opted_in INTEGER NOT NULL DEFAULT 0
    );
    INSERT INTO leaderboard_profiles (user_id, opted_in) VALUES (1, 1), (2, 0);
  `);
  assert.equal(ensureLeaderboardOptInColumn(db), true);
  assert.deepEqual(db.prepare("SELECT user_id, leaderboard_opted_in FROM leaderboard_profiles ORDER BY user_id").all().map((row) => ({ ...row })), [
    { user_id: 1, leaderboard_opted_in: 1 },
    { user_id: 2, leaderboard_opted_in: 0 },
  ]);

  db.prepare("UPDATE leaderboard_profiles SET leaderboard_opted_in = 0 WHERE user_id = 1").run();
  assert.equal(ensureLeaderboardOptInColumn(db), false);
  assert.equal(db.prepare("SELECT leaderboard_opted_in FROM leaderboard_profiles WHERE user_id = 1").get().leaderboard_opted_in, 0);
  db.close();
});

test("friend-pact migration keeps active relationship and enforces one unordered pair", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE friend_pacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requester_id INTEGER NOT NULL,
      receiver_id INTEGER NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    INSERT INTO friend_pacts (requester_id, receiver_id, status, created_at, updated_at)
      VALUES (1, 2, 'pending', 'a', '2026-12-01'), (2, 1, 'active', 'b', '2026-12-02');
  `);
  ensureFriendPactPairUnique(db);
  assert.deepEqual(db.prepare("SELECT requester_id, receiver_id, status FROM friend_pacts").all().map((row) => ({ ...row })), [
    { requester_id: 2, receiver_id: 1, status: "active" },
  ]);
  assert.equal(ensureFriendPactPairUnique(db), false);
  assert.throws(() => db.prepare(`
    INSERT INTO friend_pacts (requester_id, receiver_id, status, created_at, updated_at)
    VALUES (1, 2, 'pending', 'c', '2026-12-03')
  `).run(), /UNIQUE constraint failed/);
  db.close();
});
