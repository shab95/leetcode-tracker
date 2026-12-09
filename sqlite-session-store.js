const { Store } = require("express-session");

const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

function sessionExpiry(session, now) {
  const expires = new Date(session.cookie?.expires || now + SESSION_LIFETIME_MS).getTime();
  return Number.isFinite(expires) ? expires : now + SESSION_LIFETIME_MS;
}

class SqliteSessionStore extends Store {
  constructor(database) {
    super();
    this.db = database;
    this.nextCleanupAt = 0;
    this.persistedSessions = new WeakMap();
  }

  createSession(request, data) {
    const session = super.createSession(request, data);
    this.persistedSessions.set(session, request);
    return session;
  }

  get(sid, callback) {
    let session = null;
    try {
      const now = Date.now();
      const row = this.db.prepare("SELECT sess, expires FROM sessions WHERE sid = ?").get(sid);
      if (row && row.expires > now) {
        session = JSON.parse(row.sess);
      } else if (row) {
        this.db.prepare("DELETE FROM sessions WHERE sid = ? AND expires <= ?").run(sid, now);
      }
    } catch (error) {
      callback(error);
      return;
    }
    callback(null, session);
  }

  set(sid, session, callback) {
    try {
      const now = Date.now();
      if (now >= this.nextCleanupAt) {
        this.db.prepare("DELETE FROM sessions WHERE expires <= ?").run(now);
        this.nextCleanupAt = now + CLEANUP_INTERVAL_MS;
      }
      const data = JSON.stringify(session);
      const expires = sessionExpiry(session, now);
      if (this.persistedSessions.has(session)) {
        // A loaded session may have been revoked while this request was in flight.
        const result = this.db.prepare("UPDATE sessions SET sess = ?, expires = ? WHERE sid = ? AND expires > ?")
          .run(data, expires, sid, now);
        const request = this.persistedSessions.get(session);
        if (!result.changes && request?.session === session) request.session = null;
      } else {
        this.db.prepare("INSERT INTO sessions (sid, sess, expires) VALUES (?, ?, ?)").run(sid, data, expires);
        this.persistedSessions.set(session, session.req);
      }
    } catch (error) {
      callback(error);
      return;
    }
    callback(null);
  }

  destroy(sid, callback) {
    try {
      this.db.prepare("DELETE FROM sessions WHERE sid = ?").run(sid);
    } catch (error) {
      callback(error);
      return;
    }
    callback(null);
  }

  touch(sid, session, callback) {
    try {
      const now = Date.now();
      // A response already in flight can arrive after sign-out. Refresh only a live row.
      this.db.prepare("UPDATE sessions SET expires = ? WHERE sid = ? AND expires > ?")
        .run(sessionExpiry(session, now), sid, now);
    } catch (error) {
      callback(error);
      return;
    }
    callback(null);
  }
}

module.exports = { SqliteSessionStore, SESSION_LIFETIME_MS };
