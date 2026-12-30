const http = require("node:http");
const { once } = require("node:events");

const NOTE = { doing: "Started a loop.", approach: "hash map", concern: "", speak: false };
const REVIEW = { summary: "You went straight to a map.", path: [{ minute: 1, text: "You wrote the loop." }], well: "You tested early.", slowed: "Nothing did.", complexity: "O(n) time and O(n) extra space.", next: "Say the invariant first.",
  suggestion: { result: "alone", why: "Your first submission was accepted.", efficiency: "expected", trouble: [], slip: "syntax-api", note: "Look up the partner before storing the number." } };

// Answers /v1/responses like OpenAI does and records what it was sent. `requests` are the interviewer's turns, `looks` its silent notes.
async function startFakeOpenAI() {
  const fake = { requests: [], looks: [], reply: () => ({ say: "What does your loop do?", hint: false }), note: () => NOTE, review: () => REVIEW, failure: null };
  const server = http.createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    const sent = { url: request.url, key: request.headers.authorization, body: JSON.parse(body) };
    const job = sent.body.text.format.name;
    (job === "watch_note" ? fake.looks : fake.requests).push(sent);
    const answer = { watch_note: fake.note, review: fake.review }[job] || fake.reply;
    const { status = 200, payload } = fake.failure || {};
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(payload || {
      status: "completed",
      output: [{ type: "reasoning", summary: [] }, { type: "message", content: [{ type: "output_text", text: JSON.stringify(answer(sent.body)) }] }],
      usage: { input_tokens: 2000, input_tokens_details: { cached_tokens: 1000, cache_write_tokens: 0 }, output_tokens: 100, cost: 0.0002 },
    }));
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  fake.origin = `http://127.0.0.1:${server.address().port}`;
  fake.close = () => new Promise((resolve) => server.close(resolve));
  return fake;
}

module.exports = { startFakeOpenAI };
