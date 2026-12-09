"use strict";

function ensureColumn(database, tableName, columnName, definition) {
  const columns = database.prepare(`PRAGMA table_info(${tableName})`).all();
  if (columns.some((column) => column.name === columnName)) return false;
  database.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
  return true;
}

function ensureLeaderboardOptInColumn(database) {
  const added = ensureColumn(database, "leaderboard_profiles", "leaderboard_opted_in", "INTEGER NOT NULL DEFAULT 0");
  if (added) {
    database.prepare(`
      UPDATE leaderboard_profiles
      SET leaderboard_opted_in = opted_in
      WHERE opted_in = 1
    `).run();
  }
  return added;
}

function ensureFriendPactPairUnique(database) {
  const hasIndex = () => Boolean(database.prepare(
    "SELECT 1 AS present FROM sqlite_master WHERE type = 'index' AND name = 'friend_pacts_pair_unique'",
  ).get());
  if (hasIndex()) return false;

  database.exec("BEGIN IMMEDIATE");
  try {
    if (hasIndex()) {
      database.exec("COMMIT");
      return false;
    }
    database.exec(`
      DELETE FROM friend_pacts
      WHERE id IN (
        SELECT id FROM (
          SELECT id,
            ROW_NUMBER() OVER (
              PARTITION BY MIN(requester_id, receiver_id), MAX(requester_id, receiver_id)
              ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END,
                updated_at DESC, id DESC
            ) AS pair_rank
          FROM friend_pacts
        )
        WHERE pair_rank > 1
      );
      CREATE UNIQUE INDEX friend_pacts_pair_unique
        ON friend_pacts(MIN(requester_id, receiver_id), MAX(requester_id, receiver_id));
    `);
    database.exec("COMMIT");
    return true;
  } catch (error) {
    try { database.exec("ROLLBACK"); } catch {}
    throw error;
  }
}

module.exports = { ensureLeaderboardOptInColumn, ensureFriendPactPairUnique };
