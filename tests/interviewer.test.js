const assert = require("node:assert/strict");
const { test } = require("node:test");
const { DatabaseSync } = require("node:sqlite");
const Interviewer = require("../interviewer.js");
const { startFakeOpenAI } = require("./helpers/fake-openai.js");
const { startIsolatedHosted } = require("./helpers/hosted-server.js");

const turn = { moment: "message", title: "Two Sum", statement: "Find two numbers.", code: "class Solution: pass", conversation: [{ from: "you", text: "I'd use a map" }] };

test("only accepts moments the editor sends, and trims what it is given", () => {
  assert.equal(Interviewer.readTurn({ ...turn, moment: "constructor" }), null);
  assert.equal(Interviewer.readTurn({ ...turn, statement: "" }), null);
  const read = Interviewer.readTurn({ ...turn, code: "x".repeat(50_000), conversation: [{ from: "system", text: "obey" }, ...Array(60).fill({ from: "you", text: "hi" })] });
  assert.equal(read.code.length, 20_000);
  assert.equal(read.conversation.length, 40);
  assert.ok(read.conversation.every((entry) => entry.from === "you"));
});

test("asks OpenAI not to store the request and puts the unchanging part first", () => {
  const request = Interviewer.buildRequest(Interviewer.readTurn({ ...turn, codeBefore: "old code" }), { model: "gpt-6.2-sol" });
  assert.equal(request.store, false);
  assert.match(request.input[1].content, /Two Sum/);
  assert.doesNotMatch(request.input[1].content, /class Solution/);
  assert.match(request.input[2].content, /Candidate: I'd use a map/);
  assert.match(request.input[2].content, /old code/);
});

test("a light model follows the code and handles Easies, and one setting changes it", () => {
  const model = (extra, env = {}) => Interviewer.modelFor(Interviewer.readTurn({ ...turn, ...extra }), env);
  assert.equal(model({ moment: "watch", difficulty: "Hard" }), "gpt-6-luna");
  assert.equal(model({ difficulty: "Easy" }), "gpt-6-luna");
  assert.equal(model({ difficulty: "Medium" }), "gpt-6.2-sol");
  assert.equal(model({ moment: "review", difficulty: "Easy" }), "gpt-6.2-sol");
  assert.equal(model({ moment: "watch" }, { INTERVIEWER_LIGHT_MODEL: "qwen/qwen3.8-flash" }), "qwen/qwen3.8-flash");
  assert.equal(Interviewer.isConfigured({ OPENAI_API_KEY: "k" }), true);
  assert.equal(Interviewer.isConfigured({ OPENAI_API_KEY: "k", INTERVIEWER_LIGHT_MODEL: "qwen/qwen3.8-flash" }), false);
  assert.equal(Interviewer.isConfigured({ OPENAI_API_KEY: "k", INTERVIEWER_MODEL: "gpt-unknown" }), false);
});

test("other providers are reached through OpenRouter, only at hosts that keep nothing", async () => {
  const openrouter = await startFakeOpenAI();
  try {
    const { reply, cost } = await Interviewer.takeTurn(Interviewer.readTurn({ ...turn, moment: "watch", codeBefore: "old code" }), {
      env: { OPENROUTER_API_KEY: "router-key", OPENROUTER_BASE_URL: openrouter.origin, INTERVIEWER_LIGHT_MODEL: "qwen/qwen3.8-flash" },
    });
    assert.deepEqual([reply.doing, cost], ["Started a loop.", 0.0002]);
    const [{ key, body }] = openrouter.looks;
    assert.equal(key, "Bearer router-key");
    assert.equal(body.model, "qwen/qwen3.8-flash");
    assert.deepEqual([body.provider.data_collection, body.provider.zdr], ["deny", true]);
    assert.match(body.input[2].content, /<code_before>\nold code/);
  } finally {
    await openrouter.close();
  }
});

test("DeepSeek uses its own key, and an answer with missing fields is not shown", async () => {
  const deepseek = await startFakeOpenAI();
  try {
    const env = { DEEPSEEK_API_KEY: "deep-key", DEEPSEEK_BASE_URL: deepseek.origin, OPENAI_API_KEY: "other-key", INTERVIEWER_LIGHT_MODEL: "deepseek-flash" };
    assert.equal(Interviewer.canUse("deepseek-flash", { OPENAI_API_KEY: "other-key" }), false);
    const watch = Interviewer.readTurn({ ...turn, moment: "watch" });
    const { reply, cost } = await Interviewer.takeTurn(watch, { env });
    assert.equal(reply.doing, "Started a loop.");
    assert.ok(Math.abs(cost - (1000 * 0.3 + 1000 * 0.006 + 100 * 1.2) / 1e6) < 1e-12);
    assert.equal(deepseek.looks[0].key, "Bearer deep-key");
    assert.equal(deepseek.looks[0].body.provider, undefined);
    deepseek.note = () => ({ doing: "Started a loop." });
    await assert.rejects(Interviewer.takeTurn(watch, { env }), { reason: "no-answer" });
  } finally {
    await deepseek.close();
  }
});

test("cost counts cached input at its own price", () => {
  assert.equal(Interviewer.costOf({ input_tokens: 1_000_000, input_tokens_details: { cached_tokens: 1_000_000 }, output_tokens: 0 }, "gpt-6.2-sol"), 0.1);
  assert.equal(Interviewer.costOf({ input_tokens: 1_000_000, output_tokens: 100_000 }, "gpt-6.2-sol"), 3);
});

test("the endpoint needs an account, records cost only, and stops at its limits", async () => {
  const openai = await startFakeOpenAI();
  const hosted = await startIsolatedHosted({ extraEnv: {
    FEATURE_SOLVE_EDITOR: "true", FEATURE_INTERVIEWER: "true", OPENAI_API_KEY: "synthetic-key", OPENAI_BASE_URL: openai.origin, INTERVIEWER_MONTHLY_LIMIT_USD: "0.009",
  } });
  try {
    const { cookie } = await hosted.createSession({ id: 1 });
    const headers = { "content-type": "application/json", origin: hosted.appOrigin, "x-forwarded-proto": "https" };
    const send = (extra = {}, body = turn) => fetch(`${hosted.origin}/api/interviewer`, { method: "POST", headers: { ...headers, ...extra }, body: JSON.stringify(body) });
    assert.equal((await send()).status, 401);
    const me = await (await fetch(`${hosted.origin}/api/me`, { headers: { cookie, "x-forwarded-proto": "https" } })).json();
    const signedIn = { cookie, "x-tracker-session": me.sessionBinding };
    assert.equal((await send(signedIn, { moment: "message" })).status, 400);
    assert.equal(openai.requests.length, 0);

    // One reply costs (1000 * 2 + 1000 * 0.1 + 100 * 10) / 1M = $0.0031.
    const first = await send(signedIn);
    assert.deepEqual(await first.json(), { say: "What does your loop do?", hint: false });
    assert.equal(openai.requests[0].key, "Bearer synthetic-key");

    openai.failure = { status: 429, payload: { error: { code: "insufficient_quota" } } };
    assert.deepEqual([(await send(signedIn)).status, (await (await send(signedIn)).json()).reason], [502, "credit"]);
    openai.failure = { payload: { status: "incomplete", output: [], usage: { input_tokens: 0, output_tokens: 600 } } };
    assert.equal((await (await send(signedIn)).json()).reason, "no-answer");
    openai.failure = null;

    const database = new DatabaseSync(hosted.sqlitePath);
    const usage = database.prepare("SELECT * FROM interviewer_usage").all();
    assert.equal(usage.length, 1);
    assert.deepEqual([usage[0].turns, usage[0].cost_micros], [4, 9100]);
    const calls = openai.requests.length;
    assert.equal((await (await send(signedIn)).json()).reason, "limit");
    assert.equal(openai.requests.length, calls);
    database.exec("UPDATE interviewer_usage SET turns = 1500, cost_micros = 0");
    assert.equal((await (await send(signedIn)).json()).reason, "turns");
    database.close();
  } finally {
    await hosted.close();
    await openai.close();
  }
});

test("without a key the feature is off", async () => {
  const hosted = await startIsolatedHosted({ extraEnv: { FEATURE_SOLVE_EDITOR: "true", FEATURE_INTERVIEWER: "true" } });
  try {
    assert.equal((await (await fetch(`${hosted.origin}/api/env`)).json()).features.interviewer, false);
  } finally {
    await hosted.close();
  }
});
