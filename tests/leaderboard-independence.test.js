const assert = require("node:assert/strict");
const test = require("node:test");
const { startIsolatedHosted } = require("./helpers/hosted-server");
const { createEmptyState } = require("../state-v5.js");

test("the leaderboard counts a slow solve without help as independent", async (t) => {
  const hosted = await startIsolatedHosted({ recommendationV4: true });
  t.after(hosted.close);
  const { cookie } = await hosted.createSession({ id: 1 });
  const headers = { Cookie: cookie, Origin: hosted.appOrigin, "X-Forwarded-Proto": "https", "Content-Type": "application/json" };
  headers["X-Tracker-Session"] = (await (await fetch(`${hosted.origin}/api/me`, { headers })).json()).sessionBinding;
  const today = new Date().toISOString();
  const rep = (id, extra) => ({ id, attemptId: id, date: today.slice(0, 10), occurredAt: today, attemptType: "new", ...extra });
  const problem = (slug, entry) => ({ id: slug, title: slug, titleSlug: slug, topic: "Stack", difficulty: "Medium", status: "active", stage: 1, reviewHistory: [entry] });
  const state = { ...createEmptyState(), problems: [
    problem("slow-alone", rep("a", { grade: "yellow", assistance: "none", gradingVersion: 2 })),
    problem("with-a-hint", rep("b", { grade: "yellow", assistance: "hint", gradingVersion: 2 })),
    problem("old-yellow", rep("c", { grade: "yellow", assistance: "none" })),
    problem("clean", rep("d", { grade: "green", assistance: "none", gradingVersion: 2 })),
  ] };
  const saved = await fetch(`${hosted.origin}/api/state`, { method: "POST", headers, body: JSON.stringify(state) });
  assert.equal(saved.status, 200, await saved.text());
  const joined = await fetch(`${hosted.origin}/api/leaderboard/profile`, { method: "POST", headers, body: JSON.stringify({ displayName: "Tester", leaderboardOptedIn: true, optedIn: true }) });
  assert.equal(joined.status, 200, await joined.text());
  const response = await fetch(`${hosted.origin}/api/leaderboard`, { headers });
  const body = await response.text();
  assert.equal(response.status, 200, body);
  const [row] = JSON.parse(body).rows;
  assert.equal(row.weekly.independentReps, 2, "slow-alone and clean");
  assert.equal(row.lifetime.independentProblems, 2);
});
