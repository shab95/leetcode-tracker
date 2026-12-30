// Runs the user's Python for the debugger, in the browser. server.js gives this worker its own content policy:
// it may run WebAssembly, and it can load the files below but reach nothing else.
import { loadPyodide } from "/pyodide/314.0.8/pyodide.mjs";

const ready = (async () => {
  const [python, source] = await Promise.all([
    loadPyodide({ indexURL: "/pyodide/314.0.8/" }),
    fetch("/pyodide/solve-debugger.py").then((response) => {
      if (!response.ok) throw new Error("The debugger could not be loaded.");
      return response.text();
    }),
  ]);
  python.runPython(source);
  return python.globals.get("debug");
})();
ready.then(() => postMessage({ type: "ready" }), () => postMessage({ type: "failed" }));

self.onmessage = async ({ data }) => {
  try {
    const debug = await ready;
    postMessage({ type: "result", id: data.id, result: JSON.parse(debug(data.code, data.starter, data.lines)) });
  } catch {
    // Very deep calls can overflow the browser's own stack, and Python doesn't recover from that.
    postMessage({ type: "crashed", id: data.id });
  }
};
