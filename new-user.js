// The setup questions a new account sees after signing in, and the plan they lead to.
// app.js decides when to open them and saves the answers.
(function attachNewUserSetup(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.NewUserSetup = api;
})(typeof globalThis === "object" ? globalThis : this, () => {
  const EXPERIENCE = ["new", "some", "lots"];
  const GOALS = ["dated", "undated", "sharp"];
  const WEEKLY = [3, 5, 10];
  const MAX_WEEKLY = 50;
  const HOURS_PER_PROBLEM = 0.5;
  const DEFAULT_WEEKS = 8;
  // The estimate was only checked against 12 weeks of simulated practice.
  const MAX_WEEKS = 12;
  // Under six weeks, Blind 75 reaches more topics than the wider lists.
  const SHORT_DAYS = 42;
  const DAY = 86400000;

  const isoDay = (value) => {
    const match = typeof value === "string" && /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return null;
    const time = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return new Date(time).toISOString().slice(0, 10) === value ? time : null;
  };
  const daysUntil = (today, date) => {
    const [from, to] = [isoDay(today), isoDay(date)];
    return from === null || to === null ? null : Math.round((to - from) / DAY);
  };

  // Saved answers can come from an old backup or another device, so read them defensively.
  function normalize(setup) {
    if (!setup || typeof setup !== "object" || Array.isArray(setup)) return null;
    const goal = GOALS.includes(setup.goal) ? setup.goal : "";
    const weekly = Number(setup.weeklyTarget);
    return {
      experience: EXPERIENCE.includes(setup.experience) ? setup.experience : "",
      goal,
      targetDate: goal === "dated" && isoDay(setup.targetDate) !== null ? setup.targetDate : "",
      weeklyTarget: Number.isInteger(weekly) && weekly >= 1 && weekly <= MAX_WEEKLY ? weekly : 0,
      mediumTopics: Array.isArray(setup.mediumTopics) ? setup.mediumTopics.filter((topic) => typeof topic === "string").slice(0, 40) : [],
      completedAt: typeof setup.completedAt === "string" ? setup.completedAt : "",
    };
  }

  // What a weekly target adds up to. About half to four fifths of the work is different problems;
  // the rest is reviews. Measured by running the recommendation engine with simulated learners.
  function plan(answers, today) {
    const setup = normalize(answers) || normalize({});
    const left = setup.targetDate ? daysUntil(today, setup.targetDate) : null;
    const dated = left !== null && left > 0;
    const days = Math.min(dated ? left : DEFAULT_WEEKS * 7, MAX_WEEKS * 7);
    const total = setup.weeklyTarget ? Math.max(1, Math.round(setup.weeklyTarget * days / 7)) : 0;
    return {
      total, days, daysLeft: dated ? left : null,
      capped: dated && left > MAX_WEEKS * 7,
      low: Math.max(1, Math.round(total * 0.55)), high: Math.max(1, Math.round(total * 0.8)),
      hours: setup.weeklyTarget * HOURS_PER_PROBLEM,
      studyList: dated && left < SHORT_DAYS ? "blind75" : "",
    };
  }

  const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
  const spanText = (days) => days < 14 ? plural(days, "day") : plural(Math.round(days / 7), "week");
  const hoursText = (hours) => hours < 1 ? "about 30 minutes" : `about ${plural(hours, "hour")}`;
  const dateText = (iso, options = { month: "long", day: "numeric" }) =>
    new Date(isoDay(iso)).toLocaleDateString(undefined, { ...options, timeZone: "UTC" });

  function countdown(setup, today) {
    const saved = normalize(setup);
    const left = saved?.targetDate ? daysUntil(today, saved.targetDate) : null;
    if (left === null || left < 0) return "";
    return left === 0 ? "Interview today" : left === 1 ? "Interview tomorrow" : `Interview in ${left} days`;
  }

  function summary(setup, today) {
    const saved = normalize(setup);
    if (!saved) return "";
    const left = saved.targetDate ? daysUntil(today, saved.targetDate) : null;
    const goal = left !== null ? `Interview ${left < 0 ? "was" : "on"} ${dateText(saved.targetDate)}`
      : { dated: "Preparing for interviews", undated: "Preparing for interviews", sharp: "Staying sharp" }[saved.goal] || "";
    return [goal, saved.weeklyTarget ? `${plural(saved.weeklyTarget, "problem")} a week` : ""].filter(Boolean).join(" · ");
  }

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === "class") node.className = value;
      else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else if (typeof value === "boolean") node.toggleAttribute(key, value);
      else node.setAttribute(key, value);
    }
    node.append(...children.filter((child) => child !== null && child !== undefined));
    return node;
  }

  // options: today, topics [{ id, label }], ask (question ids), answers, returning, canScan, autoList,
  // save(answers) -> { ok, message }, onclose(answers or null, { finished, failed })
  function open(options) {
    if (document.querySelector("dialog[open]")) return false;
    const answers = { ...normalize(options.answers || {}) };
    const before = { ...answers };
    let step = 0;
    let saved = false;
    let finished = false;
    let saving = false;
    let customWeekly = Boolean(answers.weeklyTarget && !WEEKLY.includes(answers.weeklyTarget));

    const bar = el("div", { class: "setup-bar", "aria-hidden": "true" }, el("span"));
    const body = el("div", { class: "setup-body" });
    const dialog = el("dialog", { class: "setup-dialog", id: "newUserSetup", "aria-labelledby": "setupTitle" },
      el("div", { class: "setup-head" }, bar,
        el("button", { class: "icon-btn", type: "button", "aria-label": "Close", onclick: dismiss }, "×")),
      body);
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      dismiss();
    });
    // Chrome closes a dialog on repeated Escape whatever "cancel" says, so stop the key itself.
    // Listen on the page: while saving, the button is disabled and the dialog no longer has the focus.
    const onEscape = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      dismiss();
    };
    document.addEventListener("keydown", onEscape);
    dialog.addEventListener("close", () => {
      document.removeEventListener("keydown", onEscape);
      dialog.remove();
      options.onclose(saved ? answers : null, { finished, failed });
    });

    // Someone new to LeetCode has no topics to vouch for yet.
    const questions = () => options.ask.filter((id) => id !== "topics" || answers.experience !== "new");
    const next = () => { step += 1; render(); };
    const back = () => { step -= 1; render(); };
    // Editing a goal, Skip leaves that answer as it was.
    const skip = (clear) => {
      if (!options.returning) clear();
      else if (questions()[step] === "goal") Object.assign(answers, { goal: before.goal, targetDate: before.targetDate });
      else {
        answers.weeklyTarget = before.weeklyTarget;
        customWeekly = Boolean(before.weeklyTarget && !WEEKLY.includes(before.weeklyTarget));
      }
      next();
    };
    let store = null;
    let failed = false;
    // Closing the finished plan keeps the answers. Closing earlier, or while editing, changes nothing.
    function dismiss() {
      if (saving) return;
      if (store && !options.returning && !failed) void store();
      else dialog.close();
    }

    const heading = (title, hint) => [
      el("h2", { id: "setupTitle", tabindex: "-1" }, title),
      hint ? el("p", { class: "setup-hint" }, hint) : null,
    ];
    const choice = (label, detail, selected, pick) => el("button", {
      class: "setup-choice", type: "button", "aria-pressed": String(selected), onclick: pick,
    }, el("strong", {}, label), detail ? el("span", {}, detail) : null);
    const foot = (clear, ...actions) => el("div", { class: "setup-foot" },
      step ? el("button", { class: "text-btn", type: "button", onclick: back }, "Back") : el("span"),
      el("div", {}, clear ? el("button", { class: "text-btn", type: "button", onclick: () => skip(clear) }, options.returning ? "Keep as is" : "Skip") : null, ...actions));

    const screens = {
      experience: () => [
        ...heading("How much LeetCode have you done?"),
        el("div", { class: "setup-choices" }, ...[
          ["new", "New to it", "Fewer than 10 problems"],
          ["some", "Some", "10 to 75 problems"],
          ["lots", "A lot", "More than 75 problems"],
        ].map(([id, label, detail]) => choice(label, detail, answers.experience === id, () => {
          answers.experience = id;
          if (id === "new") answers.mediumTopics = [];
          next();
        }))),
        foot(() => { answers.experience = ""; }),
      ],
      goal: () => {
        const date = el("input", { type: "date", id: "setupDate", min: addDay(options.today, 1), value: answers.targetDate });
        const error = el("p", { class: "setup-error", role: "alert", id: "setupDateError" });
        const useDate = () => {
          const left = daysUntil(options.today, date.value);
          if (left === null || left < 1) {
            error.textContent = "Choose a date after today.";
            date.setAttribute("aria-invalid", "true");
            date.setAttribute("aria-describedby", "setupDateError");
            date.focus();
            return;
          }
          answers.targetDate = date.value;
          next();
        };
        date.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); useDate(); } });
        const pick = (goal) => () => {
          answers.goal = goal;
          if (goal === "dated") { render("#setupDate"); return; }
          answers.targetDate = "";
          next();
        };
        return [
          ...heading("What are you practicing for?"),
          el("div", { class: "setup-choices" },
            choice("An interview with a date", "", answers.goal === "dated", pick("dated")),
            answers.goal === "dated" ? el("div", { class: "setup-inline" }, el("label", { for: "setupDate" }, "Interview date"), date, error) : null,
            choice("Interviews, no date yet", "", answers.goal === "undated", pick("undated")),
            choice("Staying sharp", "", answers.goal === "sharp", pick("sharp"))),
          foot(() => { answers.goal = ""; answers.targetDate = ""; },
            answers.goal === "dated" ? el("button", { class: "primary-btn", type: "button", onclick: useDate }, "Continue") : null),
        ];
      },
      weekly: () => {
        const input = el("input", { type: "number", id: "setupWeekly", min: "1", max: String(MAX_WEEKLY), step: "1", inputmode: "numeric", value: customWeekly && answers.weeklyTarget ? answers.weeklyTarget : "" });
        const error = el("p", { class: "setup-error", role: "alert", id: "setupWeeklyError" });
        const useCustom = () => {
          const value = Number(input.value);
          if (!Number.isInteger(value) || value < 1 || value > MAX_WEEKLY) {
            error.textContent = `Enter a whole number from 1 to ${MAX_WEEKLY}.`;
            input.setAttribute("aria-invalid", "true");
            input.setAttribute("aria-describedby", "setupWeeklyError");
            input.focus();
            return;
          }
          answers.weeklyTarget = value;
          next();
        };
        input.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); useCustom(); } });
        return [
          ...heading("How many problems a week?", "Reviews count too. Allow about 30 minutes each."),
          el("div", { class: "setup-choices setup-weekly" },
            ...WEEKLY.map((count) => choice(String(count), plural(count * HOURS_PER_PROBLEM, "hour"), !customWeekly && answers.weeklyTarget === count, () => {
              customWeekly = false;
              answers.weeklyTarget = count;
              next();
            })),
            choice("Other", "You choose", customWeekly, () => { customWeekly = true; render("#setupWeekly"); })),
          customWeekly ? el("div", { class: "setup-inline" }, el("label", { for: "setupWeekly" }, "Problems a week"), input, error) : null,
          foot(() => { answers.weeklyTarget = 0; customWeekly = false; },
            customWeekly ? el("button", { class: "primary-btn", type: "button", onclick: useCustom }, "Continue") : null),
        ];
      },
      topics: () => {
        const done = el("button", { class: "primary-btn", type: "button", onclick: next });
        const label = () => { done.textContent = answers.mediumTopics.length ? "Continue" : "None yet"; };
        label();
        return [
          ...heading("Where can you solve a Medium on your own?", "We’ll start you on harder problems in these."),
          el("div", { class: "setup-topics" }, ...options.topics.map((topic) => el("button", {
            type: "button", class: "setup-topic", "aria-pressed": String(answers.mediumTopics.includes(topic.id)),
            onclick: (event) => {
              const on = !answers.mediumTopics.includes(topic.id);
              answers.mediumTopics = on ? [...answers.mediumTopics, topic.id] : answers.mediumTopics.filter((id) => id !== topic.id);
              event.currentTarget.setAttribute("aria-pressed", String(on));
              label();
            },
          }, topic.label))),
          foot(null, done),
        ];
      },
    };

    function planScreen() {
      const result = plan(answers, options.today);
      const status = el("p", { class: "setup-error", role: "alert" });
      const history = options.canScan && answers.experience !== "new" && !options.returning;
      const finish = el("button", { class: "primary-btn", type: "button", onclick: () => { finished = true; void store(); } },
        options.returning ? "Save goal" : history ? "Next: bring your history" : "Start practicing");
      store = async () => {
        if (saving) return;
        saving = true;
        finish.disabled = true;
        status.textContent = "";
        const outcome = await options.save({ ...answers });
        saving = false;
        finish.disabled = false;
        if (outcome.ok) {
          saved = true;
          dialog.close();
        } else {
          finished = false;
          failed = true;
          status.textContent = outcome.message;
          finish.focus();
        }
      };
      const facts = [];
      if (result.total) facts.push(["Each week", `${plural(answers.weeklyTarget, "problem")}, ${hoursText(result.hours)}`]);
      if (result.total > 3) facts.push(["New problems", `About ${result.low} to ${result.high}. The rest are reviews.`]);
      if (answers.mediumTopics.length) {
        const names = options.topics.filter((topic) => answers.mediumTopics.includes(topic.id)).map((topic) => topic.label);
        facts.push(["Start harder on", names.length > 4 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(", ")]);
      } else if (!options.returning && options.ask.includes("topics")) facts.push(["Starting level", "The easiest ones first, harder as you solve them"]);
      if (result.studyList && options.autoList && !options.returning) facts.push(["Study list", "Blind 75, to cover more topics before your interview"]);
      const when = result.daysLeft !== null && !result.capped ? `by ${dateText(answers.targetDate)}` : `in ${spanText(result.days)}`;
      const title = result.total ? `${plural(result.total, "solve")} ${when}` : result.daysLeft !== null ? `Interview on ${dateText(answers.targetDate)}` : "You’re all set";
      return [
        el("p", { class: "setup-kicker" }, "Your plan"),
        ...heading(title, result.total ? "" : "You can set a weekly target in Settings whenever you like."),
        result.total ? timeline(result) : null,
        facts.length ? el("dl", { class: "setup-facts" }, ...facts.map(([name, value]) => el("div", {}, el("dt", {}, name), el("dd", {}, value)))) : null,
        !options.returning && !options.canScan && options.importElsewhere && answers.experience && answers.experience !== "new"
          ? el("p", { class: "setup-hint" }, "To bring your LeetCode history, open Solve in Chrome on a computer later.") : null,
        status,
        foot(null, finish),
      ];
    }

    // Running total, one bar per week.
    function timeline(result) {
      const weeks = Math.max(1, Math.round(result.days / 7));
      const last = result.daysLeft !== null && !result.capped ? dateText(answers.targetDate, { month: "short", day: "numeric" }) : `Week ${weeks}`;
      return weeks < 2 ? null : el("div", { class: "setup-timeline", "aria-hidden": "true" },
        el("div", { class: "setup-weeks" }, ...Array.from({ length: weeks }, (_, index) =>
          el("i", { style: `--share:${(index + 1) / weeks};--at:${index}` }))),
        el("div", { class: "setup-ends" }, el("span", {}, el("b", {}, String(Math.round(result.total / weeks))), " after week 1"),
          el("span", {}, el("b", {}, String(result.total)), ` by ${last}`)));
    }

    function render(focus = "#setupTitle") {
      const ids = questions();
      const id = ids[step];
      store = null;
      bar.firstChild.style.transform = `scaleX(${(step + 1) / (ids.length + 1)})`;
      body.replaceChildren(...[
        id ? el("p", { class: "setup-kicker" }, `Question ${step + 1} of ${ids.length}`) : null,
        ...(id ? screens[id]() : planScreen()),
      ].filter(Boolean));
      dialog.scrollTop = 0;
      body.querySelector(focus)?.focus({ preventScroll: focus === "#setupTitle" });
    }

    document.body.append(dialog);
    dialog.showModal();
    render();
    return true;
  }

  function addDay(iso, count) {
    return new Date(isoDay(iso) + count * DAY).toISOString().slice(0, 10);
  }

  return { open, normalize, plan, countdown, summary };
});
