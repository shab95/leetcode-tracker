(function initPracticeV2Engine(root, factory) {
  let hardLearningPaths = root?.HardLearningPaths;
  let catalogMemberships = root?.CatalogMemberships;
  let problemKinds = root?.ProblemKinds;
  let practicePatterns = root?.PracticePatterns;
  let catalogReview = root?.CatalogReview;
  if (typeof module === "object" && module.exports && typeof require === "function") {
    catalogMemberships = require("./catalog-memberships.js");
    practicePatterns = require("./data/practice-patterns.js");
    catalogReview = require("./data/catalog-review.js");
    try {
      hardLearningPaths = require("./hard-learning-paths.js");
    } catch (error) {
      if (error.code !== "MODULE_NOT_FOUND") throw error;
    }
    try {
      problemKinds = require("./data/problem-kinds.js");
    } catch (error) {
      if (error.code !== "MODULE_NOT_FOUND") throw error;
    }
  }
  const api = factory(hardLearningPaths, catalogMemberships, problemKinds, practicePatterns, catalogReview);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.PracticeV2Engine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createPracticeV2Engine(hardLearningPaths, catalogMemberships, problemKinds, practicePatterns, catalogReview) {
  "use strict";

  const ALGORITHM_VERSION = "readiness-v1.9";
  const V2_ALGORITHM_VERSION = "readiness-v2.1";
  const V22_ALGORITHM_VERSION = "readiness-v2.2";
  const V3_ALGORITHM_VERSION = "readiness-v3.0";
  const V4_ALGORITHM_VERSION = "readiness-v4.0";
  // v4: topic (pattern) spacing intervals by topic stage, and drill intervals by exact-title stage.
  const V4_TOPIC_INTERVALS = Object.freeze([2, 3, 7, 14, 30, 60]);
  const V4_DRILL_INTERVALS = Object.freeze([1, 3, 7, 14, 30, 60]);
  const V4_STABLE_TOPIC_STAGE = 2;
  const V4_MAX_UNSTABLE_TOPICS = 3;
  const V4_TOPIC_TRIAL_PROBLEMS = 4; // a shaky topic stops holding back new topics after this many new problems
  const V4_BREAK_DAYS = 7;
  // Imported LeetCode history: when a topic with no tracker grade starts on a Medium, and how
  // recent an acceptance has to be to move a title further back among repeats.
  const V4_IMPORT_POLICY = Object.freeze({
    mediumsAnyAge: 2, // distinct accepted Mediums or Hards, however old
    recentProblems: 3, // distinct accepted problems within recentDays, including a Medium or Hard
    recentDays: 180,
    minEasies: 2, // every available Easy accepted, when the topic has at least this many
    justTriedDays: 7,
  });
  // Memory checks: an old LeetCode solve that was never graded here comes back to see if it stuck.
  const V4_MEMORY_CHECK = "memory-check"; // saved as the attempt's taskType
  const V4_MEMORY_CHECK_EVERY = 10; // at most one in this many reps
  const V4_MEMORY_CHECK_MIN_AGE_DAYS = 60; // the same gap as the first check-in after a clean solve
  const V4_MEMORY_CHECK_TOPIC_REST = 2; // this many clean checks in a row and the topic's other solves rest
  const V4_STUBBORN_MISSES = 2;
  const V4_STUBBORN_SPACING_DAYS = 7;
  const V4_DEEP_REDO_DAYS = 21; // a missed approach, trick or time: the original returns about 3 weeks later
  const V4_LONG_CHECK_DAYS = Object.freeze([60, 120, 240]); // then keeps doubling
  // Long checks that were already overdue when v4 launched are spread over the following 8 weeks,
  // so the one-time pile does not crowd out recent misses.
  const V4_LAUNCH_DATE = "2026-12-11";
  const V4_LAUNCH_SPREAD_DAYS = 56;
  const V4_RECYCLE_MIN_AGE_DAYS = 30; // a topic with no new problems left brings back a solved one this old
  const V4_TOO_HARD_REST_HOURS = 24; // how long a "Too hard" skip keeps the problem away and its topic easier
  const V4_CHECK_BACKLOG_LIMIT = 10; // with this many misses waiting (or check-ins 2+ weeks late), two reviews in a row
  const V4_LATE_CHECK_IN_DAYS = 14;
  const V4_MISS_PRIORITY_DAYS = 60; // a miss goes ahead of check-ins unless one is this many days later
  const EVIDENCE_WINDOW_DAYS = 30;
  const V3_HARD_MEDIUM_WINDOW_DAYS = 180;
  const V3_RECENT_MISS_WINDOW_DAYS = 7;
  const V3_TOPIC_SPACING_DAYS = 7;
  const V3_EASY_EVIDENCE_DAYS = 90;
  const V3_EASY_PROOF_TITLES = 3;
  const WEAKNESS_WINDOW_DAYS = 21;
  const EXACT_TITLE_COOLDOWN_HOURS = 24;
  const TRANSFER_DEBT_WINDOW = 12;
  const TASK_PRECEDENCE = Object.freeze({ repair: 0, assessment: 1, transfer: 2, retention: 3, learn: 4, mixed: 5, mock: 6 });
  const DIFFICULTY_RANK = Object.freeze({ Easy: 0, Medium: 1, Hard: 2 });
  const NEW_TIME_BOX = Object.freeze({ Easy: 20, Medium: 30, Hard: 45 });
  const REVIEW_TIME_BOX = Object.freeze({ Easy: 10, Medium: 15, Hard: 20 });
  const INDEPENDENT_CHECKPOINT = Object.freeze({ Easy: 10, Medium: 15, Hard: 20 });
  const WEIGHTS = Object.freeze({
    missingChecked: 24,
    missingIndependent: 18,
    missingTransfer: 12,
    importedUnverified: 18,
    staleEvidence: 14,
    dueBase: 22,
    overdueMax: 14,
    recentRed: 38,
    recentYellow: 24,
    targetPriority: 10,
    goalUrgency: 8,
    recentTitleTwoDays: -50,
    recentTitleWeek: -24,
    recentSkillEach: -6,
    capacityFit: 5,
  });

  const V2_REPAIR_WINDOW_DAYS = 3;
  const V2_MEANINGFUL_GAP_DAYS = 14;
  const V2_DELAYED_RETENTION_DAYS = 45;
  const V2_HARD_MEDIUM_GATE = 2;
  const CURRICULUM_LISTS = Object.freeze(["blind75", "neetcode150", "neetcode250"]);
  const STUDY_LIST_SCOPES = Object.freeze([...CURRICULUM_LISTS, "auto", "all"]);
  const PROBLEM_PREFERENCES = Object.freeze(["smart", "new", "review"]);

  // The built-in catalogs predate V2 pattern metadata. Keep this mapping
  // local to the policy layer so existing state and list files stay portable.
  const CANONICAL_PATTERNS = Object.freeze({
    "two-sum": "two-pointers",
    "valid-palindrome": "two-pointers",
    "two-sum-ii-input-array-is-sorted": "two-pointers",
    "3sum": "two-pointers",
    "container-with-most-water": "two-pointers",
    "trapping-rain-water": "two-pointers",
    "remove-duplicates-from-sorted-array": "two-pointers",
    "move-zeroes": "two-pointers",
    "sort-colors": "two-pointers",
    "longest-substring-without-repeating-characters": "sliding-window",
    "longest-repeating-character-replacement": "sliding-window",
    "permutation-in-string": "sliding-window",
    "minimum-window-substring": "sliding-window",
    "sliding-window-maximum": "sliding-window",
    "daily-temperatures": "monotonic-stack",
    "car-fleet": "monotonic-stack",
    "largest-rectangle-in-histogram": "monotonic-stack",
    "next-greater-element-i": "monotonic-stack",
    "next-greater-element-ii": "monotonic-stack",
    "online-stock-span": "monotonic-stack",
    "maximal-rectangle": "monotonic-stack",
    "merge-intervals": "interval-sweep",
    "insert-interval": "interval-sweep",
    "non-overlapping-intervals": "interval-sweep",
    "meeting-rooms": "interval-sweep",
    "meeting-rooms-ii": "interval-sweep",
    "course-schedule": "topological-sort",
    "course-schedule-ii": "topological-sort",
    "alien-dictionary": "topological-sort",
    "number-of-islands": "graph-search",
    "clone-graph": "graph-search",
    "pacific-atlantic-water-flow": "graph-search",
    "rotting-oranges": "graph-search",
    "graph-valid-tree": "graph-search",
    "number-of-connected-components-in-an-undirected-graph": "graph-search",
    "word-ladder": "graph-search",
    "surrounded-regions": "graph-search",
    "subsets": "backtracking",
    "combination-sum": "backtracking",
    "permutations": "backtracking",
    "word-search": "backtracking",
    "word-search-ii": "backtracking",
    "letter-combinations-of-a-phone-number": "backtracking",
    "palindrome-partitioning": "backtracking",
    "n-queens": "backtracking",
    "generate-parentheses": "backtracking",
    "binary-search": "binary-search",
    "search-in-rotated-sorted-array": "binary-search",
    "find-minimum-in-rotated-sorted-array": "binary-search",
    "koko-eating-bananas": "binary-search",
    "median-of-two-sorted-arrays": "binary-search",
    "time-based-key-value-store": "binary-search",
    "capacity-to-ship-packages-within-d-days": "binary-search",
    "maximum-depth-of-binary-tree": "tree-traversal",
    "diameter-of-binary-tree": "tree-traversal",
    "balanced-binary-tree": "tree-traversal",
    "same-tree": "tree-traversal",
    "invert-binary-tree": "tree-traversal",
    "binary-tree-level-order-traversal": "tree-traversal",
    "serialize-and-deserialize-binary-tree": "tree-traversal",
    "subtree-of-another-tree": "tree-traversal",
    "lowest-common-ancestor-of-a-binary-search-tree": "tree-traversal",
    "binary-tree-right-side-view": "tree-traversal",
    "validate-binary-search-tree": "tree-traversal",
    "kth-smallest-element-in-a-bst": "tree-traversal",
    "binary-tree-maximum-path-sum": "tree-traversal",
    "climbing-stairs": "dynamic-programming",
    "house-robber": "dynamic-programming",
    "house-robber-ii": "dynamic-programming",
    "coin-change": "dynamic-programming",
    "longest-increasing-subsequence": "dynamic-programming",
    "word-break": "dynamic-programming",
    "decode-ways": "dynamic-programming",
    "unique-paths": "dynamic-programming",
    "longest-common-subsequence": "dynamic-programming",
    "maximum-subarray": "dynamic-programming",
    "maximum-product-subarray": "dynamic-programming",
    "partition-equal-subset-sum": "dynamic-programming",
    "target-sum": "dynamic-programming",
    "regular-expression-matching": "dynamic-programming",
    "stone-game-iii": "dynamic-programming",
    "kth-largest-element-in-an-array": "heap",
    "top-k-frequent-elements": "heap",
    "merge-k-sorted-lists": "heap",
    "find-median-from-data-stream": "heap",
    "task-scheduler": "heap",
    "last-stone-weight": "heap",
    "ipo": "heap",
    "reverse-linked-list": "linked-list",
    "merge-two-sorted-lists": "linked-list",
    "reorder-list": "linked-list",
    "remove-nth-node-from-end-of-list": "linked-list",
    "copy-list-with-random-pointer": "linked-list",
    "linked-list-cycle": "linked-list",
    "lru-cache": "linked-list",
    "lfu-cache": "linked-list",
    "implement-trie-prefix-tree": "trie",
    "design-add-and-search-words-data-structure": "trie",
    "single-number": "bit-manipulation",
    "number-of-1-bits": "bit-manipulation",
    "counting-bits": "bit-manipulation",
    "reverse-bits": "bit-manipulation",
    "missing-number": "bit-manipulation",
    "sum-of-two-integers": "bit-manipulation",
    "redundant-connection": "union-find",
    "accounts-merge": "union-find",
    "find-critical-and-pseudo-critical-edges-in-minimum-spanning-tree": "union-find",
    "greatest-common-divisor-traversal": "union-find",
    "best-time-to-buy-and-sell-stock": "greedy",
    "jump-game": "greedy",
    "jump-game-ii": "greedy",
    "gas-station": "greedy",
    "partition-labels": "greedy",
    "hand-of-straights": "greedy",
    "candy": "greedy",
    "subarray-sum-equals-k": "prefix-sum",
    "range-sum-query-2d-immutable": "prefix-sum",
    "first-missing-positive": "two-pointers",
    "maximum-frequency-stack": "monotonic-stack",
    "split-array-largest-sum": "binary-search",
    "find-in-mountain-array": "binary-search",
    "n-queens-ii": "backtracking",
    "word-break-ii": "backtracking",
    "build-a-matrix-with-conditions": "topological-sort",
    "meeting-rooms-iii": "interval-sweep",
  });

  function resolveClock(input = {}) {
    const suppliedToday = normalizeDate(input.today);
    const today = suppliedToday || normalizeDate(new Date());
    const now = normalizeTimestamp(input.now) || (
      suppliedToday ? `${today}T23:59:59.999Z` : new Date().toISOString()
    );
    return { today, now };
  }

  function recommendNextRep(input = {}) {
    const state = normalizeState(input.state);
    const profile = { ...(state.trainingProfile || {}), ...(input.trainingProfile || {}) };
    const { today, now } = resolveClock(input);
    const capacityMinutes = positiveNumber(input.capacityMinutes, positiveNumber(profile.defaultSessionMinutes, 45));
    const studyListScope = input.studyListScope || state.practicePlan?.studyListScope;
    const problemPreference = normalizeProblemPreference(input.problemPreference || state.practicePlan?.problemPreference);
    const catalog = filterCatalogByStudyScope(
      input.catalog,
      studyListScope,
    );
    const scopedProblems = filterProblemsByStudyScope(state.problems, studyListScope);
    const evidence = deriveEvidence({ ...state, problems: scopedProblems }, { today, now, catalog });
    const excluded = buildExcludedSet(input);
    const scopedCandidates = buildCandidates(scopedProblems, catalog, studyListScope);
    const considered = scopedCandidates
      .filter((candidate) => !excluded.has(candidate.id) && !excluded.has(candidate.slug))
      .map((candidate) => scoreCandidate(candidate, { evidence, profile, today, now, capacityMinutes }))
      .filter((candidate) => candidate.eligible);
    const candidates = considered
      .filter((candidate) => preferenceAllowsCandidate(candidate, problemPreference))
      .sort(compareCandidates);

    const winner = (
      evidence.transferDebt
        ? candidates.find((candidate) => candidate.taskType === "transfer")
        : null
    ) || candidates[0] || null;
    if (!winner) {
      return {
        algorithmVersion: ALGORITHM_VERSION,
        public: null,
        private: {
          taskType: null,
          reasonCodes: [
            ...noCandidateReasonCodes(considered, problemPreference),
            ...(problemPreference === "new" && !scopedCandidates.some((candidate) => candidateExperience(candidate.problem) === "new")
              ? ["no-new-problems-in-scope"]
              : []),
          ],
          rationale: "No candidate fits the current capacity and exclusion set.",
          consideredCount: candidates.length,
        },
      };
    }

    const recommendationId = buildRecommendationId(today, winner);
    return {
      algorithmVersion: ALGORITHM_VERSION,
      public: {
        recommendationId,
        problemId: winner.id,
        title: winner.title,
        url: winner.url,
        difficulty: winner.difficulty,
        independentCheckpointMinutes: winner.independentCheckpointMinutes,
        timeBoxMinutes: winner.timeBoxMinutes,
        publicReason: publicReasonFor(winner.taskType),
        evidenceStatus: publicEvidenceStatusFor(winner.taskType),
      },
      private: {
        recommendationId,
        taskType: winner.taskType,
        experience: winner.experience,
        primarySkillIds: [winner.skillId],
        reasonCodes: winner.reasonCodes,
        score: winner.score,
        scoreComponents: winner.scoreComponents,
        rationale: privateRationaleFor(winner),
        consideredCount: candidates.length,
        rankedCandidates: candidates.slice(0, 10).map(toPrivateTrace),
      },
    };
  }

  // V2 is a policy layer over the same normalized state. It deliberately does
  // not mutate scheduler fields, so the rollout can be compared and reversed.
  function recommendNextRepV2(input = {}) {
    return selectV2Rep(input, V2_ALGORITHM_VERSION);
  }

  function recommendNextRepV22(input = {}) {
    return selectV2Rep(input, V22_ALGORITHM_VERSION);
  }

  function selectV2Rep(input, version) {
    const useV22 = version === V22_ALGORITHM_VERSION;
    const state = normalizeState(input.state);
    const profile = { ...(state.trainingProfile || {}), ...(input.trainingProfile || {}) };
    const { today, now } = resolveClock(input);
    const capacityMinutes = positiveNumber(input.capacityMinutes, positiveNumber(profile.defaultSessionMinutes, 45));
    const studyListScope = input.studyListScope || state.practicePlan?.studyListScope;
    const problemPreference = normalizeProblemPreference(input.problemPreference || state.practicePlan?.problemPreference);
    const catalog = filterCatalogByStudyScope(
      input.catalog,
      studyListScope,
    );
    const scopedProblems = filterProblemsByStudyScope(state.problems, studyListScope);
    const evidence = deriveV2Evidence({ ...state, problems: scopedProblems }, {
      today, now, catalog, useV22, ...(useV22 && { studyListScope }),
    });
    const excluded = buildExcludedSet(input);
    const includeFamiliarDeferred = Boolean(input.includeFamiliarDeferred);
    const scopedCandidates = buildCandidates(scopedProblems, catalog, studyListScope);
    const considered = scopedCandidates
      .filter((candidate) => !excluded.has(String(candidate.id)) && !excluded.has(String(candidate.slug)))
      .map((candidate) => classifyV2Candidate(candidate, {
        evidence,
        today,
        now,
        capacityMinutes,
        includeFamiliarDeferred,
        useV22,
        catalog,
      }));
    const preferredCandidates = considered
      .filter((candidate) => preferenceAllowsCandidate(candidate, problemPreference));
    const candidates = preferredCandidates
      .filter((candidate) => candidate.eligible)
      .sort(compareV2Candidates);

    const laneOrder = ["repair", "transfer", "learn", "retention"];
    const pinnedProblemId = String(input.pinnedProblemId || input.pinnedRecommendationId || "");
    // A metadata correction may make an already-started attempt exceed the
    // original budget or close its acquisition gate. Keep that attempt intact.
    const pinnedCandidates = pinnedPoolFor(input, considered, candidates);
    const pinnedWinner = findPinnedCandidate(pinnedCandidates, pinnedProblemId, version, today);
    const selection = useV22 ? selectV22Candidate(candidates, evidence) : null;
    const winner = pinnedWinner || (useV22 ? selection.candidate : laneOrder
      .map((lane) => candidates.find((candidate) => candidate.lane === lane))
      .find(Boolean)) || null;

    if (!winner) {
      const reasonCodes = ["no-eligible-candidate"];
      if (problemPreference === "new" && !scopedCandidates.some((candidate) => candidateExperience(candidate.problem) === "new")) {
        reasonCodes.push("no-new-problems-in-scope");
      }
      if (problemPreference !== "smart" && considered.length > 0 && preferredCandidates.length === 0) {
        reasonCodes.push("preference-no-candidate", `preference-${problemPreference}`);
      }
      if (considered.length === 0) reasonCodes.push("no-candidates-after-exclusions");
      if (preferredCandidates.length > 0 && preferredCandidates.every((candidate) => candidate.capacityBlocked)) {
        reasonCodes.push("capacity-too-small-for-candidate");
      }
      if (preferredCandidates.some((candidate) => candidate.futureBlocked)) {
        reasonCodes.push("future-history-only");
      }
      if (preferredCandidates.some((candidate) => candidate.cooldownBlocked)) {
        reasonCodes.push("exact-title-cooldown");
      }
      if (preferredCandidates.some((candidate) => candidate.hardLockedForAcquisition)) {
        reasonCodes.push("hard-acquisition-gated");
      }
      const familiarDeferred = preferredCandidates.filter((candidate) => candidate.familiarityBlocked);
      if (familiarDeferred.length > 0 && familiarDeferred.length === preferredCandidates.length) {
        reasonCodes.push("all-candidates-familiar-deferred");
      } else if (familiarDeferred.length > 0) {
        reasonCodes.push("familiarity-deferred");
      }
      if (capacityMinutes < NEW_TIME_BOX.Easy) {
        reasonCodes.push("capacity-too-small-for-new-coverage");
      }
      const nextAvailableCapacityMinutes = [15, 30, 45, 60].find((option) =>
        option > capacityMinutes && preferredCandidates.some((candidate) =>
          candidate.capacityBlocked && candidate.requiredMinutes <= option && Boolean(candidate.taskType) &&
          !candidate.hardLockedForAcquisition && !candidate.cooldownBlocked &&
          !candidate.futureBlocked && !candidate.familiarityBlocked
        )
      ) || null;
      return {
        algorithmVersion: version,
        public: null,
        private: {
          taskType: null,
          lane: null,
          reasonCodes,
          rationale: "No candidate fits the current capacity, cooldown, or exclusion set.",
          consideredCount: preferredCandidates.length,
          nextAvailableCapacityMinutes,
          earliestFamiliarEligibleAt: familiarDeferred
            .map((candidate) => candidate.familiarEligibleAgainAt)
            .filter(Boolean)
            .sort()[0] || "",
          evidence: summarizeV2Evidence(evidence),
        },
      };
    }

    const recommendationId = buildRecommendationIdFor(version, today, winner);
    const ranked = useV22 && winner !== candidates[0]
      ? [winner, ...candidates.filter((candidate) => candidate !== winner)]
      : candidates;
    return {
      algorithmVersion: version,
      public: {
        recommendationId,
        problemId: winner.id,
        title: winner.title,
        url: winner.url,
        difficulty: winner.difficulty,
        independentCheckpointMinutes: winner.independentCheckpointMinutes,
        timeBoxMinutes: winner.timeBoxMinutes,
        publicReason: useV22 ? publicV22Reason(winner.taskType) : publicReasonFor(winner.taskType),
        evidenceStatus: publicEvidenceStatusFor(winner.taskType),
      },
      private: {
        recommendationId,
        taskType: winner.taskType,
        lane: winner.lane,
        experience: winner.experience,
        primarySkillIds: [winner.skillId],
        patternId: winner.patternId,
        reasonCodes: !pinnedWinner && selection?.reason ? [...winner.reasonCodes, selection.reason] : winner.reasonCodes,
        score: winner.score,
        scoreComponents: winner.scoreComponents,
        rationale: useV22 && winner.lane === "repair"
          ? `The ${winner.lastAttempt.grade} result on ${winner.lastAttempt.date} is ready for another attempt.`
          : privateRationaleFor(winner),
        consideredCount: candidates.length,
        hardUnlocked: winner.hardUnlocked,
        hardLockedForAcquisition: winner.hardLockedForAcquisition,
        requiredMinutes: winner.requiredMinutes,
        rankedCandidates: ranked.slice(0, 12).map(toV2PrivateTrace),
        evidence: summarizeV2Evidence(evidence),
      },
    };
  }

  function publicV22Reason(taskType) {
    if (taskType === "repair") return "Your last attempt left this one open. Try it again from scratch.";
    if (taskType === "retention") return "Time for a fresh check. See what you can reconstruct today.";
    if (taskType === V4_MEMORY_CHECK) return "You solved this on LeetCode a while ago. Try it again without help to see if it stuck.";
    return "You haven’t logged a graded attempt on this problem yet.";
  }

  function selectV22Candidate(candidates, { recentAttempts, today }) {
    const repair = candidates.find((item) => item.lane === "repair");
    const recall = candidates.find((item) => item.lane === "retention");
    const fresh = candidates.find((item) => item.lane === "transfer" || item.lane === "learn");
    const lastChecks = recentAttempts.filter((attempt) => attempt.practiceKind !== "first").slice(0, 2);
    const rotate = repair && recall && lastChecks.length === 2 && lastChecks.every((attempt) => attempt.practiceKind === "repair");
    const check = rotate ? recall : repair || recall;
    if (!fresh) return { candidate: check, reason: rotate ? "recall-after-two-repairs" : "" };
    if (!check) return { candidate: fresh };

    const last = recentAttempts[0];
    if (!last || dateDiffDays(last.date, today) >= 7) return { candidate: check, reason: "return-after-break" };
    const lastTwo = recentAttempts.slice(0, 2);
    if (lastTwo.length === 2 && lastTwo.every((a) => a.practiceKind !== "first")) {
      return { candidate: fresh, reason: "coverage-after-two-repeats" };
    }
    const lastFive = recentAttempts.slice(0, 5);
    if (recall && lastFive.length === 5 && lastFive.some((a) => a.practiceKind === "repair")
      && lastFive.every((a) => a.practiceKind !== "recall")) {
      return { candidate: recall, reason: "spaced-recall-gap" };
    }
    const lastThree = recentAttempts.slice(0, 3);
    if (lastThree.length === 3 && lastThree.every((a) => a.practiceKind === "first")) {
      return { candidate: check, reason: "due-check-after-three-first-attempts" };
    }
    const recentMiss = candidates.find((item) => item.lane === "repair" && item.lastAgeDays <= V2_REPAIR_WINDOW_DAYS);
    if (recentMiss && last.practiceKind !== "repair") return { candidate: recentMiss, reason: "recent-miss-due" };
    return { candidate: fresh };

  }

  function deriveV2Evidence(stateInput = {}, options = {}) {
    const state = normalizeState(stateInput);
    const { today, now } = resolveClock(options);
    const catalog = filterCatalogByStudyScope(
      options.catalog,
      options.studyListScope || state.practicePlan?.studyListScope,
    );
    const scopedProblems = filterProblemsByStudyScope(
      state.problems,
      options.studyListScope || state.practicePlan?.studyListScope,
    );
    const skills = new Map();
    const patterns = new Map();
    const recentAttempts = [];
    // The predecessor of the first grade in the window can be months old.
    const lastGradeByTitle = new Map();

    for (const problem of scopedProblems) {
      const plan = findCatalogMatch(problem, catalog);
      const evidenceProblem = plan
        ? {
          ...plan,
          ...problem,
          difficulty: plan.difficulty || problem.difficulty,
          ...(!hasPatternMetadata(problem) ? { patternId: patternIdFor(plan), patternKnown: true } : {}),
        }
        : problem;
      const skillId = skillIdFor(evidenceProblem.topic);
      const patternId = patternIdFor(evidenceProblem);
      const skill = skills.get(skillId) || createV2SkillEvidence(skillId, evidenceProblem.topic);
      const pattern = patterns.get(patternId) || createV2PatternEvidence(patternId, skillId);
      if (hasPatternMetadata(evidenceProblem)) pattern.patternKnown = true;
      const attempts = properAttempts(problem, { throughDate: today, throughTimestamp: now });
      const titleKey = options.useV22 && plan ? candidateSlug(plan) : candidateSlug(problem);

      for (const attempt of attempts) {
        const ageDays = dateDiffDays(attempt.date, today);
        if (ageDays < 0) continue;
        if (ageDays > EVIDENCE_WINDOW_DAYS) {
          if (options.useV22) {
            const previous = lastGradeByTitle.get(titleKey);
            if (!previous || compareAttemptsChronologically(attempt, previous) > 0) lastGradeByTitle.set(titleKey, attempt);
          }
          continue;
        }
        const enriched = { ...attempt, problemId: problem.id, titleKey, skillId, patternId, difficulty: normalizeDifficulty(evidenceProblem.difficulty) };
        recentAttempts.push(enriched);
        skill.checkedTitles.add(titleKey);
        pattern.checkedTitles.add(titleKey);
        skill.lastCheckedAt = maxDate(skill.lastCheckedAt, attempt.date);
        pattern.lastCheckedAt = maxDate(pattern.lastCheckedAt, attempt.date);

        if (qualifiesAsIndependent(attempt)) {
          skill.independentTitles.add(titleKey);
          pattern.independentTitles.add(titleKey);
          skill.lastIndependentAt = maxDate(skill.lastIndependentAt, attempt.date);
          pattern.lastIndependentAt = maxDate(pattern.lastIndependentAt, attempt.date);
          if (normalizeDifficulty(evidenceProblem.difficulty) === "Medium") {
            pattern.independentMediumTitles.add(titleKey);
          }
        }
      }
      skills.set(skillId, skill);
      patterns.set(patternId, pattern);
    }

    for (const planProblem of catalog) {
      const skillId = skillIdFor(planProblem.topic);
      const patternId = patternIdFor(planProblem);
      if (!skills.has(skillId)) skills.set(skillId, createV2SkillEvidence(skillId, planProblem.topic));
      if (!patterns.has(patternId)) {
        const pattern = createV2PatternEvidence(patternId, skillId);
        pattern.patternKnown = hasPatternMetadata(planProblem);
        patterns.set(patternId, pattern);
      } else if (hasPatternMetadata(planProblem)) {
        patterns.get(patternId).patternKnown = true;
      }
    }

    for (const skill of skills.values()) {
      skill.checked = skill.checkedTitles.size > 0;
      skill.independent = skill.independentTitles.size > 0;
    }
    for (const pattern of patterns.values()) {
      pattern.checked = pattern.checkedTitles.size > 0;
      pattern.independent = pattern.independentTitles.size > 0;
      pattern.hardUnlocked = pattern.patternKnown && pattern.independentMediumTitles.size >= V2_HARD_MEDIUM_GATE;
    }

    recentAttempts.sort(compareAttemptsNewestFirst);
    if (!options.useV22) return { today, skills, patterns, recentAttempts };

    // A saved event can appear under two legacy aliases. Count it once when
    // reconstructing the sequence of completed work.
    const graded = uniqueBy(recentAttempts, (a) => a.id ? JSON.stringify([a.titleKey, a.id]) : a);
    for (let i = graded.length - 1; i >= 0; i -= 1) {
      const attempt = graded[i];
      const previous = lastGradeByTitle.get(attempt.titleKey);
      attempt.practiceKind = !previous ? "first" : previous.grade === "green" ? "recall" : "repair";
      lastGradeByTitle.set(attempt.titleKey, attempt);
    }
    const independentMediumSlugs = new Set();
    for (const plan of catalog) {
      if (plan.difficulty !== "Medium") continue;
      const slug = candidateSlug(plan);
      const latest = lastGradeByTitle.get(slug);
      // Legacy Green grades may predate an assistance field. Explicit help or
      // an explicitly unknown assistance value cannot open a curriculum path.
      if (latest?.grade === "green" && dateDiffDays(latest.date, today) <= EVIDENCE_WINDOW_DAYS
        && String(latest.assistance || "none").trim().toLowerCase() === "none") {
        independentMediumSlugs.add(slug);
      }
    }
    return { today, skills, patterns, recentAttempts: graded, independentMediumSlugs };
  }

  function classifyV2Candidate(candidate, context) {
    const { evidence, today, now, capacityMinutes, includeFamiliarDeferred = false, useV22 = false } = context;
    const attempts = properAttempts(candidate.problem, { throughDate: today, throughTimestamp: now });
    const allAttempts = properAttempts(candidate.problem);
    const importedEntries = importedAttempts(candidate.problem, { throughDate: today });
    const importedOnly = attempts.length === 0 && importedEntries.length > 0;
    const experience = candidateExperience(candidate.problem);
    const lastAttempt = attempts.at(-1) || null;
    const lastAgeDays = lastAttempt ? dateDiffDays(lastAttempt.date, today) : null;
    const skill = evidence.skills.get(candidate.skillId) || createV2SkillEvidence(candidate.skillId, candidate.topic);
    const pattern = evidence.patterns.get(candidate.patternId) || createV2PatternEvidence(candidate.patternId, candidate.skillId);
    if (candidate.patternKnown) pattern.patternKnown = true;
    const hasFutureAttempts = attempts.length < allAttempts.length;
    const futureOnly = attempts.length === 0 && allAttempts.length > 0;
    const scheduledNextReview = eligibleNextReview(candidate, lastAttempt, hasFutureAttempts);
    const activeFamiliarity = latestActiveFamiliarity(candidate.problem, { today, now });
    const familiarEligibleAgainAt = normalizeDate(activeFamiliarity?.eligibleAgainAt);
    const nextReview = includeFamiliarDeferred
      ? scheduledNextReview
      : maxDate(scheduledNextReview, familiarEligibleAgainAt);
    const due = Boolean(nextReview && nextReview <= today && attempts.length > 0);
    const daysOverdue = due ? Math.max(0, dateDiffDays(nextReview, today)) : 0;
    const recentWeakness = Boolean(
      lastAttempt &&
      lastAgeDays >= 0 &&
      lastAgeDays <= V2_REPAIR_WINDOW_DAYS &&
      (["red", "yellow"].includes(lastAttempt.grade) || lastAttempt.solutionQuality === "suboptimal")
    );
    const needsRepair = useV22
      ? ["red", "yellow"].includes(lastAttempt?.grade) && (!scheduledNextReview || due)
      : recentWeakness;
    const recentOptimizationGap = !useV22 && Boolean(lastAttempt?.solutionQuality === "suboptimal" && recentWeakness);
    const unseen = attempts.length === 0;
    const patternGateOpen = candidate.patternKnown && pattern.hardUnlocked;
    const hardPlan = useV22 && unseen && candidate.difficulty === "Hard" && !patternGateOpen
      ? findCatalogMatch(candidate.problem, context.catalog)
      : null;
    const learningPathReady = Boolean(hardPlan && hardLearningPaths?.isReady?.(candidateSlug(hardPlan), evidence.independentMediumSlugs));
    // A topic fallback is useful for transfer grouping, but it is not strong
    // enough evidence to unlock a compound Hard problem. Only explicit pattern
    // metadata can satisfy the Hard gate.
    const scheduledTaskType = learningPathReady ? "learn" : chooseV2TaskType({
      candidate,
      skill,
      pattern,
      attempts,
      importedOnly,
      due,
      lastAttempt,
      lastAgeDays,
      recentWeakness: needsRepair,
      unseen,
    });
    const taskType = scheduledTaskType || (includeFamiliarDeferred && activeFamiliarity ? "retention" : "");
    const lane = laneForV2Candidate({ taskType, due, unseen, lastAgeDays, recentWeakness: needsRepair });
    // Hard gating applies to new coverage and transfer acquisition only. A
    // recent failure or a genuinely due Hard still needs a repair path.
    const hardLockedForAcquisition = candidate.difficulty === "Hard" &&
      ["learn", "transfer"].includes(lane) &&
      !patternGateOpen && !learningPathReady;
    const hardUnlocked = !hardLockedForAcquisition;
    const effectiveTaskType = taskType || "retention";
    const timeBoxMinutes = timeBoxFor(candidate.difficulty, effectiveTaskType);
    const independentCheckpointMinutes = Math.min(timeBoxMinutes, independentCheckpointFor(candidate.difficulty));
    // Capacity is the user's solving budget. Reflection is shown in the UI but
    // should not make a 45-minute Hard ineligible when its solving box is 45.
    const requiredMinutes = timeBoxMinutes;
    const capacityBlocked = requiredMinutes > capacityMinutes;
    const futureBlocked = futureOnly;
    const cooldown = exactTitleCooldown({
      ...candidate,
      nextReview: !useV22 && includeFamiliarDeferred && familiarEligibleAgainAt ? "" : nextReview,
    }, lastAttempt, { today, now });
    const scheduledLater = useV22 && lastAttempt && scheduledNextReview > today;
    const todayWithoutTime = useV22 && lastAgeDays === 0 && !Number.isFinite(attemptOccurrenceTimestamp(lastAttempt));
    const cooldownBlocked = Boolean(cooldown.blocked || scheduledLater || todayWithoutTime);
    const familiarityBlocked = Boolean(
      !includeFamiliarDeferred && familiarEligibleAgainAt && familiarEligibleAgainAt > today
    );
    const eligible = Boolean(
      candidate.title && candidate.id && Boolean(taskType) && !capacityBlocked && !hardLockedForAcquisition &&
      !cooldownBlocked && !futureBlocked && !familiarityBlocked
    );
    const scoreComponents = {
      lane: (4 - ({ repair: 0, transfer: 1, learn: 2, retention: 3 }[lane] ?? 4)) * 100,
      due: due ? 12 + Math.min(10, Math.floor(daysOverdue / 7)) : 0,
      underTested: Math.max(0, 10 - pattern.checkedTitles.size),
      catalogPriority: targetPriority(candidate.catalogOrder),
      capacityFit: Math.round(Math.min(5, 5 * (requiredMinutes / Math.max(capacityMinutes, 1)))),
      recentTitle: lane === "repair" ? 0 : recentTitlePenalty(candidate, evidence.recentAttempts, today),
    };
    if (useV22 && needsRepair && lastAttempt.grade === "red") scoreComponents.unresolved = 4;
    const reasonCodes = v2ReasonCodes({ lane, taskType, importedOnly, due, daysOverdue, recentWeakness: needsRepair && recentWeakness, recentOptimizationGap, hardUnlocked, hardLockedForAcquisition, pattern });
    if (useV22 && needsRepair) reasonCodes.push("unresolved-result");
    if (learningPathReady) reasonCodes.push("hard-learning-path-ready");

    return {
      ...candidate,
      patternId: candidate.patternId,
      lane,
      taskType,
      timeBoxMinutes,
      independentCheckpointMinutes,
      requiredMinutes,
      eligible,
      due,
      daysOverdue,
      lastAttempt,
      lastAgeDays,
      importedOnly,
      experience,
      futureOnly,
      unseen,
      hardUnlocked,
      hardLockedForAcquisition,
      capacityBlocked,
      futureBlocked,
      cooldownBlocked,
      cooldownReason: cooldown.reason || (scheduledLater ? "scheduled-review-not-due" : todayWithoutTime ? "same-title-cooldown" : ""),
      familiarityBlocked,
      familiarEligibleAgainAt,
      scoreComponents,
      score: Object.values(scoreComponents).reduce((sum, value) => sum + value, 0),
      reasonCodes,
      allAttemptsCount: allAttempts.length,
    };
  }

  function chooseV2TaskType({ candidate, skill, pattern, attempts, importedOnly, due, lastAttempt, lastAgeDays, recentWeakness, unseen }) {
    if (recentWeakness) return "repair";
    // Transfer tests skill generalization. The candidate may use a different
    // sub-pattern; explicit pattern metadata is required for Hard gating, not
    // for the broader transfer lane itself.
    if (unseen && skill.independent) return "transfer";
    if (unseen) return "learn";
    if (due && lastAgeDays >= V2_MEANINGFUL_GAP_DAYS) return "retention";
    if (lastAgeDays != null && lastAgeDays >= V2_DELAYED_RETENTION_DAYS && lastAttempt?.grade === "green") return "retention";
    return "";
  }

  function laneForV2Candidate({ taskType, due, unseen, lastAgeDays, recentWeakness }) {
    if (recentWeakness || taskType === "repair") return "repair";
    if (taskType === "transfer") return "transfer";
    if (unseen) return "learn";
    if (taskType === "retention") return "retention";
    if (due || (lastAgeDays != null && lastAgeDays >= V2_DELAYED_RETENTION_DAYS)) return "retention";
    return null;
  }

  function compareV2Candidates(a, b) {
    return b.score - a.score ||
      difficultyRank(a.difficulty) - difficultyRank(b.difficulty) ||
      a.catalogOrder - b.catalogOrder ||
      a.slug.localeCompare(b.slug) ||
      a.id.localeCompare(b.id);
  }

  function v2ReasonCodes({ lane, taskType, importedOnly, due, daysOverdue, recentWeakness, recentOptimizationGap, hardUnlocked, hardLockedForAcquisition, pattern }) {
    const codes = [`v2-lane-${lane}`, `task-${taskType}`];
    if (importedOnly) codes.push("historical-exposure-unverified");
    if (due) codes.push("exact-review-due");
    if (daysOverdue > 0) codes.push("review-overdue");
    if (recentWeakness) codes.push("recent-friction");
    if (recentOptimizationGap) codes.push("recent-optimization-gap");
    if (pattern.hardUnlocked && pattern.patternKnown !== false) codes.push("hard-gate-open");
    if (hardLockedForAcquisition) codes.push("hard-gate-closed");
    if (pattern.patternKnown === false) codes.push("pattern-metadata-missing");
    return codes;
  }

  function toV2PrivateTrace(candidate) {
    return {
      problemId: candidate.id,
      title: candidate.title,
      lane: candidate.lane,
      taskType: candidate.taskType,
      skillId: candidate.skillId,
      patternId: candidate.patternId,
      difficulty: candidate.difficulty,
      hardLockedForAcquisition: candidate.hardLockedForAcquisition,
      score: candidate.score,
      reasonCodes: candidate.reasonCodes,
      timeBoxMinutes: candidate.timeBoxMinutes,
    };
  }

  function summarizeV2Evidence(evidence) {
    return {
      skills: [...evidence.skills.values()].map((skill) => ({
        id: skill.id,
        checkedTitles: skill.checkedTitles.size,
        independentTitles: skill.independentTitles.size,
      })),
      patterns: [...evidence.patterns.values()].map((pattern) => ({
        id: pattern.id,
        independentMediumTitles: pattern.independentMediumTitles.size,
        hardUnlocked: pattern.hardUnlocked,
      })),
    };
  }

  function qualifiesForHardUnlockV3(attempt) {
    if (!qualifiesAsIndependent(attempt) || attempt.approachTier === "brute-force") return false;
    if (attempt.solutionQuality) return ["expected", "suboptimal"].includes(attempt.solutionQuality);
    // Older grades can carry a verified approach tier without a separate quality field.
    return ["better-than-brute", "interview-alternative", "interview-optimal", "stretch"].includes(attempt.approachTier);
  }

  function buildV3GoalMap(state, scopedProblems, catalog) {
    const goals = Array.isArray(state.practiceGoals) ? state.practiceGoals : [];
    const slugByProblemId = new Map();
    for (const p of state.problems || []) {
      if (p?.id) slugByProblemId.set(String(p.id), candidateSlug(p));
    }
    const goalByKey = new Map();
    for (const g of goals) {
      if (!g || g.status !== "active") continue;
      const pid = String(g.problemId || "");
      const slug = slugByProblemId.get(pid) || candidateSlug({ id: pid });
      const existingByPid = pid ? goalByKey.get(`id:${pid}`) : null;
      const existingBySlug = slug ? goalByKey.get(`slug:${slug}`) : null;
      if (!existingByPid || String(g.dueDate || "9999-99-99") < String(existingByPid.dueDate || "9999-99-99")) {
        if (pid) goalByKey.set(`id:${pid}`, g);
      }
      if (!existingBySlug || String(g.dueDate || "9999-99-99") < String(existingBySlug.dueDate || "9999-99-99")) {
        if (slug) goalByKey.set(`slug:${slug}`, g);
      }
    }
    return goalByKey;
  }

  function buildRecentSkipCounts7d(state, lastAttemptByKey, { today, now }) {
    const counts = new Map();
    const nowTime = timestampValue(now);
    const events = Array.isArray(state.practiceTelemetry) ? state.practiceTelemetry : [];
    for (const ev of events) {
      if (!ev || ev.kind !== "choose-another" || ev.restoredAt) continue;
      const evDate = normalizeDate(ev.date || ev.occurredAt || ev.createdAt);
      if (!evDate) continue;
      const ageDays = dateDiffDays(evDate, today);
      if (ageDays < 0 || ageDays > 7) continue;
      const pid = String(ev.problemId || "");
      if (!pid) continue;
      const skipTime = timestampValue(ev.occurredAt || ev.createdAt);
      if (skipTime > nowTime) continue;
      const lastAttempt = lastAttemptByKey.get(pid);
      if (lastAttempt) {
        const lastTime = attemptOccurrenceTimestamp(lastAttempt);
        const afterLastAttempt = Number.isFinite(skipTime) && Number.isFinite(lastTime)
          ? skipTime > lastTime
          : evDate > lastAttempt.date;
        if (!afterLastAttempt) continue;
      }
      counts.set(pid, (counts.get(pid) || 0) + 1);
    }
    return counts;
  }

  function v3StudyScope(state, scope) {
    return scope || state.practicePlan?.studyListScope || state.trainingProfile?.studyListScope || "blind75";
  }

  function skillsWithEasyFluency(attempts, today) {
    const bySkill = new Map();
    for (const attempt of attempts) {
      if (!attempt.titleKey || dateDiffDays(attempt.date, today) > V3_EASY_EVIDENCE_DAYS) continue;
      const latestByTitle = bySkill.get(attempt.skillId) || new Map();
      if (latestByTitle.has(attempt.titleKey)) continue;
      latestByTitle.set(attempt.titleKey, attempt);
      bySkill.set(attempt.skillId, latestByTitle);
    }
    const fluent = new Set();
    for (const [skillId, titles] of bySkill) {
      const latest = [...titles.values()];
      if (latest.some((attempt) => attempt.difficulty === "Easy" && !qualifiesAsIndependent(attempt))) continue;
      if (latest.filter(qualifiesAsIndependent).length >= V3_EASY_PROOF_TITLES) fluent.add(skillId);
    }
    return fluent;
  }

  function deriveV3Evidence(stateInput = {}, options = {}) {
    const state = normalizeState(stateInput);
    const { today, now } = resolveClock(options);
    const scope = v3StudyScope(state, options.studyListScope);
    const catalog = filterCatalogByStudyScope(options.catalog, scope);
    const scopedProblems = filterProblemsByStudyScope(state.problems, scope, catalog);
    const scopedSet = new Set(scopedProblems.map((p) => candidateSlug(p)).filter(Boolean));
    for (const c of catalog) {
      const s = candidateSlug(c);
      if (s) scopedSet.add(s);
    }

    const skills = new Map();
    const patterns = new Map();
    const allAttemptsGlobalRaw = [];
    const scopedAttemptsRaw = [];
    const lastAttemptByTitle = new Map();
    const lastAttemptByKey = new Map();
    const recentSkillCounts = new Map();
    const catalogMediumsInPattern = new Map();

    for (const planProblem of catalog) {
      const skillId = skillIdFor(planProblem.topic);
      const patternId = patternIdFor(planProblem);
      if (!skills.has(skillId)) skills.set(skillId, createV2SkillEvidence(skillId, planProblem.topic));
      if (!patterns.has(patternId)) {
        const pattern = createV2PatternEvidence(patternId, skillId);
        pattern.patternKnown = hasPatternMetadata(planProblem);
        patterns.set(patternId, pattern);
      } else if (hasPatternMetadata(planProblem)) {
        patterns.get(patternId).patternKnown = true;
      }
      if (normalizeDifficulty(planProblem.difficulty) === "Medium") {
        catalogMediumsInPattern.set(patternId, (catalogMediumsInPattern.get(patternId) || 0) + 1);
      }
    }

    // Tag all global attempts across all lists without 30-day truncation for true break & cadence history.
    for (const problem of state.problems) {
      const plan = findCatalogMatch(problem, catalog);
      const evidenceProblem = plan
        ? {
          ...plan,
          ...problem,
          difficulty: plan.difficulty || problem.difficulty,
          ...(!hasPatternMetadata(problem) ? { patternId: patternIdFor(plan), patternKnown: true } : {}),
        }
        : problem;
      const slug = plan ? candidateSlug(plan) : candidateSlug(problem);
      const skillId = skillIdFor(evidenceProblem.topic);
      const patternId = patternIdFor(evidenceProblem);
      const attempts = properAttempts(problem, { throughDate: today, throughTimestamp: now });
      if (attempts.length > 0 && problem.id) {
        lastAttemptByKey.set(String(problem.id), attempts.at(-1));
        if (slug) lastAttemptByKey.set(slug, attempts.at(-1));
      }
      attempts.forEach((attempt, idx) => {
        const ageDays = dateDiffDays(attempt.date, today);
        if (ageDays < 0) return;
        const prev = idx > 0 ? attempts[idx - 1] : null;
        const practiceKind = !prev ? "first" : prev.grade === "green" ? "recall" : "repair";
        const enriched = {
          ...attempt,
          problemId: problem.id,
          title: problem.title,
          titleKey: slug,
          skillId,
          patternId,
          difficulty: normalizeDifficulty(evidenceProblem.difficulty),
          practiceKind,
        };
        allAttemptsGlobalRaw.push(enriched);
        if (scopedSet.has(slug) || scopedProblems.includes(problem)) {
          scopedAttemptsRaw.push(enriched);
        }
      });
    }

    // Track 30-day UI readiness skills + current-independent (latest grade within 180d) Medium tracking for Hards
    for (const problem of scopedProblems) {
      const plan = findCatalogMatch(problem, catalog);
      const evidenceProblem = plan
        ? {
          ...plan,
          ...problem,
          difficulty: plan.difficulty || problem.difficulty,
          ...(!hasPatternMetadata(problem) ? { patternId: patternIdFor(plan), patternKnown: true } : {}),
        }
        : problem;
      const skillId = skillIdFor(evidenceProblem.topic);
      const patternId = patternIdFor(evidenceProblem);
      const skill = skills.get(skillId) || createV2SkillEvidence(skillId, evidenceProblem.topic);
      const pattern = patterns.get(patternId) || createV2PatternEvidence(patternId, skillId);
      if (hasPatternMetadata(evidenceProblem)) pattern.patternKnown = true;
      const titleKey = plan ? candidateSlug(plan) : candidateSlug(problem);
      const attempts = properAttempts(problem, { throughDate: today, throughTimestamp: now });
      const latest = attempts.at(-1) || null;
      if (latest) lastAttemptByTitle.set(titleKey, { ...latest, difficulty: normalizeDifficulty(evidenceProblem.difficulty), patternId });

      for (const attempt of attempts) {
        const ageDays = dateDiffDays(attempt.date, today);
        if (ageDays < 0 || ageDays > EVIDENCE_WINDOW_DAYS) continue;
        skill.checkedTitles.add(titleKey);
        pattern.checkedTitles.add(titleKey);
        skill.lastCheckedAt = maxDate(skill.lastCheckedAt, attempt.date);
        pattern.lastCheckedAt = maxDate(pattern.lastCheckedAt, attempt.date);
        if (qualifiesAsIndependent(attempt)) {
          skill.independentTitles.add(titleKey);
          pattern.independentTitles.add(titleKey);
          skill.lastIndependentAt = maxDate(skill.lastIndependentAt, attempt.date);
          pattern.lastIndependentAt = maxDate(pattern.lastIndependentAt, attempt.date);
        }
      }

      // Only latest independent Medium (>= better-than-brute) within 180d keeps pattern & Hard paths unlocked.
      if (
        latest &&
        normalizeDifficulty(evidenceProblem.difficulty) === "Medium" &&
        dateDiffDays(latest.date, today) <= V3_HARD_MEDIUM_WINDOW_DAYS &&
        qualifiesForHardUnlockV3(latest)
      ) {
        pattern.independentMediumTitles.add(titleKey);
      }

      skills.set(skillId, skill);
      patterns.set(patternId, pattern);
    }

    for (const skill of skills.values()) {
      skill.checked = skill.checkedTitles.size > 0;
      skill.independent = skill.independentTitles.size > 0;
    }

    const independentMediumSlugs = new Set();
    for (const [slug, latest] of lastAttemptByTitle.entries()) {
      if (
        latest.difficulty === "Medium" &&
        dateDiffDays(latest.date, today) <= V3_HARD_MEDIUM_WINDOW_DAYS &&
        qualifiesForHardUnlockV3(latest)
      ) {
        independentMediumSlugs.add(slug);
      }
    }

    for (const pattern of patterns.values()) {
      pattern.checked = pattern.checkedTitles.size > 0;
      pattern.independent = pattern.independentTitles.size > 0;
      const inCatalogMediumCount = catalogMediumsInPattern.get(pattern.id) ?? 99;
      const blind75SingleMediumOpen =
        scope === "blind75" &&
        inCatalogMediumCount === 1 &&
        pattern.independentMediumTitles.size >= 1 &&
        independentMediumSlugs.size >= 2;
      pattern.hardUnlocked =
        Boolean(pattern.patternKnown) &&
        (pattern.independentMediumTitles.size >= V2_HARD_MEDIUM_GATE || blind75SingleMediumOpen);
    }

    allAttemptsGlobalRaw.sort(compareAttemptsNewestFirst);
    scopedAttemptsRaw.sort(compareAttemptsNewestFirst);
    const allAttemptsGlobal = uniqueBy(allAttemptsGlobalRaw, (a) => (a.id ? JSON.stringify([a.titleKey, a.id]) : a));
    const recentAttempts = uniqueBy(scopedAttemptsRaw, (a) => (a.id ? JSON.stringify([a.titleKey, a.id]) : a));

    for (const a of recentAttempts.slice(0, 7)) {
      recentSkillCounts.set(a.skillId, (recentSkillCounts.get(a.skillId) || 0) + 1);
    }

    return {
      today,
      scope,
      skills,
      patterns,
      recentAttempts,
      allAttemptsGlobal,
      independentMediumSlugs,
      recentSkillCounts,
      fluentEasySkills: scope === "auto" ? skillsWithEasyFluency(allAttemptsGlobal, today) : new Set(),
      goalByKey: buildV3GoalMap(state, scopedProblems, catalog),
      skipCounts7d: buildRecentSkipCounts7d(state, lastAttemptByKey, { today, now }),
    };
  }

  function classifyV3Candidate(candidate, context) {
    const { evidence, today, now, includeFamiliarDeferred = false, catalog = [] } = context;
    const attempts = properAttempts(candidate.problem, { throughDate: today, throughTimestamp: now });
    const allAttempts = properAttempts(candidate.problem);
    const importedEntries = importedAttempts(candidate.problem, { throughDate: today });
    const importedOnly = attempts.length === 0 && importedEntries.length > 0;
    const experience = candidateExperience(candidate.problem, { throughDate: today, throughTimestamp: now });
    const lastAttempt = attempts.at(-1) || null;
    const prevAttempt = attempts.length >= 2 ? attempts[attempts.length - 2] : null;
    const lastAgeDays = lastAttempt ? dateDiffDays(lastAttempt.date, today) : null;
    const skill = evidence.skills.get(candidate.skillId) || createV2SkillEvidence(candidate.skillId, candidate.topic);
    const pattern = evidence.patterns.get(candidate.patternId) || createV2PatternEvidence(candidate.patternId, candidate.skillId);
    if (candidate.patternKnown) pattern.patternKnown = true;

    const hasFutureAttempts = attempts.length < allAttempts.length;
    const futureOnly = attempts.length === 0 && allAttempts.length > 0;
    const scheduledNextReview = eligibleNextReview(candidate, lastAttempt, hasFutureAttempts);
    const famTransition = calculateFamiliarityTransition(candidate.problem, { today, now });
    const activeFamiliarity = latestActiveFamiliarity(candidate.problem, { today, now });
    const familiarEligibleAgainAt = normalizeDate(activeFamiliarity?.eligibleAgainAt);
    const nextReview = includeFamiliarDeferred
      ? scheduledNextReview
      : maxDate(scheduledNextReview, familiarEligibleAgainAt);
    const due = Boolean(nextReview && nextReview <= today && attempts.length > 0);
    const daysOverdue = due ? Math.max(0, dateDiffDays(nextReview, today)) : 0;

    const needsRepair = Boolean(
      lastAttempt &&
      ["red", "yellow"].includes(lastAttempt.grade) &&
      (!scheduledNextReview || scheduledNextReview <= today),
    );

    const activeGoal =
      evidence.goalByKey.get(`id:${candidate.id}`) ||
      evidence.goalByKey.get(`slug:${candidate.slug}`) ||
      null;
    const goalDue = Boolean(
      activeGoal &&
      (!activeGoal.dueDate || activeGoal.dueDate <= today) &&
      (!lastAttempt || lastAttempt.date < today),
    );

    const unseen = attempts.length === 0;
    const patternGateOpen = (candidate.patternKnown && pattern.hardUnlocked) || Boolean(candidate.transferReady);
    const hardPlan = unseen && candidate.difficulty === "Hard" && !patternGateOpen
      ? findCatalogMatch(candidate.problem, catalog)
      : null;
    const learningPathReady = Boolean(hardPlan && hardLearningPaths?.isReady?.(candidateSlug(hardPlan), evidence.independentMediumSlugs));

    let taskType = "";
    if (needsRepair) {
      taskType = "repair";
    } else if (!unseen && (due || goalDue || (lastAgeDays != null && lastAgeDays >= V2_DELAYED_RETENTION_DAYS && lastAttempt?.grade === "green"))) {
      taskType = "retention";
    } else if (learningPathReady) {
      taskType = "learn";
    } else if (unseen && skill.independent) {
      taskType = "transfer";
    } else if (unseen) {
      taskType = "learn";
    }

    if (!taskType && includeFamiliarDeferred && activeFamiliarity) {
      taskType = "retention";
    }

    const lane = taskType === "repair"
      ? "repair"
      : taskType === "transfer"
        ? "transfer"
        : taskType === "learn"
          ? "learn"
          : taskType === "retention"
            ? "retention"
            : null;

    const hardLockedForAcquisition = candidate.difficulty === "Hard" &&
      ["learn", "transfer"].includes(lane) &&
      !patternGateOpen && !learningPathReady;
    const hardUnlocked = !hardLockedForAcquisition;

    // An active due goal unlocks a recall turn even before the SRS baseline due date arrives.
    const scheduledLater = Boolean(
      lastAttempt &&
      scheduledNextReview &&
      scheduledNextReview > today &&
      !goalDue,
    );
    const titleCooldown = exactTitleCooldown({ nextReview: scheduledLater ? scheduledNextReview : "" }, lastAttempt, { today, now });
    const missingTimeSameDay = lastAgeDays === 0 && !Number.isFinite(attemptOccurrenceTimestamp(lastAttempt));
    const cooldownReason = scheduledLater ? "scheduled-review-not-due"
      : missingTimeSameDay ? "same-title-cooldown" : titleCooldown.reason;
    const cooldownBlocked = Boolean(cooldownReason);
    const familiarityBlocked = Boolean(
      !includeFamiliarDeferred && familiarEligibleAgainAt && familiarEligibleAgainAt > today && !goalDue,
    );
    const available = Boolean(
      candidate.title && candidate.id && !hardLockedForAcquisition && !cooldownBlocked && !futureOnly,
    );
    const eligible = available && Boolean(taskType) && !familiarityBlocked;

    const recentSkillCount = evidence.recentSkillCounts.get(candidate.skillId) || 0;
    const skipCount7d = evidence.skipCounts7d.get(String(candidate.id)) || evidence.skipCounts7d.get(candidate.slug) || 0;
    const consecutiveRedRepair = Boolean(
      needsRepair &&
      lastAttempt?.grade === "red" &&
      prevAttempt?.grade === "red" &&
      lastAgeDays != null &&
      lastAgeDays <= 3,
    );

    const goalContext = goalDue && taskType === "retention"
      ? {
          id: activeGoal.id,
          goalType: activeGoal.goalType,
          targetTier: activeGoal.targetTier,
          targetComplexity: activeGoal.targetComplexity || "",
          techniqueHint: activeGoal.techniqueHint || "",
          dueDate: activeGoal.dueDate || "",
          attemptCount: Number(activeGoal.attemptCount || 0),
        }
      : null;

    const scoreComponents = {
      lane: lane === "repair" ? 400 : ["learn", "transfer"].includes(lane) ? 200 : lane === "retention" ? 100 : 0,
      warmRepair: lane === "repair" && lastAgeDays != null && lastAgeDays <= 7 ? 40 : 0,
      unresolvedSeverity: lane === "repair" && lastAttempt?.grade === "red" ? 8 : 0,
      repairFatigue: consecutiveRedRepair ? -15 : 0,
      staleness: due ? Math.min(10, Math.floor(daysOverdue / 14)) : 0,
      dueBase: due ? 12 : goalDue ? 8 : 0,
      underTested: Math.min(5, Math.max(0, 5 - pattern.checkedTitles.size)),
      transferTieBreak: lane === "transfer" ? 10 : 0,
      unstartedSkill: ["learn", "transfer"].includes(lane) && !skill.checked ? 8 : 0,
      recentSkillPenalty: ["learn", "transfer"].includes(lane) ? recentSkillCount * -8 : 0,
      curriculumPreference: evidence.scope === "auto" && unseen
        ? (CURRICULUM_LISTS.length - 1 - curriculumIndex(candidate)) * 6
        : 0,
      goalTypeBias: goalContext && !due
        ? goalContext.goalType === "stretch"
          ? -20
          : goalContext.goalType === "alternative"
            ? -5
            : 2
        : 0,
      skipSnooze: lane === "repair" && skipCount7d >= 2 ? -30 : 0,
      catalogPriority: targetPriority(candidate.catalogOrder),
      recentTitle: lane === "repair" ? 0 : recentTitlePenalty(candidate, evidence.recentAttempts, today),
    };

    const reasonCodes = v2ReasonCodes({
      lane,
      taskType,
      importedOnly,
      due,
      daysOverdue,
      recentWeakness: needsRepair,
      recentOptimizationGap: false,
      hardUnlocked,
      hardLockedForAcquisition,
      pattern,
    });
    if (needsRepair) reasonCodes.push("unresolved-result");
    if (learningPathReady) reasonCodes.push("hard-learning-path-ready");
    if (goalContext) reasonCodes.push(`goal-${goalContext.goalType}`);

    return {
      ...candidate,
      lane,
      taskType,
      goalContext,
      familiarityLimitReached: famTransition.familiarityLimitReached,
      eligible,
      due,
      daysOverdue,
      lastAttempt,
      lastAgeDays,
      importedOnly,
      experience,
      futureOnly,
      futureBlocked: futureOnly,
      unseen,
      coveredEasy: unseen && candidate.difficulty === "Easy" && evidence.fluentEasySkills.has(candidate.skillId),
      hardUnlocked,
      hardLockedForAcquisition,
      cooldownBlocked,
      cooldownReason,
      familiarityBlocked,
      familiarOverrideEligible: familiarityBlocked && available,
      familiarEligibleAgainAt,
      scoreComponents,
      score: Object.values(scoreComponents).reduce((sum, value) => sum + value, 0),
      reasonCodes,
      allAttemptsCount: allAttempts.length,
    };
  }

  function applyStruggleAdjustments(candidates) {
    const dueRepairCount = candidates.filter((candidate) => candidate.lane === "repair").length;
    if (dueRepairCount < 10) return;

    for (const c of candidates) {
      if (c.lane === "repair") {
        c.scoreComponents.easyBacklogBoost = c.difficulty === "Easy" ? 6 : c.difficulty === "Medium" ? 2 : 0;
        c.score += c.scoreComponents.easyBacklogBoost;
      } else if (["learn", "transfer"].includes(c.lane) && dueRepairCount >= 12) {
        c.scoreComponents.struggleEasyBias = c.difficulty === "Easy" ? 20 : c.difficulty === "Medium" ? 0 : -15;
        c.score += c.scoreComponents.struggleEasyBias;
      }
    }
  }

  function selectV3Candidate(candidates, evidence, input = {}) {
    const { today, recentAttempts, allAttemptsGlobal } = evidence;
    const repairs = candidates.filter((item) => item.lane === "repair").sort(compareV2Candidates);
    const recalls = candidates.filter((item) => item.lane === "retention").sort(compareV2Candidates);
    const freshes = candidates.filter((item) => item.lane === "transfer" || item.lane === "learn").sort(compareV2Candidates);
    const recentChecks = recentAttempts.filter((attempt) => attempt.practiceKind !== "first").slice(0, 2);
    const rotate = repairs.length && recalls.length && recentChecks.length === 2 && recentChecks.every((a) => a.practiceKind === "repair");
    const check = rotate ? recalls[0] : repairs[0] || recalls[0] || null;
    const standardFresh = freshes.find((item) => item.difficulty !== "Hard");
    const foundationFresh = evidence.scope === "auto" && allAttemptsGlobal.length === 0
      ? freshes.find((item) => item.difficulty !== "Hard" && curriculumIndex(item) === 0)
      : null;
    const fresh = foundationFresh || standardFresh || freshes[0] || null;

    // Two consecutive repair skips in this rotation can offer a recall or an unlocked non-Hard.
    if (input.afterConsecutiveRepairSkips && repairs.length && check === repairs[0] && (recalls.length || standardFresh)) {
      return { candidate: recalls[0] || standardFresh, reason: "skip-escape-rotation" };
    }
    if (!fresh) return { candidate: check, reason: rotate ? "recall-after-two-repairs" : "" };
    if (!check) return { candidate: fresh, reason: "" };

    const lastGlobal = allAttemptsGlobal[0] || null;
    if (lastGlobal) {
      const awayDays = dateDiffDays(lastGlobal.date, today);
      if (awayDays >= 7) {
        const gentleCheck = awayDays >= 14 && recalls.length ? recalls[0] : check;
        return { candidate: gentleCheck, reason: "return-after-break" };
      }
    }

    const recentFirsts = recentAttempts.filter((a) => a.practiceKind === "first").slice(0, 5);
    const weakFirstRate = recentFirsts.length >= 3
      ? recentFirsts.filter((a) => qualifiesAsIndependent(a)).length / recentFirsts.length
      : 1;
    const repeatStreak = repairs.length >= 12 && weakFirstRate < 0.30 ? 3 : 2;
    const lastRepeats = recentAttempts.slice(0, repeatStreak);
    if (fresh.difficulty !== "Hard" && lastRepeats.length === repeatStreak && lastRepeats.every((a) => a.practiceKind !== "first")) {
      return { candidate: fresh, reason: "coverage-after-two-repeats" };
    }

    const dueCheckCount = repairs.length + recalls.length;
    const maxFirst = dueCheckCount >= 10 ? 2 : 3;
    const trailingFirsts = recentAttempts.slice(0, maxFirst);
    if (trailingFirsts.length === maxFirst && trailingFirsts.every((a) => a.practiceKind === "first")) {
      return { candidate: check, reason: "due-check-after-three-first-attempts" };
    }

    const lastScoped = recentAttempts[0] || null;
    const recentMiss = repairs.find((item) => item.lastAgeDays != null && item.lastAgeDays <= V3_RECENT_MISS_WINDOW_DAYS);
    if (recentMiss && lastScoped?.practiceKind !== "repair") {
      return { candidate: recentMiss, reason: "recent-miss-due" };
    }

    if (fresh.coveredEasy) return { candidate: check, reason: "covered-easy-deferred" };

    if (fresh.difficulty === "Hard") {
      const warmChecks = recentAttempts.slice(0, 4);
      const readyForStretch = warmChecks.length === 4 &&
        warmChecks.every((attempt) => attempt.practiceKind !== "first" && qualifiesAsIndependent(attempt));
      const stretch = readyForStretch && freshes.find((item) => warmChecks.some((attempt) =>
        attempt.difficulty === "Medium" && dateDiffDays(attempt.date, today) <= V3_TOPIC_SPACING_DAYS &&
        (attempt.skillId === item.skillId || attempt.patternId === item.patternId ||
          hardLearningPaths?.hasFoundation?.(item.slug, attempt.titleKey))
      ));
      return stretch
        ? { candidate: stretch, reason: "hard-after-relevant-recall" }
        : { candidate: check, reason: "review-before-stretch" };
    }

    if (lastScoped && lastScoped.practiceKind !== "first") {
      return { candidate: check, reason: rotate ? "recall-after-two-repairs" : "complete-check-block" };
    }

    return { candidate: fresh, reason: "" };
  }

  function diversifyV3Selection(selection, candidates, evidence, skippedSkillId) {
    const winner = selection.candidate;
    if (!winner || winner.goalContext || ["recent-miss-due", "hard-after-relevant-recall"].includes(selection.reason)) {
      return selection;
    }

    const recent = evidence.allAttemptsGlobal.slice(0, 3)
      .filter((attempt) => dateDiffDays(attempt.date, evidence.today) <= V3_TOPIC_SPACING_DAYS);
    const topicHits = (item) => recent.filter((attempt) => attempt.skillId === item.skillId).length;
    const repeatsPattern = (item) => item.patternKnown &&
      recent.some((attempt) => item.patternId === attempt.patternId);
    const immediateRepeat = recent[0]?.skillId === winner.skillId || repeatsPattern(winner);
    const repeatedTopic = topicHits(winner) >= 2;
    if (!immediateRepeat && !repeatedTopic && winner.skillId !== skippedSkillId) return selection;

    const alternative = candidates.find((item) =>
      item.skillId !== winner.skillId && item.skillId !== skippedSkillId && !repeatsPattern(item) && topicHits(item) < 2 &&
      item.lane === winner.lane && item.difficulty === winner.difficulty &&
      item.due === winner.due && !item.goalContext &&
      item.lastAttempt?.grade === winner.lastAttempt?.grade &&
      item.score >= winner.score - 10 &&
      Math.abs(item.daysOverdue - winner.daysOverdue) <= V3_TOPIC_SPACING_DAYS
    );
    return alternative ? { ...selection, candidate: alternative, interleaved: true } : selection;
  }

  function adjustFreshEasyScores(candidates, scopedCandidates, evidence, input) {
    if (evidence.scope !== "auto") return;
    const findPick = (id) => scopedCandidates.find((candidate) => candidate.id === id || `planned-${candidate.slug}` === id);
    const feedbackSkill = input.tooEasyProblemId ? findPick(input.tooEasyProblemId)?.skillId : null;
    const rotations = Array.isArray(input.recentRotationProblemIds) ? input.recentRotationProblemIds.slice(-2).reverse() : [];
    const rotatedDifficulties = rotations.map((id) => findPick(id)?.difficulty);
    const completedDifficulties = evidence.allAttemptsGlobal.slice(0, 2)
      .filter((attempt) => attempt.date === evidence.today)
      .map((attempt) => qualifiesAsIndependent(attempt) ? attempt.difficulty : "");
    const recentDifficulties = [...rotatedDifficulties, ...completedDifficulties].slice(0, 2);
    const easyStreak = recentDifficulties.length === 2 && recentDifficulties.every((difficulty) => difficulty === "Easy");

    for (const candidate of candidates) {
      if (!candidate.unseen || candidate.difficulty !== "Easy") continue;
      const penalty = (easyStreak ? 16 : 0) + (feedbackSkill === candidate.skillId ? 24 : 0);
      if (!penalty) continue;
      candidate.scoreComponents.freshEasyAdjustment = -penalty;
      candidate.score -= penalty;
    }
  }

  function publicV3Reason(winner) {
    if (winner.goalContext) {
      const label = winner.goalContext.targetComplexity
        ? `Target: ${winner.goalContext.targetComplexity}. `
        : "";
      return `${label}You saved this follow-up goal for recall — reconstruct it from scratch.`;
    }
    return publicV22Reason(winner.taskType);
  }

  // Which problems a pinned id may name. One the user chose in Library can be any of them, due or not.
  function pinnedPoolFor(input, considered, candidates) {
    if (input.chosenByUser) {
      return considered.map((candidate) => (candidate.taskType ? candidate
        : { ...candidate, taskType: "retention", lane: "retention", v4Lane: "long", reasonCodes: [...(candidate.reasonCodes || []), "chosen-by-user"] }));
    }
    return input.resumingAttempt ? considered.filter((candidate) => candidate.taskType) : candidates;
  }

  function findPinnedCandidate(candidates, pinnedProblemId, version, today) {
    if (!pinnedProblemId) return null;
    const plannedSlug = pinnedProblemId.startsWith("planned-") ? pinnedProblemId.slice("planned-".length) : "";
    return candidates.find((candidate) => (
      String(candidate.id) === pinnedProblemId ||
      String(candidate.slug) === pinnedProblemId ||
      (plannedSlug && String(candidate.slug) === plannedSlug) ||
      buildRecommendationIdFor(version, today, candidate) === pinnedProblemId
    )) || null;
  }

  function recommendNextRepV3(input = {}) {
    const state = normalizeState(input.state);
    const { today, now } = resolveClock(input);
    const studyListScope = v3StudyScope(state, input.studyListScope);
    const catalog = filterCatalogByStudyScope(input.catalog, studyListScope);
    const scopedProblems = filterProblemsByStudyScope(state.problems, studyListScope, catalog);
    const evidence = deriveV3Evidence(state, { today, now, catalog: input.catalog, studyListScope });
    const excluded = buildExcludedSet(input);
    const includeFamiliarDeferred = Boolean(input.includeFamiliarDeferred);
    const scopedCandidates = buildCandidates(scopedProblems, catalog, studyListScope);
    const considered = scopedCandidates
      .filter((candidate) => !excluded.has(String(candidate.id)) && !excluded.has(String(candidate.slug)))
      .map((candidate) => classifyV3Candidate(candidate, {
        evidence,
        today,
        now,
        includeFamiliarDeferred,
        catalog,
      }));
    applyStruggleAdjustments(considered);
    adjustFreshEasyScores(considered, scopedCandidates, evidence, input);

    const candidates = considered
      .filter((candidate) => candidate.eligible)
      .sort(compareV2Candidates);

    const pinnedProblemId = String(input.pinnedProblemId || input.pinnedRecommendationId || "");
    const pinnedCandidates = pinnedPoolFor(input, considered, candidates);
    const pinnedWinner = findPinnedCandidate(pinnedCandidates, pinnedProblemId, V3_ALGORITHM_VERSION, today);

    // Keep covered Easy titles as a fallback when the other options would require a new Hard.
    const priorityCandidates = candidates.some((candidate) => candidate.unseen &&
      !candidate.coveredEasy && candidate.difficulty !== "Hard")
      ? candidates.filter((candidate) => !candidate.coveredEasy)
      : candidates;
    const skippedSkillId = input.rotateAwayFromProblemId
      ? scopedCandidates.find((candidate) => candidate.id === input.rotateAwayFromProblemId)?.skillId
      : undefined;
    const selection = pinnedWinner ? { candidate: pinnedWinner, reason: "" }
      : diversifyV3Selection(selectV3Candidate(priorityCandidates, evidence, input), priorityCandidates, evidence, skippedSkillId);
    const winner = selection.candidate || candidates[0] || null;

    if (!winner) {
      const reasonCodes = ["no-eligible-candidate"];
      if (considered.length === 0) reasonCodes.push("no-candidates-after-exclusions");
      if (considered.some((candidate) => candidate.futureBlocked)) reasonCodes.push("future-history-only");
      if (considered.some((candidate) => candidate.cooldownBlocked)) reasonCodes.push("exact-title-cooldown");
      if (considered.some((candidate) => candidate.hardLockedForAcquisition)) reasonCodes.push("hard-acquisition-gated");
      const familiarDeferred = considered.filter((candidate) => candidate.familiarityBlocked);
      if (familiarDeferred.length > 0 && familiarDeferred.length === considered.length) {
        reasonCodes.push("all-candidates-familiar-deferred");
      } else if (familiarDeferred.length > 0) {
        reasonCodes.push("familiarity-deferred");
      }
      if (familiarDeferred.some((candidate) => candidate.familiarOverrideEligible)) {
        reasonCodes.push("familiar-review-available");
      }
      return {
        algorithmVersion: V3_ALGORITHM_VERSION,
        public: null,
        private: {
          taskType: null,
          lane: null,
          reasonCodes,
          rationale: "No candidate fits the current study scope, cooldown, or exclusion set.",
          consideredCount: considered.length,
          earliestFamiliarEligibleAt: familiarDeferred
            .map((candidate) => candidate.familiarEligibleAgainAt)
            .filter(Boolean)
            .sort()[0] || "",
          evidence: summarizeV2Evidence(evidence),
        },
      };
    }

    const recommendationId = buildRecommendationIdFor(V3_ALGORITHM_VERSION, today, winner);
    const ranked = winner !== candidates[0]
      ? [winner, ...candidates.filter((candidate) => candidate !== winner)]
      : candidates;

    return {
      algorithmVersion: V3_ALGORITHM_VERSION,
      public: {
        recommendationId,
        problemId: winner.id,
        title: winner.title,
        url: winner.url,
        difficulty: winner.difficulty,
        familiarityLimitReached: Boolean(winner.familiarityLimitReached),
        ...(studyListScope === "auto" ? { curriculumList: CURRICULUM_LISTS[curriculumIndex(winner)] } : {}),
        ...(winner.goalContext
          ? {
              goalTarget: {
                id: winner.goalContext.id,
                goalType: winner.goalContext.goalType,
                targetTier: winner.goalContext.targetTier,
                targetComplexity: winner.goalContext.targetComplexity,
              },
            }
          : {}),
        publicReason: publicV3Reason(winner),
        evidenceStatus: winner.goalContext
          ? "Approach upgrade goal is ready for recall."
          : publicEvidenceStatusFor(winner.taskType),
      },
      private: {
        recommendationId,
        taskType: winner.taskType,
        lane: winner.lane,
        experience: winner.experience,
        primarySkillIds: [winner.skillId],
        patternId: winner.patternId,
        goalContext: winner.goalContext || null,
        reasonCodes: [
          ...winner.reasonCodes,
          ...(selection.reason ? [selection.reason] : []),
          ...(selection.interleaved ? ["interleaved-topic"] : []),
          ...(!pinnedWinner && priorityCandidates.length < candidates.length ? ["covered-easy-deferred"] : []),
        ],
        score: winner.score,
        scoreComponents: winner.scoreComponents,
        rationale: winner.lane === "repair" && winner.lastAttempt
          ? `The ${winner.lastAttempt.grade} result on ${winner.lastAttempt.date} is ready for another attempt.`
          : privateRationaleFor(winner),
        consideredCount: candidates.length,
        hardUnlocked: winner.hardUnlocked,
        hardLockedForAcquisition: winner.hardLockedForAcquisition,
        rankedCandidates: ranked.slice(0, 12).map(toV2PrivateTrace),
        evidence: summarizeV2Evidence(evidence),
      },
    };
  }

  // ---------------------------------------------------------------------------
  // readiness-v4.0: schedule topics (patterns), not titles.
  // - Fresh: an unseen problem in the topic that is most overdue for practice.
  // - Drill: building-block problems come back on their exact-title schedule.
  // - Repair: a missed (red/yellow) problem is redone once it is due.
  // - Long checks use the same schedule in Practice, Library and the plan summary.
  // Eligibility (cooldowns, Hard gate, familiarity, future rows) is shared with v3.
  // ---------------------------------------------------------------------------
  // Where a miss goes next, from the learner's "what went wrong" answer (old answers included).
  // A code bug redoes the same problem soon. So does not working out the exact steps, but only if the
  // learner has never solved it without reading a solution. Every other reason (including old and unknown
  // answers such as "recognition", "explanation" or none) goes to a similar problem first.
  const V4_CODE_BLOCKERS = new Set(["implementation", "syntax-api", "edge-cases"]);
  const V4_TIME_BLOCKERS = new Set(["time", "time-management"]);
  // A solve after reading a solution is like a red here: the learner has yet to write it on their own.
  function v4PlanStepsRoute(attempt) {
    const readSolution = ["solution", "editorial"].includes(attempt.assistance);
    return attempt.grade === "red" || readSolution ? "redo" : "sibling";
  }
  // A green with a brute-force solution is treated as "Had an approach, but it was wrong or too slow".
  function v4IsBruteForce(attempt) {
    return attempt?.grade === "green" && attempt.solutionQuality === "brute-force";
  }

  function v4IsMemoryCheck(attempt) {
    return attempt?.taskType === V4_MEMORY_CHECK;
  }

  function v4IsCleanSolve(attempt) {
    return qualifiesAsIndependent(attempt) && !v4IsBruteForce(attempt);
  }

  // The part of an own solve that was hard, as answered in Reflect. Small slips don't count.
  const V4_HARD_PARTS = new Set(["hard-approach", "hard-steps", "hard-code"]);

  // When an own solve that was hard or slow brings a similar new problem (a miss always does):
  //   hard, slow   "always", "recurring" (the technique also gave trouble on another problem lately),
  //                "prefer" (lean towards the technique when its topic comes up anyway) or "never"
  //   chain        whether trouble on a follow-up can bring another follow-up when it was solved alone
  //   gap          how many new problems from other topics come first
  //   share        the most follow-ups among the last six new problems (null: no limit)
  //                A follow-up held back by gap or share isn't lost: it waits for a turn or for a new
  //                problem with its technique, which is preferred when the topic comes up anyway.
  //   missesExempt misses ignore gap and share
  //   missesFirst  an own solve waits while a miss in another topic does
  //   keepLevel    while a follow-up waits, its topic keeps the difficulty it asked for
  //   stepDown     after this many missed new problems in a row, the topic's next one is easier, and its
  //                Hards wait until a new problem there is solved alone (null: never)
  const V4_FOLLOW_UPS = Object.freeze({ hard: "recurring", slow: "always", chain: false, gap: 0, share: 1 / 3, missesExempt: false, missesFirst: false, keepLevel: false, stepDown: null });
  // What production uses today: only a miss or a slow solve brings a similar problem, without a limit.
  const V4_RELEASED_FOLLOW_UPS = Object.freeze({ ...V4_FOLLOW_UPS, hard: "never", chain: true, share: null });
  const V4_HARD_LEVEL = 3; // from here a topic's Hards come before its Easies
  const V4_RECURRING_DAYS = 60;
  const V4_SHARE_WINDOW = 6;

  // What the next new problem in the topic should follow up on. A slow or hard solve isn't a miss,
  // but it can bring a similar problem too.
  function v4MissRoute(attempt) {
    if (v4IsBruteForce(attempt) || attempt?.solvedSlowly) return "sibling";
    if (v4IsCleanSolve(attempt || {}) && V4_HARD_PARTS.has(attempt.friction)) return "sibling";
    if (!attempt || !["red", "yellow"].includes(attempt.grade)) return "";
    const blocker = String(attempt.blocker || "");
    if (V4_CODE_BLOCKERS.has(blocker)) return "redo";
    if (V4_TIME_BLOCKERS.has(blocker)) return "time";
    if (blocker === "plan-steps") return v4PlanStepsRoute(attempt);
    return "sibling";
  }

  function problemKindFor(candidate) {
    return problemKinds?.kindFor ? problemKinds.kindFor(candidate.slug) : "pattern";
  }

  function v4TroubleKind(attempt) {
    if (!v4IsCleanSolve(attempt)) return "miss";
    if (attempt.solvedSlowly) return "slow";
    return V4_HARD_PARTS.has(attempt.friction) ? "hard" : "";
  }

  // A topic's stage sets when it returns; its level sets how hard its next new problem is. Both go up
  // after a clean first solve. Any miss lowers the stage, but only a missed new Easy or Medium lowers
  // the level: a missed Hard, review or memory check doesn't show that Mediums are out of reach.
  // Once a Medium or Hard was solved cleanly in the topic, going back to Easies takes two misses in a row.
  function v4UpdateLevel(topic, attempt) {
    if (attempt.practiceKind !== "first") return;
    if (v4IsCleanSolve(attempt)) {
      topic.level = Math.min(V4_TOPIC_INTERVALS.length - 1, topic.level + 1);
      topic.newMissBefore = false;
      if (attempt.difficulty !== "Easy") topic.solvedMedium = true;
      return;
    }
    if (v4IsMemoryCheck(attempt) || attempt.difficulty === "Hard") return;
    const floor = topic.solvedMedium && !topic.newMissBefore ? Math.min(1, topic.level) : 0;
    topic.level = Math.max(floor, topic.level - 1);
    topic.newMissBefore = true;
  }

  function v4TopicStates(evidence, today, rules = V4_FOLLOW_UPS) {
    const topics = new Map();
    const trouble = []; // earlier attempts that weren't a plain clean solve
    const freshLog = []; // new problems in order, and whether each was a follow-up
    const techniqueOf = (attempt) => {
      const pattern = evidence.transferBySlug?.get(attempt.titleKey);
      return pattern && pattern.source !== "topic" ? `${attempt.skillId}:${pattern.id}` : "";
    };
    const chronological = [...evidence.allAttemptsGlobal].sort(compareAttemptsChronologically);
    for (const attempt of chronological) {
      if (!attempt.skillId || dateDiffDays(attempt.date, today) < 0) continue;
      const topic = topics.get(attempt.skillId) || { stage: 0, level: 0, freshCount: 0, lastActivity: "" };
      const memoryCheck = v4IsMemoryCheck(attempt);
      if (attempt.practiceKind === "first") {
        if (!memoryCheck) topic.freshCount += 1;
        topic.stage = v4IsCleanSolve(attempt)
          ? Math.min(V4_TOPIC_INTERVALS.length - 1, topic.stage + 1)
          : Math.max(0, topic.stage - 1);
      } else if (!v4IsCleanSolve(attempt)) {
        topic.stage = Math.max(0, topic.stage - 1);
      }
      v4UpdateLevel(topic, attempt);
      topic.lastActivity = maxDate(topic.lastActivity, attempt.date);
      const kind = v4TroubleKind(attempt);
      const technique = techniqueOf(attempt);
      const isFresh = attempt.practiceKind === "first" && !memoryCheck;
      // A follow-up held back by a limit stays until a new problem uses its technique.
      const stillHeld = isFresh && topic.pendingMiss?.ready === false && technique !== topic.pendingMiss.technique;
      const wasFollowUp = isFresh && Boolean(topic.pendingMiss?.ready);
      if (isFresh) {
        freshLog.push({ skillId: attempt.skillId, followUp: wasFollowUp });
        topic.lean = null;
        topic.missRun = kind === "miss" ? (topic.missRun || 0) + 1 : 0;
        topic.stepDownFrom = rules.stepDown && topic.missRun >= rules.stepDown ? attempt.difficulty : "";
      }
      const rule = kind === "miss" ? "always" : kind ? rules[kind] : "never";
      const recurring = Boolean(technique) && trouble.some((item) => item.technique === technique && item.titleKey !== attempt.titleKey &&
        dateDiffDays(item.date, attempt.date) <= V4_RECURRING_DAYS);
      if (kind && technique) trouble.push({ technique, titleKey: attempt.titleKey, date: attempt.date });
      const wanted = (rule === "always" || (rule === "recurring" && recurring)) && (rules.chain || kind === "miss" || !wasFollowUp);
      if (rule === "prefer") topic.lean = { titleKey: attempt.titleKey, difficulty: attempt.difficulty };
      // A missed approach or time waits for a new problem in this topic; reviews of other
      // problems in between don't clear it.
      const route = v4MissRoute(attempt);
      if ((route === "sibling" || route === "time") && wanted) {
        topic.pendingMiss = { route, kind, date: attempt.date, difficulty: attempt.difficulty, titleKey: attempt.titleKey, technique, position: freshLog.length };
      } else if ((isFresh && !stillHeld) ||
        (topic.pendingMiss && attempt.titleKey === topic.pendingMiss.titleKey && v4IsCleanSolve(attempt))) {
        // Cleared by a new problem in the topic, or by solving the missed problem itself cleanly.
        topic.pendingMiss = null;
      }
      topics.set(attempt.skillId, topic);
      v4ReleaseFollowUps(topics, freshLog, rules);
    }
    for (const topic of topics.values()) {
      if (topic.pendingMiss && !topic.pendingMiss.ready) {
        topic.heldFollowUp = topic.pendingMiss;
        topic.keepLevel = rules.keepLevel ? topic.pendingMiss.difficulty : "";
        topic.pendingMiss = null;
      }
      topic.interval = V4_TOPIC_INTERVALS[topic.stage];
      topic.dueDate = addDaysDate(topic.lastActivity, topic.interval);
      if (topic.pendingMiss) {
        // A missed approach brings a sibling problem in this topic within 2 days; running out of time, the next day.
        const followUp = addDaysDate(topic.pendingMiss.date, topic.pendingMiss.route === "time" ? 1 : 2);
        if (followUp < topic.dueDate) {
          topic.dueDate = followUp;
          topic.interval = Math.max(1, dateDiffDays(topic.lastActivity, followUp));
        }
      }
      topic.overdueRatio = dateDiffDays(topic.dueDate, today) / topic.interval;
      topic.stable = topic.stage >= V4_STABLE_TOPIC_STAGE;
    }
    return topics;
  }

  // A follow-up waits until enough unrelated new problems came first and the recent mix has room for it.
  function v4ReleaseFollowUps(topics, freshLog, rules) {
    const recent = freshLog.slice(1 - V4_SHARE_WINDOW).filter((item) => item.followUp).length;
    const room = rules.share == null || (recent + 1) / V4_SHARE_WINDOW <= rules.share + 1e-9;
    const missWaits = rules.missesFirst && [...topics.values()].some((topic) => topic.pendingMiss?.kind === "miss");
    for (const [skillId, topic] of topics) {
      const pending = topic.pendingMiss;
      if (!pending) continue;
      if (missWaits && pending.kind !== "miss") {
        pending.ready = false;
        continue;
      }
      const unrelated = freshLog.slice(pending.position).filter((item) => item.skillId !== skillId).length;
      pending.ready = (rules.missesExempt && pending.kind === "miss") || (unrelated >= rules.gap && room);
    }
  }

  function v4PreferredDifficulties(level) {
    if (level <= 0) return ["Easy", "Medium", "Hard"];
    if (level < V4_HARD_LEVEL) return ["Medium", "Easy", "Hard"];
    return ["Medium", "Hard", "Easy"];
  }

  // A stable 0..55 day offset per problem, so the launch backlog lands a few checks per week.
  function v4SpreadOffset(problem = {}, spreadDays = V4_LAUNCH_SPREAD_DAYS) {
    const key = String(problem.titleSlug || problem.slug || problem.title || problem.id || "");
    let hash = 0;
    for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    return hash % Math.max(1, Math.round(spreadDays));
  }

  function v4LongCheckDays(rung) {
    if (rung < V4_LONG_CHECK_DAYS.length) return V4_LONG_CHECK_DAYS[Math.max(0, rung)];
    return V4_LONG_CHECK_DAYS.at(-1) * 2 ** (rung - V4_LONG_CHECK_DAYS.length + 1);
  }

  // Replay long check-ins only from a drill's first qualifying recovery. Earlier
  // redos belong to the short schedule, even years later when replaying history.
  //   clean first solve      -> check-ins at 2 months, 4 months, 8 months, then doubling
  //                             (an Easy solved cleanly every time, drills aside, is retired)
  //   solved alone, slowly   -> the same gap again, or 2 months for a first solve
  //   miss (code bug, or exact steps when it was not solved without a solution)
  //                          -> redo in 1 day (red) or 3 days (yellow); one clean redo clears it
  //   miss (any other reason)-> the original returns once, ~21 days after the miss
  //   miss on a long check   -> once cleared, the ladder resumes one rung lower
  function v4ProblemSchedule(problem, today, { launchDate = V4_LAUNCH_DATE, spreadDays = V4_LAUNCH_SPREAD_DAYS } = {}) {
    const attempts = properAttempts(problem, { throughDate: today });
    if (!attempts.length) return null;
    const isDrill = problemKindFor({ slug: candidateSlug(problem) || problem.id }) === "drill";
    const recovery = isDrill ? v4Recovery(attempts) : null;
    // v4ReviewPlan handles active drill retries. Exclude them from the launch backlog too.
    if (recovery?.pending) return null;
    let phase = "none";
    let rung = 0;
    let resumeRung = 0;
    let lastClean = "";
    let miss = null;

    for (const attempt of recovery?.clearedAt != null ? attempts.slice(recovery.clearedAt) : attempts) {
      // A green with help is not a clean solve, so it is scheduled like a miss.
      const isMiss = !v4IsCleanSolve(attempt);
      const softMiss = isMiss && attempt.grade === "green";
      if (softMiss && phase === "missed" && miss?.soft) {
        // A second solve in a row with help or brute force: solved, but not cleanly. Move it to the
        // long-check ladder instead of returning every 3 weeks forever.
        phase = "ladder";
        rung = resumeRung;
        lastClean = attempt.date;
        continue;
      }
      if (isMiss) {
        resumeRung = phase === "ladder" ? Math.max(0, rung - 1) : phase === "missed" ? resumeRung : 0;
        phase = "missed";
        miss = { date: attempt.date, grade: attempt.grade, route: v4MissRoute(attempt), soft: softMiss };
        continue;
      }
      if (phase === "none") {
        phase = "ladder";
        // An old solve that still holds up has already lasted longer than the first gap.
        rung = v4IsMemoryCheck(attempt) && !attempt.solvedSlowly ? 1 : 0;
        lastClean = attempt.date;
      } else if (phase === "ladder") {
        // A check done well before it was due keeps the current gap instead of moving up.
        // So does a slow one.
        if (!attempt.solvedSlowly && dateDiffDays(lastClean, attempt.date) >= v4LongCheckDays(rung) / 2) rung += 1;
        lastClean = attempt.date;
      } else {
        phase = "ladder";
        rung = resumeRung;
        lastClean = attempt.date;
      }
    }
    // An Easy solved cleanly every time isn't worth a full re-solve later; it only returns if its
    // topic runs out of new problems.
    if (phase === "ladder" && !isDrill && normalizeDifficulty(problem.difficulty) === "Easy" &&
        attempts.every((attempt) => v4IsCleanSolve(attempt) && !attempt.solvedSlowly)) {
      return { lane: "long", taskType: "retention", interval: 0, dueDate: "2099-12-31", rung, spread: false, retired: true };
    }
    if (phase === "ladder") {
      const interval = v4LongCheckDays(rung);
      let dueDate = addDaysDate(lastClean, interval);
      const spread = Boolean(launchDate && dueDate < launchDate);
      if (spread) dueDate = addDaysDate(launchDate, v4SpreadOffset(problem, spreadDays));
      return { lane: "long", taskType: "retention", interval, dueDate, rung, spread };
    }
    if (phase === "missed") {
      // A clean solve after the miss always moves the problem to the ladder, so here it hasn't happened yet.
      const interval = miss.route === "redo" ? (miss.grade === "red" ? 1 : 3) : V4_DEEP_REDO_DAYS;
      return { lane: "repair", taskType: "repair", interval, dueDate: addDaysDate(miss.date, interval), route: miss.route };
    }
    return null;
  }

  // Keep the stored stage history intact for drills and older policies. All v4
  // consumers resolve the effective date, including deferrals, from this plan.
  function v4ReviewPlan(candidate, today, options) {
    const { problem } = candidate;
    const stubborn = v4IsStubborn(problem, today);
    const drill = problemKindFor(candidate) === "drill" && v4HasStruggled(problem, today);
    let schedule;
    if (stubborn || drill) {
      const last = candidate.lastAttempt;
      // Some legacy histories only stored a date on the attempt. Without
      // either date, v3 admits a miss immediately and a clean solve after 45 days.
      const dueDate = eligibleNextReview(problem, last, candidate.hasFutureAttempts) ||
        (last?.grade === "green" ? addDaysDate(last.date, V2_DELAYED_RETENTION_DAYS) : last?.date);
      schedule = { lane: stubborn ? "stubborn" : "drill", dueDate };
    } else {
      schedule = v4ProblemSchedule(problem, today, options);
    }
    const familiarUntil = candidate.familiarEligibleAgainAt;
    if (candidate.familiarityBlocked && familiarUntil > today) {
      return { ...schedule, deferredUntil: familiarUntil, dueDate: maxDate(schedule?.dueDate, familiarUntil) };
    }
    return schedule;
  }

  function classifyV4Candidate(candidate, topics, today, { launchDate = V4_LAUNCH_DATE, spreadDays = V4_LAUNCH_SPREAD_DAYS, now = "" } = {}) {
    const kind = problemKindFor(candidate);
    const next = { ...candidate, kind, scoreComponents: { ...candidate.scoreComponents } };
    const stubborn = v4IsStubborn(candidate.problem, today);
    next.stubborn = stubborn;
    // Drills with no uncleared miss follow the same long checks as any clean solve.
    const followsProblemSchedule = kind !== "drill" || !v4HasStruggled(candidate.problem, today);
    if (followsProblemSchedule && !stubborn && !candidate.unseen && !candidate.goalContext && !candidate.futureOnly) {
      const schedule = v4ReviewPlan(candidate, today, { launchDate, spreadDays });
      next.v4Schedule = schedule;
      if (!schedule) {
        next.eligible = false;
        next.v4Excluded = "no-clean-or-missed-result";
        return next;
      }
      const daysOverdue = dateDiffDays(schedule.dueDate, today);
      // Never the same problem within 24 hours or on the same day, whatever the old SRS date says.
      const lastAt = candidate.lastAttempt ? attemptOccurrenceTimestamp(candidate.lastAttempt) : NaN;
      const nowAt = timestampValue(now);
      const within24h = Number.isFinite(lastAt) && Number.isFinite(nowAt) && nowAt - lastAt >= 0 &&
        nowAt - lastAt < EXACT_TITLE_COOLDOWN_HOURS * 3600000;
      next.eligible = daysOverdue >= 0 && !within24h && candidate.lastAgeDays !== 0 && !candidate.familiarityBlocked && Boolean(candidate.title && candidate.id);
      next.v4DueDate = schedule.dueDate;
      if (!next.eligible) {
        next.v4Excluded = daysOverdue < 0 ? "not-due" : "blocked";
        return next;
      }
      next.taskType = schedule.taskType;
      next.lane = schedule.taskType;
      next.due = true;
      next.daysOverdue = daysOverdue;
      next.v4Lane = schedule.lane;
      next.v4Interval = schedule.interval;
      next.overdueRatio = daysOverdue / schedule.interval;
      return next;
    }
    if (candidate.lane === "retention") {
      const stage = Math.max(0, Math.min(V4_DRILL_INTERVALS.length - 1, Number(candidate.problem?.stage) || 0));
      next.v4Lane = kind === "drill" ? "drill" : stubborn ? "stubborn" : "goal";
      next.v4Interval = V4_DRILL_INTERVALS[stage];
      if (next.v4Lane === "goal" && candidate.goalContext) {
        // A saved goal is as overdue as its own due date, not the old SRS date.
        const goalDue = candidate.goalContext.dueDate || candidate.lastAttempt?.date || today;
        next.daysOverdue = Math.max(Number(candidate.daysOverdue) || 0, dateDiffDays(goalDue, today));
        next.v4Interval = 7;
      }
      next.overdueRatio = next.daysOverdue / next.v4Interval;
    } else if (candidate.lane === "repair") {
      const stage = Math.max(0, Math.min(V4_DRILL_INTERVALS.length - 1, Number(candidate.problem?.stage) || 0));
      next.v4Lane = "repair";
      next.v4Interval = V4_DRILL_INTERVALS[stage];
      next.overdueRatio = candidate.daysOverdue / V4_DRILL_INTERVALS[stage];
    } else if (candidate.lane === "learn" || candidate.lane === "transfer") {
      const topic = topics.get(candidate.skillId);
      next.v4Lane = "fresh";
      next.topicStage = topic?.stage ?? 0;
      next.topicStarted = Boolean(topic);
      next.overdueRatio = topic ? topic.overdueRatio : 0;
    } else {
      next.v4Lane = null;
    }
    return next;
  }

  // A due topic with no new problems left brings back its longest-untouched solved problem.
  // With anyTopic, topics that aren't due yet can too, so Practice isn't left empty.
  function v4RecycleForExhaustedTopics(considered, candidates, topics, today, anyTopic = false) {
    const withFresh = new Set(candidates.filter((item) => item.v4Lane === "fresh").map((item) => item.skillId));
    const scheduled = new Set(candidates.map((item) => String(item.id)));
    const extra = [];
    for (const [skillId, topic] of topics) {
      if (withFresh.has(skillId) || (topic.overdueRatio < 0 && !anyTopic)) continue;
      const pool = considered
        .filter((item) => item.skillId === skillId && !item.unseen && !scheduled.has(String(item.id)))
        .filter((item) => !item.familiarityBlocked && !item.futureOnly && item.title && item.id)
        .filter((item) => item.lastAttempt && dateDiffDays(item.lastAttempt.date, today) >= V4_RECYCLE_MIN_AGE_DAYS)
        .filter((item) => v4IsCleanSolve(item.lastAttempt) && !item.stubborn)
        .filter((item) => item.kind !== "drill" || !v4HasStruggled(item.problem, today))
        .sort((a, b) => a.lastAttempt.date.localeCompare(b.lastAttempt.date) || compareV2Candidates(a, b));
      if (!pool.length) continue;
      extra.push({
        ...pool[0],
        eligible: true,
        taskType: "retention",
        lane: "retention",
        v4Lane: "fresh",
        v4Recycled: true,
        topicStage: topic.stage,
        topicStarted: true,
        overdueRatio: topic.overdueRatio,
      });
    }
    return extra;
  }

  // Full LeetCode catalog (Dec 2026): problems outside every study list are overflow. The study
  // list in scope stays the core path; a topic only gets an overflow problem (most liked first)
  // once it has no new list problems left. Overflow problems you've started are reviewed like any other.
  function v4Catalogs(inputCatalog, scope) {
    const all = Array.isArray(inputCatalog) ? inputCatalog : [];
    const core = filterCatalogByStudyScope(all, scope).filter((plan) => !plan?.extended);
    const overflow = all.filter((plan) => plan?.extended);
    return { core, overflow, catalog: overflow.length ? [...core, ...overflow] : core };
  }

  function v4ScopedProblems(problems, scope, core, overflow) {
    const inScope = filterProblemsByStudyScope(problems, scope, core);
    if (!overflow.length) return inScope;
    const kept = new Set(inScope);
    return (Array.isArray(problems) ? problems : []).filter((problem) => kept.has(problem) || findCatalogMatch(problem, overflow));
  }

  // A new problem outside the study lists needs a reviewed record, and only open scopes use them.
  // A pick that is already on screen stays available, so an update never swaps it.
  // openOutsidePicks keeps the earlier rule, where any outside problem can follow a finished topic.
  function v4CanOfferOverflow(plan, scope, pinnedSlug, openOutsidePicks) {
    if (openOutsidePicks || (pinnedSlug && candidateSlug(plan) === pinnedSlug)) return true;
    return (scope === "auto" || scope === "all") && Boolean(catalogReview?.canRecommend(plan));
  }

  // Overflow picks go most liked first, so only the top few unstarted problems per topic and
  // difficulty need scoring; started ones always stay (they come in through your own problems).
  const V4_OVERFLOW_POOL_PER_BUCKET = 12;
  // Cap each import exposure rank separately, so higher-ranked repeats can't hide unseen titles
  // or less-recent repeats before the fresh-pick tie-break has a chance to compare them.
  // The title of a started rep always stays, whatever changed the ranking since.
  function v4OverflowPool(overflow, problems, excluded = new Set(), hasPremium = false, repeatRank = null, keepSlug = "") {
    if (!overflow.length) return overflow;
    const started = new Set((problems || []).map((problem) => candidateSlug(problem)));
    const counts = new Map();
    return overflow
      .filter((plan) => hasPremium || !plan.premium)
      .filter((plan) => !started.has(candidateSlug(plan)) && !excluded.has(candidateSlug(plan)) && !excluded.has(`planned-${candidateSlug(plan)}`))
      .sort((a, b) => (Number(a.popularityRank) || 1e9) - (Number(b.popularityRank) || 1e9))
      .filter((plan) => {
        const slug = candidateSlug(plan);
        const key = `${plan.topic}|${normalizeDifficulty(plan.difficulty)}|${repeatRank?.get(slug) || 0}`;
        const count = counts.get(key) || 0;
        counts.set(key, count + 1);
        return count < V4_OVERFLOW_POOL_PER_BUCKET || slug === keepSlug;
      });
  }

  function v4MarkOverflow(candidates, overflow) {
    if (!overflow.length) return candidates;
    const overflowSlugs = new Set(overflow.map((plan) => candidateSlug(plan)));
    for (const candidate of candidates) {
      if (overflowSlugs.has(candidate.slug) && !CURRICULUM_LISTS.some((list) => candidate.listMemberships?.includes(list))) candidate.v4Overflow = true;
    }
    return candidates;
  }

  // Settings > "I have LeetCode Premium". Off (the default): Practice leaves out every premium
  // problem, new ones and reviews of ones you've practiced (owner decision, Dec 2026). Their history
  // is kept; turning the switch back on brings their reviews back.
  function v4HasPremium(state) {
    return state?.trainingProfile?.leetcodePremium === true;
  }

  function v4PremiumSlugs(catalog) {
    return new Set((catalog || []).filter((plan) => plan?.premium).map((plan) => candidateSlug(plan)));
  }

  function v4DropLockedPremium(candidates, catalog, hasPremium) {
    if (hasPremium) return candidates;
    const premiumSlugs = v4PremiumSlugs(catalog);
    if (!premiumSlugs.size) return candidates;
    return candidates.filter((item) => !premiumSlugs.has(item.slug));
  }

  // New overflow problems only for topics with no core problems left. An import can also use up one
  // level of a topic: someone who solved every Medium there gets other Mediums, never extra Hards.
  // Core problems the topic isn't ready for, or that the picker avoids, don't hold back easier ones:
  // - Only Hards left: other Easies and Mediums come first until the topic reaches the Hard level.
  // - No Easy left except warm-ups: other Easies come in once the topic needs an Easy, because of
  //   misses or because the learner asked for something easier. Opening a topic stays on the list.
  function v4DropUnneededOverflow(candidates, accepted, topics, askedEasier) {
    const core = candidates.filter((item) => item.v4Lane === "fresh" && !item.v4Overflow);
    const coreTopics = new Set(core.map((item) => item.skillId));
    const level = (item) => `${item.skillId}|${item.difficulty}`;
    const unseen = core.filter((item) => !accepted.has(item.slug));
    const unseenLevels = new Set(unseen.map(level));
    const unseenTopics = new Set(unseen.map((item) => item.skillId));
    const belowHard = new Set(unseen.filter((item) => item.difficulty !== "Hard").map((item) => item.skillId));
    const realEasies = new Set(unseen.filter((item) => item.difficulty === "Easy" && item.kind !== "basic").map((item) => item.skillId));
    const solvedLevels = new Set(core.filter((item) => accepted.has(item.slug)).map(level));
    const needed = (item) => {
      const { skillId, difficulty } = item;
      if (!coreTopics.has(skillId)) return true;
      if (difficulty === "Hard") return false;
      const topic = topics.get(skillId);
      if (!unseenTopics.has(skillId) || (solvedLevels.has(level(item)) && !unseenLevels.has(level(item)))) return true;
      if (!belowHard.has(skillId) && (topic?.level ?? 0) < V4_HARD_LEVEL) return true;
      return difficulty === "Easy" && !realEasies.has(skillId) && (topic?.level === 0 || askedEasier.has(skillId));
    };
    return candidates.filter((item) => item.v4Lane !== "fresh" || !item.v4Overflow || needed(item));
  }

  // Eligibility and long-check replay must agree on the same recovery attempt.
  // Only a red or yellow resets the clock. An assisted green cannot clear it.
  function v4Recovery(attempts) {
    let misses = 0;
    let lastMissDate = "";
    let clearedAt = null;
    for (const [index, attempt] of attempts.entries()) {
      if (attempt.grade === "red" || attempt.grade === "yellow") {
        misses += 1;
        lastMissDate = attempt.date;
        clearedAt = null;
      } else if (lastMissDate && clearedAt === null && v4IsCleanSolve(attempt) &&
          dateDiffDays(lastMissDate, attempt.date) >= V4_STUBBORN_SPACING_DAYS) {
        clearedAt = index;
      }
    }
    return { misses, clearedAt, pending: misses > 0 && clearedAt === null };
  }

  function v4HasStruggled(problem = {}, today = "") {
    return v4Recovery(properAttempts(problem, { throughDate: today })).pending;
  }

  function v4IsStubborn(problem = {}, today = "") {
    const recovery = v4Recovery(properAttempts(problem, { throughDate: today }));
    return recovery.pending && recovery.misses >= V4_STUBBORN_MISSES;
  }

  function v4LastRepKinds(evidence, count) {
    // Count every rep. recentAttempts leaves out problems outside the study list, which would
    // freeze the balance between reviews and new problems for anyone practicing them.
    return evidence.allAttemptsGlobal.slice(0, count).map((attempt) => {
      if (v4IsMemoryCheck(attempt)) return "memory";
      if (attempt.practiceKind === "first") return "fresh";
      return attempt.practiceKind === "recall"
        ? "drill"
        : "repair";
    });
  }

  // A scan describes exposure. Never turn a submission into a grade, mastery,
  // technique evidence, or a due date. Same-day overlap needs no timer or ID.
  function v4ImportExposure(input = {}) {
    const { today, now } = resolveClock(input);
    const state = normalizeState(input.state);
    const profiles = Object.create(null);
    const acceptedDates = Object.create(null);
    const summary = { covered: 0, unclear: 0, newer: 0, external: 0 };
    const history = state.leetcodeImportHistory;
    if (!Array.isArray(history) || !history.length) return { profiles, summary, acceptedDates };

    const graded = new Map();
    const gradedAt = new Map();
    for (const problem of state.problems) {
      const slug = candidateSlug(problem);
      for (const attempt of properAttempts(problem, { throughDate: today, throughTimestamp: now })) {
        if (attempt.date > (graded.get(slug) || "")) graded.set(slug, attempt.date);
        const at = attemptOccurrenceTimestamp(attempt);
        if (at > (gradedAt.get(slug) || 0)) gradedAt.set(slug, at);
      }
    }
    for (const entry of history) {
      if (!entry?.slug) continue;
      const slug = candidateSlug({ slug: entry.slug });
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) continue;
      // A date without a time can be off by up to two days: time zones, plus "days ago" rounding.
      // Close to a grade, it may be the rep that was already logged, so don't call it new.
      function statusFor(date, at) {
        const grade = graded.get(slug);
        if (!grade) return "external";
        if (date <= grade || (at && timestampValue(at) <= gradedAt.get(slug))) return "covered";
        return !at && dateDiffDays(grade, date) <= 2 ? "unclear" : "newer";
      }
      function observe(date, accepted, at = "") {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today || !normalizeDate(date)) return;
        if (accepted === true && date > (acceptedDates[slug] || "")) acceptedDates[slug] = date;
        const previous = profiles[slug];
        const status = statusFor(date, at);
        const verdict = typeof accepted === "boolean" ? accepted : null;
        if (previous && date < previous.lastDate && (status !== "newer" || previous.status === "newer")) return;
        // Keep a date known to follow the grade over a later one that might not.
        if (previous?.status === "newer" && status !== "newer") return;
        if (!previous || date > previous.lastDate || (status === "newer" && previous.status !== "newer")) {
          profiles[slug] = { status, lastDate: date, accepted: verdict };
        } else if (verdict === true || previous.accepted === null) {
          previous.accepted = verdict;
        }
      }
      const rows = Array.isArray(entry.submissions) ? entry.submissions : [];
      const priorProfile = profiles[slug];
      const futureDays = new Set();
      for (const row of rows) {
        if (row?.at && timestampValue(row.at) > timestampValue(now)) {
          futureDays.add(row.date);
          continue;
        }
        observe(row?.date, row?.result === "Accepted" || row?.accepted, row?.at);
      }
      for (const day of Array.isArray(entry.activity) ? entry.activity : []) {
        if (!futureDays.has(day?.date)) observe(day?.date, day?.accepted);
      }
      // A partial summary can add a missing day. A complete identified list has
      // no additional submission for a conflicting summary to describe.
      const fullTimedList = entry.coverage === "complete" && rows.length > 0 &&
        rows.length === entry.reportedSubmissions && rows.every((row) => row?.id && timestampValue(row.at));
      if (!fullTimedList && !rows.some((row) => row?.date === entry.lastSubmitted)) observe(entry.lastSubmitted, entry.lastAccepted);
      // Fully timed records can cross local calendar days when scans come from
      // different devices. Keep the acceptance dates above independent of the
      // latest outcome, and retain the existing precedence of status buckets.
      const times = rows.map((row) => timestampValue(row?.at));
      const exact = !priorProfile && entry.coverage === "complete" && rows.length > 0 &&
        rows.length === entry.reportedSubmissions && !(entry.activity || []).length && !(entry.sessions || []).length &&
        rows.some((row) => row.date === entry.lastSubmitted) &&
        rows.every((row, i) => times[i] && times[i] <= timestampValue(now) &&
          normalizeDate(row.date) && row.date <= today) && new Set(times).size === rows.length;
      if (exact) {
        const latest = rows[times.indexOf(Math.max(...times))];
        const status = statusFor(latest.date, latest.at);
        if (profiles[slug]?.status === status) {
          const verdict = latest.result === "Accepted" ? true : latest.accepted;
          profiles[slug] = { status, lastDate: latest.date, accepted: typeof verdict === "boolean" ? verdict : null };
        }
      }
    }
    for (const profile of Object.values(profiles)) summary[profile.status]++;
    return { profiles, summary, acceptedDates };
  }

  // QA policy. Any accepted submission counts once per title, however old it is and whatever came
  // before or after it. This only suggests where an ungraded topic starts and which titles are
  // repeats. It never unlocks a Hard, advances a topic stage or schedules a review.
  function v4FreshExposure(input, scopedCatalog, hasPremium, today) {
    const { profiles, acceptedDates } = v4ImportExposure(input);
    const state = normalizeState(input.state);
    const { now } = resolveClock(input);
    const allPlans = Array.isArray(input.catalog) ? input.catalog : [];
    const repeatRank = new Map();
    for (const slug of Object.keys(profiles)) {
      if (profiles[slug].status !== "external") continue;
      const justTried = dateDiffDays(profiles[slug].lastDate, today) < V4_IMPORT_POLICY.justTriedDays;
      if (!acceptedDates[slug]) {
        if (justTried) repeatRank.set(slug, 1);
      } else {
        const recent = dateDiffDays(acceptedDates[slug], today) <= V4_IMPORT_POLICY.recentDays;
        repeatRank.set(slug, justTried ? 4 : recent ? 3 : 2);
      }
    }

    // A grade hands its topic to the tracker, even if the graded title is outside the study list.
    const gradedSkills = new Set();
    for (const problem of state.problems) {
      if (!properAttempts(problem, { throughDate: today, throughTimestamp: now }).length) continue;
      gradedSkills.add(skillIdFor(findCatalogMatch(problem, allPlans)?.topic || problem.topic));
    }
    // Only curated titles inform the starting difficulty. Extended topic and difficulty labels
    // haven't been audited for this yet.
    const counts = new Map();
    const countFor = (topic) => {
      const skill = skillIdFor(topic);
      if (!counts.has(skill)) counts.set(skill, { mediums: 0, recent: 0, recentMedium: false, easies: 0, acceptedEasies: 0 });
      return counts.get(skill);
    };
    const counted = new Set();
    for (const plan of allPlans) {
      const slug = candidateSlug(plan);
      if (plan.extended || !acceptedDates[slug] || counted.has(slug)) continue;
      counted.add(slug);
      const count = countFor(plan.topic);
      const mediumOrHarder = plan.difficulty === "Medium" || plan.difficulty === "Hard";
      if (mediumOrHarder) count.mediums += 1;
      if (dateDiffDays(acceptedDates[slug], today) > V4_IMPORT_POLICY.recentDays) continue;
      count.recent += 1;
      count.recentMedium ||= mediumOrHarder;
    }
    for (const plan of scopedCatalog) {
      if (plan.extended || plan.difficulty !== "Easy" || (plan.premium && !hasPremium)) continue;
      const count = countFor(plan.topic);
      count.easies += 1;
      if (acceptedDates[candidateSlug(plan)]) count.acceptedEasies += 1;
    }
    const mediumStart = new Map();
    for (const [skill, count] of counts) {
      if (gradedSkills.has(skill)) continue;
      const rule = count.mediums >= V4_IMPORT_POLICY.mediumsAnyAge ? "accepted-mediums"
        : count.recentMedium && count.recent >= V4_IMPORT_POLICY.recentProblems ? "recent-acceptances"
        : count.easies >= V4_IMPORT_POLICY.minEasies && count.acceptedEasies === count.easies ? "easies-accepted" : "";
      if (rule) mediumStart.set(skill, rule);
    }
    return { repeatRank, mediumStart, profiles, acceptedDates };
  }

  // "Too hard" on Choose another, or "Too hard" / "Too time-consuming" on a saved rep, makes the next
  // new problem in that topic one level easier. It lasts until a new problem there is logged; a skip also wears off after 24 hours.
  // Returns skill id -> difficulty of the problem that was too much.
  function v4TopicsToEase(evidence, skips, feedbackPick) {
    const topics = new Map();
    const lastFresh = new Map();
    const add = (skillId, difficulty) => {
      const current = topics.get(skillId);
      if (!current || DIFFICULTY_RANK[difficulty] < DIFFICULTY_RANK[current]) topics.set(skillId, difficulty);
    };
    for (const attempt of [...evidence.allAttemptsGlobal].sort(compareAttemptsChronologically)) {
      if (attempt.practiceKind === "first" && !v4IsMemoryCheck(attempt)) {
        topics.delete(attempt.skillId);
        lastFresh.set(attempt.skillId, attempt);
      }
      const reasons = attempt.pickFeedback?.rating === "bad" ? attempt.pickFeedback.reasons || [] : [];
      if (!reasons.includes("too-easy") && (reasons.includes("too-hard") || reasons.includes("too-time-consuming"))) {
        add(attempt.skillId, attempt.difficulty);
      }
    }
    for (const skip of skips) {
      const pick = feedbackPick(skip.problemId);
      if (!pick) continue;
      const fresh = lastFresh.get(pick.skillId);
      const freshAt = fresh ? attemptOccurrenceTimestamp(fresh) : NaN;
      const answered = fresh && (Number.isFinite(freshAt) ? freshAt > skip.at : fresh.date > skip.date);
      if (!answered) add(pick.skillId, normalizeDifficulty(pick.difficulty));
    }
    return topics;
  }

  // "Too hard" skips on Choose another in the last 24 hours that weren't restored.
  function v4TooHardSkips(state, today, now) {
    return (Array.isArray(state.practiceTelemetry) ? state.practiceTelemetry : [])
      .filter((event) => event?.kind === "choose-another" && !event.restoredAt && Array.isArray(event.skipReasons) &&
        event.skipReasons.includes("too-hard") && !event.skipReasons.includes("too-easy"))
      .map((event) => ({
        problemId: String(event.problemId || ""),
        date: normalizeDate(event.date || event.occurredAt),
        at: timestampValue(event.occurredAt),
      }))
      .filter((skip) => skip.problemId && skip.date && skip.date <= today && !(skip.at > timestampValue(now)))
      .filter((skip) => Number.isFinite(skip.at) && Number.isFinite(timestampValue(now))
        ? timestampValue(now) - skip.at < V4_TOO_HARD_REST_HOURS * 3600000
        : skip.date === today);
  }

  // The pick right after "Too hard" or "Too time-consuming". Too hard: an Easy in the
  // same topic, then anything easier there, then an easier problem in any topic. Too time-consuming: a smaller time box and never a
  // higher difficulty, so a review can follow a new problem. With nothing like that ready, stay at or
  // below the same difficulty.
  function v4EasePool(pool, tooHard, tooLong) {
    const skipped = tooHard || tooLong;
    if (!skipped) return { pool, reason: "" };
    const rank = DIFFICULTY_RANK[skipped.difficulty];
    const first = (...options) => options.find((items) => items.length);
    const notHarder = pool.filter((item) => DIFFICULTY_RANK[item.difficulty] <= rank);
    if (tooHard) {
      const easier = pool.filter((item) => DIFFICULTY_RANK[item.difficulty] < rank);
      const inTopic = (items) => items.filter((item) => item.skillId === skipped.skillId);
      const easies = (items) => items.filter((item) => item.difficulty === "Easy");
      if (easier.length) {
        return { pool: first(easies(inTopic(easier)), inTopic(easier), easies(easier), easier), reason: "easier-after-too-hard" };
      }
      return { pool: first(inTopic(notHarder), notHarder, pool) || pool, reason: "no-easier-available" };
    }
    const shorter = notHarder.filter((item) => timeBoxFor(item.difficulty, item.taskType) < timeBoxFor(skipped.difficulty, skipped.taskType));
    if (shorter.length) return { pool: shorter, reason: "shorter-after-too-long" };
    return { pool: first(notHarder, pool) || pool, reason: "no-shorter-available" };
  }

  // Topics where a new user said they can solve a Medium without help. This only sets where an
  // ungraded topic starts: it never unlocks a Hard, counts as practice or schedules a review.
  function v4SelfRatedTopics(state) {
    const topics = state.trainingProfile?.setup?.mediumTopics;
    return new Set(Array.isArray(topics) ? topics.filter((topic) => typeof topic === "string").map(skillIdFor) : []);
  }

  function pickV4Fresh(freshes, topics, evidence, tooEasy, exposure, easeTopics, selfRated) {
    if (!freshes.length) return { candidate: null, reason: "" };
    const byTopic = new Map();
    for (const item of freshes) {
      if (!byTopic.has(item.skillId)) byTopic.set(item.skillId, []);
      byTopic.get(item.skillId).push(item);
    }
    const lastSkill = evidence.allAttemptsGlobal[0]?.skillId || "";
    const started = [...byTopic.keys()].filter((id) => topics.has(id));
    const unstarted = [...byTopic.keys()].filter((id) => !topics.has(id));
    // Only shaky topics that still have new problems hold back a new topic; a shaky topic with
    // nothing new left (or outside the current scope) can't be worked on through new problems.
    const topicsWithNew = new Set(freshes.filter((item) => !item.v4Recycled).map((item) => item.skillId));
    const unstableCount = [...topics.entries()]
      .filter(([id, topic]) => !topic.stable && topicsWithNew.has(id) && topic.freshCount < V4_TOPIC_TRIAL_PROBLEMS).length;
    const due = started
      .filter((id) => topics.get(id).overdueRatio >= 0)
      .sort((a, b) => topics.get(b).overdueRatio - topics.get(a).overdueRatio);
    // Interleave once a topic is stable: avoid the same topic twice in a row when another is due.
    if (due.length > 1 && due[0] === lastSkill && topics.get(lastSkill).stable) due.push(due.shift());
    const firstCatalogOrder = (id) => Math.min(...byTopic.get(id).map((item) => curriculumIndex(item) * 10000 + item.catalogOrder));
    // A topic the import has used up opens after topics that still have an unseen Easy or Medium.
    const usedUp = (id) => Number(Boolean(exposure) && !byTopic.get(id).some((item) =>
      item.difficulty !== "Hard" && !item.v4Recycled && (exposure.repeatRank.get(item.slug) || 0) < 2));
    unstarted.sort((a, b) => usedUp(a) - usedUp(b) || firstCatalogOrder(a) - firstCatalogOrder(b));

    let topicId = "";
    let reason = "";
    const canOpen = unstarted.length && unstableCount < V4_MAX_UNSTABLE_TOPICS;
    const topDue = due.length ? topics.get(due[0]) : null;
    // Breadth before depth: open a new topic before returning to a due topic that is already
    // steady or has no new problems left, unless that topic is waiting on a follow-up after a miss.
    const deferDue = canOpen && topDue && !topDue.pendingMiss && (topDue.stable || !topicsWithNew.has(due[0]));
    if (due.length && !deferDue) {
      topicId = due[0];
      reason = "topic-due";
    } else if (canOpen) {
      topicId = unstarted[0];
      reason = "open-new-topic";
    } else if (started.length) {
      topicId = started.sort((a, b) => topics.get(b).overdueRatio - topics.get(a).overdueRatio)[0];
      reason = "topic-closest-to-due";
    } else {
      topicId = unstarted[0];
      reason = "open-new-topic";
    }

    // A first grade, including a miss at stage zero, replaces the import
    // difficulty estimate for this topic only.
    const mediumRule = !topics.has(topicId) && byTopic.get(topicId).some((item) => item.difficulty === "Medium" && !item.v4Recycled)
      ? exposure?.mediumStart.get(topicId) || (selfRated?.has(topicId) ? "self-rated" : "") : "";
    const topicLevel = topics.get(topicId)?.level ?? (mediumRule ? 1 : 0);
    const pendingMiss = topics.get(topicId)?.pendingMiss || null;
    const harderThan = { Easy: ["Medium", "Hard", "Easy"], Medium: ["Hard", "Medium", "Easy"], Hard: ["Hard", "Medium", "Easy"] };
    const easierThan = { Easy: ["Easy", "Medium", "Hard"], Medium: ["Easy", "Medium", "Hard"], Hard: ["Medium", "Easy", "Hard"] };
    const easing = tooEasy ? "" : easeTopics?.get(topicId) || "";
    const preferred = tooEasy && tooEasy.skillId === topicId && harderThan[tooEasy.difficulty]
      ? harderThan[tooEasy.difficulty]
      : easing
      ? easierThan[easing]
      : pendingMiss
      ? [pendingMiss.difficulty, ...(pendingMiss.route === "time" ? [] : pendingMiss.difficulty === "Hard" ? ["Medium", "Easy"] : ["Easy", "Medium"]), ...v4PreferredDifficulties(topicLevel)]
          .filter((value, index, list) => value && list.indexOf(value) === index)
      : topics.get(topicId)?.keepLevel
      ? [...new Set([topics.get(topicId).keepLevel, "Easy", "Medium", "Hard"])]
      : v4PreferredDifficulties(topicLevel);
    if (pendingMiss && reason === "topic-due") reason = pendingMiss.route === "time" ? "same-topic-after-time" : "sibling-after-miss";
    const pool = byTopic.get(topicId);
    // Prefer the closest technique within the eligible topic. A requested
    // difficulty change wins; don't jump to Hard just to force a match.
    // A lean only chooses among equally suitable problems, so it may not find a match.
    const held = topics.get(topicId)?.heldFollowUp;
    const source = pendingMiss?.route === "sibling" ? pendingMiss : pendingMiss ? null
      : held?.route === "sibling" ? held : topics.get(topicId)?.lean;
    const wanted = source && !tooEasy ? evidence.transferBySlug.get(source.titleKey) : null;
    // Skip a match tried on LeetCode in the last week. It would only test short-term memory.
    const justTried = (item) => [1, 4].includes(exposure?.repeatRank.get(item.slug));
    const matches = wanted && wanted.source !== "topic"
      ? pool.filter((item) => item.transferPattern?.id === wanted.id && !justTried(item) && (easing
          ? item.difficulty === preferred[0]
          : pendingMiss ? item.difficulty === source.difficulty || item.difficulty === "Medium" && source.difficulty === "Hard"
          : item.difficulty === preferred[0]))
      : [];
    const nonBasic = (matches.length ? matches : pool).filter((item) => item.kind !== "basic");
    const fallback = matches.length ? matches : pool;
    const repeatRank = (item) => exposure?.repeatRank.get(item.slug) || 0;
    // Decide the topic and difficulty before avoiding repeats. Removing recent
    // titles up front can accidentally leave a learner with only Hards.
    // A warm-up counts when the learner asked for something easier and nothing else is.
    const options = nonBasic.length && !(easing && !nonBasic.some((item) => item.difficulty === preferred[0])) ? nonBasic : fallback;
    const target = preferred.find((level) => options.some((item) => item.difficulty === level));
    let peers = exposure ? options.filter((item) => item.difficulty === target) : options.slice();
    if (exposure && peers.length && peers.every((item) => repeatRank(item) > 0)) {
      peers = fallback.filter((item) => item.difficulty === target);
    }
    const byCurriculum = (a, b) =>
      preferred.indexOf(a.difficulty) - preferred.indexOf(b.difficulty) ||
      Number(a.kind === "basic") - Number(b.kind === "basic") ||
      curriculumIndex(a) - curriculumIndex(b) ||
      a.catalogOrder - b.catalogOrder ||
      a.slug.localeCompare(b.slug);
    const ordered = peers.sort(byCurriculum);
    const candidate = ordered.slice().sort((a, b) =>
      preferred.indexOf(a.difficulty) - preferred.indexOf(b.difficulty) ||
      repeatRank(a) - repeatRank(b) || byCurriculum(a, b))[0] || null;
    const importReasons = [];
    if (mediumRule === "self-rated" && !tooEasy && candidate?.difficulty === "Medium") {
      importReasons.push("self-rated-medium");
    } else if (mediumRule && !tooEasy && candidate?.difficulty === "Medium") {
      importReasons.push("import-medium-assessment", `import-start-${mediumRule}`);
    }
    if (candidate && repeatRank(candidate) >= 2) importReasons.push("import-accepted-repeat");
    else if (candidate && candidate !== ordered[0] && repeatRank(ordered[0]) >= 2) importReasons.push("import-accepted-avoided");
    if (easing && candidate && DIFFICULTY_RANK[candidate.difficulty] < DIFFICULTY_RANK[easing]) importReasons.push("topic-eased");
    return { candidate, reason, matchedPattern: matches.length > 0, importReasons };
  }

  // The next old LeetCode solve to check, or null. Oldest first, one topic at a time. Only the redo
  // creates a grade; the import itself still never does. A check takes a review's turn, so new
  // problems keep their share.
  function pickV4MemoryCheck({ input, exposure, evidence, catalog, selection, excluded, pinnedSlug, toCandidate, today }) {
    const reps = evidence.allAttemptsGlobal; // newest first
    const lastCheck = reps.findIndex(v4IsMemoryCheck);
    const sinceCheck = lastCheck < 0 ? reps.length : lastCheck;
    if (sinceCheck < V4_MEMORY_CHECK_EVERY - 1 || v4LastRepKinds(evidence, 1)[0] !== "fresh") return null;

    const { profiles, acceptedDates } = exposure;
    const waiting = catalog.filter((plan) => {
      const slug = candidateSlug(plan);
      const profile = profiles[slug];
      if (profile?.status !== "external" || !acceptedDates[slug]) return false;
      if (dateDiffDays(profile.lastDate, today) < V4_MEMORY_CHECK_MIN_AGE_DAYS) return false;
      const difficulty = normalizeDifficulty(plan.difficulty);
      const kind = problemKindFor({ slug });
      return (difficulty === "Medium" && kind !== "basic") || (difficulty === "Easy" && kind === "drill");
    });
    if (!waiting.length) return null;
    if (pinnedSlug) {
      // Keep a check that is already on screen or started, so its grade is still saved as one.
      const plan = waiting.find((item) => candidateSlug(item) === pinnedSlug);
      return plan ? toCandidate(plan) : null;
    }
    // Asking for something else, or skipping a check, shouldn't bring up another old problem.
    if (input.tooEasyProblemId || input.tooHardProblemId || input.tooLongProblemId ||
      input.rotateAwayFromProblemId || input.afterConsecutiveRepairSkips) return null;
    if (waiting.some((plan) => excluded.has(candidateSlug(plan)))) return null;
    if (selection.reason === "return-after-break-drill") return null;

    // Due misses go first, but only up to twice the gap: a long list of them must not shut checks out.
    if (["repair", "stubborn", "drill"].includes(selection.candidate?.v4Lane) && sinceCheck < 2 * V4_MEMORY_CHECK_EVERY - 1) return null;

    const topicChecks = new Map(); // skill id -> { last, results }, newest first
    reps.forEach((attempt, index) => {
      if (!v4IsMemoryCheck(attempt)) return;
      const topic = topicChecks.get(attempt.skillId) || { last: index, results: [] };
      topic.results.push(v4IsCleanSolve(attempt));
      topicChecks.set(attempt.skillId, topic);
    });
    const rests = (skillId) => {
      const latest = (topicChecks.get(skillId)?.results || []).slice(0, V4_MEMORY_CHECK_TOPIC_REST);
      return latest.length === V4_MEMORY_CHECK_TOPIC_REST && latest.every(Boolean);
    };
    const lastChecked = (skillId) => topicChecks.get(skillId)?.last ?? Infinity;
    const lastDate = (plan) => profiles[candidateSlug(plan)].lastDate;
    const queue = waiting
      .map((plan) => ({ plan, skillId: skillIdFor(plan.topic) }))
      .filter((item) => !rests(item.skillId))
      .sort((a, b) => {
        const gapA = lastChecked(a.skillId);
        const gapB = lastChecked(b.skillId);
        if (gapA !== gapB) return gapA > gapB ? -1 : 1;
        return lastDate(a.plan).localeCompare(lastDate(b.plan)) || candidateSlug(a.plan).localeCompare(candidateSlug(b.plan));
      });
    for (const { plan } of queue) {
      const candidate = toCandidate(plan);
      if (candidate) return candidate;
    }
    return null;
  }

  // A quick redo after a code bug (due 1-3 days after the miss) goes first; it only comes from a
  // recent miss and is served once, so it can't hold the rest back for long.
  function v4IsQuickRedo(item) {
    return item.v4Lane === "repair" && item.v4Schedule?.route === "redo" && Number(item.v4Interval) <= 3;
  }

  function v4QueueOrder(a, b) {
    // Misses (redos and stubborn problems) go ahead of check-ins and drills, unless the other is
    // 2+ months later than the miss; within each group, most days late first.
    const isMiss = (item) => item.v4Lane === "repair" || item.v4Lane === "stubborn" || Boolean(item.stubborn);
    const key = (item) => (Number(item.daysOverdue) || 0) + (isMiss(item) ? V4_MISS_PRIORITY_DAYS : 0);
    return Number(v4IsQuickRedo(b)) - Number(v4IsQuickRedo(a)) || (key(b) - key(a));
  }

  function selectV4Candidate(candidates, evidence, topics, tooEasy, exposure, easeTopics, selfRated) {
    const byRisk = (a, b) => b.overdueRatio - a.overdueRatio || compareV2Candidates(a, b);
    const repairs = candidates.filter((item) => item.v4Lane === "repair").sort(byRisk);
    const drills = candidates.filter((item) => item.v4Lane === "drill" || item.v4Lane === "stubborn").sort(byRisk);
    const longChecks = candidates.filter((item) => item.v4Lane === "long" || item.v4Lane === "goal")
      .sort((a, b) => b.daysOverdue - a.daysOverdue || byRisk(a, b));
    const freshes = candidates.filter((item) => item.v4Lane === "fresh");
    const recent = v4LastRepKinds(evidence, 2);
    const checks = [...repairs, ...drills, ...longChecks].sort((a, b) => v4QueueOrder(a, b) || byRisk(a, b));
    // A solved problem brought back for a topic with nothing new left waits while real reviews are due.
    const fresh = pickV4Fresh(checks.length ? freshes.filter((item) => !item.v4Recycled) : freshes, topics, evidence, tooEasy, exposure, easeTopics, selfRated);

    const lastGlobal = evidence.allAttemptsGlobal[0] || null;
    const dueDrills = [...repairs, ...drills, ...longChecks].filter((item) => item.kind === "drill").sort(byRisk);
    if (lastGlobal && dateDiffDays(lastGlobal.date, evidence.today) >= V4_BREAK_DAYS && dueDrills.length) {
      return { candidate: dueDrills[0], reason: "return-after-break-drill" };
    }
    // Fresh-first: at most one check (repair or drill) in a row while a fresh problem is available.
    // Checks alternate between repairs and drills so neither queue starves the other.
    // With a large check backlog, allow two checks in a row before the next fresh problem.
    // Two reviews in a row only when many misses are waiting; check-ins and drills don't count,
    // so a wave of check-ins can't crowd out new problems.
    // A stubborn drill sits in the drill lane but is still a miss.
    const missesWaiting = [...repairs, ...drills].filter((item) => item.v4Lane === "repair" || item.v4Lane === "stubborn" || item.stubborn).length;
    // Check-ins only force two in a row once many are well overdue, so a learner who rarely
    // misses doesn't fall far behind on them.
    const lateCheckIns = longChecks.filter((item) => item.v4Lane === "long" && Number(item.daysOverdue) >= V4_LATE_CHECK_IN_DAYS).length;
    const maxChecksInRow = missesWaiting >= V4_CHECK_BACKLOG_LIMIT || lateCheckIns >= V4_CHECK_BACKLOG_LIMIT ? 2 : 1;
    const checksInRow = recent.findIndex((kind) => kind === "fresh");
    const trailingChecks = checksInRow < 0 ? recent.length : checksInRow;
    if (fresh.candidate && trailingChecks >= maxChecksInRow) return fresh;
    // Repairs, drills, stubborn problems, long checks and goals share one queue: quick code redos
    // first, then misses, then the rest; a check-in 2+ months later than a miss still goes first.
    if (checks.length) return { candidate: checks[0], reason: `${checks[0].v4Lane}-due` };
    if (fresh.candidate) return fresh;
    return { candidate: null, reason: "" };
  }

  // Each started problem's v4 due date, the same one Auto uses: problem id -> { dueDate, lane, retired }.
  function v4DueDates(input = {}) {
    const state = normalizeState(input.state);
    const { today, now } = resolveClock(input);
    const studyListScope = v3StudyScope(state, input.studyListScope);
    const { core, overflow } = v4Catalogs(input.catalog, studyListScope);
    const scopedProblems = v4ScopedProblems(state.problems, studyListScope, core, overflow);
    const launchDate = input.v4LaunchDate ?? V4_LAUNCH_DATE;
    const started = scopedProblems.filter((problem) => properAttempts(problem, { throughDate: today }).length);
    const overdueAtLaunch = launchDate
      ? started.filter((problem) => v4ProblemSchedule(problem, launchDate < today ? launchDate : today, { launchDate })?.spread).length
      : 0;
    const spreadDays = Math.max(V4_LAUNCH_SPREAD_DAYS, Math.ceil(overdueAtLaunch / 1.5));
    const out = {};
    const goals = buildV3GoalMap(state);
    const lockedPremium = v4HasPremium(state) ? new Set() : v4PremiumSlugs(input.catalog);
    for (const problem of scopedProblems) {
      const slug = candidateSlug(problem);
      if (lockedPremium.has(slug)) continue;
      const familiarEligibleAgainAt = normalizeDate(latestActiveFamiliarity(problem, { today, now })?.eligibleAgainAt);
      const goal = goals.get(`id:${problem.id}`) || goals.get(`slug:${slug}`);
      const goalDue = goal && (!goal.dueDate || goal.dueDate <= today);
      const attempts = properAttempts(problem, { throughDate: today, throughTimestamp: now });
      const last = attempts.at(-1);
      const schedule = v4ReviewPlan({
        problem, slug, familiarEligibleAgainAt,
        lastAttempt: last, hasFutureAttempts: attempts.length < properAttempts(problem).length,
        familiarityBlocked: !goalDue && familiarEligibleAgainAt > today,
      }, today, { launchDate, spreadDays });
      if (!schedule) continue;
      if (!last) {
        if (schedule.deferredUntil) out[problem.id] = { ...schedule, lane: "familiar" };
        continue;
      }
      const goalDate = goal && (goal.dueDate || today);
      const goalFirst = goalDate && (!schedule.dueDate || goalDate < schedule.dueDate);
      const dueDate = goalFirst ? goalDate : schedule.dueDate;
      const coolingDown = last.date === today || exactTitleCooldown({}, last, { today, now }).blocked;
      out[problem.id] = {
        dueDate, lane: goalFirst ? "goal" : schedule.lane,
        retired: !goalFirst && Boolean(schedule.retired),
        ...(!goalFirst && schedule.deferredUntil ? { deferredUntil: schedule.deferredUntil } : {}),
        ...(coolingDown && dueDate <= today ? { coolingDown: true } : {}),
      };
    }
    return out;
  }

  // Project at the learner's recent pace, assuming clean reviews. New misses add work.
  function v4PlanSummary(input = {}) {
    const state = normalizeState(input.state);
    const { today } = resolveClock(input);
    const studyListScope = v3StudyScope(state, input.studyListScope);
    const { core, overflow } = v4Catalogs(input.catalog, studyListScope);
    const scopedProblems = v4ScopedProblems(state.problems, studyListScope, core, overflow);
    const launchDate = input.v4LaunchDate ?? V4_LAUNCH_DATE;
    const started = scopedProblems.filter((problem) => properAttempts(problem, { throughDate: today }).length);
    // A very short history says too little to project from; the caller shows a general example instead.
    const minProblems = input.minProblems ?? 15;
    if (!started.length || started.length < minProblems) return null;
    const overdueAtLaunch = launchDate
      ? started.filter((problem) => v4ProblemSchedule(problem, launchDate < today ? launchDate : today, { launchDate })?.spread).length
      : 0;
    const spreadDays = Math.max(V4_LAUNCH_SPREAD_DAYS, Math.ceil(overdueAtLaunch / 1.5));
    const dates = v4DueDates(input);
    const byLane = { repair: 0, drill: 0, stubborn: 0, long: 0, goal: 0 };
    const upcoming = new Map(); // misses: redos, drills, stubborn
    const upcomingChecks = new Map(); // check-ins
    let oldDue = 0;
    const oldUpcoming = new Map();
    for (const problem of started) {
      const entry = dates[problem.id];
      if (!entry) continue;
      if (problem.nextReview && problem.nextReview <= today) oldDue += 1;
      else if (problem.nextReview) oldUpcoming.set(problem.nextReview, (oldUpcoming.get(problem.nextReview) || 0) + 1);
      if (!entry.dueDate || entry.retired || entry.coolingDown) continue;
      const { lane, dueDate } = entry;
      const pool = lane === "long" ? upcomingChecks : upcoming;
      if (dueDate <= today) byLane[lane] += 1;
      else pool.set(dueDate, (pool.get(dueDate) || 0) + 1);
    }
    const dueToday = Object.values(byLane).reduce((sum, count) => sum + count, 0);
    const since = addDaysDate(today, -27);
    const recentReps = started.reduce((sum, problem) =>
      sum + properAttempts(problem, { throughDate: today }).filter((attempt) => attempt.date >= since).length, 0);
    const pace = recentReps ? Math.max(1, Math.round((recentReps / 28) * 2) / 2) : 2;
    const spreadEnds = addDaysDate(launchDate || today, overdueAtLaunch ? spreadDays : 0);
    // Day-by-day pile of waiting reviews: what's due now plus what comes due, minus what gets done.
    // With 10+ waiting, 2 of every 3 reps are reviews; otherwise half.
    // Two pools: misses and check-ins. New rules: two reviews in a row once 10+ misses wait or
    // check-ins pile up; old rules: once 10+ reviews of any kind wait.
    const simulate = (repsPerDay, start, arrivals, oldRules = false, weeks = 16) => {
      let misses = start.misses;
      let checks = start.checks;
      let clearDate = "";
      let firstWeekNew = 0;
      const weekly = [{ week: 0, waiting: Math.round(misses + checks), fresh: 0 }];
      let weekNew = 0;
      for (let day = 1; day <= 365; day += 1) {
        const date = addDaysDate(today, day);
        misses += arrivals.misses.get(date) || 0;
        checks += arrivals.checks?.get(date) || 0;
        const backlog = misses + checks;
        const heavy = oldRules ? backlog >= V4_CHECK_BACKLOG_LIMIT : misses >= V4_CHECK_BACKLOG_LIMIT || checks >= V4_CHECK_BACKLOG_LIMIT * 2;
        const served = Math.min(backlog, repsPerDay * (heavy ? 2 / 3 : 1 / 2));
        const fromMisses = backlog ? served * (misses / backlog) : 0;
        misses -= fromMisses;
        checks -= served - fromMisses;
        weekNew += repsPerDay - served;
        if (day <= 7) firstWeekNew += repsPerDay - served;
        if (day % 7 === 0 && day / 7 <= weeks) {
          weekly.push({ week: day / 7, waiting: Math.round(misses + checks), fresh: Math.round(weekNew) });
          weekNew = 0;
        }
        // Not "clear" while spread-out checks from launch are still landing.
        if (!clearDate && misses + checks < V4_CHECK_BACKLOG_LIMIT && date >= spreadEnds) clearDate = date;
      }
      return { firstWeekNew, clearDate, weekly };
    };
    const project = (repsPerDay) => {
      const run = simulate(repsPerDay, { misses: dueToday - byLane.long, checks: byLane.long }, { misses: upcoming, checks: upcomingChecks });
      return {
        repsPerDay,
        newPerWeekNow: Math.round(run.firstWeekNew),
        newPerWeekLater: Math.round(repsPerDay * 7 / 2),
        clearDate: run.clearDate,
        weekly: run.weekly,
        oldWeekly: simulate(repsPerDay, { misses: oldDue, checks: 0 }, { misses: oldUpcoming }, true).weekly,
      };
    };
    const faster = Math.max(2, pace + 1);
    const projections = [project(pace), ...(faster !== pace ? [project(faster)] : [])];
    return {
      today,
      oldDue,
      dueToday,
      byLane,
      spreadCount: overdueAtLaunch,
      spreadWeeks: Math.ceil(spreadDays / 7),
      pace,
      recentReps,
      projections,
    };
  }

  function v4Techniques(problems, catalog) {
    const bySlug = new Map();
    for (const problem of problems) {
      const plan = findCatalogMatch(problem, catalog);
      const pattern = practicePatterns?.describe(plan);
      if (pattern) bySlug.set(candidateSlug(plan), pattern);
    }
    return bySlug;
  }

  function addTransferEvidence(candidates, evidence, catalog, problems, today, now) {
    const bySlug = new Map();
    const mediums = new Map();
    const key = (topic, pattern) => `${skillIdFor(topic)}:${pattern.id}`;
    for (const problem of problems) {
      const plan = findCatalogMatch(problem, catalog);
      const pattern = practicePatterns?.describe(plan);
      if (!pattern) continue;
      bySlug.set(candidateSlug(plan), pattern);
      if (plan.difficulty !== "Medium" || !pattern.canUnlock) continue;
      const latest = properAttempts(problem, { throughDate: today, throughTimestamp: now }).at(-1);
      if (!latest || dateDiffDays(latest.date, today) > V3_HARD_MEDIUM_WINDOW_DAYS || !qualifiesForHardUnlockV3(latest)) continue;
      const bucket = key(plan.topic, pattern);
      if (!mediums.has(bucket)) mediums.set(bucket, new Set());
      mediums.get(bucket).add(candidateSlug(plan));
    }
    evidence.transferBySlug = bySlug;
    for (const candidate of candidates) {
      const plan = findCatalogMatch(candidate, catalog);
      const pattern = practicePatterns?.describe(plan);
      candidate.transferPattern = pattern;
      if (candidate.v4Overflow && pattern?.canUnlock && candidate.difficulty === "Hard") {
        candidate.transferReady = (mediums.get(key(candidate.topic, pattern))?.size || 0) >= V2_HARD_MEDIUM_GATE;
      }
    }
  }

  function recommendNextRepV4(input = {}) {
    const state = normalizeState(input.state);
    const { today, now } = resolveClock(input);
    const studyListScope = v3StudyScope(state, input.studyListScope);
    const { core, overflow, catalog } = v4Catalogs(input.catalog, studyListScope);
    const scopedProblems = v4ScopedProblems(state.problems, studyListScope, core, overflow);
    const evidence = deriveV3Evidence(state, { today, now, catalog: input.catalog, studyListScope });
    // From every problem, so a chosen study list doesn't hide a technique practiced outside it.
    evidence.transferBySlug = v4Techniques(state.problems, input.catalog);
    const topics = v4TopicStates(evidence, today, { ...(input.releasedFollowUps ? V4_RELEASED_FOLLOW_UPS : V4_FOLLOW_UPS), ...input.v4FollowUps });
    const excluded = buildExcludedSet(input);
    const includeFamiliarDeferred = Boolean(input.includeFamiliarDeferred);
    // A problem opened from Library is the user's own choice, so the Premium switch doesn't hide it.
    const hasPremium = v4HasPremium(state) || input.chosenByUser === true;
    const pinnedSlug = String(input.pinnedProblemId || "").replace(/^planned-/, "");
    const offered = overflow.filter((plan) => v4CanOfferOverflow(plan, studyListScope, pinnedSlug, input.openOutsidePicks === true));
    const imported = input.useImportExposure === true && state.leetcodeImportHistory?.length
      ? v4FreshExposure(input, catalog, hasPremium, today) : null;
    // Ranks of 2 and up are ungraded titles with an accepted submission.
    const accepted = new Set([...(imported?.repeatRank || [])].filter(([, rank]) => rank >= 2).map(([slug]) => slug));
    const pickCatalog = overflow.length
      ? [...core, ...v4OverflowPool(offered, scopedProblems, excluded, hasPremium, imported?.repeatRank,
          input.resumingAttempt || input.chosenByUser || accepted.size ? pinnedSlug : "")] : catalog;
    const allCandidates = v4MarkOverflow(buildCandidates(scopedProblems, pickCatalog, studyListScope), overflow);
    addTransferEvidence(allCandidates, evidence, catalog, scopedProblems, today, now);
    // "Too easy" on Choose another: the next new problem in that topic leans harder.
    // Excluded overflow titles are absent from pickCatalog. Resolve their
    // skill from the full catalog before applying one-turn feedback.
    function feedbackPick(id) {
      if (!id) return null;
      const slug = String(id).replace(/^planned-/, "");
      const existing = allCandidates.find((item) => String(item.id) === String(id) || item.slug === slug);
      if (existing) return existing;
      const plan = catalog.find((item) => candidateSlug(item) === slug);
      return plan ? { skillId: skillIdFor(plan.topic), difficulty: plan.difficulty } : null;
    }
    // "Too hard" and "Too time-consuming" on Choose another change the next pick.
    function skippedPick(id) {
      const pick = feedbackPick(id);
      if (!pick) return null;
      const reviewed = properAttempts(pick.problem, { throughDate: today, throughTimestamp: now }).length > 0;
      return { skillId: pick.skillId, difficulty: normalizeDifficulty(pick.difficulty), taskType: reviewed ? "retention" : "learn" };
    }
    const tooHard = skippedPick(input.tooHardProblemId);
    const tooLong = skippedPick(input.tooLongProblemId);
    const tooHardSkips = v4TooHardSkips(state, today, now);
    const easeTopics = v4TopicsToEase(evidence, tooHardSkips, feedbackPick);
    for (const [skillId, topic] of topics) {
      if (topic.stepDownFrom && !easeTopics.has(skillId)) easeTopics.set(skillId, topic.stepDownFrom);
    }
    const tooEasyPick = feedbackPick(input.tooEasyProblemId);
    const tooEasy = tooEasyPick ? { skillId: tooEasyPick.skillId, difficulty: tooEasyPick.difficulty } : null;
    // Long checks that were already overdue at launch are spread out at no more than ~1.5 a day.
    const launchDate = input.v4LaunchDate ?? V4_LAUNCH_DATE;
    const overdueAtLaunch = launchDate
      // Counted as of launch day so the spread stays fixed afterwards.
      ? scopedProblems.filter((problem) => v4ProblemSchedule(problem, launchDate < today ? launchDate : today, { launchDate })?.spread).length
      : 0;
    const spreadDays = Math.max(V4_LAUNCH_SPREAD_DAYS, Math.ceil(overdueAtLaunch / 1.5));
    const considered = allCandidates
      .filter((candidate) => !excluded.has(String(candidate.id)) && !excluded.has(String(candidate.slug)))
      .map((candidate) => classifyV4Candidate(classifyV3Candidate(candidate, {
        evidence, today, now, includeFamiliarDeferred, catalog,
      }), topics, today, { launchDate, spreadDays, now }));
    const isNew = (item) => item.eligible && item.v4Lane === "fresh";
    const withEasier = new Set(considered.filter((item) => isNew(item) && item.difficulty !== "Hard").map((item) => item.skillId));
    const pinned = (item) => Boolean(findPinnedCandidate([item], String(input.pinnedProblemId || input.pinnedRecommendationId || ""), V4_ALGORITHM_VERSION, today));
    const tooSoonForHard = (item) => isNew(item) && item.difficulty === "Hard" && withEasier.has(item.skillId) &&
      Boolean(topics.get(item.skillId)?.stepDownFrom) && !pinned(item);
    const scheduledCandidates = v4DropUnneededOverflow(v4DropLockedPremium(
      considered.filter((candidate) => candidate.eligible && candidate.v4Lane &&
        !tooSoonForHard(candidate) &&
        (candidate.v4Lane !== "fresh" || !candidate.v4Overflow || String(candidate.id) === String(input.pinnedProblemId || "") ||
          v4CanOfferOverflow(candidate, studyListScope, pinnedSlug, input.openOutsidePicks === true))), catalog, hasPremium), accepted, topics, new Set([...easeTopics.keys(), ...(tooHard ? [tooHard.skillId] : [])]));
    const recycle = (anyTopic) => v4DropLockedPremium(
      v4RecycleForExhaustedTopics(considered, scheduledCandidates, topics, today, anyTopic), catalog, hasPremium);
    const recycled = recycle(false);
    const candidates = [
      ...scheduledCandidates,
      ...(scheduledCandidates.length || recycled.length ? recycled : recycle(true)),
    ].sort(compareV2Candidates);

    const pinnedProblemId = String(input.pinnedProblemId || input.pinnedRecommendationId || "");
    const pinnedPool = pinnedPoolFor(input, considered, candidates);
    const pinnedWinner = findPinnedCandidate(pinnedPool, pinnedProblemId, V4_ALGORITHM_VERSION, today);
    let pool = candidates;
    const skippedSkill = feedbackPick(input.rotateAwayFromProblemId)?.skillId;
    if (skippedSkill) {
      const otherTopics = pool.filter((item) => item.skillId !== skippedSkill);
      if (otherTopics.length) pool = otherTopics;
    }
    if (input.afterConsecutiveRepairSkips) {
      const alternatives = pool.filter((item) => !item.stubborn && item.v4Lane !== "repair" &&
        (item.v4Lane !== "fresh" || item.difficulty !== "Hard"));
      if (alternatives.length) pool = alternatives;
    }
    // A problem skipped as too hard, new or review, doesn't come straight back.
    const resting = new Set(tooHardSkips
      .map((skip) => allCandidates.find((item) => String(item.id) === skip.problemId)?.slug || skip.problemId.replace(/^planned-/, "")));
    const awake = pool.filter((item) => !resting.has(item.slug));
    if (awake.length) pool = awake;
    const eased = v4EasePool(pool, tooHard, tooLong);
    pool = eased.pool;
    const exposure = pinnedWinner ? null : imported;
    let selection = pinnedWinner ? { candidate: pinnedWinner, reason: "" } : selectV4Candidate(pool, evidence, topics, tooEasy, exposure, easeTopics, v4SelfRatedTopics(state));
    if (input.memoryChecks === true && imported) {
      // Outside problems follow the same permission and Premium rules as any new pick.
      const allowed = [...core, ...offered].filter((plan) => hasPremium || !plan.premium);
      const toCandidate = (plan) => {
        const slug = candidateSlug(plan);
        const base = allCandidates.find((item) => item.slug === slug) || buildCandidates([], [plan], studyListScope)[0];
        if (!base) return null;
        const checked = considered.find((item) => item.slug === slug) || classifyV4Candidate(classifyV3Candidate(base, {
          evidence, today, now, includeFamiliarDeferred, catalog,
        }), topics, today, { launchDate, spreadDays, now });
        if (!checked.eligible || checked.v4Lane !== "fresh") return null;
        return { ...checked, taskType: V4_MEMORY_CHECK, lane: "retention", v4Lane: "memory" };
      };
      const check = pickV4MemoryCheck({
        input, exposure: imported, evidence, catalog: allowed, selection, excluded, toCandidate, today,
        pinnedSlug: pinnedProblemId ? pinnedWinner?.slug || pinnedSlug || pinnedProblemId : "",
      });
      if (check && (pinnedProblemId || !resting.has(check.slug))) selection = { candidate: check, reason: "memory-check-oldest" };
    }
    const winner = selection.candidate;

    if (!winner) {
      const reasonCodes = ["no-eligible-candidate"];
      if (considered.length === 0) reasonCodes.push("no-candidates-after-exclusions");
      if (considered.some((candidate) => candidate.cooldownBlocked)) reasonCodes.push("exact-title-cooldown");
      if (considered.some((candidate) => candidate.hardLockedForAcquisition)) reasonCodes.push("hard-acquisition-gated");
      const familiarDeferred = considered.filter((candidate) => candidate.familiarityBlocked);
      if (familiarDeferred.length > 0 && familiarDeferred.length === considered.length) {
        reasonCodes.push("all-candidates-familiar-deferred");
      } else if (familiarDeferred.length > 0) {
        reasonCodes.push("familiarity-deferred");
      }
      if (familiarDeferred.some((candidate) => candidate.familiarOverrideEligible)) reasonCodes.push("familiar-review-available");
      return {
        algorithmVersion: V4_ALGORITHM_VERSION,
        public: null,
        private: {
          taskType: null,
          lane: null,
          reasonCodes,
          rationale: "No candidate fits the current study scope, cooldown, or exclusion set.",
          consideredCount: considered.length,
          earliestFamiliarEligibleAt: familiarDeferred.map((candidate) => candidate.familiarEligibleAgainAt).filter(Boolean).sort()[0] || "",
          evidence: summarizeV2Evidence(evidence),
        },
      };
    }

    const recommendationId = buildRecommendationIdFor(V4_ALGORITHM_VERSION, today, winner);
    const ranked = [winner, ...pool.filter((candidate) => candidate !== winner)];
    const topic = topics.get(winner.skillId) || null;
    return {
      algorithmVersion: V4_ALGORITHM_VERSION,
      public: {
        recommendationId,
        problemId: winner.id,
        title: winner.title,
        url: winner.url,
        difficulty: winner.difficulty,
        familiarityLimitReached: Boolean(winner.familiarityLimitReached),
        ...(studyListScope === "auto" && !winner.v4Overflow ? { curriculumList: CURRICULUM_LISTS[curriculumIndex(winner)] } : {}),
        ...(winner.goalContext ? { goalTarget: { id: winner.goalContext.id, goalType: winner.goalContext.goalType, targetTier: winner.goalContext.targetTier, targetComplexity: winner.goalContext.targetComplexity } } : {}),
        publicReason: winner.goalContext ? publicV3Reason(winner) : publicV22Reason(winner.taskType),
        evidenceStatus: publicEvidenceStatusFor(winner.taskType),
      },
      private: {
        recommendationId,
        taskType: winner.taskType,
        lane: winner.lane,
        v4Lane: winner.v4Lane,
        followUp: winner.v4Lane !== "fresh" ? null
          : topic?.pendingMiss ? { kind: topic.pendingMiss.kind, matched: Boolean(selection.matchedPattern) }
          : selection.matchedPattern ? { kind: topic?.heldFollowUp?.kind || "lean", matched: true, held: true } : null,
        outstandingFollowUps: [...topics.values()].filter((item) => item.pendingMiss || item.heldFollowUp).length,
        transferPattern: winner.transferPattern || null,
        problemKind: winner.kind,
        topic: topic ? { id: winner.skillId, stage: topic.stage, level: topic.level, dueDate: topic.dueDate, overdueRatio: topic.overdueRatio } : { id: winner.skillId, stage: 0, level: 0, started: false },
        experience: winner.experience,
        primarySkillIds: [winner.skillId],
        patternId: winner.patternId,
        goalContext: winner.goalContext || null,
        reasonCodes: [
          ...winner.reasonCodes, `v4-${winner.v4Lane}`,
          ...(selection.importReasons || []),
          ...(selection.matchedPattern ? ["matched-technique"] : []),
          ...(skippedSkill && !pinnedWinner ? [winner.skillId === skippedSkill ? "only-topic-available" : "topic-rotated"] : []),
          ...(eased.reason && !pinnedWinner ? [eased.reason] : []),
          ...(winner.v4Overflow ? ["v4-overflow"] : []),
          ...(selection.reason ? [selection.reason] : []),
        ],
        score: winner.score,
        scoreComponents: winner.scoreComponents,
        rationale: winner.v4Lane === "repair" && winner.lastAttempt
          ? `The ${winner.lastAttempt.grade} result on ${winner.lastAttempt.date} is ready for another attempt.`
          : privateRationaleFor(winner),
        consideredCount: candidates.length,
        hardUnlocked: winner.hardUnlocked,
        hardLockedForAcquisition: winner.hardLockedForAcquisition,
        rankedCandidates: ranked.slice(0, 12).map(toV2PrivateTrace),
        evidence: summarizeV2Evidence(evidence),
      },
    };
  }

  function createV2SkillEvidence(id, label) {
    return { id, label: String(label || id), checkedTitles: new Set(), independentTitles: new Set(), checked: false, independent: false, lastCheckedAt: "", lastIndependentAt: "" };
  }

  function createV2PatternEvidence(id, skillId) {
    return { id, skillId, checkedTitles: new Set(), independentTitles: new Set(), independentMediumTitles: new Set(), checked: false, independent: false, hardUnlocked: false, patternKnown: false, lastCheckedAt: "", lastIndependentAt: "" };
  }

  function deriveEvidence(stateInput = {}, options = {}) {
    const state = normalizeState(stateInput);
    const today = normalizeDate(options.today) || normalizeDate(new Date());
    const now = normalizeTimestamp(options.now);
    const catalog = Array.isArray(options.catalog) ? options.catalog : [];
    const skills = new Map();
    const recentAttempts = [];

    for (const planProblem of catalog) {
      const skillId = skillIdFor(planProblem.topic);
      if (!skills.has(skillId)) skills.set(skillId, createSkillEvidence(skillId, planProblem.topic));
    }

    for (const problem of state.problems) {
      const skillId = skillIdFor(problem.topic);
      const skill = skills.get(skillId) || createSkillEvidence(skillId, problem.topic);
      const attempts = properAttempts(problem, { throughDate: today, throughTimestamp: now });

      for (const attempt of attempts) {
        const ageDays = dateDiffDays(attempt.date, today);
        if (ageDays < 0 || ageDays > EVIDENCE_WINDOW_DAYS) continue;
        const titleKey = candidateSlug(problem);
        skill.checkedTitles.add(titleKey);
        skill.lastCheckedAt = maxDate(skill.lastCheckedAt, attempt.date);
        recentAttempts.push({ ...attempt, problemId: problem.id, titleKey, skillId });

        if (qualifiesAsIndependent(attempt)) {
          skill.independentTitles.add(titleKey);
          skill.lastIndependentAt = maxDate(skill.lastIndependentAt, attempt.date);
        }
        if (["transfer", "mixed", "mock"].includes(attempt.taskType) && qualifiesAsIndependent(attempt)) {
          skill.designatedTransferTitles.add(titleKey);
        }
      }

      skills.set(skillId, skill);
    }

    for (const skill of skills.values()) {
      skill.checked = skill.checkedTitles.size > 0;
      skill.independent = skill.independentTitles.size > 0;
      skill.transferSupported = skill.independentTitles.size >= 2 && skill.designatedTransferTitles.size > 0;
    }

    recentAttempts.sort(compareAttemptsNewestFirst);
    const recentVersionedAttempts = recentAttempts
      .filter((attempt) => attempt.taskType)
      .slice(0, TRANSFER_DEBT_WINDOW);
    const transferDebt = (
      recentVersionedAttempts.length >= TRANSFER_DEBT_WINDOW &&
      !recentVersionedAttempts.some((attempt) => ["transfer", "mixed", "mock"].includes(attempt.taskType))
    );
    return {
      today,
      skills,
      checkedSkillIds: [...skills.values()].filter((skill) => skill.checked).map((skill) => skill.id).sort(),
      independentSkillIds: [...skills.values()].filter((skill) => skill.independent).map((skill) => skill.id).sort(),
      transferSupportedSkillIds: [...skills.values()].filter((skill) => skill.transferSupported).map((skill) => skill.id).sort(),
      recentAttempts,
      recentVersionedRepCount: recentVersionedAttempts.length,
      transferDebt,
    };
  }

  // First tries at Mediums the learner had never seen: no earlier submission of any result on LeetCode,
  // no imported record and not marked familiar. A try is left out when it doesn't say whether help was
  // used (noHelpAnswer) or when its imported record is too incomplete to rule out an earlier try (unclear).
  // unchecked counts the tries whose title wasn't imported afterwards, so nothing could confirm they were new.
  function unfamiliarMediums({ problems = [], importHistory = [], today = "", now = "", count = 20 } = {}) {
    const imported = new Map((Array.isArray(importHistory) ? importHistory : []).map((entry) => [candidateSlug({ slug: entry?.slug }), entry]));
    const tries = [];
    const noHelpAnswer = [];
    const unclear = [];
    for (const problem of problems) {
      if (normalizeDifficulty(problem?.difficulty) !== "Medium") continue;
      const first = properAttempts(problem, { throughDate: today, throughTimestamp: now })[0];
      if (!first) continue;
      const dateOf = (entry) => normalizeDate(entry.date || entry.occurredAt || entry.createdAt);
      if (importedAttempts(problem).some((entry) => !dateOf(entry) || dateOf(entry) <= first.date)) continue;
      if ((problem.reviewHistory || []).some((entry) => entry?.kind === "familiarity" && !entry.revokedAt && dateOf(entry) <= first.date)) continue;
      const history = imported.get(candidateSlug(problem));
      const startedAt = timestampValue(first.startedAt);
      const submissions = history ? history.submissions || [] : [];
      const rows = history ? [...submissions, ...(history.activity || []),
        ...(submissions.some((row) => row.date === history.lastSubmitted) ? [] : [{ date: history.lastSubmitted }])] : [];
      // A day without a time can be this very try: past midnight, or in another time zone.
      const timing = rows.map((row) => {
        if (startedAt && timestampValue(row.at)) return timestampValue(row.at) < startedAt ? "earlier" : "";
        if (!row.date || row.date >= first.date) return "";
        return dateDiffDays(row.date, first.date) <= 2 ? "maybe" : "earlier";
      });
      if (timing.includes("earlier")) continue;
      if (!first.assistance || first.assistance === "unknown") {
        noHelpAnswer.push(first);
        continue;
      }
      if (timing.includes("maybe") || (history?.coverage && history.coverage !== "complete")) {
        unclear.push(first);
        continue;
      }
      const alone = first.grade === "green" && qualifiesAsIndependent(first);
      const minutes = Number(first.durationMinutes ?? first.elapsedMinutes) || 0;
      // Only this title's own record says anything about it. A scan can stop before reaching a title.
      const importedAt = timestampValue(history?.capturedAt) || 0;
      const checked = importedAt > 0 && (startedAt ? startedAt <= importedAt : first.date <= normalizeDate(new Date(importedAt)));
      tries.push({ attempt: first, alone, checked, timed: minutes > 0, within: minutes > 0 && minutes <= NEW_TIME_BOX.Medium });
    }
    const recent = tries.sort((a, b) => compareAttemptsNewestFirst(a.attempt, b.attempt)).slice(0, count);
    const alone = recent.filter((item) => item.alone);
    // Once the window is full, only gaps from the same stretch of time matter.
    const since = recent.length === count ? recent.at(-1).attempt.date : "";
    const inWindow = (list) => list.filter((attempt) => attempt.date >= since).length;
    return {
      tries: recent.length,
      alone: alone.length,
      timed: alone.filter((item) => item.timed).length,
      within: alone.filter((item) => item.within).length,
      noHelpAnswer: inWindow(noHelpAnswer),
      unclear: inWindow(unclear),
      unchecked: recent.filter((item) => !item.checked).length,
    };
  }

  function summarizeStudyListEvidence(input = {}) {
    const today = normalizeDate(input.today) || normalizeDate(new Date());
    const now = normalizeTimestamp(input.now);
    const windowDays = positiveNumber(input.windowDays, EVIDENCE_WINDOW_DAYS);
    const problems = Array.isArray(input.problems) ? input.problems : [];
    const catalog = Array.isArray(input.catalog) ? input.catalog : [];
    const bySlug = new Map();
    const byTitle = new Map();

    for (const problem of problems) {
      const slug = candidateSlug(problem);
      const title = normalizeTitle(problem.title);
      if (slug) bySlug.set(slug, problem);
      if (title) byTitle.set(title, problem);
    }

    const summary = {
      total: 0,
      measured: 0,
      independent: 0,
      developing: 0,
      unmeasured: 0,
      windowDays,
    };
    const seen = new Set();

    for (const planProblem of catalog) {
      const slug = candidateSlug(planProblem);
      const title = normalizeTitle(planProblem.title);
      const catalogKey = slug || title;
      if (!catalogKey || seen.has(catalogKey)) continue;
      seen.add(catalogKey);
      summary.total += 1;

      const problem = bySlug.get(slug) || byTitle.get(title);
      const recentAttempts = properAttempts(problem, { throughDate: today, throughTimestamp: now })
        .filter((attempt) => {
          const ageDays = dateDiffDays(attempt.date, today);
          return ageDays >= 0 && ageDays <= windowDays;
        });

      if (recentAttempts.some(qualifiesAsIndependent)) {
        summary.independent += 1;
        summary.measured += 1;
      } else if (recentAttempts.length > 0) {
        summary.developing += 1;
        summary.measured += 1;
      } else {
        summary.unmeasured += 1;
      }
    }

    return summary;
  }

  function curriculumIndex(candidate) {
    const index = CURRICULUM_LISTS.findIndex((scope) => candidate.listMemberships?.includes(scope));
    return index < 0 ? CURRICULUM_LISTS.length - 1 : index;
  }

  function catalogOrderForScope(plan = {}, studyListScope = "all") {
    // Full-catalog problems outside the study lists rank after every list problem, most liked first.
    if (plan.extended) {
      const popularity = Number(plan.popularityRank);
      return 10000 + (Number.isInteger(popularity) && popularity > 0 ? popularity : 9999);
    }
    const membership = studyListScope === "auto"
      ? CURRICULUM_LISTS[curriculumIndex(plan)]
      : studyListScope === "all" ? "neetcode250" : studyListScope;
    const rank = Number(plan.listOrders?.[membership] ?? plan.order);
    return Number.isInteger(rank) && rank > 0 ? rank : 9999;
  }

  function buildCandidates(problems = [], catalog = [], studyListScope = "all") {
    const bySlug = new Map();
    const byTitle = new Map();
    for (const problem of problems) {
      const candidate = candidateFromProblem(problem);
      bySlug.set(candidate.slug, candidate);
      byTitle.set(normalizeTitle(candidate.title), candidate);
    }

    const catalogCandidates = [];
    for (const plan of catalog) {
      const slug = candidateSlug(plan);
      const existing = bySlug.get(slug) || byTitle.get(normalizeTitle(plan.title));
      if (existing) {
        // Catalog metadata takes precedence over stale imported difficulty.
        if (plan.difficulty) {
          existing.difficulty = normalizeDifficulty(plan.difficulty);
          existing.problem = { ...existing.problem, difficulty: existing.difficulty };
        }
        existing.catalogOrder = catalogOrderForScope(plan, studyListScope);
        existing.listMemberships = unique([...(existing.listMemberships || []), ...(plan.listMemberships || [])]);
        if (!existing.topic && plan.topic) existing.topic = plan.topic;
        if (!existing.url && plan.url) existing.url = plan.url;
        if (!existing.patternKnown && hasPatternMetadata(plan)) {
          existing.patternId = patternIdFor(plan);
          existing.patternKnown = true;
        }
        catalogCandidates.push(existing);
        continue;
      }

      const candidate = candidateFromProblem({
        ...plan,
        id: `planned-${slug}`,
        titleSlug: slug,
        url: plan.url || (slug ? `https://leetcode.com/problems/${slug}/` : ""),
        reviewHistory: [],
        completionCount: 0,
        stage: 0,
        nextReview: "",
        listMemberships: plan.listMemberships || [],
      });
      candidate.catalogOrder = catalogOrderForScope(plan, studyListScope);
      bySlug.set(slug, candidate);
      byTitle.set(normalizeTitle(candidate.title), candidate);
      catalogCandidates.push(candidate);
    }

    return uniqueBy([...bySlug.values(), ...catalogCandidates], (candidate) => candidate.id || candidate.slug);
  }

  function scoreCandidate(candidate, context) {
    const { evidence, profile, today, now, capacityMinutes } = context;
    const allAttempts = properAttempts(candidate.problem);
    const attempts = properAttempts(candidate.problem, { throughDate: today, throughTimestamp: now });
    const importedEntries = importedAttempts(candidate.problem, { throughDate: today });
    const hasFutureAttempts = attempts.length < allAttempts.length;
    const lastAttempt = attempts[attempts.length - 1] || null;
    const lastAgeDays = lastAttempt ? dateDiffDays(lastAttempt.date, today) : null;
    const skill = evidence.skills.get(candidate.skillId) || createSkillEvidence(candidate.skillId, candidate.topic);
    const effectiveNextReview = eligibleNextReview(candidate, lastAttempt, hasFutureAttempts);
    const due = Boolean(effectiveNextReview && effectiveNextReview <= today && attempts.length > 0);
    const daysOverdue = due ? Math.max(0, dateDiffDays(effectiveNextReview, today)) : 0;
    const importedOnly = attempts.length === 0 && importedEntries.length > 0;
    const experience = candidateExperience(candidate.problem);
    const recentOptimizationGap = Boolean(
      lastAttempt &&
      lastAgeDays >= 0 &&
      lastAgeDays <= WEAKNESS_WINDOW_DAYS &&
      lastAttempt.solutionQuality === "suboptimal"
    );
    const recentWeakness = lastAttempt && lastAgeDays >= 0 && lastAgeDays <= WEAKNESS_WINDOW_DAYS && (
      ["red", "yellow"].includes(lastAttempt.grade) || recentOptimizationGap
    );
    const taskType = chooseTaskType({ candidate, skill, attempts, importedOnly, due, lastAttempt, lastAgeDays, recentWeakness });
    const timeBoxMinutes = timeBoxFor(candidate.difficulty, taskType);
    const independentCheckpointMinutes = Math.min(
      timeBoxMinutes,
      independentCheckpointFor(candidate.difficulty),
    );
    const requiredMinutes = timeBoxMinutes + 3;
    const cooldown = exactTitleCooldown({ ...candidate, nextReview: effectiveNextReview }, lastAttempt, { today, now });
    const eligible = Boolean(candidate.title && candidate.id && requiredMinutes <= capacityMinutes && !cooldown.blocked);
    const components = {};

    components.readinessGap = (!skill.checked ? WEIGHTS.missingChecked : 0) +
      (!skill.independent ? WEIGHTS.missingIndependent : 0) +
      (!skill.transferSupported && skill.independent ? WEIGHTS.missingTransfer : 0);
    components.staleness = importedOnly
      ? WEIGHTS.importedUnverified
      : lastAgeDays == null
        ? 8
        : lastAgeDays > EVIDENCE_WINDOW_DAYS
          ? Math.min(WEIGHTS.staleEvidence, Math.round((lastAgeDays - EVIDENCE_WINDOW_DAYS) / 7) + 4)
          : 0;
    components.reviewUrgency = due
      ? WEIGHTS.dueBase + Math.min(WEIGHTS.overdueMax, Math.floor(daysOverdue / 7))
      : 0;
    components.recentBlocker = recentWeakness
      ? lastAttempt.grade === "red" ? WEIGHTS.recentRed : WEIGHTS.recentYellow
      : 0;
    components.targetPriority = targetPriority(candidate.catalogOrder);
    components.transferNeed = taskType === "transfer" ? WEIGHTS.missingTransfer : 0;
    components.goalUrgency = goalUrgency(profile, today, taskType);
    components.recentTitlePenalty = taskType === "repair"
      ? 0
      : recentTitlePenalty(candidate, evidence.recentAttempts, today);
    components.recentSkillPenalty = recentSkillPenalty(candidate.skillId, evidence.recentAttempts);
    components.capacityFit = Math.round(WEIGHTS.capacityFit * Math.min(1, requiredMinutes / Math.max(capacityMinutes, 1)));
    const score = Object.values(components).reduce((sum, value) => sum + value, 0);

    const reasonCodes = reasonCodesFor({
      taskType,
      skill,
      due,
      importedOnly,
      recentWeakness,
      recentOptimizationGap,
      lastAgeDays,
    });
    if (evidence.transferDebt && taskType === "transfer") reasonCodes.push("transfer-cadence-due");

    return {
      ...candidate,
      taskType,
      timeBoxMinutes,
      independentCheckpointMinutes,
      requiredMinutes,
      eligible,
      due,
      daysOverdue,
      lastAttempt,
      lastAgeDays,
      importedOnly,
      experience,
      recentOptimizationGap,
      cooldownReason: cooldown.reason,
      score,
      scoreComponents: components,
      reasonCodes,
    };
  }

  function chooseTaskType({ candidate, skill, attempts, importedOnly, due, lastAttempt, lastAgeDays, recentWeakness }) {
    if (recentWeakness) return "repair";
    if (importedOnly || (attempts.length > 0 && lastAgeDays > 60 && !due)) return "assessment";
    if (!skill.transferSupported && skill.independent && attempts.length === 0) return "transfer";
    if (due) return "retention";
    if (attempts.length === 0) return "learn";
    if (!skill.independent || lastAttempt?.grade !== "green") return "assessment";
    if (!skill.transferSupported && !skill.independentTitles.has(candidate.slug)) return "transfer";
    return "assessment";
  }

  function compareCandidates(a, b) {
    return b.score - a.score ||
      (TASK_PRECEDENCE[a.taskType] ?? 99) - (TASK_PRECEDENCE[b.taskType] ?? 99) ||
      a.catalogOrder - b.catalogOrder ||
      difficultyRank(a.difficulty) - difficultyRank(b.difficulty) ||
      a.slug.localeCompare(b.slug) ||
      a.id.localeCompare(b.id);
  }

  function candidateFromProblem(problem = {}) {
    const title = String(problem.title || "").trim();
    const slug = candidateSlug(problem);
    const topic = String(problem.topic || "General").trim() || "General";
    return {
      id: String(problem.id || `planned-${slug}`),
      title,
      slug,
      url: String(problem.url || ""),
      difficulty: normalizeDifficulty(problem.difficulty),
      topic,
      skillId: skillIdFor(topic),
      patternId: patternIdFor(problem),
      patternKnown: hasPatternMetadata(problem),
      nextReview: normalizeDate(problem.nextReview),
      stage: clamp(Number(problem.stage || 0), 0, 5),
      // Persisted problems are not inherently curriculum-ranked. A rank is
      // assigned only when this exact title is matched to the selected catalog.
      catalogOrder: 9999,
      listMemberships: Array.isArray(problem.listMemberships) ? [...problem.listMemberships] : [],
      problem,
    };
  }

  // The full LeetCode catalog has ~3,000 entries, so matches go through a cached index per catalog
  // array instead of a scan. First entry wins for a slug or title, like the old scan.
  const catalogIndexCache = new WeakMap();
  function catalogIndex(catalog) {
    let index = catalogIndexCache.get(catalog);
    if (index) return index;
    index = { bySlug: new Map(), byTitle: new Map() };
    for (const plan of catalog) {
      const slug = candidateSlug(plan);
      const title = normalizeTitle(plan.title);
      if (slug && !index.bySlug.has(slug)) index.bySlug.set(slug, plan);
      if (title && !index.byTitle.has(title)) index.byTitle.set(title, plan);
    }
    catalogIndexCache.set(catalog, index);
    return index;
  }

  function findCatalogMatch(problem, catalog = []) {
    if (!Array.isArray(catalog) || !catalog.length) return null;
    const slug = candidateSlug(problem);
    const title = normalizeTitle(problem.title);
    const index = catalogIndex(catalog);
    return (slug && index.bySlug.get(slug)) || (title && index.byTitle.get(title)) || null;
  }

  function properAttempts(problem = {}, options = {}) {
    const throughDate = normalizeDate(options.throughDate);
    const throughTimestamp = timestampValue(options.throughTimestamp);
    return (Array.isArray(problem.reviewHistory) ? problem.reviewHistory : [])
      .filter((entry) => ["red", "yellow", "green"].includes(entry?.grade))
      .map((entry) => ({
        ...entry,
        date: normalizeDate(entry.date || entry.occurredAt || entry.completedAt || entry.createdAt),
        taskType: String(entry.taskType || ""),
        ...(isSoloYellow(entry) ? { grade: "green", solvedSlowly: true } : {}),
      }))
      .filter((entry) => entry.date)
      .filter((entry) => attemptIsWithinCutoff(entry, { throughDate, throughTimestamp }))
      .sort(compareAttemptsChronologically);
  }

  // Solved alone, but slowly: it earns the same credit as a clean solve, and only its review gap and
  // follow-up differ. The same rule as in state-v5.js. Yellows saved before version 2 stay as they were.
  function isSoloYellow(entry) {
    return entry?.grade === "yellow" && Number(entry.gradingVersion) >= 2 && entry.assistance === "none";
  }

  function importedAttempts(problem = {}, options = {}) {
    const throughDate = normalizeDate(options.throughDate);
    return (Array.isArray(problem.reviewHistory) ? problem.reviewHistory : [])
      .filter((entry) => entry?.grade === "imported")
      .map((entry) => ({
        ...entry,
        date: normalizeDate(entry.date || entry.occurredAt || entry.completedAt || entry.createdAt),
      }))
      .filter((entry) => !throughDate || !entry.date || entry.date <= throughDate);
  }

  function familiarityEvents(problem = {}, options = {}) {
    const throughDate = normalizeDate(options.throughDate);
    const throughTimestamp = timestampValue(options.throughTimestamp);
    const attempts = properAttempts(problem, options);
    const lastAttempt = attempts.at(-1) || null;
    const lastAttemptDate = normalizeDate(lastAttempt?.date);
    const lastAttemptTimestamp = attemptOccurrenceTimestamp(lastAttempt || {});
    const history = Array.isArray(problem.reviewHistory) ? problem.reviewHistory : [];
    const lastAttemptIndex = lastAttempt?.id
      ? history.findLastIndex((entry) => entry?.id === lastAttempt.id)
      : -1;

    return history
      .filter((entry) => entry?.kind === "familiarity" && !entry.revokedAt)
      .map((entry) => ({
        ...entry,
        date: normalizeDate(entry.date || entry.occurredAt || entry.createdAt),
        _historyIndex: history.indexOf(entry),
      }))
      .filter((entry) => entry.date)
      .filter((entry) => !throughDate || entry.date <= throughDate)
      .filter((entry) => {
        if (!Number.isFinite(throughTimestamp)) return true;
        const occurredAt = timestampValue(entry.occurredAt || entry.createdAt);
        return !Number.isFinite(occurredAt) || occurredAt <= throughTimestamp;
      })
      .filter((entry) => {
        if (!lastAttemptDate) return true;
        if (entry.date !== lastAttemptDate) return entry.date > lastAttemptDate;
        const occurredAt = timestampValue(entry.occurredAt || entry.createdAt);
        if (!Number.isFinite(lastAttemptTimestamp)) return entry._historyIndex > lastAttemptIndex;
        return Number.isFinite(occurredAt) && occurredAt > lastAttemptTimestamp;
      })
      .sort(compareFamiliarityChronologically)
      .map(({ _historyIndex, ...entry }) => entry);
  }

  function latestActiveFamiliarity(problem = {}, options = {}) {
    return familiarityEvents(problem, {
      throughDate: options.today,
      throughTimestamp: options.now,
    }).at(-1) || null;
  }

  function calculateFamiliarityTransition(problem = {}, options = {}) {
    const today = normalizeDate(options.today) || normalizeDate(new Date());
    const now = normalizeTimestamp(options.now) || new Date().toISOString();
    const attempts = properAttempts(problem, { throughDate: today, throughTimestamp: now });
    const lastAttempt = attempts.at(-1) || null;
    const events = familiarityEvents(problem, { throughDate: today, throughTimestamp: now });
    const previousEvent = events.at(-1) || null;
    const hasVerifiedGreen = attempts.some((attempt) => attempt.grade === "green");
    let intervalDays;

    if (["red", "yellow"].includes(lastAttempt?.grade)) {
      intervalDays = 7;
    } else if (!hasVerifiedGreen) {
      intervalDays = events.length === 0 ? 14 : 30;
    } else {
      const stage = clamp(Number(problem.stage || 0), 0, 5);
      const greenIntervals = [1, 3, 7, 14, 30, 60];
      const nextGreenInterval = greenIntervals[Math.min(stage + 1, greenIntervals.length - 1)];
      const previousInterval = positiveNumber(previousEvent?.intervalDays, 0);
      const nextFamiliarInterval = previousInterval >= 30 ? 60 : previousInterval >= 14 ? 30 : 14;
      intervalDays = Math.min(60, Math.max(14, nextGreenInterval, nextFamiliarInterval));
    }

    const calculatedDate = addDaysDate(today, intervalDays);
    const priorNextReview = normalizeDate(problem.nextReview);
    const redYellowPriorDeferrals = ["red", "yellow"].includes(lastAttempt?.grade) ? events.length : 0;
    return {
      intervalDays,
      eligibleAgainAt: maxDate(calculatedDate, priorNextReview),
      familiaritySequence: events.length + 1,
      priorGrade: lastAttempt?.grade || "",
      priorNextReview,
      redYellowPriorDeferrals,
      familiarityLimitReached: ["red", "yellow"].includes(lastAttempt?.grade) && events.length >= 1,
    };
  }

  function compareFamiliarityChronologically(a, b) {
    const dateDifference = dateValue(a.date) - dateValue(b.date);
    if (dateDifference) return dateDifference;
    const aTimestamp = timestampValue(a.occurredAt || a.createdAt);
    const bTimestamp = timestampValue(b.occurredAt || b.createdAt);
    if (Number.isFinite(aTimestamp) && Number.isFinite(bTimestamp) && aTimestamp !== bTimestamp) {
      return aTimestamp - bTimestamp;
    }
    if (a._historyIndex !== b._historyIndex) return a._historyIndex - b._historyIndex;
    return String(a.id || "").localeCompare(String(b.id || ""));
  }

  function attemptIsWithinCutoff(attempt, { throughDate, throughTimestamp }) {
    if (throughDate && attempt.date > throughDate) return false;
    if (!Number.isFinite(throughTimestamp)) return true;

    const occurredAt = attemptOccurrenceTimestamp(attempt);
    return !Number.isFinite(occurredAt) || occurredAt <= throughTimestamp;
  }

  function eligibleNextReview(candidate, lastAttempt, hasFutureAttempts) {
    if (!hasFutureAttempts) return normalizeDate(candidate.nextReview) || normalizeDate(lastAttempt?.nextReview);

    const historyNextReview = normalizeDate(lastAttempt?.nextReview);
    if (historyNextReview) return historyNextReview;
    return "";
  }

  function qualifiesAsIndependent(attempt) {
    if (attempt.grade !== "green") return false;
    const assistance = String(attempt.assistance || "none").toLowerCase();
    return !["hint", "solution", "editorial", "person", "ai"].includes(assistance);
  }

  function reasonCodesFor({ taskType, skill, due, importedOnly, recentWeakness, recentOptimizationGap, lastAgeDays }) {
    const codes = [`task-${taskType}`];
    if (!skill.checked) codes.push("missing-recent-check");
    if (!skill.independent) codes.push("missing-independent-evidence");
    if (!skill.transferSupported && skill.independent) codes.push("missing-transfer-evidence");
    if (due) codes.push("exact-review-due");
    if (importedOnly) codes.push("historical-exposure-unverified");
    if (recentWeakness) codes.push("recent-friction");
    if (recentOptimizationGap) codes.push("recent-optimization-gap");
    if (lastAgeDays != null && lastAgeDays > EVIDENCE_WINDOW_DAYS) codes.push("evidence-stale");
    return codes;
  }

  function publicReasonFor(taskType) {
    if (taskType === "retention") return "Selected because a spaced recall check is useful now.";
    if (taskType === "repair") return "Selected because another honest attempt will clarify what to practice next.";
    if (taskType === "learn") return "Selected to build useful interview coverage.";
    return "Selected to measure current independent problem-solving evidence.";
  }

  function publicEvidenceStatusFor(taskType) {
    if (taskType === "retention") return "Exact-title recall is ready to check.";
    if (taskType === "repair") return "A fresh result will update the plan.";
    if (taskType === "learn") return "This area needs a first current attempt.";
    if (taskType === V4_MEMORY_CHECK) return "An old LeetCode solve is ready to check.";
    return "Independent evidence is missing or stale.";
  }

  function privateRationaleFor(candidate) {
    const skill = candidate.topic || "this skill area";
    if (candidate.taskType === "repair" && candidate.lastAttempt?.solutionQuality === "suboptimal") {
      return `A recent correct-but-suboptimal result makes an optimization-focused ${skill} follow-up valuable.`;
    }
    if (candidate.taskType === "repair") return `Recent ${candidate.lastAttempt?.grade || "non-clean"} evidence makes a focused ${skill} follow-up valuable.`;
    if (candidate.taskType === "retention") return `${candidate.title} is ${candidate.daysOverdue} days overdue for exact-title retention.`;
    if (candidate.taskType === "transfer") return `${skill} has independent evidence but still needs a distinct-title transfer result.`;
    if (candidate.taskType === V4_MEMORY_CHECK) return `${candidate.title} was accepted on LeetCode a while ago and has never been graded here.`;
    if (candidate.taskType === "learn") return `${skill} needs current coverage and this target-list problem is ready next.`;
    return `${skill} needs fresh independent evidence for the current plan.`;
  }

  function toPrivateTrace(candidate) {
    return {
      problemId: candidate.id,
      title: candidate.title,
      taskType: candidate.taskType,
      primarySkillIds: [candidate.skillId],
      score: candidate.score,
      scoreComponents: candidate.scoreComponents,
      reasonCodes: candidate.reasonCodes,
      independentCheckpointMinutes: candidate.independentCheckpointMinutes,
      timeBoxMinutes: candidate.timeBoxMinutes,
    };
  }

  function independentCheckpointFor(difficulty) {
    return INDEPENDENT_CHECKPOINT[normalizeDifficulty(difficulty)];
  }

  function timeBoxFor(difficulty, taskType) {
    const normalized = normalizeDifficulty(difficulty);
    return ["repair", "retention"].includes(taskType) ? REVIEW_TIME_BOX[normalized] : NEW_TIME_BOX[normalized];
  }

  function targetPriority(order) {
    if (!Number.isFinite(order) || order >= 9999) return 0;
    return Math.max(1, WEIGHTS.targetPriority - Math.floor((Math.max(1, order) - 1) / 15));
  }

  function goalUrgency(profile, today, taskType) {
    const targetDate = normalizeDate(profile.targetDate);
    const weeks = targetDate
      ? Math.ceil(dateDiffDays(today, targetDate) / 7)
      : positiveNumber(profile.horizonWeeks, 8);
    if (weeks > 6 || !["assessment", "transfer", "mixed", "mock"].includes(taskType)) return 0;
    return Math.max(2, WEIGHTS.goalUrgency - Math.max(0, weeks - 1));
  }

  function recentTitlePenalty(candidate, attempts, today) {
    const matching = attempts.find((attempt) => attempt.titleKey === candidate.slug);
    if (!matching) return 0;
    const age = dateDiffDays(matching.date, today);
    if (age <= 2) return WEIGHTS.recentTitleTwoDays;
    if (age <= 7) return WEIGHTS.recentTitleWeek;
    return 0;
  }

  function exactTitleCooldown(candidate, lastAttempt, { today, now }) {
    if (!lastAttempt) return { blocked: false, reason: "" };

    const attemptAt = attemptOccurrenceTimestamp(lastAttempt);
    const currentTime = timestampValue(now);
    const elapsed = currentTime - attemptAt;
    if (
      Number.isFinite(attemptAt) &&
      Number.isFinite(currentTime) &&
      elapsed >= 0 &&
      elapsed < EXACT_TITLE_COOLDOWN_HOURS * 3600000
    ) {
      return { blocked: true, reason: "same-title-cooldown" };
    }

    const nextReview = normalizeDate(candidate.nextReview);
    if (["yellow", "green"].includes(lastAttempt.grade) && nextReview && nextReview > today) {
      return { blocked: true, reason: "scheduled-review-not-due" };
    }

    if (lastAttempt.grade !== "red") return { blocked: false, reason: "" };

    if (attemptAt && currentTime) return { blocked: false, reason: "" };

    if (nextReview && nextReview > today) return { blocked: true, reason: "scheduled-review-not-due" };

    return { blocked: false, reason: "" };
  }

  function attemptTimestamp(attempt) {
    return timestampValue(attempt.occurredAt || attempt.completedAt || attempt.createdAt);
  }

  function attemptOccurrenceTimestamp(attempt) {
    // The date-only manual form previously wrote noon UTC for every selected day.
    const syntheticNoon = attempt.backfilled === true && attempt.backfillSource === "manual"
      && attempt.occurredAt === `${attempt.date}T12:00:00.000Z`;
    const explicitTimestamp = timestampValue((syntheticNoon ? "" : attempt.occurredAt) || attempt.completedAt);
    if (Number.isFinite(explicitTimestamp)) return explicitTimestamp;
    if (attempt.backfilled || String(attempt.attemptContext || "").includes("backfill")) return NaN;
    return timestampValue(attempt.createdAt);
  }

  function compareAttemptsChronologically(a, b) {
    const dateDifference = dateValue(a.date) - dateValue(b.date);
    if (dateDifference) return dateDifference;

    const timestampDifference = attemptOrderTimestamp(a) - attemptOrderTimestamp(b);
    if (timestampDifference) return timestampDifference;

    return attemptStableKey(a).localeCompare(attemptStableKey(b));
  }

  function compareAttemptsNewestFirst(a, b) {
    return compareAttemptsChronologically(b, a);
  }

  function attemptOrderTimestamp(attempt) {
    const timestamp = attemptOccurrenceTimestamp(attempt);
    return Number.isFinite(timestamp) ? timestamp : dateValue(attempt.date);
  }

  function attemptStableKey(attempt) {
    return [
      attempt.problemId || "",
      attempt.titleKey || "",
      attempt.id || "",
      attempt.grade || "",
      attempt.taskType || "",
      attempt.assistance || "",
      attempt.note || "",
    ].map(String).join("|");
  }

  function recentSkillPenalty(skillId, attempts) {
    const count = attempts.slice(0, 7).filter((attempt) => attempt.skillId === skillId).length;
    return count * WEIGHTS.recentSkillEach;
  }

  function buildExcludedSet(input) {
    const values = [
      ...(input.skippedProblemIds || []),
      ...(input.recentlyCompletedProblemIds || []),
      input.activeProblemId,
    ];
    const excluded = new Set();
    for (const raw of values) {
      if (!raw) continue;
      const value = String(raw);
      excluded.add(value);
      if (value.startsWith("planned-")) {
        excluded.add(value.slice("planned-".length));
      } else {
        excluded.add(`planned-${value}`);
      }
    }
    return excluded;
  }

  function buildRecommendationId(today, candidate) {
    return buildRecommendationIdFor(ALGORITHM_VERSION, today, candidate);
  }

  function buildRecommendationIdFor(version, today, candidate) {
    if (version === V3_ALGORITHM_VERSION || version === V4_ALGORITHM_VERSION) {
      return `rec-${version}-${stableHash([today, candidate.id, candidate.taskType, candidate.goalContext?.id || ""].join("|"))}`;
    }
    return `rec-${version}-${stableHash([today, candidate.id, candidate.taskType, candidate.timeBoxMinutes].join("|"))}`;
  }

  function stableHash(value) {
    let hash = 2166136261;
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
  }

  function createSkillEvidence(id, label) {
    return {
      id,
      label: String(label || id),
      checkedTitles: new Set(),
      independentTitles: new Set(),
      designatedTransferTitles: new Set(),
      checked: false,
      independent: false,
      transferSupported: false,
      lastCheckedAt: "",
      lastIndependentAt: "",
    };
  }

  function normalizeState(state) {
    return {
      ...(state && typeof state === "object" ? state : {}),
      problems: Array.isArray(state?.problems) ? state.problems : [],
      sessions: Array.isArray(state?.sessions) ? state.sessions : [],
    };
  }

  function filterCatalogByStudyScope(catalog, scope) {
    const values = Array.isArray(catalog) ? catalog : [];
    if (!STUDY_LIST_SCOPES.includes(scope) || scope === "all") return values;
    return values.filter((plan) => Array.isArray(plan?.listMemberships) &&
      (scope === "auto" ? CURRICULUM_LISTS.some((list) => plan.listMemberships.includes(list)) : plan.listMemberships.includes(scope))
    );
  }

  function filterProblemsByStudyScope(problems, scope, catalog = null) {
    const values = Array.isArray(problems) ? problems : [];
    if (!STUDY_LIST_SCOPES.includes(scope) || scope === "all") return values;
    return values.filter((problem) => {
      const explicit = Array.isArray(problem?.listMemberships) ? problem.listMemberships : [];
      if (scope === "auto" ? CURRICULUM_LISTS.some((list) => explicit.includes(list)) : explicit.includes(scope)) return true;
      if (Array.isArray(catalog)) {
        const matched = findCatalogMatch(problem, catalog);
        const memberships = matched?.listMemberships || [];
        return scope === "auto" ? CURRICULUM_LISTS.some((list) => memberships.includes(list)) : memberships.includes(scope);
      }
      return false;
    });
  }

  function candidateSlug(problem = {}) {
    const raw = String(problem.titleSlug || problem.slug || slugFromUrl(problem.url) || slugify(problem.title))
      .trim()
      .toLowerCase()
      .replace(/\/+$/g, "")
      .replace(/\bsoduku\b/g, "sudoku");
    return catalogMemberships?.canonicalSlug(raw) ?? raw;
  }

  function slugFromUrl(value) {
    const match = String(value || "").match(/leetcode\.com\/problems\/([^/?#]+)/i);
    return match?.[1] || "";
  }

  function skillIdFor(topic) {
    const id = slugify(topic || "general") || "general";
    return ({
      "math-and-geometry": "math-geometry",
      "arrays-hashing": "arrays-and-hashing",
    })[id] || id;
  }

  function patternIdFor(problem = {}) {
    const rawPattern = problem.patternId || problem.primaryPattern || problem.pattern ||
      (Array.isArray(problem.patternIds) ? problem.patternIds[0] : "");
    // Unknown patterns must not collapse into one topic-wide bucket. They are
    // intentionally ineligible for Hard acquisition until explicit metadata
    // exists, but their per-problem evidence can still guide ranking.
    return slugify(rawPattern) || CANONICAL_PATTERNS[candidateSlug(problem)] || `unknown:${candidateSlug(problem)}`;
  }

  function hasPatternMetadata(problem = {}) {
    return Boolean(
      String(problem.patternId || problem.primaryPattern || problem.pattern || "").trim() ||
      (Array.isArray(problem.patternIds) && problem.patternIds.some((pattern) => String(pattern || "").trim())) ||
      Boolean(CANONICAL_PATTERNS[candidateSlug(problem)])
    );
  }

  function slugify(value) {
    return String(value || "").toLowerCase().replace(/\bsoduku\b/g, "sudoku").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  function normalizeTitle(value) {
    return String(value || "").toLowerCase().replace(/\bsoduku\b/g, "sudoku").replace(/[^a-z0-9]+/g, " ").trim();
  }

  function normalizeDifficulty(value) {
    const text = String(value || "Medium").toLowerCase();
    if (text.startsWith("easy")) return "Easy";
    if (text.startsWith("hard")) return "Hard";
    return "Medium";
  }

  function difficultyRank(value) {
    return { Easy: 0, Medium: 1, Hard: 2 }[normalizeDifficulty(value)];
  }

  function isValidCalendarYmd(year, month, day) {
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
    if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
    const utc = new Date(Date.UTC(year, month - 1, day));
    return utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day;
  }

  function normalizeDate(value) {
    if (!value) return "";
    if (typeof value === "string") {
      const trimmed = value.trim();
      const ymd = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (ymd) {
        return isValidCalendarYmd(Number(ymd[1]), Number(ymd[2]), Number(ymd[3])) ? trimmed : "";
      }
      if (/^\d+$/.test(trimmed)) return "";
    }
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const formatted = localDateKey(date);
    const [y, m, d] = formatted.split("-").map(Number);
    return isValidCalendarYmd(y, m, d) ? formatted : "";
  }

  function localDateKey(value = new Date()) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function normalizeTimestamp(value) {
    const timestamp = timestampValue(value);
    return timestamp ? new Date(timestamp).toISOString() : "";
  }

  function timestampValue(value) {
    if (!value) return NaN;
    const date = value instanceof Date ? value : new Date(value);
    const timestamp = date.getTime();
    return Number.isFinite(timestamp) ? timestamp : NaN;
  }

  function dateDiffDays(from, to) {
    const fromValue = dateValue(from);
    const toValue = dateValue(to);
    if (!Number.isFinite(fromValue) || !Number.isFinite(toValue)) return 0;
    return Math.floor((toValue - fromValue) / 86400000);
  }

  function dateValue(value) {
    const normalized = normalizeDate(value);
    return normalized ? new Date(`${normalized}T12:00:00Z`).getTime() : NaN;
  }

  function maxDate(a, b) {
    if (!a) return b;
    if (!b) return a;
    return a > b ? a : b;
  }

  function addDaysDate(value, days) {
    const normalized = normalizeDate(value);
    if (!normalized) return "";
    const date = new Date(`${normalized}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + Number(days || 0));
    return date.toISOString().slice(0, 10);
  }

  function positiveNumber(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : fallback;
  }

  function normalizeProblemPreference(value) {
    return PROBLEM_PREFERENCES.includes(value) ? value : "smart";
  }

  function candidateExperience(problem = {}, options = {}) {
    const throughDate = normalizeDate(options.throughDate);
    const throughTimestamp = timestampValue(options.throughTimestamp);
    const history = Array.isArray(problem.reviewHistory) ? problem.reviewHistory : [];
    const hasHistory = history.some((entry) => {
      if (!entry) return false;
      if (throughDate) {
        const entryDate = normalizeDate(entry.date || entry.occurredAt || entry.createdAt);
        if (entryDate && entryDate > throughDate) return false;
      }
      if (Number.isFinite(throughTimestamp)) {
        const ts = timestampValue(entry.occurredAt || entry.completedAt || entry.createdAt);
        if (Number.isFinite(ts) && ts > throughTimestamp) return false;
      }
      return (
        ["red", "yellow", "green", "imported"].includes(entry?.grade) ||
        (entry?.kind === "familiarity" && !entry.revokedAt)
      );
    });
    if (hasHistory) return "review";
    if (throughDate) return "new";
    return Number(problem.completionCount || 0) > 0 ||
      Boolean(problem.firstAttemptAt || problem.lastReviewedAt)
      ? "review"
      : "new";
  }

  function preferenceAllowsCandidate(candidate, preference) {
    if (preference === "new") return candidate.experience === "new";
    if (preference === "review") return candidate.experience === "review";
    return true;
  }

  function noCandidateReasonCodes(eligibleCandidates, preference) {
    const reasonCodes = ["no-eligible-candidate"];
    if (preference !== "smart" && eligibleCandidates.length > 0) {
      reasonCodes.push("preference-no-candidate", `preference-${preference}`);
    }
    return reasonCodes;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function unique(values) {
    return [...new Set(values)];
  }

  function uniqueBy(values, keyFn) {
    const seen = new Set();
    return values.filter((value) => {
      const key = keyFn(value);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  return Object.freeze({
    ALGORITHM_VERSION,
    V2_ALGORITHM_VERSION,
    V22_ALGORITHM_VERSION,
    V3_ALGORITHM_VERSION,
    V4_ALGORITHM_VERSION,
    EVIDENCE_WINDOW_DAYS,
    EXACT_TITLE_COOLDOWN_HOURS,
    TRANSFER_DEBT_WINDOW,
    INDEPENDENT_CHECKPOINT,
    PROBLEM_PREFERENCES,
    WEIGHTS,
    recommendNextRep,
    recommendNextRepV2,
    recommendNextRepV22,
    recommendNextRepV3,
    recommendNextRepV4,
    v4PlanSummary,
    v4ImportExposure,
    v4DueDates,
    v4ProblemSchedule,
    deriveEvidence,
    deriveV2Evidence,
    deriveV3Evidence,
    summarizeStudyListEvidence,
    unfamiliarMediums,
    buildCandidates,
    calculateFamiliarityTransition,
    familiarityEvents,
    localDateKey,
    properAttempts,
    attemptOccurrenceTimestamp,
    skillIdFor,
    patternIdFor,
    filterCatalogByStudyScope,
    catalogOrderForScope,
  });
});
