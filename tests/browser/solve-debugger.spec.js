const { expect, test } = require("@playwright/test");
const { emptyState, startIsolatedQa } = require("../helpers/qa-server");

test("code in the debugger can't reach the account or anything else", async ({ page }) => {
  test.slow();
  const qa = await startIsolatedQa(emptyState, { env: { FEATURE_SOLVE_EDITOR: "true" } });
  try {
    await page.goto(`${qa.origin}/index.html`);
    const answers = await page.evaluate(async () => {
      const worker = new Worker("/solve-debugger-worker.js", { type: "module" });
      const next = () => new Promise((resolve, reject) => {
        worker.onmessage = ({ data }) => resolve(data);
        worker.onerror = reject;
      });
      if ((await next()).type !== "ready") throw new Error("Python did not start");
      const starter = "class Solution:\n    def f(self, n):\n        ";
      const run = (body) => {
        worker.postMessage({ id: 1, starter, code: `${starter}${body.split("\n").join("\n        ")}`, lines: ["3"] });
        return next().then(({ result }) => [result.error?.message || result.returned, ...result.steps.filter(({ event }) => event === "yield").map(({ value }) => `yielded ${value}`)].join());
      };
      return [
        await run("return n + 1"),
        await run("@cache\ndef down(i): return 0 if i == 0 else 1 + down(i - 1)\nreturn down(700)"),
        await run("def each():\n    yield 5\nreturn list(each())"),
        await run("import js\nrequest = js.XMLHttpRequest.new()\nrequest.open('GET', js.location.origin + '/api/state', False)\nrequest.send()\nreturn request.responseText"),
        await run("from pyodide.code import run_js\nreturn run_js('1 + 1')"),
      ];
    });
    expect(answers[0]).toBe("4");
    expect(answers[1]).toBe("700");
    expect(answers[2]).toBe("[5],yielded 5");
    expect(answers[3]).toContain("NetworkError");
    expect(answers[4]).toContain("Content Security Policy");
    const response = await page.request.get(`${qa.origin}/index.html`);
    expect(response.headers()["content-security-policy"]).not.toContain("wasm");
  } finally {
    await qa.close();
  }
});
