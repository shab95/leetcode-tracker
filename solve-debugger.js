// The debugger panel in the Solve editor. It runs the code on one test case with Python in the browser, records
// every step, and lets the user go forward and back through them. LeetCode still decides what is right.
(function initSolveDebugger(root) {
  "use strict";

  const WORKER = "/solve-debugger-worker.js?v=1";
  const LOAD_LIMIT_MS = 90_000;
  const RUN_LIMIT_MS = 10_000;
  const HELP = "Click Debug to go through your code line by line on the selected test case.";

  function create({ el, button, showLine }) {
    const panel = el("div", { className: "solve-scroll solve-debug" });
    let worker = null;
    let loading = null;
    let lastId = 0;
    let shown = false;
    let pending = false;

    const say = (text, className = "") => {
      shown = pending = false;
      showLine(0);
      const message = el("p", { className, textContent: text });
      message.setAttribute("role", "status");
      panel.replaceChildren(message);
    };

    function stopWorker() {
      worker?.terminate();
      worker = loading = null;
      delete panel.dataset.running;
    }

    // Python is a large download, so it starts at the first use and stays ready afterwards.
    function ready() {
      loading ??= new Promise((resolve, reject) => {
        worker = new Worker(WORKER, { type: "module" });
        const timer = setTimeout(() => reject(new Error("slow")), LOAD_LIMIT_MS);
        worker.onmessage = ({ data }) => {
          clearTimeout(timer);
          if (data.type === "ready") resolve();
          else reject(new Error(data.type));
        };
        worker.onerror = () => reject(new Error("failed"));
      });
      // Tries from the start next time, even when nobody waits for this one any more.
      const mine = loading;
      mine.catch(() => { if (loading === mine) stopWorker(); });
      return loading;
    }

    const run = (request) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("endless")), RUN_LIMIT_MS);
      worker.onmessage = ({ data }) => {
        if (data.id !== request.id) return;
        clearTimeout(timer);
        if (data.type === "crashed") reject(new Error("crashed"));
        else resolve(data.result);
      };
      worker.onerror = () => {
        clearTimeout(timer);
        reject(new Error("failed"));
      };
      worker.postMessage(request);
    });

    // Some problems build their input in ways the test case doesn't show, such as a cycle or a graph.
    function isSupported(starter, lines) {
      if (/^(?!\s*#).*\bNode\b/m.test(starter)) return false;
      const methods = starter.match(/^    def \w+/gm) || [];
      return !/^class Solution\b/m.test(starter) || (methods.length === 1 && root.SolveDebugger.inputs(starter) === lines.length);
    }

    async function start({ code, starter, lines, label }) {
      const id = lastId += 1;
      if (!isSupported(starter, lines)) {
        say("This problem’s test cases need a special setup that the debugger can’t do yet. Run still works.");
        return;
      }
      // A run that is still going would hold up this one.
      if (worker && panel.dataset.running) stopWorker();
      say(loading ? "Running your code…" : "Getting Python ready. This takes a few seconds the first time.");
      pending = true;
      try {
        await ready();
        if (id !== lastId) return;
        panel.dataset.running = "true";
        const result = await run({ id, code, starter, lines });
        delete panel.dataset.running;
        if (id === lastId) show(result, label);
      } catch (error) {
        if (id !== lastId) return;
        delete panel.dataset.running;
        stopWorker();
        say(error.message === "crashed" ? "Your code needed more memory or nested calls than the debugger has. Try a smaller test case. Run still works."
          : error.message === "endless" ? "Your code was still running after 10 seconds, so the debugger stopped it. Look for a loop that never ends, or try a smaller test case."
          : "The debugger couldn’t start. Check your connection and try again. Run still works.", "solve-problem");
      }
    }

    function show({ steps, output, full, error, returned, changed }, label) {
      if (!steps.length) {
        say(error ? `${error.message}${error.line ? ` (line ${error.line})` : ""}` : "None of your code ran on this case.", error ? "solve-problem" : "");
        if (error?.line) showLine(error.line);
        shown = true;
        return;
      }
      shown = true;
      let at = 0;
      const back = button("solve-icon", "", "back", "Step back");
      const next = button("solve-icon", "", "forward", "Step forward");
      const slider = el("input", { type: "range", min: 0, max: steps.length - 1, value: 0 });
      slider.setAttribute("aria-label", "Step");
      const count = el("span", { className: "solve-debug-count" });
      const where = el("p", { className: "solve-debug-where" });
      where.setAttribute("aria-live", "polite");
      const variables = el("dl", { className: "solve-debug-variables" });
      const printed = el("div", { className: "solve-values" });
      const end = el("p", { className: "solve-debug-end" });

      function draw() {
        const step = steps[at];
        // Compare with the last step of the same call, so a value counts as changed only when this call changed it.
        let before = null;
        for (let index = at - 1; index >= 0 && !before; index -= 1) {
          if (steps[index].depth < step.depth) break;
          if (steps[index].depth === step.depth && ["return", "raise"].includes(steps[index].event)) break;
          if (steps[index].depth === step.depth) before = new Map(steps[index].variables);
        }
        back.disabled = at === 0;
        next.disabled = at === steps.length - 1;
        slider.value = String(at);
        slider.setAttribute("aria-valuetext", `Step ${at + 1} of ${steps.length}, line ${step.line}`);
        count.textContent = `${at + 1} / ${steps.length}`;
        const inside = `${step.name}${step.depth > 1 ? `, ${step.depth} calls deep` : ""}`;
        where.replaceChildren(...(step.event === "return" || step.event === "yield" ? [`Line ${step.line} in ${inside} ${step.event === "yield" ? "yielded" : "returned"} `, el("code", { textContent: step.value })]
          : step.event === "raise" ? [`Line ${step.line} in ${inside} stopped with an error`]
            : [`About to run line ${step.line} in ${inside}`]));
        variables.replaceChildren(...step.variables.map(([name, value]) => {
          const isNew = !before || before.get(name) !== value;
          return el("div", { className: isNew && at > 0 ? "is-changed" : "" }, el("dt", { textContent: name }), el("dd", { textContent: value }));
        }));
        const text = output.slice(0, step.printed);
        printed.hidden = !text;
        printed.replaceChildren(el("span", { textContent: "Printed so far" }), el("pre", { textContent: text }));
        const last = at === steps.length - 1;
        end.hidden = !last;
        end.className = `solve-debug-end${error ? " solve-problem" : ""}`;
        end.textContent = !last ? "" : error ? `${error.message}${error.line ? ` (line ${error.line})` : ""}`
          : full ? `The debugger stops after ${steps.length.toLocaleString("en-US")} steps or a lot of printing. Try a smaller test case to see the end.`
            : `Finished. Your code returned ${returned}.${changed ? ` The first input is now ${changed}.` : ""}`;
        showLine(step.line);
      }

      const move = (to) => {
        at = Math.min(steps.length - 1, Math.max(0, to));
        draw();
      };
      back.addEventListener("click", () => move(at - 1));
      next.addEventListener("click", () => move(at + 1));
      slider.addEventListener("input", () => move(Number(slider.value)));
      draw();
      panel.replaceChildren(el("div", { className: "solve-debug-bar" }, el("strong", { textContent: label }), back, slider, next, count), where, end, variables, printed);
      // Someone who went on typing keeps their place.
      if (document.activeElement === document.body || document.activeElement?.closest(".solve-bar")) slider.focus();
    }

    say(HELP);
    return {
      panel,
      start,
      // The steps belong to the code they were recorded from.
      codeChanged() {
        if (!shown && !pending) return;
        lastId += 1;
        if (panel.dataset.running) stopWorker();
        say(`Your code changed. ${HELP}`);
      },
      hideLine: () => showLine(0),
      close: () => {
        lastId += 1;
        stopWorker();
      },
    };
  }

  // How many inputs the one method in the starting code takes, without self.
  function inputs(starter) {
    const signature = /^    def \w+\((.*)\)/m.exec(starter)?.[1] || "";
    let depth = 0;
    let count = 0;
    for (const character of signature) {
      if (character === "[") depth += 1;
      if (character === "]") depth -= 1;
      if (character === "," && depth === 0) count += 1;
    }
    return count;
  }

  root.SolveDebugger = Object.freeze({ create, inputs });
})(globalThis);
