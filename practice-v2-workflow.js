(function initPracticeV2Workflow(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.PracticeV2Workflow = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createPracticeV2Workflow() {
  "use strict";

  const PHASES = Object.freeze(["ready", "attempting", "grading", "reflecting", "saving", "completed"]);
  const GRADES = Object.freeze(["red", "yellow", "green"]);
  const COMPLEXITY_STATUSES = Object.freeze(["not-checked", "partial", "explained"]);
  const SOLUTION_QUALITY = Object.freeze(["expected", "suboptimal", "brute-force", "unknown"]);
  const APPROACH_TIERS = Object.freeze([
    "brute-force",
    "better-than-brute",
    "interview-alternative",
    "interview-optimal",
    "stretch",
  ]);
  const GOAL_OUTCOMES = Object.freeze(["achieved", "in-progress", "skipped"]);
  const HISTORICAL_UNKNOWN = "unknown";
  const PRACTICE_TELEMETRY_MAX_EVENTS = 500;
  const PRACTICE_TELEMETRY_RETENTION_DAYS = 180;
  const CUSTOM_APPROACH_KEY = "custom";
  const FEEDBACK_ENERGY = Object.freeze(["fresh", "mid", "tired"]);
  const GOOD_PICK_REASONS = Object.freeze([
    "right-challenge", "useful-practice", "good-variety", "prior-weakness", "fit-my-time", "other",
  ]);
  const BAD_PICK_REASONS = Object.freeze([
    "repeated-topic", "too-similar", "too-hard", "too-easy", "too-time-consuming", "wanted-new", "wanted-review", "other",
  ]);
  const SKIP_REASONS = Object.freeze([...BAD_PICK_REASONS, "mark-familiar"]);
  const ASSISTANCE = Object.freeze(["none", "hint", "solution", "editorial", "ai", "person"]);
  // What went wrong in a red or yellow attempt, in the order the form lists them. Several can apply:
  // the first chosen one in this order is stored as `blocker`, which decides what v4 serves next.
  const BLOCKERS = Object.freeze([
    "no-start",
    "wrong-approach",
    "plan-steps",
    "implementation",
    "time",
    "other",
  ]);
  // `mainFirst` decides which of several answers fills the single field. Help: the most revealing kind.
  // What went wrong: the first one listed. Reps saved before 2027 could follow another order, so the
  // `blocker` of a saved rep is never worked out again.
  const MULTI_CHOICE = Object.freeze({
    assistance: {
      options: ASSISTANCE,
      mainFirst: ["solution", "editorial", "ai", "person", "hint"],
      listField: "assistanceTypes",
    },
    blocker: {
      options: ["no-start", "wrong-approach", "missing-trick", "plan-steps", "implementation", "time", "other"],
      mainFirst: BLOCKERS,
      listField: "blockerTypes",
    },
  });
  // Answers that are no longer offered. Still accepted; recommendation-engine.js v4MissRoute() maps them.
  const LEGACY_BLOCKERS = Object.freeze([
    "missing-trick",
    "getting-started",
    "strategy",
    "optimization",
    "syntax-api",
    "edge-cases",
    "explanation",
    "time-management",
  ]);

  function qualityFromApproachTier(tier) {
    if (tier === "brute-force") return "brute-force";
    if (tier === "better-than-brute") return "suboptimal";
    if (["interview-alternative", "interview-optimal", "stretch"].includes(tier)) return "expected";
    return "";
  }

  function normalizeFeedbackDetails(value, allowedReasons) {
    const reasons = uniqueStrings(value?.reasons).filter((reason) => allowedReasons.includes(reason));
    return {
      reasons,
      ...(FEEDBACK_ENERGY.includes(value?.energy) ? { energy: value.energy } : {}),
      ...(reasons.includes("other") ? { otherExplanation: String(value?.otherExplanation || "").slice(0, 240) } : {}),
    };
  }

  function feedbackExplanationError(feedback) {
    return feedback?.reasons.includes("other") && !feedback.otherExplanation.trim()
      ? "Add a short explanation for Other."
      : "";
  }

  function validateSkipFeedback(value) {
    const feedback = normalizeFeedbackDetails(value, SKIP_REASONS);
    if (feedback.energy === "tired") feedback.reasons.push("tired");
    const error = feedbackExplanationError(feedback) ||
      (feedback.reasons.length ? "" : "Choose a reason to skip.");
    return { ok: !error, feedback, error };
  }

  function normalizePickFeedback(value) {
    const rating = ["good", "bad"].includes(value?.rating) ? value.rating : "";
    const allowed = rating === "good" ? GOOD_PICK_REASONS : rating === "bad" ? BAD_PICK_REASONS : [];
    const reasons = (Array.isArray(value?.reasons) ? value.reasons : [])
      .map((reason) => ["useful-review", "useful-new-practice"].includes(reason) ? "useful-practice" : reason);
    const details = normalizeFeedbackDetails({ ...value, reasons }, allowed);
    return rating || details.energy ? { ...(rating ? { rating } : {}), ...details } : null;
  }

  function feedbackTimestamp(at, timeZone) {
    return {
      recordedAt: at.toISOString(),
      localTime: new Intl.DateTimeFormat("en-GB", {
        timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
      }).format(at),
      timeZone,
    };
  }

  function createRuntime(overrides = {}) {
    return {
      version: 2,
      phase: "ready",
      recommendation: null,
      skippedProblemIds: [],
      rotationHistory: [],
      familiarOverrideProblemId: "",
      actionNotice: "",
      capacityMinutes: 45,
      attemptId: "",
      startedAt: "",
      attemptEndedAt: "",
      lockedTimeBoxMinutes: null,
      expectedRevision: 0,
      recommendationDate: "",
      staleRevision: false,
      provisionalGrade: "",
      watcherAnswered: [],
      reflectionDrafts: {
        shared: {
          elapsedMinutes: "",
          timeTracked: false,
          omitElapsedTime: false,
          note: "",
          complexityStatus: "not-checked",
          complexityKnown: false,
          solutionQuality: "",
        },
        independent: { friction: "none" },
        nonIndependent: { assistance: "", blocker: "" },
      },
      approachDraft: {
        approachTier: "",
        ladderTierKey: "",
        approachTitle: "",
        timeComplexity: "",
        spaceComplexity: "",
        saveGoalForRecall: false,
        goalOutcome: "",
      },
      completion: null,
      undoReceipt: null,
      ...overrides,
      reflectionDrafts: normalizeDrafts(overrides.reflectionDrafts),
      approachDraft: normalizeApproachDraft(overrides.approachDraft || overrides.reflectionDrafts?.shared),
    };
  }

  function normalizeApproachDraft(value = {}) {
    return {
      approachTier: APPROACH_TIERS.includes(value?.approachTier) ? value.approachTier : "",
      ladderTierKey: String(value?.ladderTierKey || ""),
      approachTitle: String(value?.approachTitle || ""),
      timeComplexity: String(value?.timeComplexity || ""),
      spaceComplexity: String(value?.spaceComplexity || ""),
      saveGoalForRecall: Boolean(value?.saveGoalForRecall),
      goalOutcome: GOAL_OUTCOMES.includes(value?.goalOutcome) ? value.goalOutcome : "",
    };
  }

  function normalizeRuntime(value = {}, { recoverInterruptedSave = true } = {}) {
    const savedPhase = value.phase === "session-complete" ? "completed" : value.phase;
    const phase = PHASES.includes(savedPhase) ? savedPhase : "ready";
    const skippedProblemIds = uniqueStrings(value.skippedProblemIds);
    return createRuntime({
      ...value,
      phase: phase === "saving" && recoverInterruptedSave ? "reflecting" : phase,
      capacityMinutes: positiveNumber(value.capacityMinutes, 45),
      lockedTimeBoxMinutes: value.lockedTimeBoxMinutes == null ? null : positiveNumber(value.lockedTimeBoxMinutes, null),
      skippedProblemIds,
      rotationHistory: normalizeRotationHistory(value.rotationHistory),
      familiarOverrideProblemId: String(value.familiarOverrideProblemId || ""),
      actionNotice: String(value.actionNotice || ""),
      provisionalGrade: GRADES.includes(value.provisionalGrade) ? value.provisionalGrade : "",
      watcherAnswered: ["grade", "note", "efficiency", "hard", "slip", "trouble"].filter((field) => Array.isArray(value.watcherAnswered) && value.watcherAnswered.includes(field)),
      reflectionDrafts: normalizeDrafts(value.reflectionDrafts),
    });
  }

  function refreshRuntimeRecommendation(value, recommendation) {
    const runtime = normalizeRuntime(value);
    const previous = runtime.recommendation?.public || runtime.recommendation;
    const next = recommendation?.public;
    const correctedDifficulty = previous?.problemId === next?.problemId
      && previous?.difficulty !== next?.difficulty;
    return {
      ...runtime,
      recommendation,
      lockedTimeBoxMinutes: correctedDifficulty && runtime.lockedTimeBoxMinutes != null
        ? (next?.timeBoxMinutes ?? null)
        : runtime.lockedTimeBoxMinutes,
    };
  }

  function reconcileRuntimeRevision(value = {}, stateRevision = 0, options = {}) {
    const runtime = normalizeRuntime(value);
    const revision = Math.max(0, Math.trunc(Number(stateRevision) || 0));
    const expectedRevision = Math.max(0, Math.trunc(Number(runtime.expectedRevision ?? 0) || 0));
    if (expectedRevision === revision) {
      if (runtime.phase === "ready" && runtime.staleRevision) {
        return {
          ...runtime,
          recommendation: null,
          recommendationDate: "",
          skippedProblemIds: [],
          rotationHistory: [],
          familiarOverrideProblemId: "",
          actionNotice: "",
          expectedRevision: revision,
          staleRevision: false,
        };
      }
      return runtime;
    }

    const migratedFrom = Math.max(0, Math.trunc(Number(options.migratedFromRevision) || 0));
    if (migratedFrom > 0 && expectedRevision === migratedFrom && revision === migratedFrom + 1) {
      return {
        ...runtime,
        expectedRevision: revision,
        staleRevision: false,
      };
    }

    if (runtime.phase === "ready") {
      return {
        ...runtime,
        recommendation: null,
        skippedProblemIds: [],
        rotationHistory: [],
        familiarOverrideProblemId: "",
        actionNotice: "",
        expectedRevision: revision,
        recommendationDate: "",
        staleRevision: false,
      };
    }

    return { ...runtime, staleRevision: true };
  }

  function restorePreviousPick(runtime) {
    const current = normalizeRuntime(runtime);
    if (current.phase !== "ready" || current.rotationHistory.length === 0) {
      return { ok: false, runtime: current, previousAction: null, error: "There is no previous pick to restore." };
    }

    const previousAction = current.rotationHistory.at(-1);
    const rotationHistory = current.rotationHistory.slice(0, -1);
    const stillSkipped = rotationHistory.some((action) => action.type === "choose-another" && action.problemId === previousAction.problemId);
    const skippedProblemIds = previousAction.type === "choose-another" && !stillSkipped
      ? current.skippedProblemIds.filter((id) => id !== previousAction.problemId)
      : current.skippedProblemIds;

    return {
      ok: true,
      runtime: {
        ...current,
        recommendation: null,
        recommendationDate: "",
        skippedProblemIds,
        rotationHistory,
        familiarOverrideProblemId: "",
        actionNotice: "",
      },
      previousAction,
      error: "",
    };
  }

  function markFamiliar(runtime, problemId, eventId, persistedProblemId = problemId) {
    const current = normalizeRuntime(runtime);
    const id = String(problemId || "").trim();
    const familiarityEventId = String(eventId || "").trim();
    const restoreProblemId = String(persistedProblemId || "").trim();
    if (
      !id ||
      !familiarityEventId ||
      !restoreProblemId ||
      current.phase !== "ready" ||
      String(current.recommendation?.public?.problemId || "") !== id
    ) {
      return { ok: false, runtime: current, error: "There is no active recommendation to mark familiar." };
    }

    return {
      ok: true,
      runtime: {
        ...current,
        phase: "ready",
        recommendation: null,
        recommendationDate: "",
        rotationHistory: [
          ...current.rotationHistory,
          {
            type: "familiarity",
            problemId: restoreProblemId,
            familiarityEventId,
          },
        ],
        familiarOverrideProblemId: "",
        actionNotice: "",
        completion: null,
        undoReceipt: null,
      },
      error: "",
    };
  }

  function chooseAnother(runtime, problemId, telemetryEventId = "", rotationOutcome = "rotated") {
    const current = normalizeRuntime(runtime);
    const id = String(problemId || "").trim();
    const eventId = String(telemetryEventId || "").trim();
    if (!id || current.phase !== "ready" || String(current.recommendation?.public?.problemId || "") !== id) {
      return { ok: false, runtime: current, error: "There is no active recommendation to skip." };
    }
    return {
      ok: true,
      runtime: {
        ...current,
        recommendation: null,
        recommendationDate: "",
        skippedProblemIds: uniqueStrings([...current.skippedProblemIds, id]),
        rotationHistory: [
          ...current.rotationHistory,
          {
            type: "choose-another",
            problemId: id,
            ...(eventId ? { telemetryEventId: eventId } : {}),
            rotationOutcome: rotationOutcome === "cycled" ? "cycled" : "rotated",
          },
        ],
        familiarOverrideProblemId: "",
      },
      error: "",
    };
  }

  function retainPracticeTelemetry(events, now = new Date().toISOString()) {
    const nowMs = Date.parse(now) || Date.now();
    const cutoffMs = nowMs - PRACTICE_TELEMETRY_RETENTION_DAYS * 86400000;
    return (Array.isArray(events) ? events : [])
      .filter((event) => {
        if (!event || typeof event !== "object" || !event.id) return false;
        const eventMs = Date.parse(event.occurredAt || event.createdAt || event.date || "");
        return !eventMs || eventMs >= cutoffMs;
      })
      .slice(-PRACTICE_TELEMETRY_MAX_EVENTS);
  }

  function restoreChooseAnotherTelemetry(events, eventId, restoredAt = new Date().toISOString()) {
    const id = String(eventId || "").trim();
    if (!id) return { found: false, events: Array.isArray(events) ? events : [] };
    let found = false;
    const nextEvents = (Array.isArray(events) ? events : []).map((event) => {
      if (event?.id !== id || event.restoredAt || !["choose-another", "choose-another-familiar"].includes(event.kind)) return event;
      found = true;
      return { ...event, restoredAt, revocationReason: "restore-previous-pick" };
    });
    return { found, events: nextEvents };
  }

  function transition(runtime, event) {
    const current = normalizeRuntime(runtime, { recoverInterruptedSave: false });
    const allowed = {
      ready: { begin: "attempting", chooseAnother: "ready" },
      attempting: { finish: "grading", cancel: "ready" },
      grading: { back: "attempting", continue: "reflecting" },
      reflecting: { back: "grading", save: "saving" },
      saving: { saved: "completed", failed: "reflecting" },
      completed: { next: "ready", undo: "reflecting" },
    };
    const next = allowed[current.phase]?.[event];
    if (!next) return { ok: false, runtime: current, error: `Cannot ${event} from ${current.phase}.` };
    // Beginning creates a new attempt, even if a previously abandoned attempt
    // left a draft in a persisted ready state. Back and undo keep their drafts.
    const freshAttempt = event === "begin" ? createRuntime() : null;
    const cancellingStaleAttempt = event === "cancel" && Boolean(current.staleRevision);
    return {
      ok: true,
      runtime: {
        ...current,
        phase: next,
        ...(cancellingStaleAttempt ? {
          recommendation: null,
          recommendationDate: "",
          skippedProblemIds: [],
          rotationHistory: [],
          familiarOverrideProblemId: "",
          actionNotice: "",
          staleRevision: false,
        } : {}),
        ...(freshAttempt ? {
          provisionalGrade: freshAttempt.provisionalGrade,
          reflectionDrafts: freshAttempt.reflectionDrafts,
          approachDraft: freshAttempt.approachDraft,
          watcherSuggestion: null,
          watcherAnswered: [],
          submittedAnswers: "",
          staleRevision: false,
        } : {}),
      },
      error: "",
    };
  }

  // Drafts the grade and reflection from the watcher's review. It fills only what is blank or what an earlier
  // suggestion filled and the user hasn't touched (`filled` lists those), so it never replaces an answer the user gave. Nothing is saved until they confirm it.
  // A solve past the interview target by more than a quarter counts as slow.
  const isSlowSolve = (minutes, target) => Number(minutes) > 0 && Number(target) > 0 && Number(minutes) > Number(target) * 1.25;

  // What was hard about an own solve, for each main problem the watcher can name.
  const HARD_PARTS = Object.freeze({ "no-start": "hard-approach", "wrong-approach": "hard-approach", "plan-steps": "hard-steps", implementation: "hard-code" });

  function applyWatcherSuggestion(runtime, suggestion, { slow = false } = {}) {
    const current = normalizeRuntime(runtime, { recoverInterruptedSave: false });
    const before = current.watcherSuggestion;
    const next = {
      grade: GRADES.includes(suggestion?.grade) ? suggestion.grade : "",
      why: String(suggestion?.why || ""),
      efficiency: SOLUTION_QUALITY.includes(suggestion?.efficiency) ? suggestion.efficiency : "",
      trouble: BLOCKERS.find((name) => name !== "other" && suggestion?.trouble?.includes?.(name)) || "",
      hard: "none",
      slip: String(suggestion?.slip || "none"),
      note: String(suggestion?.note || ""),
    };
    // Trouble along the way doesn't make a solve yellow; needing a hint or a lot more time does.
    // The watcher can't see hints, so the user still answers that.
    if (next.grade === "yellow" || next.grade === "green") {
      if (next.grade === "yellow") next.hard = HARD_PARTS[next.trouble] || "none";
      next.grade = slow ? "yellow" : "green";
    }
    if (before && Object.keys(next).every((key) => String(before[key]) === String(next[key]))) return current;
    const { shared, independent, nonIndependent } = current.reflectionDrafts;
    const { hardPart, smallSlip } = recordedFriction(independent);
    const filled = [];
    const fill = (field, value, blank, suggested) => {
      if (current.watcherAnswered.includes(field) || (value !== blank && !before?.filled.includes(field))) return false;
      if (suggested !== blank) filled.push(field);
      return true;
    };
    return {
      ...current,
      provisionalGrade: current.phase === "grading" && fill("grade", current.provisionalGrade, "", next.grade) ? next.grade : current.provisionalGrade,
      reflectionDrafts: normalizeDrafts({
        shared: {
          ...shared,
          note: fill("note", shared.note, "", next.note) ? next.note : shared.note,
          solutionQuality: !current.approachDraft.ladderTierKey && fill("efficiency", shared.solutionQuality, "", next.efficiency) ? next.efficiency : shared.solutionQuality,
        },
        independent: frictionFields(
          fill("hard", hardPart, "none", next.hard) ? next.hard : hardPart,
          fill("slip", smallSlip, "none", next.slip) ? next.slip : smallSlip,
        ),
        nonIndependent: {
          ...nonIndependent,
          ...(fill("trouble", nonIndependent.blocker, "", next.trouble) ? { blockerTypes: undefined, blocker: next.trouble } : {}),
        },
      }),
      watcherSuggestion: { ...next, filled },
    };
  }

  // The user answered this one, even if they chose what was suggested.
  function answeredByUser(runtime, field) {
    if (!["grade", "note", "efficiency", "hard", "slip", "trouble"].includes(field)) return;
    runtime.watcherAnswered = [...new Set([...(runtime.watcherAnswered || []), field])];
    const suggestion = runtime.watcherSuggestion;
    if (suggestion) suggestion.filled = suggestion.filled.filter((name) => name !== field);
  }

  // The answers that still hold the watcher's words, so the page can mark them.
  function filledByWatcher(runtime) {
    const suggestion = runtime?.watcherSuggestion;
    if (!suggestion) return [];
    const grade = runtime.provisionalGrade;
    const has = (field) => suggestion.filled.includes(field);
    return [
      grade !== "green" && has("trouble") && "trouble",
      grade !== "red" && has("efficiency") && "efficiency",
      has("note") && "note",
      grade === "green" && has("hard") && "hard",
      grade === "green" && has("slip") && "slip",
    ].filter(Boolean);
  }

  function computeAutoAttemptDuration(startedAt, attemptEndedAt) {
    const startMs = Date.parse(String(startedAt || ""));
    const endMs = Date.parse(String(attemptEndedAt || ""));
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      return { elapsedMinutes: null, durationSeconds: null };
    }
    const seconds = Math.round((endMs - startMs) / 1000);
    if (seconds < 5 || seconds > 180 * 60) {
      return { elapsedMinutes: null, durationSeconds: null };
    }
    const elapsedMinutes = Math.max(0.1, Math.round((seconds / 60) * 10) / 10);
    return { elapsedMinutes, durationSeconds: seconds };
  }

  function validateReflection({
    grade,
    draft,
    lockedTimeBoxMinutes,
    historical = false,
    requireTiming = false,
    autoElapsedMinutes = null,
    autoDurationSeconds = null,
    interviewTargetMinutes = null,
  }) {
    const normalizedGrade = GRADES.includes(grade) ? grade : "";
    const drafts = normalizeDrafts(draft);
    const errors = {};
    if (!normalizedGrade) errors.grade = "Choose a grade that describes the full attempt.";
    const explanationError = feedbackExplanationError(drafts.shared.pickFeedback);
    if (explanationError) errors.pickFeedback = explanationError;

    const { omitElapsedTime, timeTracked: manualTracking } = drafts.shared;
    const rawElapsed = omitElapsedTime ? "" : drafts.shared.elapsedMinutes;
    const hasElapsedInput = rawElapsed !== "" && rawElapsed !== null && rawElapsed !== undefined;
    const manualWanted = !omitElapsedTime && manualTracking && (hasElapsedInput || requireTiming);
    const parsedManual = hasElapsedInput ? Number(rawElapsed) : NaN;
    if (requireTiming && manualWanted && (!Number.isFinite(parsedManual) || parsedManual < 1 || parsedManual > 180)) {
      errors.elapsedMinutes = "Enter 1-180 stopwatch minutes, or choose Not tracked.";
    } else if (!requireTiming && hasElapsedInput && (!Number.isFinite(parsedManual) || parsedManual < 0.1 || parsedManual > 180)) {
      errors.elapsedMinutes = "Enter 0.1-180 minutes, or leave blank.";
    }

    const validAutoMinutes = Number(autoElapsedMinutes);
    const hasAutoCapture = !omitElapsedTime && Number.isFinite(validAutoMinutes) && validAutoMinutes > 0 && validAutoMinutes <= 180;
    const validManual = manualWanted && hasElapsedInput && Number.isFinite(parsedManual) && parsedManual >= 0.1 && parsedManual <= 180;
    const elapsed = validManual ? parsedManual : hasAutoCapture ? validAutoMinutes : null;
    const timeTracked = elapsed != null;
    const timingSource = validManual ? "manual" : hasAutoCapture ? "auto-attempt" : "untracked";
    const timing = validManual && Number(lockedTimeBoxMinutes) >= 1
      ? timingSignal({ elapsedMinutes: elapsed, lockedTimeBoxMinutes })
      : {
          status: validManual ? "passive-manual" : hasAutoCapture ? "passive-auto" : "untracked",
          minutesOverTarget: null,
          ratio: null,
        };
    const attemptDurationSeconds = timingSource === "auto-attempt" && Number.isFinite(Number(autoDurationSeconds))
      ? Math.max(0, Math.round(Number(autoDurationSeconds)))
      : null;

    if (normalizedGrade === "red" || normalizedGrade === "yellow") {
      const assistance = drafts.nonIndependent.assistance;
      const blocker = drafts.nonIndependent.blocker;
      if (!ASSISTANCE.includes(assistance) && !(historical && assistance === HISTORICAL_UNKNOWN)) {
        errors.assistance = "Choose whether you used help.";
      } else if (normalizedGrade === "yellow" && assistance === "none" && elapsed != null &&
          Number(interviewTargetMinutes) > 0 && elapsed <= Number(interviewTargetMinutes)) {
        errors.assistance = `You solved this without help within the ${interviewTargetMinutes} min target. Say what help you used, or change the grade to Solved independently and pick what was hard.`;
      }
      if (!BLOCKERS.includes(blocker) && !LEGACY_BLOCKERS.includes(blocker) && !(historical && blocker === HISTORICAL_UNKNOWN)) {
        errors.blocker = "Choose what went wrong.";
      } else if (recordedChoices("blocker", drafts.nonIndependent).includes("other") && !String(drafts.shared.note || "").trim()) {
        errors.note = "Add a few words about the problem.";
      }
    }
    const approachDraft = normalizeApproachDraft({ ...draft?.shared, ...draft?.approach, ...(draft || {}) });
    const hasWorkingSolution = normalizedGrade === "yellow" || normalizedGrade === "green";
    const selectedQuality = qualityFromApproachTier(approachDraft.approachTier);
    const effectiveQuality = drafts.shared.solutionQuality || selectedQuality;
    const hasPreset = approachDraft.ladderTierKey && approachDraft.ladderTierKey !== CUSTOM_APPROACH_KEY;
    if (hasWorkingSolution) {
      if (!SOLUTION_QUALITY.includes(effectiveQuality)) {
        errors.solutionQuality = "Choose an efficiency rating or select I’m not sure yet.";
      } else if (approachDraft.ladderTierKey !== CUSTOM_APPROACH_KEY && selectedQuality && selectedQuality !== effectiveQuality) {
        errors.solutionQuality = "Choose an approach and efficiency rating that match your work.";
      }
    }

    const selectedTierMatches = selectedQuality === effectiveQuality;
    const approachTier = (selectedTierMatches ? approachDraft.approachTier : "") ||
      (effectiveQuality === "brute-force"
        ? "brute-force"
        : effectiveQuality === "suboptimal"
          ? "better-than-brute"
          : effectiveQuality === "expected"
            ? "interview-optimal"
            : "");

    return {
      ok: Object.keys(errors).length === 0,
      errors,
      metadata: {
        durationMinutes: elapsed != null && elapsed > 0 ? elapsed : null,
        elapsedMinutes: elapsed != null && elapsed > 0 ? elapsed : null,
        timeTracked,
        timingSource,
        ...(attemptDurationSeconds != null ? { attemptDurationSeconds } : {}),
        timingStatus: timing.status,
        minutesOverTarget: timing.minutesOverTarget,
        timeBoxRatio: timing.ratio,
        ...(normalizedGrade === "green" ? { assistance: "none", blocker: null } : drafts.nonIndependent),
        ...(normalizedGrade === "green" ? drafts.independent : { friction: null }),
        note: String(drafts.shared.note || "").trim(),
        complexityStatus: drafts.shared.complexityStatus,
        complexityKnown: drafts.shared.complexityStatus === "explained",
        solutionQuality: normalizedGrade === "red" ? "not-applicable" : effectiveQuality,
        approachTier: normalizedGrade === "red" ? "" : approachTier,
        ladderTierKey: hasWorkingSolution && selectedTierMatches && hasPreset && effectiveQuality !== HISTORICAL_UNKNOWN
          ? approachDraft.ladderTierKey
          : "",
        approachTitle: hasWorkingSolution ? approachDraft.approachTitle.trim() : "",
        timeComplexity: hasWorkingSolution ? approachDraft.timeComplexity.trim() : "",
        spaceComplexity: hasWorkingSolution ? approachDraft.spaceComplexity.trim() : "",
        saveGoalForRecall: Boolean(hasWorkingSolution && approachDraft.saveGoalForRecall && effectiveQuality !== HISTORICAL_UNKNOWN),
        goalOutcome: approachDraft.goalOutcome,
        ...(drafts.shared.pickFeedback ? { pickFeedback: drafts.shared.pickFeedback } : {}),
      },
    };
  }

  function timingSignal({ elapsedMinutes, lockedTimeBoxMinutes } = {}) {
    const elapsed = Number(elapsedMinutes);
    const target = Number(lockedTimeBoxMinutes);
    if (!Number.isFinite(elapsed) || elapsed < 1 || !Number.isFinite(target) || target < 1) {
      return { status: "untracked", minutesOverTarget: null, ratio: null };
    }
    const minutesOverTarget = Math.max(0, Math.round((elapsed - target) * 100) / 100);
    return {
      status: minutesOverTarget > 0 ? "over-target" : "within-target",
      minutesOverTarget,
      ratio: Math.round((elapsed / target) * 100) / 100,
    };
  }

  function normalizeDrafts(value = {}) {
    const pickFeedback = normalizePickFeedback(value.shared?.pickFeedback);
    return {
      shared: {
        elapsedMinutes: value.shared?.elapsedMinutes ?? "",
        timeTracked: Boolean(value.shared?.timeTracked === true && value.shared?.elapsedMinutes !== "" && value.shared?.elapsedMinutes != null),
        omitElapsedTime: value.shared?.omitElapsedTime === true,
        note: String(value.shared?.note || ""),
        complexityStatus: normalizeComplexityStatus(value.shared),
        complexityKnown: normalizeComplexityStatus(value.shared) === "explained",
        ...(pickFeedback ? { pickFeedback } : {}),
        solutionQuality: SOLUTION_QUALITY.includes(value.shared?.solutionQuality)
          ? value.shared.solutionQuality
          : value.shared?.solutionQuality === HISTORICAL_UNKNOWN
            ? HISTORICAL_UNKNOWN
            : "",
      },
      independent: frictionFields(...Object.values(recordedFriction(value.independent))),
      nonIndependent: {
        ...multiChoiceFields("assistance", recordedChoices("assistance", value.nonIndependent)),
        ...multiChoiceFields("blocker", offeredTogether(recordedChoices("blocker", value.nonIndependent))),
      },
    };
  }

  // An own solve can have a hard part and a small slip. `friction` holds one value, so scheduling and older
  // versions keep reading it as before: the hard part when there is one. `smallSlip` is added only when both were chosen.
  function frictionFields(hardPart = "none", smallSlip = "none") {
    const answered = (value) => value !== "none" && value !== HISTORICAL_UNKNOWN;
    if (answered(hardPart)) return { friction: hardPart, ...(answered(smallSlip) ? { smallSlip } : {}) };
    if (answered(smallSlip)) return { friction: smallSlip };
    return { friction: [hardPart, smallSlip].includes(HISTORICAL_UNKNOWN) ? HISTORICAL_UNKNOWN : "none" };
  }

  // Both answers of a rep, also one saved when only one could be chosen.
  function recordedFriction(entry) {
    const friction = String(entry?.friction || "none");
    if (friction === HISTORICAL_UNKNOWN) return { hardPart: friction, smallSlip: friction };
    return friction.startsWith("hard-")
      ? { hardPart: friction, smallSlip: String(entry.smallSlip || "none") }
      : { hardPart: "none", smallSlip: friction };
  }

  // A rep can have several kinds of help and several things that went wrong. `assistance` and `blocker` each
  // hold one value, so scheduling and older versions keep reading them as before. `assistanceTypes` and
  // `blockerTypes` are added only when more than one was chosen, and list them all.
  function multiChoiceFields(field, values = []) {
    const { options, mainFirst, listField } = MULTI_CHOICE[field];
    const chosen = uniqueStrings(values);
    const known = options.filter((value) => mainFirst.includes(value) && chosen.includes(value));
    if (known.length < 2) return { [field]: known[0] || chosen[0] || "" };
    return { [field]: mainFirst.find((value) => known.includes(value)), [listField]: known };
  }

  // Every answer in a rep, in the order the form lists them. A list without the rep's main answer is ignored.
  function recordedChoices(field, entry) {
    const { options, listField } = MULTI_CHOICE[field];
    const main = String(entry?.[field] || "");
    const list = Array.isArray(entry?.[listField]) ? entry[listField] : [];
    if (options.includes(main) && list.includes(main)) return options.filter((value) => list.includes(value));
    return main ? [main] : [];
  }

  // A draft from an older version can combine answers that no longer go together.
  function offeredTogether(blockers) {
    const together = blockers.filter((value) => value !== "missing-trick" && value !== "time");
    return together.length ? together : blockers.slice(0, 1);
  }

  // "None", "I don't remember" and "just slow throughout" can't be combined with other answers: the latest choice wins.
  function resolveExclusiveChoice(values = [], changed = "") {
    const chosen = uniqueStrings(values);
    const standsAlone = (value) => ["none", "time", HISTORICAL_UNKNOWN].includes(value);
    if (chosen.includes(changed) && standsAlone(changed)) return [changed];
    const others = chosen.filter((value) => !standsAlone(value));
    return others.length ? others : chosen.slice(0, 1);
  }

  function normalizeComplexityStatus(shared = {}) {
    if (COMPLEXITY_STATUSES.includes(shared?.complexityStatus)) return shared.complexityStatus;
    return shared?.complexityKnown ? "explained" : "not-checked";
  }

  function completionPlanUpdate({ grade, solutionQuality, approachTier, goalOutcome, goalCreated, timingStatus, minutesOverTarget } = {}) {
    if (grade === "red") {
      return "The plan will prioritize the recorded blocker before another independent check.";
    }
    if (approachTier === "brute-force" || solutionQuality === "brute-force") {
      return goalCreated
        ? "Working brute-force credit saved. A faster optimization goal is queued for your next review cycle."
        : "Working brute-force credit saved. Practice stays capped until you upgrade the approach.";
    }
    if (solutionQuality === "suboptimal") {
      return goalCreated
        ? "A working but suboptimal result leaves an optimization gap — your faster target is saved for recall in 7 days."
        : "A working but suboptimal result leaves an optimization gap for a future follow-up.";
    }
    if (solutionQuality === "unknown") {
      return "Independent evidence was recorded, but approach efficiency still needs verification.";
    }
    if (grade === "yellow") {
      return "The plan will reinforce the recorded weak point before another independent check.";
    }
    if (goalOutcome === "in-progress") {
      return "Baseline problem credit stayed intact while your follow-up approach goal stays queued for another recall try.";
    }
    if (grade === "green" && timingStatus === "over-target") {
      const overage = Number(minutesOverTarget);
      const detail = Number.isFinite(overage) && overage > 0 ? ` by ${overage} ${overage === 1 ? "minute" : "minutes"}` : "";
      return `Independent evidence is now current. The target was exceeded${detail}, so speed remains a separate improvement signal.`;
    }
    if (grade === "green" && solutionQuality === "expected") {
      return goalCreated
        ? "Efficient independent evidence is now current, and your stretch/alternative goal is queued for recall in 7 days."
        : "Efficient independent evidence is now current. The plan can shift toward broader transfer.";
    }
    return "The saved result will guide the next recommendation.";
  }

  function positiveNumber(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : fallback;
  }

  function uniqueStrings(values) {
    return [...new Set((Array.isArray(values) ? values : []).filter(Boolean).map(String))];
  }

  function normalizeRotationHistory(value) {
    if (!Array.isArray(value)) return [];
    const actions = value
      .map((action) => ({
        type: action?.type === "familiarity" ? "familiarity" : "choose-another",
        problemId: String(action?.problemId || ""),
        ...(action?.type === "familiarity"
          ? {
              familiarityEventId: String(action?.familiarityEventId || ""),
            }
          : {
              ...(action?.telemetryEventId ? { telemetryEventId: String(action.telemetryEventId) } : {}),
              rotationOutcome: action?.rotationOutcome === "cycled" ? "cycled" : "rotated",
            }),
      }));
    // A missing event ID identifies an old synthetic or otherwise unsafe action.
    // Nothing before it forms a reliable undo chain, but newer real actions still do.
    const lastInvalid = actions.findLastIndex((action) => !action.problemId ||
      !(action.type === "familiarity" ? action.familiarityEventId : action.telemetryEventId));
    return actions.slice(lastInvalid + 1);
  }

  return Object.freeze({
    APPROACH_TIERS,
    ASSISTANCE,
    multiChoiceFields,
    frictionFields,
    recordedFriction,
    recordedChoices,
    resolveExclusiveChoice,
    BLOCKERS,
    LEGACY_BLOCKERS,
    COMPLEXITY_STATUSES,
    CUSTOM_APPROACH_KEY,
    GOAL_OUTCOMES,
    GRADES,
    HISTORICAL_UNKNOWN,
    PRACTICE_TELEMETRY_MAX_EVENTS,
    PRACTICE_TELEMETRY_RETENTION_DAYS,
    PHASES,
    SOLUTION_QUALITY,
    applyWatcherSuggestion,
    isSlowSolve,
    answeredByUser,
    filledByWatcher,
    computeAutoAttemptDuration,
    completionPlanUpdate,
    chooseAnother,
    createRuntime,
    feedbackTimestamp,
    markFamiliar,
    normalizePickFeedback,
    normalizeRuntime,
    qualityFromApproachTier,
    refreshRuntimeRecommendation,
    reconcileRuntimeRevision,
    retainPracticeTelemetry,
    restoreChooseAnotherTelemetry,
    restorePreviousPick,
    transition,
    timingSignal,
    validateReflection,
    validateSkipFeedback,
  });
});
