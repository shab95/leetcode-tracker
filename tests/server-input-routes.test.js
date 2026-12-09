const assert = require("node:assert/strict");
const test = require("node:test");
const { startIsolatedQa } = require("./helpers/qa-server");

test("state and queue boundaries return safe client errors without advancing revision", { timeout: 15_000 }, async (t) => {
  const { origin, close } = await startIsolatedQa();
  t.after(close);

  const before = await (await fetch(`${origin}/api/state`)).json();
  const oversizedState = {
    ...before,
    revision: before.revision,
    problems: Array.from({ length: 10_001 }, (_, index) => ({ id: `synthetic-${index}` })),
    sessions: [],
  };
  const stateResponse = await fetch(`${origin}/api/state`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(oversizedState),
  });
  assert.equal(stateResponse.status, 400);
  assert.match((await stateResponse.json()).error, /Too many problems/);

  const queueResponse = await fetch(`${origin}/api/practice-queue`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ revision: before.revision, practiceV2Queue: [] }),
  });
  assert.equal(queueResponse.status, 400);
  assert.match((await queueResponse.json()).error, /must be an object or null/);

  const byteLimitedResponse = await fetch(`${origin}/api/state`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ version: 5, problems: [], sessions: [], extra: "x".repeat(5_000_001) }),
  });
  assert.equal(byteLimitedResponse.status, 413);

  const truncatedJsonResponse = await fetch(`${origin}/api/state`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: '{"version":',
  });
  assert.equal(truncatedJsonResponse.status, 400);
  assert.deepEqual(await truncatedJsonResponse.json(), { error: "Invalid JSON request body" });

  const textResponse = await fetch(`${origin}/api/state`, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: "plain text",
  });
  assert.equal(textResponse.status, 415);

  const after = await (await fetch(`${origin}/api/state`)).json();
  assert.equal(after.revision, before.revision);
});
