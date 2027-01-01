const test = require("node:test");
const assert = require("node:assert/strict");

const workflow = require("../practice-v2-workflow.js");

test("restored difficulty corrections refresh the active attempt ceiling and preserve work", () => {
  const runtime = workflow.createRuntime({
    phase: "attempting", attemptId: "attempt-1", startedAt: "2026-08-30T12:00:00Z",
    recommendation: { public: { problemId: "queens", difficulty: "Medium", timeBoxMinutes: 30 } },
    lockedTimeBoxMinutes: 30, reflectionDrafts: draft(),
  });
  const recommendation = { public: { problemId: "queens", difficulty: "Hard", timeBoxMinutes: 45 } };
  const restored = workflow.refreshRuntimeRecommendation(runtime, recommendation);
  assert.equal(restored.lockedTimeBoxMinutes, 45);
  assert.equal(restored.phase, "attempting");
  assert.equal(restored.attemptId, runtime.attemptId);
  assert.equal(restored.startedAt, runtime.startedAt);
  assert.deepEqual(restored.reflectionDrafts, runtime.reflectionDrafts);
  assert.equal(workflow.refreshRuntimeRecommendation({ ...runtime, recommendation: runtime.recommendation.public }, recommendation).lockedTimeBoxMinutes, 45);
  assert.equal(runtime.lockedTimeBoxMinutes, 30);
  assert.equal(workflow.refreshRuntimeRecommendation({ ...runtime, lockedTimeBoxMinutes: null }, recommendation).lockedTimeBoxMinutes, null);
  assert.equal(workflow.refreshRuntimeRecommendation(runtime, { public: { problemId: "queens", difficulty: "Medium", timeBoxMinutes: 20 } }).lockedTimeBoxMinutes, 30);
});

function draft(overrides = {}) {
  return {
    shared: {
      elapsedMinutes: "12",
      timeTracked: true,
      omitElapsedTime: false,
      note: "Watch the invariant.",
      complexityStatus: "explained",
      complexityKnown: true,
      solutionQuality: "expected",
      ...overrides.shared,
    },
    independent: { friction: "none", ...overrides.independent },
    nonIndependent: {
      assistance: "hint",
      blocker: "strategy",
      ...overrides.nonIndependent,
    },
  };
}

test("ready-to-reflection navigation resets on begin and is reversible without discarding active drafts", () => {
  const staleReady = workflow.createRuntime({
    recommendation: { public: { problemId: "two-sum" } },
    provisionalGrade: "red",
    reflectionDrafts: draft(),
    approachDraft: { approachTier: "brute-force", approachTitle: "Nested" },
  });

  const started = workflow.transition(staleReady, "begin");
  assert.equal(started.ok, true);
  assert.equal(started.runtime.phase, "attempting");
  assert.equal(started.runtime.provisionalGrade, "");
  assert.deepEqual(started.runtime.reflectionDrafts, workflow.createRuntime().reflectionDrafts);
  assert.deepEqual(started.runtime.approachDraft, workflow.createRuntime().approachDraft);

  let runtime = { ...started.runtime, reflectionDrafts: draft() };
  for (const event of ["finish", "continue"]) {
    const result = workflow.transition(runtime, event);
    assert.equal(result.ok, true);
    runtime = result.runtime;
  }
  assert.equal(runtime.phase, "reflecting");

  runtime = workflow.transition(runtime, "back").runtime;
  assert.equal(runtime.phase, "grading");
  runtime = workflow.transition(runtime, "back").runtime;
  assert.equal(runtime.phase, "attempting");
  assert.deepEqual(runtime.reflectionDrafts, draft());
});

test("invalid transitions fail without changing the current phase", () => {
  const runtime = workflow.createRuntime();
  const result = workflow.transition(runtime, "save");
  assert.equal(result.ok, false);
  assert.equal(result.runtime.phase, "ready");
});

test("reload recovery returns an interrupted save to reflection", () => {
  const runtime = workflow.normalizeRuntime({
    phase: "saving",
    provisionalGrade: "yellow",
    reflectionDrafts: draft(),
  });
  assert.equal(runtime.phase, "reflecting");
  assert.equal(runtime.provisionalGrade, "yellow");
  assert.deepEqual(runtime.reflectionDrafts, draft());
});

test("each practice phase accepts only its supported events", () => {
  const transitions = {
    ready: { begin: "attempting", chooseAnother: "ready" },
    attempting: { finish: "grading", cancel: "ready" },
    grading: { back: "attempting", continue: "reflecting" },
    reflecting: { back: "grading", save: "saving" },
    saving: { saved: "completed", failed: "reflecting" },
    completed: { next: "ready", undo: "reflecting" },
  };
  const events = new Set(Object.values(transitions).flatMap(Object.keys));
  for (const [phase, allowed] of Object.entries(transitions)) {
    const runtime = workflow.createRuntime({ phase, attemptId: "attempt-matrix", reflectionDrafts: draft() });
    for (const event of events) {
      const result = workflow.transition(runtime, event);
      assert.equal(result.ok, Boolean(allowed[event]), `${phase} + ${event}`);
      assert.equal(result.runtime.phase, allowed[event] || phase);
      assert.equal(result.runtime.attemptId, runtime.attemptId);
      if (phase === "ready" && event === "begin") {
        assert.deepEqual(result.runtime.reflectionDrafts, workflow.createRuntime().reflectionDrafts);
      } else {
        assert.deepEqual(result.runtime.reflectionDrafts, runtime.reflectionDrafts);
      }
    }
  }
});

test("a newer tracker revision invalidates an idle cached recommendation", () => {
  const runtime = workflow.reconcileRuntimeRevision(workflow.createRuntime({
    expectedRevision: 4,
    recommendation: { public: { problemId: "generate-parentheses" } },
    skippedProblemIds: ["two-sum"],
  }), 5);

  assert.equal(runtime.phase, "ready");
  assert.equal(runtime.expectedRevision, 5);
  assert.equal(runtime.recommendation, null);
  assert.equal(runtime.recommendationDate, "");
  assert.equal(runtime.staleRevision, false);
  assert.deepEqual(runtime.skippedProblemIds, []);
});

test("the same tracker revision preserves an idle recommendation", () => {
  const recommendation = { public: { problemId: "generate-parentheses" } };
  const runtime = workflow.reconcileRuntimeRevision(workflow.createRuntime({
    expectedRevision: 5,
    recommendation,
  }), 5);

  assert.deepEqual(runtime.recommendation, recommendation);
});

test("restoring a previous pick pops only the latest session exclusion", () => {
  const result = workflow.restorePreviousPick(workflow.createRuntime({
    recommendation: { public: { problemId: "third" } },
    skippedProblemIds: ["first", "second"],
    rotationHistory: [
      { type: "choose-another", problemId: "first", telemetryEventId: "telemetry-1" },
      { type: "choose-another", problemId: "second", telemetryEventId: "telemetry-2" },
    ],
  }));

  assert.equal(result.ok, true);
  assert.deepEqual(result.previousAction, {
    type: "choose-another",
    problemId: "second",
    telemetryEventId: "telemetry-2",
    rotationOutcome: "rotated",
  });
  assert.deepEqual(result.runtime.skippedProblemIds, ["first"]);
  assert.deepEqual(result.runtime.rotationHistory, [{
    type: "choose-another",
    problemId: "first",
    telemetryEventId: "telemetry-1",
    rotationOutcome: "rotated",
  }]);
  assert.equal(result.runtime.recommendation, null);
  assert.equal(result.runtime.recommendationDate, "");
});

test("restoring a previous pick is a no-op outside ready state or without exclusions", () => {
  const empty = workflow.restorePreviousPick(workflow.createRuntime());
  const active = workflow.restorePreviousPick(workflow.createRuntime({
    phase: "attempting",
    skippedProblemIds: ["first"],
  }));

  assert.equal(empty.ok, false);
  assert.equal(active.ok, false);
  assert.deepEqual(active.runtime.skippedProblemIds, ["first"]);
});

test("marking a recommendation familiar rotates without creating a grade", () => {
  const result = workflow.markFamiliar(workflow.createRuntime({
    phase: "ready",
    recommendation: { public: { problemId: "two-sum" } },
  }), "two-sum", "familiar-1", "saved-two-sum");

  assert.equal(result.ok, true);
  assert.equal(result.runtime.phase, "ready");
  assert.deepEqual(result.runtime.skippedProblemIds, []);
  assert.deepEqual(result.runtime.rotationHistory, [{
    type: "familiarity",
    problemId: "saved-two-sum",
    familiarityEventId: "familiar-1",
  }]);
  assert.equal(result.runtime.recommendation, null);
});

test("marking familiar is rejected after an attempt begins", () => {
  const result = workflow.markFamiliar(workflow.createRuntime({
    phase: "attempting",
    recommendation: { public: { problemId: "two-sum" } },
  }), "two-sum", "familiar-1");

  assert.equal(result.ok, false);
  assert.deepEqual(result.runtime.rotationHistory, []);
});

test("restore preserves action provenance for familiarity and temporary skips", () => {
  const ready = workflow.createRuntime({ recommendation: { public: { problemId: "first" } } });
  const skipped = workflow.chooseAnother(ready, "first", "telemetry-1");
  const familiarReady = {
    ...skipped.runtime,
    recommendation: { public: { problemId: "second" } },
  };
  const familiar = workflow.markFamiliar(familiarReady, "second", "familiar-2", "saved-second");
  const restoredFamiliar = workflow.restorePreviousPick(familiar.runtime);

  assert.deepEqual(restoredFamiliar.previousAction, {
    type: "familiarity",
    problemId: "saved-second",
    familiarityEventId: "familiar-2",
  });
  assert.deepEqual(restoredFamiliar.runtime.skippedProblemIds, ["first"]);
  assert.deepEqual(restoredFamiliar.runtime.rotationHistory, [{
    type: "choose-another",
    problemId: "first",
    telemetryEventId: "telemetry-1",
    rotationOutcome: "rotated",
  }]);
  const telemetry = workflow.restoreChooseAnotherTelemetry([
    { id: "telemetry-1", kind: "choose-another", restoredAt: "" },
    { id: "familiar-2", kind: "choose-another-familiar", restoredAt: "" },
  ], restoredFamiliar.previousAction.familiarityEventId, "2026-09-12T12:00:00.000Z");
  assert.equal(telemetry.found, true);
  assert.equal(telemetry.events[0].restoredAt, "");
  assert.equal(telemetry.events[1].restoredAt, "2026-09-12T12:00:00.000Z");
});

test("choose-another preserves its durable event identity through restore", () => {
  const skipped = workflow.chooseAnother(workflow.createRuntime({
    recommendation: { public: { problemId: "first" } },
  }), "first", "telemetry-1");
  const restored = workflow.restorePreviousPick({
    ...skipped.runtime,
    recommendation: { public: { problemId: "second" } },
  });

  assert.equal(restored.previousAction.telemetryEventId, "telemetry-1");
  const telemetry = workflow.restoreChooseAnotherTelemetry([
    { id: "telemetry-1", kind: "choose-another", restoredAt: "" },
  ], restored.previousAction.telemetryEventId, "2026-09-12T12:00:00.000Z");
  assert.equal(telemetry.found, true);
  assert.equal(telemetry.events[0].restoredAt, "2026-09-12T12:00:00.000Z");
  assert.equal(telemetry.events[0].revocationReason, "restore-previous-pick");
});

test("practice telemetry is bounded and retains recent events", () => {
  const events = Array.from({ length: workflow.PRACTICE_TELEMETRY_MAX_EVENTS + 2 }, (_, index) => ({
    id: `event-${index}`,
    kind: "choose-another",
    occurredAt: "2026-09-12T12:00:00.000Z",
  }));
  const retained = workflow.retainPracticeTelemetry(events, "2026-09-12T12:00:00.000Z");
  assert.equal(retained.length, workflow.PRACTICE_TELEMETRY_MAX_EVENTS);
  assert.equal(retained[0].id, "event-2");
  assert.deepEqual(workflow.retainPracticeTelemetry([
    { id: "old", occurredAt: "2026-01-01T00:00:00.000Z" },
    { id: "new", occurredAt: "2026-09-12T12:00:00.000Z" },
  ], "2026-09-12T12:00:00.000Z").map((event) => event.id), ["new"]);
});

test("marking familiar without an active recommendation does nothing", () => {
  const result = workflow.markFamiliar(workflow.createRuntime(), "two-sum");

  assert.equal(result.ok, false);
  assert.deepEqual(result.runtime.skippedProblemIds, []);
});

test("pick feedback survives draft recovery and validates separately from the solve grade", () => {
  const reflection = draft();
  reflection.shared.pickFeedback = { rating: "bad", reasons: ["repeated-topic", "too-hard", "repeated-topic", "unknown"] };
  const runtime = workflow.normalizeRuntime({ phase: "saving", reflectionDrafts: reflection });
  assert.equal(runtime.phase, "reflecting");
  const validation = workflow.validateReflection({ grade: "green", draft: runtime.reflectionDrafts });
  assert.equal(validation.ok, true);
  assert.equal(validation.metadata.assistance, "none");
  assert.deepEqual(validation.metadata.pickFeedback, { rating: "bad", reasons: ["repeated-topic", "too-hard"] });
  reflection.shared.pickFeedback = { rating: "good", reasons: ["right-challenge"] };
  assert.deepEqual(workflow.validateReflection({ grade: "green", draft: reflection }).metadata.pickFeedback, {
    rating: "good", reasons: ["right-challenge"],
  });
  assert.deepEqual(workflow.normalizePickFeedback({
    rating: "good",
    reasons: ["right-challenge", "good-variety", "too-hard"],
  }), { rating: "good", reasons: ["right-challenge", "good-variety"] });
  assert.deepEqual(workflow.normalizePickFeedback({
    rating: "good", reasons: ["useful-review", "useful-new-practice", "fit-my-time"],
  }), { rating: "good", reasons: ["useful-practice", "fit-my-time"] });
  assert.deepEqual(workflow.normalizePickFeedback({
    rating: "bad", reasons: ["too-similar", "too-time-consuming", "mark-familiar"],
  }), { rating: "bad", reasons: ["too-similar", "too-time-consuming"] });
  assert.deepEqual(workflow.normalizePickFeedback({ rating: "bad", reasons: [] }), { rating: "bad", reasons: [] });
  assert.equal(workflow.validateReflection({ grade: "green", draft: draft() }).metadata.pickFeedback, undefined);
});

test("skip feedback requires a reason and validates Other and energy separately", () => {
  assert.equal(workflow.validateSkipFeedback({}).ok, false);
  assert.deepEqual(workflow.validateSkipFeedback({ reasons: ["too-time-consuming"] }), {
    ok: true,
    error: "",
    feedback: { reasons: ["too-time-consuming"] },
  });
  for (const reason of ["too-similar", "mark-familiar"]) {
    assert.deepEqual(workflow.validateSkipFeedback({ reasons: [reason] }), {
      ok: true,
      error: "",
      feedback: { reasons: [reason] },
    });
  }
  assert.deepEqual(workflow.validateSkipFeedback({
    reasons: ["mark-familiar", "too-similar"], energy: "fresh",
  }).feedback, { reasons: ["mark-familiar", "too-similar"], energy: "fresh" });
  assert.equal(workflow.validateSkipFeedback({ energy: "fresh" }).ok, false);
  assert.equal(workflow.validateSkipFeedback({ energy: "mid" }).ok, false);
  assert.deepEqual(workflow.validateSkipFeedback({ reasons: ["too-hard"], energy: "mid" }).feedback, {
    reasons: ["too-hard"], energy: "mid",
  });
  assert.deepEqual(workflow.validateSkipFeedback({ energy: "tired" }).feedback, {
    reasons: ["tired"], energy: "tired",
  });
  assert.equal(workflow.validateSkipFeedback({ reasons: ["wanted-new", "other"], otherExplanation: " " }).ok, false);
  assert.deepEqual(workflow.validateSkipFeedback({
    reasons: ["repeated-topic", "not-now", "other", "repeated-topic"],
    energy: "fresh",
    otherExplanation: "I want to revisit this later.",
  }), {
    ok: true,
    error: "",
    feedback: {
      reasons: ["repeated-topic", "other"], energy: "fresh", otherExplanation: "I want to revisit this later.",
    },
  });
});

test("other rating reasons require an explanation and local time records the user's timezone", () => {
  const reflection = draft();
  reflection.shared.pickFeedback = { rating: "good", reasons: ["other"], energy: "tired" };
  assert.match(workflow.validateReflection({ grade: "green", draft: reflection }).errors.pickFeedback, /explanation/i);
  reflection.shared.pickFeedback.otherExplanation = "The review fit my energy.";
  const saved = workflow.validateReflection({ grade: "green", draft: reflection });
  assert.equal(saved.ok, true);
  assert.deepEqual(saved.metadata.pickFeedback, reflection.shared.pickFeedback);
  assert.deepEqual(workflow.normalizePickFeedback({ energy: "fresh" }), { reasons: [], energy: "fresh" });
  assert.deepEqual(workflow.normalizePickFeedback({ energy: "mid" }), { reasons: [], energy: "mid" });
  assert.deepEqual(workflow.feedbackTimestamp(new Date("2026-12-05T17:42:11.000Z"), "America/New_York"), {
    recordedAt: "2026-12-05T17:42:11.000Z",
    localTime: "12:42:11",
    timeZone: "America/New_York",
  });
});

test("revision reconciliation never discards an attempt in progress", () => {
  const runtime = workflow.reconcileRuntimeRevision(workflow.createRuntime({
    phase: "reflecting",
    expectedRevision: 4,
    attemptId: "attempt-1",
    recommendation: { public: { problemId: "generate-parentheses" } },
    reflectionDrafts: draft(),
  }), 5);

  assert.equal(runtime.phase, "reflecting");
  assert.equal(runtime.expectedRevision, 4);
  assert.equal(runtime.attemptId, "attempt-1");
  assert.equal(runtime.staleRevision, true);
  assert.deepEqual(runtime.reflectionDrafts, draft());
});

test("red and yellow require assistance and blocker without blocking on stopwatch minutes", () => {
  const missing = workflow.validateReflection({
    grade: "yellow",
    draft: draft({
      shared: { elapsedMinutes: "", timeTracked: false },
      nonIndependent: { assistance: "", blocker: "" },
    }),
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.errors.elapsedMinutes, undefined);
  assert.ok(missing.errors.assistance);
  assert.ok(missing.errors.blocker);

  const valid = workflow.validateReflection({
    grade: "red",
    draft: draft({ shared: { timeTracked: false, elapsedMinutes: "" } }),
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.metadata.timeTracked, false);
  assert.equal(valid.metadata.durationMinutes, null);
});

test("migration revision bump preserves in-progress attempt draft without marking staleRevision", () => {
  const inProgress = workflow.createRuntime({
    phase: "reflecting",
    expectedRevision: 726,
    attemptId: "att-1",
    recommendation: { public: { problemId: "two-sum", title: "Two Sum" } },
    reflectionDrafts: draft(),
  });
  const migrated = workflow.reconcileRuntimeRevision(inProgress, 727, { migratedFromRevision: 726 });
  assert.equal(migrated.phase, "reflecting");
  assert.equal(migrated.expectedRevision, 727);
  assert.equal(migrated.staleRevision, false);
  assert.deepEqual(migrated.reflectionDrafts, draft());
});

test("approachTier derives solutionQuality and captures optional goal recall flag cleanly", () => {
  const lisQuadratic = workflow.validateReflection({
    grade: "green",
    draft: {
      shared: {
        note: "Bottom-up DP works cleanly.",
        complexityStatus: "explained",
        approachTier: "better-than-brute",
        approachTitle: "Quadratic DP",
        timeComplexity: "O(n^2)",
        spaceComplexity: "O(n)",
        saveGoalForRecall: true,
      },
      independent: { friction: "none" },
    },
  });
  assert.equal(lisQuadratic.ok, true);
  assert.equal(lisQuadratic.metadata.solutionQuality, "suboptimal");
  assert.equal(lisQuadratic.metadata.approachTier, "better-than-brute");
  assert.equal(lisQuadratic.metadata.saveGoalForRecall, true);
});

test("a failed independent attempt may record no assistance", () => {
  const result = workflow.validateReflection({
    grade: "red",
    draft: draft({ nonIndependent: { assistance: "none", blocker: "getting-started" } }),
    lockedTimeBoxMinutes: 30,
  });
  assert.equal(result.ok, true);
  assert.equal(result.metadata.assistance, "none");
  assert.equal(result.metadata.blocker, "getting-started");
});

test("a missed optimal solution is preserved as the main blocker", () => {
  const result = workflow.validateReflection({
    grade: "yellow",
    draft: draft({
      nonIndependent: { assistance: "hint", blocker: "optimization" },
      shared: { solutionQuality: "suboptimal" },
    }),
    lockedTimeBoxMinutes: 30,
  });
  assert.equal(result.ok, true);
  assert.equal(result.metadata.blocker, "optimization");
  assert.equal(result.metadata.solutionQuality, "suboptimal");
});

test("several answers keep one main value plus the full list", () => {
  const validate = (nonIndependent, grade = "yellow", note = "") => workflow.validateReflection({
    grade, draft: draft({ shared: { note }, nonIndependent: { assistance: "hint", blocker: "no-start", ...nonIndependent } }),
  });
  const several = {
    ...workflow.multiChoiceFields("assistance", ["ai", "hint"]),
    ...workflow.multiChoiceFields("blocker", ["implementation", "wrong-approach"]),
  };
  assert.deepEqual(several, {
    assistance: "ai", assistanceTypes: ["hint", "ai"], blocker: "wrong-approach", blockerTypes: ["wrong-approach", "implementation"],
  });
  assert.deepEqual(workflow.createRuntime({ reflectionDrafts: { nonIndependent: several } }).reflectionDrafts.nonIndependent, several);
  const saved = validate(several).metadata;
  for (const [key, value] of Object.entries(several)) assert.deepEqual(saved[key], value);

  for (const metadata of [validate({}).metadata, validate(several, "green").metadata]) {
    assert.equal("assistanceTypes" in metadata || "blockerTypes" in metadata, false);
  }
  assert.equal(validate(several, "green").metadata.blocker, null);
  const withOther = workflow.multiChoiceFields("blocker", ["other", "implementation"]);
  assert.ok(validate(withOther).errors.note);
  assert.equal(validate(withOther, "yellow", "Lost focus").ok, true);
});

// Every way to answer "What went wrong?": any mix of the five reasons, or just slow on its own.
const listedReasons = ["no-start", "wrong-approach", "plan-steps", "implementation", "other"];
const reasonAnswers = [["time"], ...Array.from({ length: 31 }, (_, index) => listedReasons.filter((_reason, bit) => (index + 1) & (1 << bit)))];
const inEveryOrder = (values) => values.length < 2 ? [values]
  : values.flatMap((value) => inEveryOrder(values.filter((other) => other !== value)).map((rest) => [value, ...rest]));
const { v4ProblemSchedule } = require("../recommendation-engine");
const missedOn = (grade, answers) => ({
  title: "3Sum", titleSlug: "3sum", difficulty: "Medium",
  reviewHistory: [{ id: "miss", grade, date: "2026-12-20", occurredAt: "2026-12-20T16:00:00Z", ...answers }],
});

test("every mix of reasons is saved in full, and the highest one listed guides scheduling in any click order", () => {
  assert.deepEqual(workflow.BLOCKERS, ["no-start", "wrong-approach", "plan-steps", "implementation", "time", "other"]);
  for (const answer of reasonAnswers) {
    const expected = answer.length > 1 ? { blocker: answer[0], blockerTypes: answer } : { blocker: answer[0] };
    for (const order of inEveryOrder(answer)) {
      const clicked = order.reduce((chosen, value) => workflow.resolveExclusiveChoice([...chosen, value], value), ["time"]);
      assert.deepEqual(workflow.multiChoiceFields("blocker", clicked), expected, order.join(" > "));
    }
    for (const grade of ["red", "yellow"]) {
      for (const assistance of ["hint", "solution"]) {
        const { ok, metadata } = workflow.validateReflection({
          grade, draft: draft({ shared: { note: "Misread it" }, nonIndependent: { assistance, ...expected } }),
        });
        assert.equal(ok, true);
        assert.deepEqual([metadata.blocker, metadata.blockerTypes], [answer[0], expected.blockerTypes]);
        assert.deepEqual(workflow.recordedChoices("blocker", metadata), answer);
        const alone = v4ProblemSchedule(missedOn(grade, { assistance, blocker: answer[0] }), "2026-12-20");
        assert.deepEqual(v4ProblemSchedule(missedOn(grade, { assistance, ...expected }), "2026-12-20"), alone, `${grade} ${answer}`);
      }
    }
    const note = workflow.validateReflection({ grade: "yellow", draft: draft({ shared: { note: " " }, nonIndependent: { assistance: "hint", ...expected } }) }).errors.note;
    assert.equal(Boolean(note), answer.includes("other"), `note for ${answer}`);
  }
});

test("the first reason listed decides when a missed problem comes back", () => {
  const days = (grade, reasons, assistance = "hint") => {
    const { dueDate } = v4ProblemSchedule(missedOn(grade, { assistance, ...workflow.multiChoiceFields("blocker", reasons) }), "2026-12-20");
    return (Date.parse(dueDate) - Date.parse("2026-12-20")) / 86_400_000;
  };
  assert.deepEqual([days("red", ["implementation"]), days("yellow", ["implementation"])], [1, 3]);
  assert.deepEqual([days("red", ["other", "implementation"]), days("yellow", ["other", "implementation"])], [1, 3]);
  assert.deepEqual([days("red", ["implementation", "no-start"]), days("yellow", ["implementation", "wrong-approach"])], [21, 21]);
  assert.deepEqual([days("red", ["implementation", "plan-steps"]), days("yellow", ["implementation", "plan-steps"])], [1, 21]);
  assert.equal(days("yellow", ["implementation", "plan-steps"], "solution"), 3);
  assert.equal(days("yellow", ["time"]), 21);
});

test("reps saved with the older order of reasons keep their answers and dates", () => {
  // Saved before "exact steps" existed: the code problem came first, and slow could be one of several.
  for (const [blocker, blockerTypes] of [
    ["implementation", ["no-start", "implementation"]],
    ["time", ["wrong-approach", "missing-trick", "time"]],
    ["wrong-approach", ["no-start", "wrong-approach", "missing-trick", "other"]],
  ]) {
    assert.deepEqual(workflow.recordedChoices("blocker", { blocker, blockerTypes }), blockerTypes);
    for (const grade of ["red", "yellow"]) {
      const saved = missedOn(grade, { assistance: "hint", blocker, blockerTypes });
      const before = structuredClone(saved);
      assert.deepEqual(v4ProblemSchedule(saved, "2026-12-20"), v4ProblemSchedule(missedOn(grade, { assistance: "hint", blocker }), "2026-12-20"));
      assert.deepEqual(saved, before);
    }
  }
  // An unsaved draft follows today's rules instead.
  const reopened = (nonIndependent) => workflow.createRuntime({ reflectionDrafts: { nonIndependent } }).reflectionDrafts.nonIndependent;
  assert.deepEqual(reopened({ blocker: "time", blockerTypes: ["no-start", "missing-trick", "implementation", "time"] }),
    { assistance: "", blocker: "no-start", blockerTypes: ["no-start", "implementation"] });
  assert.deepEqual(reopened({ blocker: "time", blockerTypes: ["other", "time"] }), { assistance: "", blocker: "other" });
  assert.deepEqual(reopened({ blocker: "missing-trick" }), { assistance: "", blocker: "missing-trick" });
});

test("saved answers read back from old single values and ignore a list that disagrees", () => {
  const help = (entry) => workflow.recordedChoices("assistance", entry);
  assert.deepEqual(help({ assistance: "hint" }), ["hint"]);
  assert.deepEqual(help({ assistance: "ai", assistanceTypes: ["hint", "ai"] }), ["hint", "ai"]);
  assert.deepEqual(help({ assistance: "none", assistanceTypes: ["hint", "ai"] }), ["none"]);
  assert.deepEqual(help({ assistance: "hint", assistanceTypes: "ai" }), ["hint"]);
  assert.deepEqual(help({}), []);
  assert.deepEqual(workflow.recordedChoices("blocker", { blocker: "strategy" }), ["strategy"]);
  assert.deepEqual(workflow.recordedChoices("blocker", { blocker: "strategy", blockerTypes: ["strategy", "time"] }), ["strategy"]);
  assert.deepEqual(workflow.recordedChoices("blocker", { blocker: null }), []);
});

test("None and I don't remember can't be combined with other answers", () => {
  const resolve = workflow.resolveExclusiveChoice;
  assert.deepEqual(resolve(["none", "hint", "ai"], "none"), ["none"]);
  assert.deepEqual(resolve(["none", "hint"], "hint"), ["hint"]);
  assert.deepEqual(resolve(["unknown", "none"], "none"), ["none"]);
  assert.deepEqual(resolve(["unknown", "time"], "time"), ["time"]);
  assert.deepEqual(resolve(["unknown", "time"], "unknown"), ["unknown"]);
  assert.deepEqual(resolve([], "hint"), []);
  assert.deepEqual(resolve(["no-start", "other", "time"], "time"), ["time"]);
  assert.deepEqual(resolve(["time", "other"], "other"), ["other"]);
});

test("independent evidence normalizes assistance and blockers away", () => {
  const result = workflow.validateReflection({
    grade: "green",
    draft: draft({
      independent: { friction: "syntax-api" },
      nonIndependent: { assistance: "solution", blocker: "strategy" },
    }),
    lockedTimeBoxMinutes: 20,
  });
  assert.equal(result.ok, true);
  assert.equal(result.metadata.assistance, "none");
  assert.equal(result.metadata.blocker, null);
  assert.equal(result.metadata.friction, "syntax-api");
});

test("complexity readiness is separate from an independent grade", () => {
  const result = workflow.validateReflection({
    grade: "green",
    draft: draft({
      shared: { complexityStatus: "partial", complexityKnown: false },
      independent: { friction: "explanation" },
    }),
    lockedTimeBoxMinutes: 20,
  });
  assert.equal(result.ok, true);
  assert.equal(result.metadata.complexityStatus, "partial");
  assert.equal(result.metadata.complexityKnown, false);
  assert.equal(result.metadata.friction, "explanation");
});

test("working solutions require a separate approach-efficiency result", () => {
  const missing = workflow.validateReflection({
    grade: "green",
    draft: draft({ shared: { solutionQuality: "" } }),
    lockedTimeBoxMinutes: 20,
  });
  assert.equal(missing.ok, false);
  assert.match(missing.errors.solutionQuality, /efficiency rating/i);

  const suboptimal = workflow.validateReflection({
    grade: "green",
    draft: draft({ shared: { solutionQuality: "suboptimal" } }),
    lockedTimeBoxMinutes: 20,
  });
  assert.equal(suboptimal.ok, true);
  assert.equal(suboptimal.metadata.assistance, "none");
  assert.equal(suboptimal.metadata.solutionQuality, "suboptimal");
});

test("a failed attempt does not require or save solution quality", () => {
  const result = workflow.validateReflection({
    grade: "red",
    draft: draft({ shared: { solutionQuality: "" } }),
    lockedTimeBoxMinutes: 20,
  });
  assert.equal(result.ok, true);
  assert.equal(result.metadata.solutionQuality, "not-applicable");
});

test("historical backfill accepts unknown reflection details without a target", () => {
  const result = workflow.validateReflection({
    grade: "red",
    draft: draft({
      shared: { elapsedMinutes: "", timeTracked: false, solutionQuality: "unknown" },
      nonIndependent: { assistance: "unknown", blocker: "unknown" },
    }),
    lockedTimeBoxMinutes: null,
    historical: true,
  });

  assert.equal(result.ok, true);
  assert.equal(result.metadata.elapsedMinutes, null);
  assert.equal(result.metadata.timingStatus, "untracked");
  assert.equal(result.metadata.timeBoxRatio, null);
  assert.equal(result.metadata.assistance, "unknown");
  assert.equal(result.metadata.blocker, "unknown");
  assert.equal(result.metadata.solutionQuality, "not-applicable");
});

test("historical backfill still requires a real grade", () => {
  const result = workflow.validateReflection({
    grade: "",
    draft: {
      shared: { timeTracked: false, solutionQuality: "unknown" },
      nonIndependent: { assistance: "unknown", blocker: "unknown" },
    },
    lockedTimeBoxMinutes: null,
    historical: true,
  });

  assert.equal(result.ok, false);
  assert.match(result.errors.grade, /grade/i);
});

test("historical clean backfill can preserve unknown solution quality", () => {
  const result = workflow.validateReflection({
    grade: "green",
    draft: draft({
      shared: { elapsedMinutes: "", timeTracked: false, solutionQuality: "unknown" },
    }),
    lockedTimeBoxMinutes: null,
    historical: true,
  });

  assert.equal(result.ok, true);
  assert.equal(result.metadata.solutionQuality, "unknown");
  assert.equal(result.metadata.assistance, "none");
  assert.equal(result.metadata.blocker, null);
});

test("an independent custom approach preserves complexity without granting efficiency credit", () => {
  const result = workflow.validateReflection({
    grade: "green",
    draft: {
      ...draft({ shared: { solutionQuality: "unknown" } }),
      approach: {
        approachTier: "interview-optimal",
        ladderTierKey: workflow.CUSTOM_APPROACH_KEY,
        approachTitle: "Sort and scan",
        timeComplexity: "O(n log n)",
        spaceComplexity: "O(n)",
        saveGoalForRecall: true,
      },
    },
    lockedTimeBoxMinutes: 20,
  });

  assert.equal(result.ok, true);
  assert.equal(result.metadata.assistance, "none");
  assert.equal(result.metadata.solutionQuality, "unknown");
  assert.equal(result.metadata.approachTier, "");
  assert.equal(result.metadata.ladderTierKey, "");
  assert.equal(result.metadata.approachTitle, "Sort and scan");
  assert.equal(result.metadata.timeComplexity, "O(n log n)");
  assert.equal(result.metadata.spaceComplexity, "O(n)");
  assert.equal(result.metadata.saveGoalForRecall, false);
});

test("a known approach tier and manual efficiency must agree before a working rep can be saved", () => {
  const approach = {
    approachTier: "brute-force", ladderTierKey: "nested-loops", approachTitle: "Nested loops",
    timeComplexity: "O(n²)", spaceComplexity: "O(1)", saveGoalForRecall: true,
  };
  for (const solutionQuality of ["expected", "unknown"]) {
    for (const ladderTierKey of ["nested-loops", ""]) {
      const result = workflow.validateReflection({
        grade: "green",
        draft: { ...draft({ shared: { solutionQuality } }), approach: { ...approach, ladderTierKey } },
      });
      assert.equal(result.ok, false);
      assert.match(result.errors.solutionQuality, /match/);
    }
  }
  const failed = workflow.validateReflection({
    grade: "red",
    draft: { ...draft({ nonIndependent: { assistance: "none", blocker: "strategy" } }), approach },
  });
  assert.equal(failed.ok, true);
  assert.equal(failed.metadata.approachTitle, "");
  assert.equal(failed.metadata.timeComplexity, "");
  assert.equal(failed.metadata.spaceComplexity, "");
  assert.equal(failed.metadata.saveGoalForRecall, false);
});

test("legacy complexity readiness normalizes to the tri-state value", () => {
  const runtime = workflow.normalizeRuntime({
    reflectionDrafts: {
      shared: { complexityKnown: true },
    },
  });

  assert.equal(runtime.reflectionDrafts.shared.complexityStatus, "explained");
  assert.equal(runtime.reflectionDrafts.shared.complexityKnown, true);
});

test("legacy session completion resumes as a completed rep", () => {
  const runtime = workflow.normalizeRuntime({ phase: "session-complete" });
  assert.equal(runtime.phase, "completed");
});

test("a completed rep can continue or undo but has no session-ending transition", () => {
  const completed = workflow.createRuntime({ phase: "completed" });
  assert.equal(workflow.transition(completed, "next").runtime.phase, "ready");
  assert.equal(workflow.transition(completed, "undo").runtime.phase, "reflecting");
  assert.equal(workflow.transition(completed, "end").ok, false);
});

test("completion plan updates describe the saved result rather than the old recommendation", () => {
  const expected = workflow.completionPlanUpdate({
    grade: "green",
    solutionQuality: "expected",
  });
  const suboptimal = workflow.completionPlanUpdate({
    grade: "green",
    solutionQuality: "suboptimal",
  });

  assert.match(expected, /efficient independent evidence/i);
  assert.doesNotMatch(expected, /suboptimal|optimization gap/i);
  assert.match(suboptimal, /suboptimal result.*optimization gap/i);
});

test("completion plan keeps independence and calls out an over-target speed gap", () => {
  const update = workflow.completionPlanUpdate({
    grade: "green",
    solutionQuality: "expected",
    timingStatus: "over-target",
    minutesOverTarget: 5,
  });
  assert.match(update, /independent evidence is now current/i);
  assert.match(update, /exceeded by 5 minutes/i);
  assert.match(update, /speed remains.*separate improvement signal/i);
});

test("independent grade may exceed the target while preserving honest timing evidence", () => {
  const result = workflow.validateReflection({
    grade: "green",
    draft: draft({ shared: { elapsedMinutes: "31" } }),
    lockedTimeBoxMinutes: 30,
  });
  assert.equal(result.ok, true);
  assert.equal(result.metadata.elapsedMinutes, 31);
  assert.equal(result.metadata.timingStatus, "over-target");
  assert.equal(result.metadata.minutesOverTarget, 1);
  assert.equal(result.metadata.timeBoxRatio, 1.03);
});

test("friction grade may exceed the locked time box", () => {
  const result = workflow.validateReflection({
    grade: "yellow",
    draft: draft({ shared: { elapsedMinutes: "41" } }),
    lockedTimeBoxMinutes: 30,
  });
  assert.equal(result.ok, true);
  assert.equal(result.metadata.elapsedMinutes, 41);
  assert.equal(result.metadata.timingStatus, "over-target");
});

test("timing evidence distinguishes within target, over target, and untracked", () => {
  assert.deepEqual(workflow.timingSignal({ elapsedMinutes: 20, lockedTimeBoxMinutes: 20 }), {
    status: "within-target",
    minutesOverTarget: 0,
    ratio: 1,
  });
  assert.deepEqual(workflow.timingSignal({ elapsedMinutes: 25, lockedTimeBoxMinutes: 20 }), {
    status: "over-target",
    minutesOverTarget: 5,
    ratio: 1.25,
  });
  assert.deepEqual(workflow.timingSignal({ elapsedMinutes: null, lockedTimeBoxMinutes: 20 }), {
    status: "untracked",
    minutesOverTarget: null,
    ratio: null,
  });
});

test("passive attempt timing auto-captures start-to-finish duration without blocking untimed saves", () => {
  const auto = workflow.computeAutoAttemptDuration("2026-12-04T12:00:00Z", "2026-12-04T12:07:30Z");
  assert.deepEqual(auto, { elapsedMinutes: 7.5, durationSeconds: 450 });

  assert.deepEqual(
    workflow.computeAutoAttemptDuration("2026-12-04T12:00:00Z", "2026-12-04T18:00:00Z"),
    { elapsedMinutes: null, durationSeconds: null },
  );

  const autoSaved = workflow.validateReflection({
    grade: "green",
    draft: draft({ shared: { elapsedMinutes: "", timeTracked: false } }),
    lockedTimeBoxMinutes: null,
    autoElapsedMinutes: auto.elapsedMinutes,
    autoDurationSeconds: auto.durationSeconds,
  });
  assert.equal(autoSaved.ok, true);
  assert.equal(autoSaved.metadata.elapsedMinutes, 7.5);
  assert.equal(autoSaved.metadata.timeTracked, true);
  assert.equal(autoSaved.metadata.timingSource, "auto-attempt");
  assert.equal(autoSaved.metadata.timingStatus, "passive-auto");
  assert.equal(autoSaved.metadata.attemptDurationSeconds, 450);

  const manualOverride = workflow.validateReflection({
    grade: "green",
    draft: draft({ shared: { elapsedMinutes: "14", timeTracked: true } }),
    lockedTimeBoxMinutes: null,
    autoElapsedMinutes: auto.elapsedMinutes,
    autoDurationSeconds: auto.durationSeconds,
  });
  assert.equal(manualOverride.ok, true);
  assert.equal(manualOverride.metadata.elapsedMinutes, 14);
  assert.equal(manualOverride.metadata.timingSource, "manual");
  assert.equal(manualOverride.metadata.timingStatus, "passive-manual");

  const shortManual = workflow.validateReflection({
    grade: "green",
    draft: draft({ shared: { elapsedMinutes: "0.2", timeTracked: true } }),
    lockedTimeBoxMinutes: null,
  });
  assert.equal(shortManual.ok, true);
  assert.equal(shortManual.metadata.elapsedMinutes, 0.2);
  assert.equal(shortManual.metadata.timingSource, "manual");

  const omitted = workflow.validateReflection({
    grade: "green",
    draft: draft({ shared: { elapsedMinutes: "250", timeTracked: true, omitElapsedTime: true } }),
    autoElapsedMinutes: auto.elapsedMinutes,
    autoDurationSeconds: auto.durationSeconds,
  });
  assert.equal(omitted.ok, true);
  assert.equal(omitted.metadata.elapsedMinutes, null);
  assert.equal(omitted.metadata.durationMinutes, null);
  assert.equal(omitted.metadata.timeTracked, false);
  assert.equal(omitted.metadata.timingStatus, "untracked");
  assert.equal(omitted.metadata.attemptDurationSeconds, undefined);
});

test("reconcileRuntimeRevision and cancel never leave a Ready rep trapped with staleRevision true", () => {
  const poisonedReady = workflow.createRuntime({
    phase: "ready",
    expectedRevision: 9,
    staleRevision: true,
    recommendation: { public: { problemId: "two-sum", title: "Two Sum" } },
    recommendationDate: "2026-12-04",
  });
  const reconciled = workflow.reconcileRuntimeRevision(poisonedReady, 9);
  assert.equal(reconciled.phase, "ready");
  assert.equal(reconciled.staleRevision, false);
  assert.equal(reconciled.recommendation, null);
  assert.equal(reconciled.expectedRevision, 9);

  const staleAttempt = workflow.createRuntime({
    phase: "attempting",
    expectedRevision: 8,
    staleRevision: true,
    attemptId: "att-stale",
    recommendation: { public: { problemId: "two-sum", title: "Two Sum" } },
    recommendationDate: "2026-12-04",
  });
  const cancelled = workflow.transition(staleAttempt, "cancel");
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.runtime.phase, "ready");
  assert.equal(cancelled.runtime.staleRevision, false);
  assert.equal(cancelled.runtime.recommendation, null);
});

test("the watcher's suggestion fills blanks, never replaces an answer, and is gone at the next rep", () => {
  const suggestion = { grade: "yellow", why: "Three failed submissions.", efficiency: "expected", trouble: ["implementation"], slip: "none", note: "Sort first." };
  const grading = workflow.createRuntime({ phase: "grading", attemptId: "a" });
  const filled = workflow.applyWatcherSuggestion(grading, suggestion);
  assert.equal(filled.provisionalGrade, "green", "trouble on the way doesn't make a solve yellow");
  assert.equal(filled.reflectionDrafts.independent.friction, "hard-code");
  assert.equal(filled.reflectionDrafts.shared.note, "Sort first.");
  assert.equal(filled.reflectionDrafts.shared.solutionQuality, "expected");
  assert.equal(filled.reflectionDrafts.nonIndependent.blocker, "implementation");
  assert.equal(filled.reflectionDrafts.nonIndependent.assistance, "", "only the user knows whether they had help");
  assert.deepEqual(workflow.filledByWatcher(filled), ["efficiency", "note", "hard"]);

  // "It just took too long" is only for an attempt without real mistakes.
  const blockersWhenLate = (change) => workflow.applyWatcherSuggestion(grading, { ...suggestion, ...change }, { slow: true }).reflectionDrafts.nonIndependent;
  assert.equal(workflow.applyWatcherSuggestion(grading, { ...suggestion, grade: "green" }, { slow: true }).provisionalGrade, "yellow");
  assert.equal(workflow.applyWatcherSuggestion(grading, { ...suggestion, grade: "red" }, { slow: true }).provisionalGrade, "red");
  assert.deepEqual([[37.5, 30], [37.6, 30], [25, 20], [56.3, 45], [null, 30]].map((pair) => workflow.isSlowSolve(...pair)), [false, true, false, true, false]);
  assert.equal(blockersWhenLate({}).blocker, "implementation");
  assert.equal("blockerTypes" in blockersWhenLate({}), false);
  assert.equal(blockersWhenLate({ trouble: ["plan-steps"] }).blocker, "plan-steps");
  assert.equal(blockersWhenLate({ trouble: [] }).blocker, "", "an unsure watcher leaves the question to the user");
  assert.equal(blockersWhenLate({ grade: "green", trouble: [] }).blocker, "", "slow is never filled in for the user");
  assert.equal(blockersWhenLate({ trouble: ["wrong-approach"] }).blocker, "wrong-approach");
  assert.equal(blockersWhenLate({ grade: "red", trouble: [] }).blocker, "");

  const own = workflow.createRuntime({ phase: "grading", provisionalGrade: "green", reflectionDrafts: { shared: { note: "Mine", solutionQuality: "suboptimal" }, nonIndependent: { blocker: "time" } } });
  const kept = workflow.applyWatcherSuggestion(own, suggestion);
  assert.deepEqual([kept.provisionalGrade, kept.reflectionDrafts.shared.note, kept.reflectionDrafts.shared.solutionQuality, kept.reflectionDrafts.nonIndependent.blocker], ["green", "Mine", "suboptimal", "time"]);
  assert.deepEqual(workflow.filledByWatcher(kept), ["hard"]);

  // A cleared note stays cleared, and a newer review replaces only what the earlier one wrote.
  const touched = structuredClone(filled);
  workflow.answeredByUser(touched, "grade");
  const cleared = { ...filled, reflectionDrafts: { ...filled.reflectionDrafts, shared: { ...filled.reflectionDrafts.shared, note: "" } } };
  assert.equal(workflow.applyWatcherSuggestion(cleared, suggestion).reflectionDrafts.shared.note, "");
  const newer = workflow.applyWatcherSuggestion({ ...touched, provisionalGrade: "red" }, { ...suggestion, grade: "green", trouble: [], slip: "edge-cases", note: "Newer." });
  assert.deepEqual([newer.provisionalGrade, newer.reflectionDrafts.shared.note, newer.reflectionDrafts.nonIndependent.blocker, newer.reflectionDrafts.independent.friction], ["red", "Newer.", "", "edge-cases"]);
  // Choosing what was suggested still makes it the user's own answer.
  const agreed = workflow.applyWatcherSuggestion(workflow.createRuntime({ phase: "grading", provisionalGrade: "yellow" }), suggestion);
  assert.equal(workflow.applyWatcherSuggestion(agreed, { ...suggestion, grade: "red" }).provisionalGrade, "yellow");
  assert.equal(workflow.transition({ ...filled, phase: "ready" }, "begin").runtime.watcherSuggestion, null);
  // Later in Reflect the grade is already chosen.
  assert.equal(workflow.applyWatcherSuggestion({ ...own, phase: "reflecting", provisionalGrade: "red" }, suggestion).provisionalGrade, "red");
});

test("an own solve can have a hard part and a small slip, and the hard part stays the one scheduling reads", () => {
  const saved = (friction, smallSlip) => {
    const { metadata } = workflow.validateReflection({ grade: "green", draft: {
      shared: { solutionQuality: "expected" }, independent: workflow.frictionFields(friction, smallSlip),
    } });
    return { friction: metadata.friction, ...("smallSlip" in metadata ? { smallSlip: metadata.smallSlip } : {}) };
  };
  assert.deepEqual(saved("none", "none"), { friction: "none" });
  assert.deepEqual(saved("hard-steps", "none"), { friction: "hard-steps" });
  assert.deepEqual(saved("none", "syntax-api"), { friction: "syntax-api" });
  assert.deepEqual(saved("hard-steps", "syntax-api"), { friction: "hard-steps", smallSlip: "syntax-api" });
  assert.deepEqual(saved("unknown", "none"), { friction: "unknown" });
  assert.deepEqual(workflow.recordedFriction({ friction: "hard-code" }), { hardPart: "hard-code", smallSlip: "none" });
  assert.deepEqual(workflow.recordedFriction({ friction: "edge-cases" }), { hardPart: "none", smallSlip: "edge-cases" });

  // Answering one question leaves the watcher free to fill in the other.
  const runtime = workflow.createRuntime({ phase: "reflecting", provisionalGrade: "green", reflectionDrafts: { independent: { friction: "edge-cases" } } });
  workflow.answeredByUser(runtime, "slip");
  const filled = workflow.applyWatcherSuggestion(runtime, { grade: "yellow", trouble: ["implementation"], slip: "none" });
  assert.deepEqual(filled.reflectionDrafts.independent, { friction: "hard-code", smallSlip: "edge-cases" });
  assert.deepEqual(workflow.filledByWatcher(filled), ["hard"]);
});

test("late watcher suggestions respect explicit answers including defaults across resume and retries", () => {
  const proposal = { grade: "green", efficiency: "expected", slip: "syntax-api", note: "AI note", trouble: ["implementation"] };
  let runtime = workflow.createRuntime({ phase: "reflecting", attemptId: "a", provisionalGrade: "green" });
  // These are real UI input events: choose a slip then none, and type then clear a note.
  runtime.reflectionDrafts.independent.friction = "syntax-api";
  workflow.answeredByUser(runtime, "slip");
  runtime.reflectionDrafts.independent.friction = "none";
  workflow.answeredByUser(runtime, "slip");
  runtime.reflectionDrafts.shared.note = "mine";
  workflow.answeredByUser(runtime, "note");
  runtime.reflectionDrafts.shared.note = "";
  workflow.answeredByUser(runtime, "note");
  runtime = workflow.normalizeRuntime(JSON.parse(JSON.stringify(runtime)));
  runtime = workflow.applyWatcherSuggestion(runtime, proposal);
  assert.equal(runtime.reflectionDrafts.independent.friction, "none");
  assert.equal(runtime.reflectionDrafts.shared.note, "");
  assert.equal(runtime.reflectionDrafts.shared.solutionQuality, "expected", "untouched field can still be drafted");
  assert.equal(runtime.provisionalGrade, "green");
  runtime = workflow.transition(runtime, "save").runtime;
  runtime = workflow.transition(runtime, "failed").runtime;
  runtime = workflow.applyWatcherSuggestion(runtime, { ...proposal, slip: "edge-cases", note: "new" });
  assert.equal(runtime.reflectionDrafts.independent.friction, "none");
  assert.equal(runtime.reflectionDrafts.shared.note, "");
  const next = workflow.transition({ ...runtime, phase: "ready" }, "begin").runtime;
  assert.deepEqual(next.watcherAnswered, []);
  assert.equal(workflow.applyWatcherSuggestion({ ...next, phase: "reflecting" }, proposal).reflectionDrafts.independent.friction, "syntax-api");
});

test("a yellow without help needs to have been slow", () => {
  const check = (elapsedMinutes, assistance, extra = {}) => workflow.validateReflection({
    grade: "yellow", interviewTargetMinutes: 30, ...extra,
    draft: { shared: { elapsedMinutes, timeTracked: true, solutionQuality: "expected" }, nonIndependent: { assistance, blocker: "implementation" } },
  }).errors?.assistance || "";
  assert.match(check(10, "none"), /within the 30 min target/);
  assert.equal(check(45, "none"), "");
  assert.equal(check(10, "hint"), "");
  assert.equal(check("", "none"), "", "without a time, the user's word counts");
  assert.match(check(10, "none", { historical: true }), /within the 30 min target/, "a past attempt follows the same rule");
});

test("completed exclusions never become restore actions, including previously synthesized entries", () => {
  for (const rotationHistory of [undefined, [], [{ type: "choose-another", problemId: "completed", rotationOutcome: "rotated" }]]) {
    const runtime = workflow.normalizeRuntime({ skippedProblemIds: ["completed"], rotationHistory });
    assert.deepEqual(runtime.rotationHistory, []);
    assert.deepEqual(runtime.skippedProblemIds, ["completed"]);
    assert.equal(workflow.restorePreviousPick(runtime).ok, false);
  }
});

test("restoring a real rotation preserves unrelated completed exclusions", () => {
  const result = workflow.restorePreviousPick(workflow.createRuntime({
    skippedProblemIds: ["completed", "skipped"],
    rotationHistory: [{ type: "choose-another", problemId: "skipped", telemetryEventId: "event" }],
  }));
  assert.equal(result.ok, true);
  assert.deepEqual(result.runtime.skippedProblemIds, ["completed"]);
});

test("an invalid undo entry breaks only the earlier part of the undo chain", () => {
  const runtime = workflow.normalizeRuntime({ rotationHistory: [
    { type: "choose-another", problemId: "old", telemetryEventId: "old-event" },
    { type: "choose-another", problemId: "synthetic" },
    { type: "choose-another", problemId: "new", telemetryEventId: "new-event" },
  ] });
  assert.deepEqual(runtime.rotationHistory.map(action => action.problemId), ["new"]);
});
