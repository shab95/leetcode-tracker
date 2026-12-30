// The watcher panel in the Solve editor. A light model follows the code as it changes and keeps notes, and a
// review is written from them when LeetCode accepts the solution. It never interrupts and gives no hints.
// An earlier version also talked with the user, by text and voice (see a88f816).
(function initSolveInterviewer(root) {
  "use strict";

  const CONSENT_KEY = "leetcode-tracker.interviewer-consent.v4";
  const OFF_KEY = "leetcode-tracker.interviewer-off.v1";
  const CHECK_EVERY_MS = 1_000;
  // Look at new code when the user pauses for a moment, or now and then while they keep typing.
  const LOOK_AFTER_PAUSE_MS = 3_000;
  const LOOK_WHILE_TYPING_MS = 20_000;
  const BETWEEN_LOOKS_MS = 10_000;
  const ENOUGH_NEW_CODE = 15;
  const LONG_GAP_MINUTES = 1.5;
  const MOST_STEPS = 80;

  const read = (key) => { try { return localStorage.getItem(key) === "true"; } catch { return false; } };
  const write = (key, value) => { try { localStorage.setItem(key, String(value)); } catch { /* It asks again next time. */ } };

  const PROBLEMS = {
    key: "The watcher isn’t set up correctly. You can keep solving without it.",
    credit: "The watcher is out of credit. You can keep solving without it.",
    limit: "The watcher reached its spending limit for this month. You can keep solving without it.",
    turns: "You’ve reached today’s limit for the watcher. You can keep solving without it.",
    reviews: "You’ve reached today’s limit for reviews.",
    problem: "The watcher doesn’t know this problem yet. You can keep solving without it.",
    busy: "The watcher is busy. Try again in a few seconds.",
    providers: "Watcher providers changed. Reload to review the updated disclosure before continuing.",
    session: "Your sign-in changed. Reload the page to continue.",
  };
  // These won't fix themselves, so the watcher stops until the user asks for a review.
  const LASTING = new Set(["key", "credit", "limit", "turns", "problem", "session", "providers"]);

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

  function create({ el, button, saved, save, context, ask, rate, isVisible, isPaused, onChange, onSuggestion, providers, consentScope }) {
    const state = Array.isArray(saved?.reviews) ? saved : { steps: [], reviews: [], open: !read(OFF_KEY) };
    const consentKey = consentScope ? `${CONSENT_KEY}.${consentScope}.${providers.join("+")}` : null;
    let started = consentKey ? read(consentKey) : false;
    let stopped = false;
    let closed = false;
    let lastActivity = Date.now();
    let watchedCode = null;
    let watching = false;
    let reviewing = false;
    let pendingReviewCode = null;
    let generation = 0;
    let lastLook = 0;
    let activeMinute = null;
    let shownStatus = "";

    const status = el("span", { className: "solve-watch-status" });
    status.setAttribute("role", "status");
    const hide = button("solve-icon", "", "close", "Close the watcher and stop watching");
    const start = button("solve-submit", "Turn on");
    const privacy = el("a", { href: "/privacy#watcher", target: "_blank", rel: "noreferrer", textContent: "Privacy" });
    const routingNote = providers.includes("OpenRouter") ? " OpenRouter forwards requests to a model provider." : "";
    const intro = el("div", { className: "solve-watch-intro" },
      el("p", { textContent: "The watcher quietly follows your code, then reviews how you solved it. It never interrupts or gives hints." }),
      el("p", { className: "solve-watch-note" }, `While it’s on, the problem, your code as it changes and your test results go to ${providers.join(" and ")}.${routingNote} Solve keeps its notes and reviews, which may include code excerpts, for about 90 days, and the person who runs Solve can read them. `, privacy),
      start);
    const waiting = el("p", { className: "solve-watch-note" });
    const reviews = el("div", { className: "solve-watch-reviews" });
    const problem = el("p", { className: "solve-problem", hidden: true });
    problem.setAttribute("role", "status");
    const reviewButton = button("solve-run", "Review now", "", "Review how you’ve gone about this problem so far");
    const body = el("div", { className: "solve-watch-body" }, reviews, waiting, problem, reviewButton);
    const scroll = el("div", { className: "solve-scroll", tabIndex: 0 }, intro, body);
    const section = el("section", { className: "solve-pane solve-watch" },
      el("div", { className: "solve-pane-head" }, el("span", { textContent: "Watcher" }), status, hide), scroll);
    section.setAttribute("aria-label", "Watcher");

    const listening = () => started && state.open;
    const canRequest = () => !closed && listening() && !document.hidden && isVisible();

    function statusNow() {
      if (!listening()) return "off";
      if (stopped) return "stopped";
      return isPaused() ? "paused" : "watching";
    }

    function drawStatus() {
      const now = statusNow();
      if (now === shownStatus) return;
      shownStatus = now;
      status.dataset.status = now;
      status.textContent = { off: "", stopped: "Stopped", paused: "Paused with the timer", watching: "Watching" }[now];
      onChange();
    }

    function draw() {
      intro.hidden = started;
      body.hidden = !started;
      reviewButton.disabled = reviewing || !state.steps.length;
      waiting.textContent = reviewing ? "Writing your review…" : "Your review appears here when LeetCode accepts your solution.";
      waiting.hidden = !reviewing && state.reviews.length > 0;
      reviews.replaceChildren(...state.reviews.map(drawReview));
      drawStatus();
      onChange();
    }

    function drawReview(review) {
      const part = (label, text) => (text ? [el("h3", { textContent: label }), el("p", { textContent: text })] : []);
      const rating = el("div", { className: "solve-watch-rating" });
      if (review.rated) rating.append(el("span", { textContent: "Thanks for telling us." }));
      else {
        const answers = [["Yes", true], ["No", false]].map(([text, useful]) => {
          const answer = button("solve-quiet", text);
          answer.addEventListener("click", () => {
            review.rated = true;
            save();
            draw();
            void rate(review.id, useful);
          });
          return answer;
        });
        rating.append(el("span", { textContent: "Was this useful?" }), ...answers);
      }
      return el("article", { className: "solve-review" }, el("h2", { textContent: "How you solved it" }), el("p", { textContent: review.summary }),
        el("ol", {}, ...review.path.map(({ minute, text }) => el("li", {}, el("span", { textContent: `${minute} min` }), el("p", { textContent: text })))),
        ...part("What went well", review.well), ...part("What slowed you down", review.slowed), ...part("Time and space", review.complexity), ...part("Try next time", review.next), rating);
    }

    function addStep(text) {
      state.steps.push({ minute: Math.round(context().minutes), text });
      if (state.steps.length > MOST_STEPS) state.steps.splice(0, state.steps.length - MOST_STEPS);
      reviewButton.disabled = reviewing;
      save();
    }

    function explain(reason) {
      stopped = LASTING.has(reason);
      problem.textContent = PROBLEMS[reason] || "The review didn’t come back. Try again.";
      problem.hidden = false;
      drawStatus();
    }

    // Reads what changed since the last look. Its notes stay out of sight, so they can't give anything away.
    async function watch(code) {
      watching = true;
      lastLook = Date.now();
      const requestedAt = generation;
      const note = await ask({ moment: "watch", codeBefore: watchedCode, steps: state.steps, ...context(), code });
      watching = false;
      if (requestedAt !== generation || !canRequest()) return;
      if (!note.ok) {
        // The same change is read again at the next look, unless this problem won't fix itself.
        if (LASTING.has(note.reason)) explain(note.reason);
        return;
      }
      watchedCode = code;
      if (note.doing) addStep([note.doing, note.approach && `Approach: ${note.approach}.`, note.concern && `Possible problem: ${note.concern}`].filter(Boolean).join(" "));
    }

    // After a submission this is the code that was sent, even if it has changed since.
    async function review(code = context().code, finishing = false) {
      if (reviewing || !(finishing ? !closed && listening() : canRequest())) return;
      reviewing = true;
      pendingReviewCode = null;
      const requestedAt = generation;
      problem.hidden = true;
      draw();
      // The review reads the whole solution, so the last change doesn't need its own look.
      watchedCode = code;
      const reply = await ask({ moment: "review", steps: state.steps, ...context(), code });
      reviewing = false;
      if (closed) return;
      if (requestedAt !== generation) {
        onSuggestion(null);
        draw();
        return;
      }
      if (reply.ok) {
        stopped = false;
        const { id, summary, path, well, slowed, complexity, next, suggestion } = reply;
        state.reviews.push({ id, summary, path, well, slowed, complexity, next, suggestion });
        state.reviewedCode = code;
        save();
      } else explain(reply.reason);
      onSuggestion(reply.ok ? reply.suggestion : null);
      draw();
      if (reply.ok && canRequest()) reviews.lastElementChild.scrollIntoView({ block: "start" });
    }

    function touch() {
      const { minutes } = context();
      // Time without typing says where someone got stuck, and the code alone can't show it.
      if (listening() && activeMinute !== null && minutes - activeMinute >= LONG_GAP_MINUTES) addStep(`Back after ${Math.round(minutes - activeMinute)} minutes without typing.`);
      activeMinute = minutes;
      lastActivity = Date.now();
    }

    function check() {
      drawStatus();
      if (!canRequest()) return;
      if (pendingReviewCode !== null) void review(pendingReviewCode);
      if (stopped || isPaused()) return;
      const now = Date.now();
      const { code } = context();
      watchedCode ??= code;
      if (!watching && now - lastLook >= BETWEEN_LOOKS_MS && changedSize(watchedCode, code) >= ENOUGH_NEW_CODE
        && (now - lastActivity >= LOOK_AFTER_PAUSE_MS || now - lastLook >= LOOK_WHILE_TYPING_MS)) void watch(code);
    }

    function setOpen(value) {
      state.open = value;
      if (!value) {
        pendingReviewCode = null;
        generation += 1;
      }
      write(OFF_KEY, !value);
      touch();
      save();
      draw();
    }

    start.addEventListener("click", () => {
      started = true;
      if (consentKey) write(consentKey, true);
      touch();
      draw();
    });
    reviewButton.addEventListener("click", () => void review());
    hide.addEventListener("click", () => setOpen(false));
    draw();
    const timer = setInterval(check, CHECK_EVERY_MS);

    return {
      section,
      state,
      touch,
      setOpen,
      drawStatus,
      status: statusNow,
      isOpen: () => state.open,
      hasReview: () => state.reviews.length > 0,
      ranCode(kind, accepted, code) {
        touch();
        if (!listening()) return;
        addStep(context().result.slice(0, 500));
        if (kind === "submit" && accepted && !reviewing) {
          pendingReviewCode = code;
          void review(code);
        }
      },
      // At Finish: a draft for the Reflect step from the latest review, "waiting" while one is being written, or null.
      finish() {
        if (!listening()) return null;
        if (reviewing) return "waiting";
        const { code, statement } = context();
        const last = state.reviews.at(-1);
        if (last?.suggestion && changedSize(state.reviewedCode || "", code) < ENOUGH_NEW_CODE) return last.suggestion;
        if (stopped || !state.steps.length || !code.trim() || !statement) return null;
        void review(code, true);
        return "waiting";
      },
      close() {
        closed = true;
        clearInterval(timer);
      },
    };
  }

  root.SolveInterviewer = Object.freeze({ create });
})(globalThis);
