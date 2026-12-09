const assert = require("node:assert/strict");
const test = require("node:test");
const { startIsolatedQa } = require("./helpers/qa-server");

test("simultaneous local full-state writes from one revision return a conflict for the stale write", { timeout: 15_000 }, async (t) => {
  const { origin: baseUrl, close } = await startIsolatedQa();
  t.after(close);

  const initial = await (await fetch(`${baseUrl}/api/state`)).json();
  const candidate = (scope) => ({
    ...initial,
    version: 5,
    revision: initial.revision,
    trainingProfile: { ...initial.trainingProfile, studyListScope: scope },
  });
  const responses = await Promise.all([
    fetch(`${baseUrl}/api/state`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(candidate("blind75")),
    }),
    fetch(`${baseUrl}/api/state`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(candidate("auto")),
    }),
  ]);

  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
  const conflict = await responses.find((response) => response.status === 409).json();
  assert.equal(conflict.currentRevision, Number(initial.revision || 0) + 1);
  const saved = await (await fetch(`${baseUrl}/api/state`)).json();
  assert.equal(saved.revision, Number(initial.revision || 0) + 1);
  assert.ok(["blind75", "auto"].includes(saved.trainingProfile.studyListScope));
});
