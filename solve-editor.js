// The in-app editor for the Solve step. LeetCode stays the judge: the extension passes requests to the
// user's own signed-in LeetCode tab. Statements are shown but never saved. Code stays in this browser tab.
(function initSolveEditor(root) {
  "use strict";

  const LANGUAGE_KEY = "leetcode-tracker.solve-editor-language.v1";
  const WIDE_SCREEN = "(min-width: 900px)";
  const HELLO_TIMEOUT_MS = 1_500;
  const REQUEST_TIMEOUT_MS = 100_000;
  const STATEMENT_TAGS = new Set(["P", "DIV", "SPAN", "STRONG", "B", "EM", "I", "U", "CODE", "PRE", "UL", "OL", "LI", "SUP", "SUB",
    "BR", "HR", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "IMG", "H1", "H2", "H3", "H4", "BLOCKQUOTE", "FONT"]);
  const DROPPED_TAGS = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "TEMPLATE", "NOSCRIPT", "SVG", "MATH"]);

  let current = null;

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  // Rebuilds LeetCode's HTML from an allowed list of tags, so nothing in it can run or restyle the page.
  function cleanStatement(html) {
    const source = new DOMParser().parseFromString(html, "text/html");
    const copy = (from, to) => {
      for (const child of from.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) to.append(child.data);
        if (child.nodeType !== Node.ELEMENT_NODE) continue;
        const tag = child.tagName.toUpperCase();
        if (DROPPED_TAGS.has(tag)) continue;
        if (!STATEMENT_TAGS.has(tag)) {
          copy(child, to);
          continue;
        }
        if (tag === "IMG") {
          const src = safeImage(child.getAttribute("src"));
          if (src) to.append(el("img", { src, alt: child.getAttribute("alt") || "Diagram from the problem statement", loading: "lazy" }));
          continue;
        }
        const clean = el(tag === "FONT" ? "span" : tag.toLowerCase());
        copy(child, clean);
        to.append(clean);
      }
    };
    const fragment = document.createDocumentFragment();
    copy(source.body, fragment);
    return fragment;
  }

  function safeImage(value) {
    try {
      const url = new URL(value, "https://leetcode.com/");
      return url.origin === "https://assets.leetcode.com" ? url.href : "";
    } catch {
      return "";
    }
  }

  function ask(action, payload = {}, timeout = REQUEST_TIMEOUT_MS) {
    return new Promise((resolve) => {
      const id = crypto.randomUUID();
      const finish = (result) => {
        clearTimeout(timer);
        window.removeEventListener("message", receive);
        resolve(result);
      };
      const receive = (event) => {
        if (event.source !== window || event.origin !== window.location.origin) return;
        if (event.data?.source === "solve-extension" && event.data.type === "SOLVE_EDITOR_RESPONSE" && event.data.id === id) finish(event.data.result);
      };
      const timer = setTimeout(() => finish({ ok: false, reason: action === "hello" ? "no-extension" : "no-result" }), timeout);
      window.addEventListener("message", receive);
      window.postMessage({ source: "solve-app", type: "SOLVE_EDITOR_REQUEST", id, action, payload }, window.location.origin);
    });
  }

  function explain(result, action = "load") {
    if (result.reason === "premium") return "This problem needs LeetCode Premium, and the LeetCode account in this browser doesn’t have it.";
    if (result.reason === "signed-out" || result.status === 401 || result.status === 403) return "LeetCode turned this down. Open leetcode.com, check that you’re signed in, then try again.";
    if (result.status === 429) return "LeetCode says that was too many requests. Wait a few seconds, then try again.";
    if (result.reason === "busy") return "Another run is still going. Wait for it to finish.";
    if (result.reason === "extension") return "The extension was updated or turned off. Reload this page and try again.";
    if (action === "submit" && (result.reason === "no-result" || result.reason === "leetcode-tab" || result.status === 0)) {
      return "The result didn’t come back, but LeetCode may have your submission. Check your submissions there before sending it again.";
    }
    if (result.reason === "no-result") return "LeetCode took too long to answer. Try again.";
    return "Couldn’t reach LeetCode. Try again, or solve this one on LeetCode.";
  }

  function readDraft(key, attemptId) {
    try {
      const draft = JSON.parse(sessionStorage.getItem(key) || "null");
      return draft?.attemptId === attemptId && draft.code && typeof draft.code === "object" ? draft : null;
    } catch {
      return null;
    }
  }

  function preferredLanguage() {
    try { return localStorage.getItem(LANGUAGE_KEY) || "python3"; } catch { return "python3"; }
  }

  function createSession({ attemptId, slug, title, startedAt, draftKey, container }) {
    const session = { attemptId, draftKey, problem: null, editor: null, sending: false, closed: false };
    const draft = readDraft(draftKey, attemptId) || { attemptId, language: "", code: {} };
    let saveTimer = 0;

    const notice = el("p", { className: "solve-editor-notice" });
    notice.setAttribute("role", "status");
    const retry = el("button", { className: "ghost-btn", type: "button", textContent: "Try again", hidden: true });
    const statement = el("div", { className: "solve-statement", tabIndex: 0 });
    statement.setAttribute("role", "region");
    statement.setAttribute("aria-label", `${title} statement`);
    const language = el("select");
    language.setAttribute("aria-label", "Programming language");
    const clock = el("span", { className: "solve-clock" });
    clock.setAttribute("aria-label", "Time spent");
    const reset = el("button", { className: "text-btn", type: "button", textContent: "Reset code" });
    const host = el("div", { className: "solve-code" });
    const input = el("textarea", { rows: 4, spellcheck: false });
    const inputBox = el("details", { className: "solve-input" }, el("summary", { textContent: "Test inputs" }),
      el("label", {}, el("span", { textContent: "Run uses these. Put each value on its own line." }), input));
    const run = el("button", { className: "ghost-btn", type: "button", textContent: "Run" });
    const submit = el("button", { className: "primary-btn", type: "button", textContent: "Submit to LeetCode" });
    const result = el("div", { className: "solve-result" });
    result.setAttribute("role", "status");
    const work = el("div", { className: "solve-work" },
      el("div", { className: "solve-toolbar" }, language, clock, reset), host, inputBox,
      el("div", { className: "solve-actions" }, run, submit), result);
    const panes = el("div", { className: "solve-panes", hidden: true }, statement, work);
    const section = el("section", { className: "solve-editor" }, notice, retry, panes);
    section.setAttribute("aria-label", "In-app editor");
    container.before(section);

    const say = (text) => { notice.textContent = text; notice.hidden = !text; };
    const starter = (name) => session.problem.snippets.find((snippet) => snippet.langSlug === name)?.code || "";

    function saveDraft() {
      clearTimeout(saveTimer);
      saveTimer = 0;
      if (session.closed) return;
      try { sessionStorage.setItem(draftKey, JSON.stringify(draft)); } catch { /* The code still works, it just won't survive a reload. */ }
    }

    async function start() {
      retry.hidden = true;
      say("Looking for the Solve extension…");
      const hello = await ask("hello", {}, HELLO_TIMEOUT_MS);
      if (session.closed) return;
      if (!hello.ok) {
        say("To solve here, use Chrome with the Solve QA extension on. You can still solve this one on LeetCode.");
        retry.hidden = false;
        return;
      }
      say("Loading the problem from LeetCode…");
      const loaded = await ask("load", { slug });
      if (session.closed) return;
      if (!loaded.ok || !loaded.snippets?.length) {
        say(explain(loaded));
        retry.hidden = false;
        return;
      }
      session.problem = loaded;
      show(loaded);
    }

    function show(problem) {
      say(problem.signedIn ? "" : "You’re not signed in to LeetCode in this browser. Sign in there before you run or submit.");
      statement.replaceChildren(cleanStatement(problem.content));
      language.replaceChildren(...problem.snippets.map((snippet) => el("option", { value: snippet.langSlug, textContent: snippet.lang })));
      const wanted = [draft.language, preferredLanguage(), "python3"].find((name) => starter(name));
      language.value = wanted || problem.snippets[0].langSlug;
      draft.language = language.value;
      input.value = problem.examples.join("\n");
      panes.hidden = false;
      const shadow = host.shadowRoot || host.attachShadow({ mode: "open" });
      session.editor?.destroy();
      session.editor = root.SolveCodeMirror.createEditor({
        // CodeMirror adds its styles to a shadow root in a way the site's content policy allows.
        parent: shadow, root: shadow, language: language.value, dark: isDark(), label: `Code for ${title}`,
        doc: draft.code[language.value] ?? starter(language.value),
        onChange(code) {
          draft.code[language.value] = code;
          clearTimeout(saveTimer);
          saveTimer = setTimeout(saveDraft, 300);
        },
        onRun: () => void send("run"),
        onSubmit: () => void send("submit"),
      });
      sync();
    }

    async function send(kind) {
      if (session.sending || !session.editor) return;
      const code = session.editor.getCode();
      if (!code.trim()) {
        result.replaceChildren(el("p", { textContent: "Write some code first." }));
        return;
      }
      saveDraft();
      session.sending = true;
      run.disabled = submit.disabled = true;
      result.replaceChildren(el("p", { textContent: kind === "run" ? "Running on LeetCode…" : "Submitting to LeetCode…" }));
      const testInput = input.value;
      const answer = await ask(kind, { slug, questionId: session.problem.questionId, lang: language.value, code, input: testInput });
      session.sending = false;
      if (session.closed) return;
      run.disabled = submit.disabled = false;
      result.replaceChildren(...(answer.ok ? describe(kind, answer, testInput) : [el("p", { className: "solve-bad", textContent: explain(answer, kind) })]));
    }

    function describe(kind, answer, testInput) {
      const accepted = answer.verdict === "Accepted" && (kind === "submit" || answer.correct !== false);
      const verdict = kind === "run" && answer.verdict === "Accepted" ? (accepted ? "Passed these tests" : "Wrong answer") : answer.verdict || "No verdict";
      const parts = [answer.total ? `${answer.passed} of ${answer.total} tests passed` : "",
        kind === "submit" && accepted ? answer.runtime : "", kind === "submit" && accepted ? answer.memory : ""].filter(Boolean);
      const nodes = [el("p", { className: accepted ? "solve-good" : "solve-bad" }, el("strong", { textContent: verdict }), parts.length ? ` · ${parts.join(" · ")}` : "")];
      if (accepted && kind === "submit") nodes.push(el("p", { textContent: "It’s in your LeetCode history. Finish the attempt below to record how it went." }));
      if (answer.error) nodes.push(el("pre", { textContent: answer.error }));
      if (kind === "submit") {
        if (!accepted && (answer.failedInput || answer.failedExpected)) nodes.push(caseBox("First failed test", answer.failedInput, answer.failedOutput, answer.failedExpected));
        return nodes;
      }
      // LeetCode gives every example the same number of lines, one for each value.
      const perCase = Math.max(1, (session.problem.examples[0] || "").split("\n").length);
      const lines = testInput.replace(/\n+$/, "").split("\n");
      const cases = Math.min(Math.ceil(lines.length / perCase), Math.max(answer.answers.length, answer.expectedAnswers.length));
      for (let index = 0; index < cases; index += 1) {
        nodes.push(caseBox(`Test ${index + 1}`, lines.slice(index * perCase, (index + 1) * perCase).join("\n"),
          answer.answers[index], answer.expectedAnswers[index], answer.printed[index]));
      }
      return nodes;
    }

    function caseBox(name, given, output, expected, printed = "") {
      const matches = output === expected;
      const rows = [["Input", given], ["Your output", output], ["Expected", expected], ["Printed", printed]].filter(([, value]) => value);
      const box = el("details", { className: "solve-case", open: !matches }, el("summary", { textContent: `${name}${name.startsWith("Test") ? (matches ? ": same as expected" : ": different") : ""}` }));
      for (const [label, value] of rows) box.append(el("span", { textContent: label }), el("pre", { textContent: value }));
      return box;
    }

    language.addEventListener("change", () => {
      draft.language = language.value;
      try { localStorage.setItem(LANGUAGE_KEY, language.value); } catch { /* Only the preference is lost. */ }
      session.editor.setCode(draft.code[language.value] ?? starter(language.value), language.value);
      saveDraft();
    });
    // Goes through the editor, so undo brings the code back.
    reset.addEventListener("click", () => session.editor?.setCode(starter(language.value), language.value));
    run.addEventListener("click", () => void send("run"));
    submit.addEventListener("click", () => void send("submit"));
    retry.addEventListener("click", () => void start());
    window.addEventListener("pagehide", saveDraft);

    const tick = () => {
      const seconds = Math.max(0, Math.floor((Date.now() - Date.parse(startedAt)) / 1000));
      clock.textContent = Number.isFinite(seconds) ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "";
    };
    tick();
    const clockTimer = setInterval(tick, 1000);
    const themeWatcher = new MutationObserver(() => session.editor?.setDark(isDark()));
    themeWatcher.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    session.isShowing = () => !panes.hidden;
    session.saveDraft = saveDraft;
    session.close = () => {
      session.closed = true;
      clearTimeout(saveTimer);
      clearInterval(clockTimer);
      themeWatcher.disconnect();
      window.removeEventListener("pagehide", saveDraft);
      session.editor?.destroy();
      section.remove();
    };
    void start();
    return session;
  }

  const isDark = () => document.documentElement.dataset.theme === "dark";
  let solving = false;

  // The Practice page makes room for the editor only while it is on screen.
  function sync() {
    document.documentElement.classList.toggle("solving-in-app", Boolean(solving && current?.isShowing()));
  }

  function render({ phase, attemptId, slug, title, startedAt, draftKey, container }) {
    if (phase === "ready" || phase === "completed") {
      try { sessionStorage.removeItem(draftKey); } catch { /* Nothing saved to remove. */ }
    }
    if (current && (current.attemptId !== attemptId || phase === "ready" || phase === "completed")) {
      current.close();
      current = null;
    }
    solving = phase === "attempting";
    if (solving && !current && attemptId && slug && window.matchMedia(WIDE_SCREEN).matches) {
      current = createSession({ attemptId, slug, title, startedAt, draftKey, container });
    }
    if (!solving) current?.saveDraft();
    sync();
  }

  root.SolveEditor = Object.freeze({ render });
})(globalThis);
