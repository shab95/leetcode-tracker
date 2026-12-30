// Saves what the watcher wrote during the beta, so the owner can see whether it helps.
// It keeps the review and the short notes behind it, never the user's code or the problem statement.
const KEEP_DAYS = 90;
const GRADES = { red: "Could not solve", yellow: "Solved with help or heavy friction", green: "Solved independently" };

const TABLE = `
  CREATE TABLE IF NOT EXISTS interviewer_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    slug TEXT NOT NULL,
    minutes INTEGER NOT NULL,
    solved INTEGER NOT NULL,
    notes_json TEXT NOT NULL,
    review_json TEXT NOT NULL,
    useful INTEGER,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`;

function removeOld(db, now = Date.now()) {
  db.prepare("DELETE FROM interviewer_reviews WHERE created_at < ?").run(new Date(now - KEEP_DAYS * 86_400_000).toISOString());
}

function save(db, userId, turn, review) {
  removeOld(db);
  // The first line of a run's note is its verdict. The rest is test input and output, which isn't kept.
  const notes = turn.steps.map(({ minute, text }) => ({ minute, text: text.split("\n")[0] }));
  return Number(db.prepare("INSERT INTO interviewer_reviews (user_id, slug, minutes, solved, notes_json, review_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(userId, turn.slug, turn.minutes, turn.result.startsWith("Submission: Accepted") ? 1 : 0, JSON.stringify(notes), JSON.stringify(review), new Date().toISOString()).lastInsertRowid);
}

// Only the person the review was for can rate it.
const rate = (db, userId, id, useful) => db.prepare("UPDATE interviewer_reviews SET useful = ? WHERE id = ? AND user_id = ?").run(useful ? 1 : 0, id, userId).changes > 0;

const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
const steps = (list) => `<ul>${list.map(({ minute, text }) => `<li>${escape(minute)} min: ${escape(text)}</li>`).join("")}</ul>`;

// The owner's page. People are shown by account number, not by name or email.
function page(db) {
  const rows = db.prepare("SELECT * FROM interviewer_reviews ORDER BY id DESC LIMIT 200").all();
  const total = db.prepare("SELECT count(*) AS reviews, count(DISTINCT user_id) AS people, coalesce(sum(useful = 1), 0) AS useful, coalesce(sum(useful = 0), 0) AS not_useful FROM interviewer_reviews").get();
  const month = db.prepare("SELECT coalesce(sum(turns), 0) AS calls, coalesce(sum(cost_micros), 0) AS cost FROM interviewer_usage WHERE day >= ?").get(`${new Date().toISOString().slice(0, 7)}-01`);
  const entries = rows.map((row) => {
    const review = JSON.parse(row.review_json);
    const rating = row.useful === null ? "Not rated" : row.useful ? "Useful" : "Not useful";
    return `<h2>${escape(row.slug)}</h2><p class="note">${escape(row.created_at.slice(0, 16).replace("T", " "))} UTC · Person ${escape(row.user_id)} · ${escape(row.minutes)} min · ${row.solved ? "Accepted" : "Not accepted"} · ${rating}</p>
<p>${escape(review.summary)}</p>${steps(review.path)}<p><strong>Went well:</strong> ${escape(review.well)}</p><p><strong>Slowed down:</strong> ${escape(review.slowed)}</p>${review.complexity ? `<p><strong>Complexity:</strong> ${escape(review.complexity)}</p>` : ""}${review.next ? `<p><strong>Next time:</strong> ${escape(review.next)}</p>` : ""}${review.suggestion?.grade ? `<p><strong>Suggested grade:</strong> ${escape(GRADES[review.suggestion.grade])}. ${escape(review.suggestion.why)}</p>` : ""}${review.suggestion?.note ? `<p><strong>Suggested note:</strong> ${escape(review.suggestion.note)}</p>` : ""}
<details><summary>Notes it was based on</summary>${steps(JSON.parse(row.notes_json))}</details>`;
  }).join("\n");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Watcher reviews · Solve</title><link rel="stylesheet" href="/policy.css"></head><body><main class="wrap"><h1>Watcher reviews</h1>
<p class="lead">Reviews: ${total.reviews}. People: ${total.people}. Rated useful: ${total.useful}, not useful: ${total.not_useful}. AI calls this month: ${month.calls}, costing $${(month.cost / 1_000_000).toFixed(2)}.</p>
${entries || "<p>No reviews yet.</p>"}</main></body></html>`;
}

module.exports = { TABLE, removeOld, save, rate, page };
