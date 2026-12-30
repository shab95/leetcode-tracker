// The in-app editor for the Solve step. LeetCode stays the judge: the extension passes requests to the
// user's own signed-in LeetCode tab. Statements are shown but never saved. Code stays in this browser tab.
(function initSolveEditor(root) {
  "use strict";

  const LAYOUT_KEY = "leetcode-tracker.solve-editor-layout.v1";
  const LANGUAGE = "python3";
  const WIDE_SCREEN = "(min-width: 900px)";
  const EXTENSION_URL = "https://chromewebstore.google.com/detail/hfhdijamelapjkljbfahhghnlklfmige";
  const HELLO_TIMEOUT_MS = 1_500;
  const REQUEST_TIMEOUT_MS = 100_000;
  const MAX_CASES = 8;
  const MINUTES_LIMIT = 180;
  // The timer pauses itself after this long without typing, clicking, scrolling or moving the mouse.
  const IDLE_MS = 5 * 60_000;
  const IS_MAC = /mac/i.test(navigator.platform);
  const ICONS = {
    back: "M15 5l-7 7 7 7", forward: "M9 5l7 7-7 7", debug: "M5 5v14M10 12h9m0 0l-4-4m4 4l-4 4", play: "M8 5v14l11-7z", pause: "M8 5v14M16 5v14", submit: "M12 16V5m0 0L7 10m5-5l5 5M5 19h14",
    reset: "M4 5v5h5M4.5 10a8 8 0 1 1-.4 4", theme: "M20 14a8 8 0 1 1-10-10 7 7 0 0 0 10 10z",
    code: "M8 7l-5 5 5 5M16 7l5 5-5 5", puzzle: "M9 5a2 2 0 1 1 4 0v2h4a1 1 0 0 1 1 1v3h1a2 2 0 1 1 0 4h-1v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h3z",
    close: "M6 6l12 12M18 6L6 18", watcher: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  };
  const STATEMENT_TAGS = new Set(["P", "DIV", "SPAN", "STRONG", "B", "EM", "I", "U", "CODE", "PRE", "UL", "OL", "LI", "SUP", "SUB",
    "BR", "HR", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "IMG", "H1", "H2", "H3", "H4", "BLOCKQUOTE", "FONT"]);
  const DROPPED_TAGS = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "TEMPLATE", "NOSCRIPT", "SVG", "MATH"]);

  let current = null;
  let latestOptions = null;
  // The extension's last answer on this page. Begin rep goes straight to the editor only after a yes.
  let extensionReady = null;
  const wideScreen = window.matchMedia(WIDE_SCREEN);

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", ICONS[name]);
    svg.append(path);
    return svg;
  }

  function button(className, text, iconName = "", title = "") {
    const node = el("button", { className, type: "button", title }, ...(iconName ? [icon(iconName)] : []), ...(text ? [el("span", { textContent: text })] : []));
    if (!text) node.setAttribute("aria-label", title);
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

  async function askHello() {
    const hello = await ask("hello", {}, HELLO_TIMEOUT_MS);
    extensionReady = hello.ok && hello.allowed !== false;
    return hello;
  }

  // What Practice offers for each answer from the extension.
  const OFFERS = {
    ready: { icon: "code", title: "Solve it here", text: "Your code runs on LeetCode, and submissions count there." },
    off: { icon: "puzzle", title: "Turn on solving here", text: "This is off in your Solve extension. Turn it on to write, run and submit your code without leaving this page." },
    missing: { icon: "puzzle", title: "Solve it here with the Solve extension", text: "Add or update the extension in Chrome on a computer, then reload this page. You can also solve this one on LeetCode." },
    stale: { icon: "puzzle", title: "The Solve extension changed", text: "It was updated or turned off while this page was open. Reload the page to connect to it again." },
  };

  function explain(result, action = "load") {
    if (result.reason === "no-python") return "This problem has no Python version on LeetCode, so it can’t be solved here yet.";
    if (result.reason === "premium") return "This problem needs LeetCode Premium, and the LeetCode account in this browser doesn’t have it.";
    if (result.reason === "signed-out" || result.status === 401 || result.status === 403) return "LeetCode turned this down. Open leetcode.com, check that you’re signed in, then try again.";
    if (result.status === 429) return "LeetCode says that was too many requests. Wait a few seconds, then try again.";
    if (result.reason === "no-access") return "Solving here is turned off in the Solve extension. Turn it back on there, then try again.";
    if (result.reason === "busy") return "Another run is still going. Wait for it to finish.";
    if (result.reason === "extension") return "The extension was updated or turned off. Reload this page and try again.";
    if (action === "submit" && (result.reason === "no-result" || result.reason === "leetcode-tab" || result.status === 0)) {
      return "The result didn’t come back, but LeetCode may have your submission. Check your submissions there before sending it again.";
    }
    if (result.reason === "no-result") return "LeetCode took too long to answer. Try again.";
    return "Couldn’t reach LeetCode. Try again, or solve this one on LeetCode.";
  }

  // Plain text for the watcher. Powers would otherwise read as 104 instead of 10^4.
  function statementText(content) {
    const copy = content.cloneNode(true);
    copy.querySelectorAll("sup").forEach((node) => node.prepend("^"));
    copy.querySelectorAll("p, li, pre, br").forEach((node) => node.after("\n"));
    return copy.textContent.replace(/\n{3,}/g, "\n\n").trim();
  }

  function summarize(kind, answer, sent) {
    const lines = [`${kind === "run" ? "Run" : "Submission"}: ${answer.verdict}${kind === "run" && answer.correct === false ? " (wrong answer)" : ""}, ${answer.passed} of ${answer.total} passed`];
    if (answer.error) lines.push(answer.error);
    if (kind === "submit" && answer.failedInput) lines.push(`Failed on ${answer.failedInput}`, `Output ${answer.failedOutput}, expected ${answer.failedExpected}`);
    if (kind === "run") {
      sent.forEach((values, index) => {
        const [output, expected] = [answer.answers[index], answer.expectedAnswers[index]];
        if (output !== expected) lines.push(`Input ${values.join(", ")}: output ${output || "nothing"}, expected ${expected}`);
      });
    }
    return lines.join("\n");
  }

  function readDraft(key, attemptId) {
    try {
      const draft = JSON.parse(sessionStorage.getItem(key) || "null");
      return draft?.attemptId === attemptId ? draft : null;
    } catch {
      return null;
    }
  }

  // Reads "nums" and "target" from "def twoSum(self, nums: List[int], target: int)". Class-design problems have no single signature.
  function parameterNames(code) {
    const definitions = code.split("\n").filter((line) => /^\s*def /.test(line));
    const signature = definitions.length === 1 ? /\((.*)\)/.exec(definitions[0])?.[1] : "";
    if (!signature) return [];
    const names = [];
    let depth = 0;
    let part = "";
    for (const character of `${signature},`) {
      if (character === "," && depth === 0) {
        names.push(part.split(":")[0].trim());
        part = "";
        continue;
      }
      if (character === "[") depth += 1;
      if (character === "]") depth -= 1;
      part += character;
    }
    return names.filter((name) => name && name !== "self");
  }

  // Counts only while it runs, so breaks don't count as solving time.
  function createTimer(saved, startedAt) {
    const started = Date.parse(startedAt) || Date.now();
    const state = saved && Number.isFinite(saved.banked) ? saved : { banked: 0, since: started, changed: false };
    const elapsed = () => state.banked + (state.since === null ? 0 : Math.max(0, Date.now() - state.since));
    return {
      state,
      elapsed,
      isRunning: () => state.since !== null,
      pause(at = Date.now()) {
        if (state.since === null) return;
        state.banked += Math.max(0, at - state.since);
        state.since = null;
        state.changed = true;
      },
      start() {
        state.since ??= Date.now();
        state.accepted = false;
      },
      // LeetCode accepted the solution, so solving is over. Only the Start button continues from here.
      accept() {
        this.pause();
        state.accepted = true;
      },
      isAccepted: () => Boolean(state.accepted),
      reset() {
        state.accepted = false;
        state.banked = 0;
        if (state.since !== null) state.since = Date.now();
        state.changed = true;
      },
      // Null means the usual start-to-finish time is right.
      minutes: () => (state.changed ? Math.min(MINUTES_LIMIT, Math.max(0.1, Math.round(elapsed() / 6000) / 10)) : null),
    };
  }

  function tabs(label, items) {
    const list = el("div", { className: "solve-tabs" });
    list.setAttribute("role", "tablist");
    list.setAttribute("aria-label", label);
    const select = (name, focus = false) => items.forEach((item) => {
      const active = item.name === name;
      item.tab.setAttribute("aria-selected", String(active));
      item.tab.tabIndex = active ? 0 : -1;
      item.panel.hidden = !active;
      if (active && focus) item.tab.focus();
    });
    items.forEach((item, index) => {
      item.tab = el("button", { type: "button", className: item.className || "", textContent: item.label });
      item.tab.setAttribute("role", "tab");
      item.panel.setAttribute("role", "tabpanel");
      item.panel.setAttribute("aria-label", item.label);
      item.tab.addEventListener("click", () => select(item.name));
      item.tab.addEventListener("keydown", (event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (step) select(items[(index + step + items.length) % items.length].name, true);
      });
      list.append(item.tab);
    });
    if (items.length) select(items[0].name);
    return { list, select };
  }

  function readLayout() {
    try { return JSON.parse(localStorage.getItem(LAYOUT_KEY) || "{}") || {}; } catch { return {}; }
  }

  // A bar between two panes. Drag it, or focus it and use the arrow keys.
  // Without a `fallback`, the panes keep their natural size until the bar is moved.
  function splitter({ name, label, vertical, area, fallback }) {
    const bar = el("div", { className: `solve-splitter ${vertical ? "is-vertical" : "is-horizontal"}`, tabIndex: 0 });
    bar.setAttribute("role", "separator");
    bar.setAttribute("aria-orientation", vertical ? "vertical" : "horizontal");
    bar.setAttribute("aria-label", label);
    bar.setAttribute("aria-valuemin", "20");
    bar.setAttribute("aria-valuemax", "80");
    let size = fallback;
    const measured = () => {
      const [box, own] = [area.getBoundingClientRect(), bar.getBoundingClientRect()];
      return ((own.top + own.height / 2 - box.top) / box.height) * 100;
    };
    const set = (percent) => {
      size = percent ? Math.min(80, Math.max(20, percent)) : null;
      area.classList.toggle(`has-${name}-size`, Boolean(size));
      if (!size) return area.style.removeProperty(`--solve-${name}`);
      area.style.setProperty(`--solve-${name}`, `${size}%`);
      bar.setAttribute("aria-valuenow", String(Math.round(size)));
    };
    const save = () => {
      try { localStorage.setItem(LAYOUT_KEY, JSON.stringify({ ...readLayout(), [name]: size })); } catch { /* Only the layout is lost. */ }
    };
    set(Number(readLayout()[name]) || fallback);
    bar.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      bar.setPointerCapture(event.pointerId);
    });
    bar.addEventListener("pointermove", (event) => {
      if (!bar.hasPointerCapture(event.pointerId)) return;
      const box = area.getBoundingClientRect();
      set(vertical ? ((event.clientX - box.left) / box.width) * 100 : ((event.clientY - box.top) / box.height) * 100);
    });
    bar.addEventListener("lostpointercapture", save);
    bar.addEventListener("dblclick", () => { set(fallback); save(); });
    bar.addEventListener("keydown", (event) => {
      const step = (vertical ? { ArrowLeft: -2, ArrowRight: 2 } : { ArrowUp: -2, ArrowDown: 2 })[event.key];
      if (!step) return;
      event.preventDefault();
      set((size ?? measured()) + step);
      save();
    });
    return bar;
  }

  function createSession(options, openOnConnect = true) {
    const { attemptId, slug, title, difficulty, url, startedAt, draftKey, page, container } = options;
    const session = { attemptId, options, closed: false };
    const draft = readDraft(draftKey, attemptId) || { attemptId };
    const timer = createTimer(draft.timer, startedAt);
    draft.timer = timer.state;
    const shortcut = (key) => `${IS_MAC ? "⌘" : "Ctrl "}${key}`;
    let problem = null;
    let editor = null;
    let sending = false;
    let open = false;
    let connected = false;
    let connecting = false;
    let offer = "";
    let currentCase = () => 0;
    let drawKeep = () => {};
    let loadRequested = false;
    let saveTimer = 0;
    let cases = [];
    let names = [];
    let lastResult = "";
    let lastActive = Date.now();

    // What the normal Practice page shows while the editor is closed or unavailable.
    const offerIcon = el("span", { className: "solve-offer-icon" });
    const offerTitle = el("strong");
    const offerText = el("p", { className: "solve-notice" });
    const offerWords = el("div", { className: "solve-offer-words" }, offerTitle, offerText);
    offerWords.setAttribute("role", "status");
    const reopen = button("primary-btn", "Open the editor");
    const allow = button("primary-btn", "Turn it on");
    const getExtension = el("a", { className: "ghost-btn", href: EXTENSION_URL, target: "_blank", rel: "noreferrer", textContent: "Get the extension" });
    const reload = button("ghost-btn", "Reload page", "reset");
    const leetcodeLink = container.querySelector(".primary-btn");
    const warningText = "Your changes couldn’t be saved in this tab. Copy your code before reloading or closing it.";
    const inlineWarning = el("p", { className: "solve-save-warning", hidden: true, textContent: warningText });
    inlineWarning.setAttribute("role", "alert");
    const inlineControls = el("div", { className: "solve-offer" }, offerIcon, offerWords, el("div", { className: "solve-offer-actions" }, reopen, allow, getExtension, reload));
    const inline = el("div", { className: "solve-inline" }, inlineControls, inlineWarning);
    container.before(inline);

    const leave = button("solve-quiet", "Practice", "back", "Close the editor. Your code stays.");
    const run = button("solve-run", "Run", "play", `Run the test cases (${shortcut("'")})`);
    const debug = button("solve-quiet", "Debug", "debug", "Go through your code line by line on the selected test case");
    run.disabled = debug.disabled = true;
    const submit = button("solve-submit", "Submit", "submit", `Submit to LeetCode (${shortcut("Enter")})`);
    submit.disabled = true;
    const clock = el("span", { className: "solve-clock" });
    clock.setAttribute("role", "timer");
    clock.setAttribute("aria-label", "Solving time");
    const pause = button("solve-icon", "", "pause", "Pause timer");
    const restart = button("solve-icon", "", "reset", "Reset timer");
    const pausedNote = el("span", { className: "solve-paused" });
    const watcher = button("solve-quiet solve-watcher", "Watcher", "watcher");
    const theme = button("solve-icon", "", "theme", "Switch light or dark");
    const finish = button("solve-finish", "Finish", "", "End the attempt and record how it went");
    const bar = el("header", { className: "solve-bar" },
      el("div", {}, leave),
      el("div", { className: "solve-bar-middle" }, debug, run, submit),
      el("div", { className: "solve-bar-end" }, pausedNote, el("div", { className: "solve-timer" }, clock, pause, restart), watcher, theme, finish));

    const status = el("p", { className: "solve-status" });
    status.setAttribute("role", "status");
    const retry = button("solve-run", "Try again");
    const content = el("div", { className: "solve-content" });
    const heading = el("h1", { textContent: title });
    const facts = el("p", { className: "solve-facts" }, el("span", { className: "solve-difficulty", textContent: difficulty }),
      el("a", { href: url, target: "_blank", rel: "noreferrer", textContent: "Open on LeetCode" }));
    facts.firstElementChild.dataset.difficulty = difficulty;
    const statement = el("section", { className: "solve-pane solve-statement" }, el("div", { className: "solve-pane-head", textContent: "Description" }),
      el("div", { className: "solve-scroll", tabIndex: 0 }, heading, facts, status, retry, content));
    statement.setAttribute("aria-label", "Description");

    const resetCode = button("solve-icon", "", "reset", "Reset to the starting code");
    const host = el("div", { className: "solve-code" });
    const codePane = el("section", { className: "solve-pane" }, el("div", { className: "solve-pane-head" }, el("span", { textContent: "Code" }),
      el("span", { className: "solve-language", textContent: "Python3" }), resetCode), host);
    codePane.setAttribute("aria-label", "Code");

    const caseArea = el("div", { className: "solve-scroll" });
    const result = el("div", { className: "solve-scroll" });
    result.setAttribute("aria-live", "polite");
    const stepper = root.SolveDebugger.create({ el, button, showLine: (line) => editor?.showLine(line) });
    const tests = tabs("Tests", [{ name: "cases", label: "Testcase", panel: caseArea }, { name: "result", label: "Test Result", panel: result },
      { name: "debug", label: "Debugger", panel: stepper.panel }]);
    tests.list.classList.add("solve-pane-head");
    const testPane = el("section", { className: "solve-pane" }, tests.list, caseArea, result, stepper.panel);
    testPane.setAttribute("aria-label", "Tests");

    const work = el("div", { className: "solve-work" });
    work.append(codePane, splitter({ name: "code", label: "Resize code and tests", vertical: false, area: work, fallback: 62 }), testPane);
    const panes = el("div", { className: "solve-panes" });
    const left = el("div", { className: "solve-left" });
    let interviewer = null;
    interviewer = options.askInterviewer ? root.SolveInterviewer.create({
      el, button, saved: draft.interview, save: saveSoon, ask: options.askInterviewer, providers: options.interviewerProviders,
      consentScope: options.watcherConsentScope, rate: options.rateReview,
      isVisible: () => isShowing() && Boolean(editor), isPaused: () => !timer.isRunning(),
      context: () => ({ slug, statement: statementText(content), code: editor?.getCode() ?? draft.code ?? "", result: lastResult, minutes: timer.elapsed() / 60_000 }),
      onChange: showWatcher,
      onSuggestion: (suggestion) => session.options.onSuggestion(suggestion),
    }) : null;
    left.append(statement);
    if (interviewer) {
      draft.interview = interviewer.state;
      // A review needs more room than the panel before it, so each has its own size.
      const resize = (name, fallback) => splitter({ name, label: "Resize description and watcher", vertical: false, area: left, fallback });
      left.append(resize("quiet", null), resize("watch", 34), interviewer.section);
      left.children[1].classList.add("solve-splitter-quiet");
    }
    watcher.hidden = !interviewer;
    panes.append(left, splitter({ name: "statement", label: "Resize description and code", vertical: true, area: panes, fallback: 42 }), work);
    const saveWarning = el("p", { className: "solve-save-warning", hidden: true, textContent: warningText });
    saveWarning.setAttribute("role", "alert");
    const app = el("div", { className: "solve-app", hidden: true }, bar, panes, saveWarning);
    app.setAttribute("role", "region");
    app.setAttribute("aria-label", `Solving ${title}`);
    document.body.append(app);

    const shell = page.closest(".app-shell");
    const plain = (text) => result.replaceChildren(el("p", { textContent: text }));
    const starter = () => problem.snippets.find((snippet) => snippet.langSlug === LANGUAGE).code;

    // The panel stays small until there is a review to read.
    function showWatcher() {
      if (!interviewer) return;
      const show = interviewer.isOpen();
      const status = interviewer.status();
      left.classList.toggle("is-watched", show);
      left.classList.toggle("is-reviewed", show && interviewer.hasReview());
      watcher.lastElementChild.textContent = { off: "Watcher off", stopped: "Watcher stopped", paused: "Watcher paused", watching: "Watching" }[status];
      watcher.title = show ? "Close the watcher and stop watching" : "Open the watcher";
      watcher.dataset.status = status;
      watcher.setAttribute("aria-pressed", String(show));
    }
    showWatcher();

    // The editor covers the page only while Practice itself would be showing.
    function isShowing() {
      return open && session.options.phase === "attempting" && page.getClientRects().length > 0 && wideScreen.matches;
    }

    function sync() {
      inlineControls.hidden = !wideScreen.matches || !offer;
      // Only one button on the page is the main one. Without the editor, that is LeetCode.
      const editorFirst = !inlineControls.hidden && !session.closed && (offer === "ready" || offer === "off");
      leetcodeLink?.classList.toggle("primary-btn", !editorFirst);
      leetcodeLink?.classList.toggle("ghost-btn", editorFirst);
      const show = isShowing();
      if (app.hidden === !show) return;
      app.hidden = !show;
      shell.inert = show;
      document.documentElement.classList.toggle("solving-in-app", show);
      lastActive = Date.now();
      if (show) (editor || leave).focus();
      else if (session.options.phase === "attempting" && wideScreen.matches) inlineControls.querySelector(".solve-offer-actions > :not([hidden])")?.focus();
    }

    function setOpen(value) {
      open = value;
      sync();
    }

    function openEditor() {
      if (!connected || !wideScreen.matches || session.closed || session.options.phase !== "attempting") return;
      setOpen(true);
      if (!loadRequested) {
        loadRequested = true;
        void load();
      }
    }

    function saveDraft() {
      clearTimeout(saveTimer);
      if (session.closed) return;
      try {
        sessionStorage.setItem(draftKey, JSON.stringify(draft));
        saveWarning.hidden = inlineWarning.hidden = true;
      } catch {
        saveWarning.hidden = inlineWarning.hidden = false;
      }
    }
    function saveSoon() {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(saveDraft, 300);
    }

    function drawTimer() {
      const seconds = Math.floor(timer.elapsed() / 1000);
      const two = (value) => String(value).padStart(2, "0");
      const hours = Math.floor(seconds / 3600);
      clock.textContent = `${hours ? `${hours}:` : ""}${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
      const running = timer.isRunning();
      clock.classList.toggle("is-paused", !running);
      pausedNote.hidden = running;
      pausedNote.textContent = timer.isAccepted() ? "Accepted. Timer stopped." : "Paused. Type to resume.";
      const label = running ? "Pause timer" : "Start timer";
      if (pause.title === label) return;
      pause.replaceChildren(icon(running ? "pause" : "play"));
      pause.title = label;
      pause.setAttribute("aria-label", label);
      interviewer?.drawStatus();
    }

    function resume() {
      if (timer.isRunning() || timer.isAccepted()) return;
      timer.start();
      drawTimer();
      saveSoon();
    }

    // Time away from the page isn't solving time. It counts up to the moment the idle limit was reached.
    function tick() {
      if (!app.hidden && editor && timer.isRunning() && Date.now() - lastActive >= IDLE_MS) {
        timer.pause(lastActive + IDLE_MS);
        saveDraft();
      }
      drawTimer();
    }

    function drawOffer(next) {
      if (offer === next) return;
      offer = next;
      const { icon: name, title, text } = OFFERS[next];
      offerIcon.replaceChildren(icon(name));
      offerTitle.textContent = title;
      offerText.textContent = text;
      reopen.hidden = next !== "ready";
      allow.hidden = next !== "off";
      getExtension.hidden = next !== "missing";
      reload.hidden = next !== "missing" && next !== "stale";
    }

    // The editor opens only after the extension says it can reach LeetCode, because Run and Submit need it.
    async function connect() {
      if (connecting || session.closed) return;
      connecting = true;
      if (openOnConnect && extensionReady && !loadRequested) {
        status.textContent = "Loading the problem from LeetCode…";
        retry.hidden = true;
        setOpen(true);
      }
      const hello = await askHello();
      connecting = false;
      if (session.closed) return;
      connected = hello.ok && hello.allowed !== false;
      drawOffer(connected ? "ready" : hello.ok ? "off" : hello.reason === "extension" ? "stale" : "missing");
      sync();
      if (connected && openOnConnect) openEditor();
      else setOpen(false);
    }

    async function load() {
      retry.hidden = true;
      status.hidden = false;
      status.textContent = "Loading the problem from LeetCode…";
      run.disabled = debug.disabled = submit.disabled = resetCode.disabled = true;
      let loaded = await ask("load", { slug });
      if (session.closed) return;
      if (loaded.ok && !loaded.snippets.some((snippet) => snippet.langSlug === LANGUAGE)) loaded = { ok: false, reason: "no-python" };
      if (!loaded.ok) {
        status.textContent = explain(loaded);
        retry.hidden = loaded.reason === "no-python" || loaded.reason === "premium";
        return;
      }
      problem = loaded;
      status.textContent = "You’re not signed in to LeetCode in this browser. Sign in there before you run or submit.";
      status.hidden = problem.signedIn;
      content.replaceChildren(cleanStatement(problem.content));
      run.disabled = debug.disabled = submit.disabled = resetCode.disabled = false;
      names = parameterNames(starter());
      cases = Array.isArray(draft.cases) && draft.cases.length ? draft.cases : exampleCases();
      drawCases();
      plain("Run your code to see results here.");
      const shadow = host.shadowRoot || host.attachShadow({ mode: "open" });
      editor = root.SolveCodeMirror.createEditor({
        // CodeMirror adds its styles to a shadow root in a way the site's content policy allows.
        parent: shadow, root: shadow, label: `Code for ${title}`, doc: typeof draft.code === "string" ? draft.code : starter(),
        onChange(code) {
          draft.code = code;
          saveSoon();
          resume();
          stepper.codeChanged();
          interviewer?.touch();
        },
        onRun: () => void send("run"),
        onSubmit: () => void send("submit"),
      });
      lastActive = Date.now();
      if (!app.hidden) editor.focus();
    }

    const exampleCases = () => problem.examples.slice(0, MAX_CASES).map((example) => example.split("\n"));

    function drawCases(selected = 0) {
      const labels = cases[0]?.length === names.length ? names : [];
      const items = cases.map((values, index) => ({
        name: index, label: `Case ${index + 1}`,
        panel: el("div", { className: "solve-case" }, ...values.map((value, line) => {
          const field = el("textarea", { value, rows: 1, spellcheck: false });
          field.setAttribute("aria-label", labels[line] || `Input ${line + 1}`);
          field.addEventListener("input", () => {
            // One line is one value for LeetCode.
            values[line] = field.value.replace(/\n/g, " ");
            draft.cases = cases;
            saveSoon();
          });
          return el("label", {}, el("span", { textContent: labels[line] ? `${labels[line]} =` : `Input ${line + 1}` }), field);
        })),
      }));
      const list = tabs("Test cases", items);
      currentCase = () => Math.max(0, items.findIndex((item) => !item.panel.hidden));
      if (items.length) list.select(Math.min(selected, items.length - 1));
      const add = button("solve-add", "+", "", "Add a test case");
      add.setAttribute("aria-label", "Add a test case");
      add.hidden = !cases.length || cases.length >= MAX_CASES;
      add.addEventListener("click", () => {
        const from = items.findIndex((item) => !item.panel.hidden);
        cases.push([...cases[from]]);
        changeCases(cases.length - 1);
      });
      const remove = button("solve-quiet", "Remove case");
      remove.hidden = cases.length < 2;
      remove.addEventListener("click", () => {
        const from = items.findIndex((item) => !item.panel.hidden);
        cases.splice(from, 1);
        changeCases(from);
      });
      caseArea.replaceChildren(el("div", { className: "solve-case-bar" }, list.list, add, remove), ...items.map((item) => item.panel));
    }

    function changeCases(selected) {
      draft.cases = cases;
      saveSoon();
      drawCases(selected);
      drawKeep();
    }

    function startDebugger() {
      if (!editor) return;
      tests.select("debug");
      resume();
      const at = currentCase();
      void stepper.start({ code: editor.getCode(), starter: starter(), lines: cases[at] || [], label: `Case ${at + 1}` });
    }

    // Copies the input of a failed submission into the test cases, or goes to it if it is already there.
    function addFailedCase(lines) {
      const same = cases.findIndex((values) => values.join("\n") === lines.join("\n"));
      if (same < 0 && cases.length >= MAX_CASES) return;
      if (same < 0) cases.push([...lines]);
      changeCases(same < 0 ? cases.length - 1 : same);
      tests.select("cases");
      caseArea.querySelector(".solve-case-bar [aria-selected=true]").focus();
    }

    async function send(kind) {
      if (sending || !editor) return;
      stepper.hideLine();
      tests.select("result");
      const code = editor.getCode();
      if (!code.trim()) {
        plain("Write some code first.");
        return;
      }
      resume();
      saveDraft();
      sending = true;
      run.disabled = submit.disabled = true;
      plain(kind === "run" ? "Running on LeetCode…" : "Submitting to LeetCode…");
      const sent = cases.map((values) => [...values]);
      const answer = await ask(kind, { slug, questionId: problem.questionId, lang: LANGUAGE, code, input: sent.map((values) => values.join("\n")).join("\n") });
      sending = false;
      if (session.closed) return;
      run.disabled = submit.disabled = false;
      if (answer.ok) {
        const accepted = showResult(kind, answer, sent);
        if (kind === "submit" && accepted) {
          timer.accept();
          drawTimer();
          saveDraft();
        }
        lastResult = summarize(kind, answer, sent);
        interviewer?.ranCode(kind, accepted, code);
      }
      else result.replaceChildren(el("p", { className: "solve-problem", textContent: explain(answer, kind) }));
    }

    function showResult(kind, answer, sent) {
      const accepted = answer.verdict === "Accepted" && (kind === "submit" || answer.correct !== false);
      const verdict = answer.verdict === "Accepted" && !accepted ? "Wrong Answer" : answer.verdict || "No verdict";
      const count = answer.total ? `${answer.passed} / ${answer.total} ${kind === "run" ? "cases" : "tests"} passed` : "";
      const nodes = [el("p", { className: `solve-verdict ${accepted ? "is-good" : "is-bad"}` }, el("strong", { textContent: verdict }), el("span", { textContent: count }))];
      if (answer.error) nodes.push(el("pre", { className: "solve-error", textContent: answer.error }));
      if (kind === "submit") {
        if (accepted) {
          finish.classList.add("is-next");
          nodes.push(el("dl", { className: "solve-stats" }, el("div", {}, el("dt", { textContent: "Runtime" }), el("dd", { textContent: answer.runtime || "–" })),
            el("div", {}, el("dt", { textContent: "Memory" }), el("dd", { textContent: answer.memory || "–" }))),
          el("p", { textContent: "Saved in your LeetCode history. Click Finish to record how it went." }));
        } else if (answer.failedInput || answer.failedExpected) {
          nodes.push(values([["Input", answer.failedInput], ["Output", answer.failedOutput], ["Expected", answer.failedExpected]]));
          const lines = answer.failedInput.split("\n");
          // Some errors give the input in another form, which can't be used as a test case.
          if (answer.failedInput && lines.length === cases[0]?.length) {
            const keep = button("solve-run", "Add to test cases");
            drawKeep = () => {
              keep.disabled = cases.length >= MAX_CASES;
              keep.title = keep.disabled ? `You can have ${MAX_CASES} test cases. Remove one to add this.` : "";
            };
            drawKeep();
            keep.addEventListener("click", () => addFailedCase(lines));
            nodes[0].append(keep);
          }
        }
      } else {
        const shown = sent.slice(0, Math.max(answer.answers.length, answer.expectedAnswers.length));
        const labels = shown[0]?.length === names.length ? names : [];
        const items = shown.map((lines, index) => {
          const same = answer.answers[index] === answer.expectedAnswers[index];
          return {
            name: index, label: `Case ${index + 1}${same ? "" : " (wrong)"}`, className: same ? "is-good" : "is-bad",
            panel: values([["Input", lines.map((line, at) => (labels[at] ? `${labels[at]} = ${line}` : line)).join("\n")], ["Stdout", answer.printed[index]],
              ["Output", answer.answers[index]], ["Expected", answer.expectedAnswers[index]]]),
          };
        });
        const list = tabs("Results", items);
        const firstWrong = items.find((item) => item.className === "is-bad");
        if (firstWrong) list.select(firstWrong.name);
        nodes.push(list.list, ...items.map((item) => item.panel));
      }
      result.replaceChildren(...nodes);
      return accepted;
    }

    function values(rows) {
      return el("div", { className: "solve-values" }, ...rows.filter(([, value]) => value).flatMap(([name, value]) => [el("span", { textContent: name }), el("pre", { textContent: value })]));
    }

    watcher.addEventListener("click", () => interviewer.setOpen(!interviewer.isOpen()));
    leave.addEventListener("click", () => {
      openOnConnect = false;
      setOpen(false);
    });
    allow.addEventListener("click", () => {
      openOnConnect = true;
      void ask("allow");
    });
    // Asks again, because the extension may have been turned off since.
    reopen.addEventListener("click", () => {
      openOnConnect = true;
      void connect();
    });
    reload.addEventListener("click", () => window.location.reload());
    retry.addEventListener("click", () => void load());
    run.addEventListener("click", () => void send("run"));
    debug.addEventListener("click", startDebugger);
    submit.addEventListener("click", () => void send("submit"));
    theme.addEventListener("click", () => session.options.onToggleTheme());
    finish.addEventListener("click", () => {
      saveDraft();
      session.options.onFinish(timer.minutes());
    });
    // Goes through the editor, so undo brings the code back.
    resetCode.addEventListener("click", () => editor?.setCode(starter()));
    pause.addEventListener("click", () => {
      if (timer.isRunning()) timer.pause();
      else timer.start();
      drawTimer();
      saveDraft();
    });
    restart.addEventListener("click", () => {
      timer.reset();
      drawTimer();
      saveDraft();
    });
    for (const type of ["keydown", "pointerdown", "pointermove", "wheel"]) app.addEventListener(type, () => { lastActive = Date.now(); }, { capture: true, passive: true });
    // The editor handles these itself when it has focus.
    app.addEventListener("keydown", (event) => {
      if (event.defaultPrevented || !(event.metaKey || event.ctrlKey) || (event.key !== "'" && event.key !== "Enter")) return;
      event.preventDefault();
      void send(event.key === "Enter" ? "submit" : "run");
    });
    window.addEventListener("pagehide", saveDraft);
    drawTimer();
    const clockTimer = setInterval(tick, 500);
    // Also closes the editor when the app leaves Practice or shows a message in its place.
    const pageWatcher = new ResizeObserver(sync);
    pageWatcher.observe(page);

    // Never closes an editor someone is working in. Run and Submit explain what's wrong there.
    session.lookAgain = () => {
      if (!open && session.options.phase === "attempting") void connect();
    };
    session.resize = () => {
      if (!wideScreen.matches) {
        openOnConnect = false;
        setOpen(false);
      } else sync();
    };
    session.update = (next) => {
      const finished = session.options.phase === "attempting" && next.phase === "grading";
      session.options = next;
      if (finished && interviewer) next.onSuggestion(interviewer.finish());
      saveDraft();
      sync();
    };
    session.close = () => {
      session.closed = true;
      clearTimeout(saveTimer);
      clearInterval(clockTimer);
      pageWatcher.disconnect();
      window.removeEventListener("pagehide", saveDraft);
      open = false;
      sync();
      interviewer?.close();
      stepper.close();
      editor?.destroy();
      app.remove();
      inline.remove();
    };
    void connect();
    return session;
  }

  function render(options) {
    latestOptions = options;
    const over = options.phase === "ready" || options.phase === "completed";
    if (over) {
      try { sessionStorage.removeItem(options.draftKey); } catch { /* Nothing saved to remove. */ }
    }
    if (current && (over || current.attemptId !== options.attemptId)) {
      current.close();
      current = null;
    }
    // Asks ahead of time, so Begin rep can go straight to the editor.
    if (options.phase === "ready" && wideScreen.matches && extensionReady === null) void askHello();
    if (current) current.update(options);
    else if (options.phase === "attempting" && options.attemptId && options.slug && wideScreen.matches) current = createSession(options, options.openAtOnce);
  }

  wideScreen.addEventListener("change", () => {
    if (current) current.resize();
    else if (wideScreen.matches && latestOptions?.phase === "attempting" && latestOptions.attemptId && latestOptions.slug) {
      current = createSession(latestOptions, false);
    }
  });

  // The extension is turned on or off in another tab or in its popup, so ask again on the way back.
  function lookAgain() {
    if (document.visibilityState !== "visible" || !wideScreen.matches) return;
    if (current) current.lookAgain();
    else if (latestOptions?.phase === "ready") void askHello();
  }
  document.addEventListener("visibilitychange", lookAgain);
  window.addEventListener("focus", lookAgain);

  root.SolveEditor = Object.freeze({ render });
})(globalThis);
