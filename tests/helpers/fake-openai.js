const http = require("node:http");
const { once } = require("node:events");

// Answers /v1/responses like OpenAI does and records what it was sent.
async function startFakeOpenAI() {
  const fake = { requests: [], reply: () => ({ say: "What does your loop do?", hint: false }), failure: null };
  const server = http.createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    fake.requests.push({ url: request.url, key: request.headers.authorization, body: JSON.parse(body) });
    const { status = 200, payload } = fake.failure || {};
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(payload || {
      status: "completed",
      output: [{ type: "reasoning", summary: [] }, { type: "message", content: [{ type: "output_text", text: JSON.stringify(fake.reply(fake.requests.at(-1).body)) }] }],
      usage: { input_tokens: 2000, input_tokens_details: { cached_tokens: 1000, cache_write_tokens: 0 }, output_tokens: 100 },
    }));
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  fake.origin = `http://127.0.0.1:${server.address().port}`;
  fake.close = () => new Promise((resolve) => server.close(resolve));
  return fake;
}

module.exports = { startFakeOpenAI };
