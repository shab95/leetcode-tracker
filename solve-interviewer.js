// The live interviewer panel in the Solve editor. It speaks at the moments a real interviewer would
// and stays quiet while the user types or talks. The browser keeps the draft in this tab during the rep.
(function initSolveInterviewer(root) {
  "use strict";

  const CONSENT_KEY = "leetcode-tracker.interviewer-consent.v1";
  const VOICE_KEY = "leetcode-tracker.interviewer-voice.v1";
  const CHECK_EVERY_MS = 2_000;
  const PAUSE_AFTER_CODE_MS = 12_000;
  const QUIET_MS = 180_000;
  const BETWEEN_COMMENTS_MS = 60_000;
  const SPOKEN_PAUSE_MS = 2_500;
  const ENOUGH_NEW_CODE = 40;
  const OPENING = "Take a minute to read it. When you’re ready, tell me how you’d approach it.";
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

  function create({ el, button, saved, save, context, ask, isActive, isVisible, onToggle }) {
    const state = saved || { messages: [], hints: 0, open: true };
    let started = read(CONSENT_KEY);
    let busy = false;
    let waiting = "";
    let turnGeneration = 0;
    let paused = false;
    let closed = false;
    let lastActivity = Date.now();
    let lastTurn = Date.now();
    let quietAsked = false;
    let codeSeen = null;
    let speechDraft = null;
    let spokenReply = null;

    const log = el("div", { className: "solve-talk-log solve-scroll", tabIndex: 0 });
    log.setAttribute("role", "log");
    log.setAttribute("aria-label", "Conversation");
    const thinking = el("p", { className: "solve-talk-thinking", textContent: "Thinking…", hidden: true });
    const problem = el("p", { className: "solve-problem", hidden: true });
    problem.setAttribute("role", "status");
    const microphoneStatus = el("p", { className: "solve-problem", hidden: true });
    microphoneStatus.setAttribute("role", "status");
    const input = el("textarea", { rows: 2, placeholder: "Think out loud…", maxLength: 2000 });
    input.setAttribute("aria-label", "Your thoughts");
    const mic = button("solve-icon", "", "mic", "Talk");
    mic.setAttribute("aria-pressed", "false");
    const hint = button("solve-quiet", "Hint", "", "Ask for a small hint");
    const sendButton = button("solve-run", "Send", "", "Send (Enter)");
    const compose = el("form", { className: "solve-talk-compose" }, input, el("div", {}, mic, hint, sendButton));
    sendButton.type = "submit";

    const start = button("solve-submit", "Start interview");
    const intro = el("div", { className: "solve-scroll solve-talk-intro" },
      el("p", { textContent: "Solve it like a live interview. Think out loud, and the interviewer follows your code and asks questions." }),
      el("p", { className: "solve-talk-note", textContent: "While the interviewer is on, the problem, your code, results and messages go to OpenAI. If you use the mic, Chrome transcribes speech on this device and the interviewer receives the text. This tab stores your code and conversation during the rep, including across reloads." }), start);

    const voice = button("solve-icon", "", "voice", "Read replies aloud");
    const hide = button("solve-icon", "", "close", "Turn the interviewer off");
    const section = el("section", { className: "solve-pane solve-talk" },
      el("div", { className: "solve-pane-head" }, el("span", { textContent: "Interviewer" }), voice, hide), intro, log, problem, microphoneStatus, compose);
    section.setAttribute("aria-label", "Interviewer");

    const listening = () => started && state.open;
    const canInterview = () => !closed && listening() && !document.hidden && isVisible();

    function draw() {
      intro.hidden = started;
      log.hidden = compose.hidden = voice.hidden = !started;
      if (listening() && !state.messages.length) state.messages.push({ from: "interviewer", text: OPENING });
      log.replaceChildren(...state.messages.map(({ from, text, hint: isHint }) => el("div", { className: `solve-talk-line is-${from}` },
        el("span", { textContent: from === "you" ? "You" : "Interviewer" }), el("p", { textContent: text }),
        ...(isHint ? [el("small", { textContent: "If this hint helped, mark it when you reflect." })] : []))), thinking);
      log.scrollTop = log.scrollHeight;
    }

    function say(from, text, isHint = false) {
      state.messages.push({ from, text, ...(isHint ? { hint: true } : {}) });
      if (isHint) state.hints += 1;
      save();
      draw();
    }

    // `unprompted` turns are dropped if the user started typing or talking in the meantime.
    async function turn(moment) {
      if (!canInterview()) return;
      if (busy) {
        waiting = moment;
        return;
      }
      const unprompted = moment === "progress" || moment === "quiet";
      const { code, ...rest } = context();
      const askedAt = Date.now();
      const generation = turnGeneration;
      busy = true;
      thinking.hidden = unprompted;
      problem.hidden = true;
      log.scrollTop = log.scrollHeight;
      const reply = await ask({ moment, code, codeBefore: codeSeen || "", conversation: state.messages.slice(-40).map(({ from, text }) => ({ from, text })), ...rest });
      busy = false;
      thinking.hidden = true;
      if (generation === turnGeneration && canInterview()) {
        lastTurn = Date.now();
        codeSeen = code;
        if (!reply.ok) {
          paused = LASTING.has(reply.reason);
          if (!unprompted || paused) {
            problem.textContent = PROBLEMS[reply.reason] || "The interviewer didn’t answer. Send your message again.";
            problem.hidden = false;
          }
        } else if (reply.say && !(unprompted && lastActivity > askedAt)) {
          paused = false;
          say("interviewer", reply.say, reply.hint);
          speak(reply.say);
        }
      }
      const next = waiting;
      waiting = "";
      if (next) void turn(next);
    }

    function sendMessage() {
      const text = input.value.trim();
      if (!text || !canInterview()) return;
      const typed = speechDraft?.text === input.value ? speechDraft.typed : "";
      input.value = "";
      speechDraft = null;
      speech.discard();
      input.value = typed;
      touch();
      say("you", text);
      void turn("message");
    }

    function touch() {
      lastActivity = Date.now();
      quietAsked = false;
    }

    function check() {
      if (!canInterview() || busy || paused || speech.isSpeaking() || !isActive()) return;
      const idle = Date.now() - lastActivity;
      const { code } = context();
      if (codeSeen === null) codeSeen = code;
      if (idle >= PAUSE_AFTER_CODE_MS && Date.now() - lastTurn >= BETWEEN_COMMENTS_MS && changedSize(codeSeen, code) >= ENOUGH_NEW_CODE) {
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
      spokenReply = utterance;
      speech.hold();
      utterance.onend = utterance.onerror = () => {
        if (spokenReply !== utterance) return;
        spokenReply = null;
        speech.release();
      };
      root.speechSynthesis.speak(utterance);
    }

    const speech = createSpeech({
      canListen: canInterview,
      onText(text, settled) {
        if (!speechDraft || input.value !== speechDraft.text) {
          speechDraft = { typed: input.value, text };
        }
        speechDraft.text = text;
        input.value = text;
        touch();
        if (settled) sendMessage();
      },
      onDiscard() {
        if (speechDraft && input.value === speechDraft.text) input.value = speechDraft.typed;
        speechDraft = null;
      },
      onChange(mode, message = "") {
        const on = mode === "listening";
        mic.setAttribute("aria-pressed", String(on));
        mic.title = on ? "Stop talking" : mode === "pending" ? "Cancel microphone setup" : "Talk";
        mic.setAttribute("aria-label", mic.title);
        input.placeholder = on ? "Listening…" : "Think out loud…";
        microphoneStatus.textContent = message;
        microphoneStatus.hidden = !message;
      },
    });

    function stopSpeaking() {
      if (!spokenReply) return;
      spokenReply = null;
      root.speechSynthesis?.cancel();
      speech.release();
    }

    function suspend() {
      turnGeneration += 1;
      waiting = "";
      thinking.hidden = true;
      speech.stop();
      stopSpeaking();
    }

    function drawVoice() {
      const on = read(VOICE_KEY);
      voice.setAttribute("aria-pressed", String(on));
    }

    function setOpen(value) {
      state.open = value;
      if (!value) suspend();
      touch();
      save();
      draw();
      onToggle(value);
    }

    start.addEventListener("click", () => {
      started = true;
      write(CONSENT_KEY, true);
      touch();
      draw();
      save();
      input.focus();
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
      if (!canInterview()) return;
      touch();
      say("you", "Can I get a hint?");
      void turn("hint");
    });
    mic.addEventListener("click", () => {
      if (canInterview()) void speech.toggle();
    });
    voice.addEventListener("click", () => {
      write(VOICE_KEY, !read(VOICE_KEY));
      if (!read(VOICE_KEY)) stopSpeaking();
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
      suspend,
      ranCode: (kind) => { touch(); void turn(kind); },
      close() {
        closed = true;
        clearInterval(timer);
        suspend();
      },
    };
  }

  // Speech becomes text on this computer. Chrome's other mode sends the audio to a server, so it is never used.
  function createSpeech({ canListen, onText, onDiscard, onChange }) {
    const Recognition = root.SpeechRecognition || root.webkitSpeechRecognition;
    let recognition = null;
    let wanted = false;
    let pending = false;
    let generation = 0;
    let held = false;
    let finished = "";
    let pauseTimer = 0;
    let restartTimer = 0;

    const settle = () => {
      clearTimeout(pauseTimer);
      const text = finished.trim();
      finished = "";
      if (text && wanted && canListen()) onText(text, true);
    };

    function listen() {
      if (!wanted || held || recognition || !canListen()) return;
      try {
        startRecognition();
      } catch {
        stop("Chrome couldn’t start speech. You can try again or type instead.");
      }
    }

    function startRecognition() {
      const current = new Recognition();
      recognition = current;
      Object.assign(current, { lang: LANGUAGES[0], continuous: true, interimResults: true, processLocally: true });
      current.onresult = (event) => {
        if (recognition !== current || held || !canListen()) return;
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
        if (recognition !== current || error === "no-speech" || error === "aborted") return;
        stop(error === "not-allowed" || error === "audio-capture" ? "Allow the microphone for this site in Chrome, then try again." : "Speech stopped working. You can type instead.");
      };
      // Chrome ends a session by itself after a while, so start the next one.
      current.onend = () => {
        if (recognition !== current) return;
        recognition = null;
        restartTimer = setTimeout(listen, 250);
      };
      current.start();
    }

    function stop(message = "") {
      const was = wanted || pending;
      wanted = false;
      pending = false;
      generation += 1;
      const current = recognition;
      recognition = null;
      clearTimeout(restartTimer);
      discard();
      if (was || message) onChange("off", message);
      try { current?.abort(); } catch { /* Chrome already ended this recognition session. */ }
    }

    function discard() {
      clearTimeout(pauseTimer);
      finished = "";
      onDiscard();
    }

    async function toggle() {
      if (wanted || pending) {
        stop();
        return;
      }
      pending = true;
      const started = ++generation;
      onChange("pending", "Setting up speech in Chrome…");
      const options = { langs: LANGUAGES, processLocally: true };
      try {
        const status = Recognition?.available ? await Recognition.available(options) : "unavailable";
        if (started !== generation) return;
        if (!canListen()) {
          stop();
          return;
        }
        if (status === "unavailable") {
          stop("This version of Chrome can’t turn speech into text on your computer. You can type instead.");
          return;
        }
        if (status !== "available") {
          onChange("pending", "Downloading speech for Chrome. This happens once.");
          if (!(await Recognition.install(options))) throw new Error("not installed");
          if (started !== generation) return;
        }
      } catch {
        if (started !== generation) return;
        stop("Chrome couldn’t set up speech. You can type instead.");
        return;
      }
      if (!canListen()) {
        stop();
        return;
      }
      pending = false;
      wanted = true;
      onChange("listening");
      listen();
    }

    return {
      toggle,
      stop,
      discard,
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
