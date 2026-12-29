// The live interviewer panel in the Solve editor. A light model follows the code as it changes and keeps
// notes. The notes decide when the interviewer speaks, and the review at the end is based on them, so it
// works for someone who never says a word. Notes and conversation live in this browser tab only.
(function initSolveInterviewer(root) {
  "use strict";

  const CONSENT_KEY = "leetcode-tracker.interviewer-consent.v2";
  const VOICE_KEY = "leetcode-tracker.interviewer-voice.v1";
  const QUIET_MODE_KEY = "leetcode-tracker.interviewer-quiet.v1";
  const CHECK_EVERY_MS = 1_000;
  // Look at new code when the user pauses for a moment, or now and then while they keep typing.
  const LOOK_AFTER_PAUSE_MS = 3_000;
  const LOOK_WHILE_TYPING_MS = 20_000;
  const BETWEEN_LOOKS_MS = 10_000;
  const ENOUGH_NEW_CODE = 15;
  const LONG_GAP_MINUTES = 1.5;
  const MOST_STEPS = 80;
  const PAUSE_BEFORE_SPEAKING_MS = 6_000;
  const QUIET_MS = 180_000;
  const BETWEEN_COMMENTS_MS = 60_000;
  const SPOKEN_PAUSE_MS = 2_500;
  const OPENING = "Take a minute to read it. When you’re ready, tell me how you’d approach it.";
  const QUIET_OPENING = "I’ll follow your code without interrupting. Ask me anything, or press Review when you’re done.";
  const LANGUAGES = ["en-US"];

  const read = (key) => { try { return localStorage.getItem(key) === "true"; } catch { return false; } };
  const write = (key, value) => { try { localStorage.setItem(key, String(value)); } catch { /* It asks again next time. */ } };

  const PROBLEMS = {
    key: "OpenAI didn’t accept the API key. Check it in Railway.",
    credit: "The OpenAI account is out of credit.",
    limit: "The interviewer reached its spending limit. You can keep solving without it.",
    turns: "You’ve reached today’s limit for the interviewer. You can keep solving without it.",
    busy: "The interviewer is busy. Try again in a few seconds.",
    session: "Your sign-in changed. Reload the page to continue.",
  };
  // These won't fix themselves, so the interviewer stops speaking up until the user writes to it.
  const LASTING = new Set(["key", "credit", "limit", "turns", "session"]);

  // How much text differs between two versions, ignoring spaces and the parts they share at both ends.
  function changedSize(before, after) {
    const a = before.replace(/\s+/g, "");
    const b = after.replace(/\s+/g, "");
    let start = 0;
    while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
    let end = 0;
    while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1;
    return Math.max(a.length, b.length) - start - end;
  }

  function create({ el, button, saved, save, context, ask, isActive, onToggle }) {
    const state = saved || { messages: [], hints: 0, open: true };
    state.steps ||= [];
    state.quiet ??= read(QUIET_MODE_KEY);
    let started = read(CONSENT_KEY);
    let busy = false;
    let waiting = "";
    let paused = false;
    let closed = false;
    let lastActivity = Date.now();
    let lastTurn = Date.now();
    let quietAsked = false;
    let codeSeen = null;
    let watchedCode = null;
    let watching = false;
    let lastLook = 0;
    let worthRaising = false;
    let activeMinute = null;

    const log = el("div", { className: "solve-talk-log solve-scroll", tabIndex: 0 });
    log.setAttribute("role", "log");
    log.setAttribute("aria-label", "Conversation");
    const thinking = el("p", { className: "solve-talk-thinking", textContent: "Thinking…", hidden: true });
    const problem = el("p", { className: "solve-problem", hidden: true });
    problem.setAttribute("role", "status");
    const input = el("textarea", { rows: 2, placeholder: "Think out loud…", maxLength: 2000 });
    input.setAttribute("aria-label", "Your thoughts");
    const mic = button("solve-icon", "", "mic", "Talk");
    mic.setAttribute("aria-pressed", "false");
    const hint = button("solve-quiet", "Hint", "", "Ask for a small hint. It counts as help.");
    const reviewButton = button("solve-quiet", "Review", "", "Review how you’ve gone about this problem");
    const sendButton = button("solve-run", "Send", "", "Send (Enter)");
    const compose = el("form", { className: "solve-talk-compose" }, input, el("div", {}, mic, hint, reviewButton, sendButton));
    sendButton.type = "submit";

    const start = button("solve-submit", "Start interview");
    const startQuiet = button("solve-run", "Just watch");
    const intro = el("div", { className: "solve-scroll solve-talk-intro" },
      el("p", { textContent: "The interviewer follows your code as you write it. It can ask questions like a live interview, or just watch and review how you solved it." }),
      el("p", { className: "solve-talk-note", textContent: "While it’s on, the problem, your code as it changes, results and messages go to OpenAI. Solve doesn’t save them." }),
      el("div", { className: "solve-talk-choices" }, start, startQuiet));

    const quiet = button("solve-quiet", "Quiet", "", "Keep watching, but only speak when I ask");
    const voice = button("solve-icon", "", "voice", "Read replies aloud");
    const hide = button("solve-icon", "", "close", "Turn the interviewer off");
    const section = el("section", { className: "solve-pane solve-talk" },
      el("div", { className: "solve-pane-head" }, el("span", { textContent: "Interviewer" }), quiet, voice, hide), intro, log, problem, compose);
    section.setAttribute("aria-label", "Interviewer");

    const listening = () => started && state.open;

    function draw() {
      intro.hidden = started;
      log.hidden = compose.hidden = voice.hidden = quiet.hidden = !started;
      quiet.setAttribute("aria-pressed", String(state.quiet));
      reviewButton.disabled = !state.steps.length;
      if (listening() && !state.messages.length) state.messages.push({ from: "interviewer", text: state.quiet ? QUIET_OPENING : OPENING });
      log.replaceChildren(...state.messages.map(({ from, text, hint: isHint, review }) => (review ? drawReview(review) : el("div", { className: `solve-talk-line is-${from}` },
        el("span", { textContent: from === "you" ? "You" : "Interviewer" }), el("p", { textContent: text }),
        ...(isHint ? [el("small", { textContent: "Counts as a hint" })] : [])))), thinking);
      log.scrollTop = log.scrollHeight;
    }

    function drawReview({ summary, path, well, slowed, next }) {
      const part = (label, text) => (text ? [el("h3", { textContent: label }), el("p", { textContent: text })] : []);
      return el("article", { className: "solve-review" }, el("h2", { textContent: "How you solved it" }), el("p", { textContent: summary }),
        el("ol", {}, ...path.map(({ minute, text }) => el("li", {}, el("span", { textContent: `${minute} min` }), el("p", { textContent: text })))),
        ...part("What went well", well), ...part("What slowed you down", slowed), ...part("Try next time", next));
    }

    function addStep(text) {
      state.steps.push({ minute: Math.round(context().minutes), text });
      if (state.steps.length > MOST_STEPS) state.steps.splice(0, state.steps.length - MOST_STEPS);
      reviewButton.disabled = false;
      save();
    }

    function say(from, text, isHint = false) {
      state.messages.push({ from, text, ...(isHint ? { hint: true } : {}) });
      if (isHint) state.hints += 1;
      save();
      draw();
    }

    const conversation = () => state.messages.filter((message) => !message.review).slice(-40).map(({ from, text }) => ({ from, text }));

    // Reads what changed since the last look. Its notes stay out of sight.
    async function watch(code) {
      watching = true;
      lastLook = Date.now();
      const { code: _, ...rest } = context();
      const note = await ask({ moment: "watch", code, codeBefore: watchedCode, steps: state.steps, ...rest });
      watching = false;
      if (closed || !listening()) return;
      if (!note.ok) {
        // The same change is read again at the next look, unless this problem won't fix itself.
        if (LASTING.has(note.reason)) explain(note.reason);
        return;
      }
      watchedCode = code;
      worthRaising = note.speak;
      if (note.doing) addStep([note.doing, note.approach && `Approach: ${note.approach}.`, note.concern && `Possible problem: ${note.concern}`].filter(Boolean).join(" "));
    }

    function explain(reason) {
      paused = LASTING.has(reason);
      problem.textContent = PROBLEMS[reason] || "The interviewer didn’t answer. Try again.";
      problem.hidden = false;
    }

    // `unprompted` turns are dropped if the user started typing or talking in the meantime.
    async function turn(moment) {
      if (closed || !listening()) return;
      if (busy) {
        waiting = moment;
        return;
      }
      const unprompted = moment === "progress" || moment === "quiet";
      const { code, ...rest } = context();
      const askedAt = Date.now();
      busy = true;
      thinking.hidden = unprompted;
      problem.hidden = true;
      log.scrollTop = log.scrollHeight;
      const reply = await ask({ moment, code, codeBefore: codeSeen || "", steps: state.steps, conversation: conversation(), ...rest });
      busy = false;
      if (closed) return;
      thinking.hidden = true;
      lastTurn = Date.now();
      codeSeen = code;
      if (!reply.ok) {
        if (!unprompted || LASTING.has(reply.reason)) explain(reply.reason);
      } else if (moment === "review") {
        paused = false;
        state.messages.push({ from: "interviewer", text: "", review: { summary: reply.summary, path: reply.path, well: reply.well, slowed: reply.slowed, next: reply.next } });
        save();
        draw();
        log.lastElementChild.previousElementSibling.scrollIntoView({ block: "start" });
      } else if (listening() && reply.say && !(unprompted && lastActivity > askedAt)) {
        paused = false;
        say("interviewer", reply.say, reply.hint);
        speak(reply.say);
      }
      const next = waiting;
      waiting = "";
      if (next) void turn(next);
    }

    function sendMessage() {
      const text = input.value.trim();
      if (!text) return;
      input.value = "";
      touch();
      say("you", text);
      void turn("message");
    }

    function touch() {
      const { minutes } = context();
      // Time without typing says where someone got stuck, and the code alone can't show it.
      if (listening() && activeMinute !== null && minutes - activeMinute >= LONG_GAP_MINUTES) addStep(`Back after ${Math.round(minutes - activeMinute)} minutes without typing.`);
      activeMinute = minutes;
      lastActivity = Date.now();
      quietAsked = false;
    }

    function check() {
      if (!listening() || paused || document.hidden || !isActive()) return;
      const now = Date.now();
      const idle = now - lastActivity;
      const { code } = context();
      codeSeen ??= code;
      watchedCode ??= code;
      if (!watching && now - lastLook >= BETWEEN_LOOKS_MS && changedSize(watchedCode, code) >= ENOUGH_NEW_CODE
        && (idle >= LOOK_AFTER_PAUSE_MS || now - lastLook >= LOOK_WHILE_TYPING_MS)) void watch(code);
      if (state.quiet || busy || speech.isSpeaking()) return;
      if (worthRaising && idle >= PAUSE_BEFORE_SPEAKING_MS && now - lastTurn >= BETWEEN_COMMENTS_MS) {
        worthRaising = false;
        void turn("progress");
      } else if (idle >= QUIET_MS && !quietAsked) {
        quietAsked = true;
        void turn("quiet");
      }
    }

    // Reading aloud and listening take turns, so the microphone doesn't hear the interviewer.
    function speak(text) {
      if (!read(VOICE_KEY) || !root.speechSynthesis) return;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = LANGUAGES[0];
      speech.hold();
      utterance.onend = utterance.onerror = () => speech.release();
      root.speechSynthesis.speak(utterance);
    }

    const speech = createSpeech({
      onText(text, settled) {
        input.value = text;
        touch();
        if (settled) sendMessage();
      },
      onChange(on, message = "") {
        mic.setAttribute("aria-pressed", String(on));
        mic.title = on ? "Stop talking" : "Talk";
        mic.setAttribute("aria-label", mic.title);
        input.placeholder = on ? "Listening…" : "Think out loud…";
        problem.textContent = message;
        problem.hidden = !message;
      },
    });

    function drawVoice() {
      const on = read(VOICE_KEY);
      voice.setAttribute("aria-pressed", String(on));
    }

    function setOpen(value) {
      state.open = value;
      if (!value) {
        speech.stop();
        root.speechSynthesis?.cancel();
      }
      touch();
      save();
      draw();
      onToggle(value);
    }

    function setQuiet(value) {
      state.quiet = value;
      write(QUIET_MODE_KEY, value);
      save();
      draw();
    }

    function begin(quietly) {
      started = true;
      write(CONSENT_KEY, true);
      touch();
      setQuiet(quietly);
      input.focus();
    }

    start.addEventListener("click", () => begin(false));
    startQuiet.addEventListener("click", () => begin(true));
    quiet.addEventListener("click", () => setQuiet(!state.quiet));
    reviewButton.addEventListener("click", () => {
      touch();
      void turn("review");
    });
    compose.addEventListener("submit", (event) => {
      event.preventDefault();
      sendMessage();
    });
    input.addEventListener("input", touch);
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.shiftKey || event.metaKey || event.ctrlKey || event.isComposing) return;
      event.preventDefault();
      sendMessage();
    });
    hint.addEventListener("click", () => {
      touch();
      say("you", "Can I get a hint?");
      void turn("hint");
    });
    mic.addEventListener("click", () => void speech.toggle());
    voice.addEventListener("click", () => {
      write(VOICE_KEY, !read(VOICE_KEY));
      if (!read(VOICE_KEY)) root.speechSynthesis?.cancel();
      drawVoice();
    });
    hide.addEventListener("click", () => setOpen(false));
    draw();
    drawVoice();
    const timer = setInterval(check, CHECK_EVERY_MS);

    return {
      section,
      state,
      touch,
      setOpen,
      isOpen: () => state.open,
      ranCode(kind, accepted) {
        touch();
        if (!listening()) return;
        addStep(context().result.slice(0, 500));
        if (!state.quiet) void turn(kind);
        else if (kind === "submit" && accepted) void turn("review");
      },
      close() {
        closed = true;
        clearInterval(timer);
        speech.stop();
        root.speechSynthesis?.cancel();
      },
    };
  }

  // Speech becomes text on this computer. Chrome's other mode sends the audio to a server, so it is never used.
  function createSpeech({ onText, onChange }) {
    const Recognition = root.SpeechRecognition || root.webkitSpeechRecognition;
    let recognition = null;
    let wanted = false;
    let held = false;
    let finished = "";
    let pauseTimer = 0;

    const settle = () => {
      clearTimeout(pauseTimer);
      const text = finished.trim();
      finished = "";
      if (text) onText(text, true);
    };

    function listen() {
      if (!wanted || held || recognition) return;
      const current = new Recognition();
      recognition = current;
      Object.assign(current, { lang: LANGUAGES[0], continuous: true, interimResults: true, processLocally: true });
      current.onresult = (event) => {
        let unsettled = "";
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          if (result.isFinal) finished += `${result[0].transcript} `;
          else unsettled += result[0].transcript;
        }
        onText(`${finished}${unsettled}`.trim(), false);
        clearTimeout(pauseTimer);
        if (!unsettled) pauseTimer = setTimeout(settle, SPOKEN_PAUSE_MS);
      };
      current.onerror = ({ error }) => {
        if (error === "no-speech" || error === "aborted" || !wanted) return;
        stop(error === "not-allowed" || error === "audio-capture" ? "Allow the microphone for this site in Chrome, then try again." : "Speech stopped working. You can type instead.");
      };
      // Chrome ends a session by itself after a while, so start the next one.
      current.onend = () => {
        if (recognition === current) recognition = null;
        setTimeout(listen, 250);
      };
      current.start();
    }

    function stop(message = "") {
      const was = wanted;
      wanted = false;
      recognition?.stop();
      settle();
      if (was || message) onChange(false, message);
    }

    async function toggle() {
      if (wanted) {
        stop();
        return;
      }
      const options = { langs: LANGUAGES, processLocally: true };
      try {
        const status = Recognition?.available ? await Recognition.available(options) : "unavailable";
        if (status === "unavailable") {
          onChange(false, "This version of Chrome can’t turn speech into text on your computer. You can type instead.");
          return;
        }
        if (status !== "available") {
          onChange(false, "Downloading speech for Chrome. This happens once.");
          if (!(await Recognition.install(options))) throw new Error("not installed");
        }
      } catch {
        onChange(false, "Chrome couldn’t set up speech. You can type instead.");
        return;
      }
      wanted = true;
      onChange(true);
      listen();
    }

    return {
      toggle,
      stop,
      isSpeaking: () => held,
      hold() {
        held = true;
        recognition?.abort();
      },
      release() {
        held = false;
        listen();
      },
    };
  }

  root.SolveInterviewer = Object.freeze({ create });
})(globalThis);
