const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const { webcrypto } = require("node:crypto");
const scripts = ["capture-storage.js", "tracker-bridge.js"].map((script) => fs.readFileSync(path.join(__dirname, "../extension/leetcode-history", script), "utf8"));

function fixture(bindings = ["session-a", "session-a"]) {
  const sent = [];
  let listener;
  let fetches = 0;
  const location = { origin: "https://tracker.example", protocol: "https:", pathname: "/settings" };
  const handlers = new Set();
  const emit = (data) => handlers.forEach((handler) => handler({ source: window, origin: location.origin, data }));
  const window = {
    location,
    confirm: () => true,
    postMessage(data, origin) {
      sent.push([data, origin]);
      emit({ source: "dsa-tracker", type: "LEETCODE_PROGRESS_ACCEPTED", transferId: data.transferId });
    },
    addEventListener: (_event, handler) => handlers.add(handler),
    removeEventListener: (_event, handler) => handlers.delete(handler),
  };
  const panels = { "#appTopbar": { hidden: false }, "#leetcodeImportCard": { hidden: false, dataset: { ready: "true" } }, "#accountLabel": { textContent: "alice@example.test" } };
  const document = { querySelector: (selector) => panels[selector], documentElement: { classList: { contains: () => false } } };
  const stored = { leetcodeProgressCapture: { rows: [{ title: "Sample" }], captureId: "capture-a" } };
  const chrome = {
    runtime: { id: "extension", onMessage: { addListener: (fn) => { listener = fn; } } },
    storage: { local: {
      get: async (keys) => Object.fromEntries([keys].flat().map((key) => [key, stored[key]])),
      set: async (entries) => Object.assign(stored, entries),
      remove: async (key) => { delete stored[key]; },
    } },
  };
  const fetch = async () => ({ ok: true, json: async () => ({ authenticated: true, allowed: true, user: { email: "alice@example.test" }, sessionBinding: bindings[fetches++] }) });
  const context = vm.createContext({ window, document, chrome, fetch, Date, crypto: webcrypto, setTimeout, clearTimeout });
  for (const source of scripts) vm.runInContext(source, context);
  return {
    sent, window, panels, stored, emit,
    storage: vm.runInContext("LeetcodeCaptureStorage", context),
    send: () => new Promise((resolve) => listener({ type: "SEND_CAPTURE" }, { id: "extension" }, resolve)),
  };
}

test("extension does not transfer on page load and explicitly confirmed transfer succeeds", async () => {
  const f = fixture();
  assert.equal(f.sent.length, 0);
  assert.equal((await f.send()).ok, true);
  assert.equal(f.sent.length, 1);
  assert.equal(f.sent[0][0].captureId, "capture-a");
});

test("hosted review hands the summary to the verified tracker tab", async () => {
  const f = fixture();
  const history = [{ slug: "two-sum", sessions: [] }];
  await f.storage.save({ captureId: "summary", history, rows: [{ code: "ignored legacy data" }] });
  f.window.confirm = () => assert.fail("The user confirms saving on the tracker website");
  assert.equal(f.sent.length, 0);
  assert.equal((await f.send()).ok, true);
  assert.equal(f.sent.length, 1);
  const [[payload, origin]] = f.sent;
  assert.equal(origin, "https://tracker.example");
  assert.deepEqual(payload.history, history);
  assert.equal(Object.hasOwn(payload, "rows"), false);
  assert.deepEqual((await f.storage.read()).capture.history, history);
});

test("extension refuses transfer if session changes during confirmation", async () => {
  const f = fixture(["session-a", "session-b"]);
  assert.equal((await f.send()).ok, false);
  assert.equal(f.sent.length, 0);
});

test("extension keeps the scan when the review destination is local", async () => {
  const f = fixture();
  f.window.location.origin = "http://localhost:5174";
  f.window.location.protocol = "http:";
  assert.equal((await f.send()).ok, false);
  assert.equal(f.sent.length, 0);
  assert.equal((await f.storage.read()).capture.captureId, "capture-a");
});

test("extension refuses transfer if destination changes during confirmation", async () => {
  const f = fixture();
  f.window.confirm = () => { f.window.location.pathname = "/other"; return true; };
  assert.equal((await f.send()).ok, false);
  assert.equal(f.sent.length, 0);
});

test("an earlier capture's applied acknowledgement cannot remove its replacement", async () => {
  const f = fixture();
  await f.storage.save({ captureId: "capture-first", rows: [{ title: "First sample" }] });
  assert.equal((await f.send()).ok, true);
  const replacement = { captureId: "capture-next", rows: [{ title: "Next sample" }] };
  await f.storage.save(replacement);
  f.emit({ source: "dsa-tracker", type: "LEETCODE_PROGRESS_APPLIED", captureId: "capture-first" });
  assert.deepEqual((await f.storage.read()).capture, replacement);
});

test("extension requests no consent or transfer when the tracker has import disabled", async () => {
  const f = fixture();
  f.panels["#leetcodeImportCard"].hidden = true;
  f.window.confirm = () => assert.fail("Unexpected confirmation");
  assert.equal((await f.send()).ok, false);
  assert.equal(f.sent.length, 0);
});
