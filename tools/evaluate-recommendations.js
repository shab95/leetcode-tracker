#!/usr/bin/env node
"use strict";
// Compares follow-up rules by running the app's own v4 picker for made-up learners.
//
//   node tools/evaluate-recommendations.js [--policies A,B] [--profiles beginner] [--schedules steady] [--seeds 3] [--out file]
//
// It measures what gets recommended, not what anyone learns: a learner's chance of solving a problem is
// fixed in advance and never improves, whatever the picker does. Real accounts are never read. Set
// EVAL_HISTORY to a module exporting { start, load() } to add a "history" learner from your own export.
const fs = require("node:fs");
const path = require("node:path");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const root = path.resolve(__dirname, "..");

const POLICIES = {
  none: { hard: "never", slow: "never" },
  A: { hard: "always", slow: "always" },
  B: { hard: "recurring", slow: "always" },
  C: { hard: "prefer", slow: "prefer" },
  released: { hard: "never", slow: "always" }, // what production uses
};
// Suffixes add spacing and limits: g2 = two unrelated problems first, s2 = at most 2 of the last 6 new
// problems, n = no chains, m = misses go first, k = a waiting topic keeps its difficulty, d2 = easier
// after two misses in a row in a topic, x = misses ignore the spacing and the limit. "B-g2s2n" combines them.
function policyFor(name) {
  const [base, extra = ""] = name.split("-");
  const rules = { chain: true, gap: 0, share: null, missesExempt: false, ...POLICIES[base] };
  for (const [, key, value] of extra.matchAll(/([gsnxmkd])(\d*)/g)) {
    if (key === "g") rules.gap = Number(value);
    if (key === "s") rules.share = Number(value) / 6;
    if (key === "n") rules.chain = false;
    if (key === "m") rules.missesFirst = true;
    if (key === "d") rules.stepDown = Number(value);
    if (key === "k") rules.keepLevel = true;
    if (key === "x") rules.missesExempt = true;
  }
  return rules;
}

// Chance of solving a new problem alone, before the learner's strong and weak techniques.
const PROFILES = {
  struggling: { Easy: 0.3, Medium: 0.08, Hard: 0.02 },
  beginner: { Easy: 0.5, Medium: 0.2, Hard: 0.05 },
  intermediate: { Easy: 0.8, Medium: 0.5, Hard: 0.25 },
  advanced: { Easy: 0.95, Medium: 0.8, Hard: 0.55 },
  imported: { Easy: 0.8, Medium: 0.5, Hard: 0.25, imports: 150 },
  // New problems as solved in the export since July 2026.
  history: { Easy: 0.81, Medium: 0.37, Hard: 0.29 },
};
const SCHEDULES = {
  steady: { days: 90, reps: () => 3 },
  uneven: { days: 90, reps: (roll) => (roll < 0.45 ? 0 : 1 + Math.floor((roll - 0.45) / 0.55 * 7)) },
  break: { days: 90, reps: (_, day) => (day >= 35 && day < 63 ? 0 : 3) },
  light: { days: 120, reps: () => 1 },
  heavy: { days: 45, reps: () => 8 },
};
// Guesses about how practice might help, to see whether the best rule depends on them. Not evidence.
const LEARNING = {
  narrow: { technique: 0.06 },
  spaced: { technique: 0.06, spaced: true },
  broad: { technique: 0.02, topic: 0.01, all: 0.0006 },
};
const TROUBLE = {
  help: { implementation: 14, "wrong-approach": 20, "no-start": 13, "plan-steps": 8, time: 4 },
  red: { "no-start": 21, "wrong-approach": 34, implementation: 4, "plan-steps": 5, time: 1 },
};

function hash(text) {
  let h = 2166136261;
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const normal = (text) => Math.sqrt(-2 * Math.log(1 - hash(`${text}a`))) * Math.cos(2 * Math.PI * hash(`${text}b`));
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
function draw(weights, roll) {
  const entries = Object.entries(weights);
  let left = roll * entries.reduce((sum, [, weight]) => sum + weight, 0);
  return (entries.find(([, weight]) => (left -= weight) < 0) || entries.at(-1))[0];
}
const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10);

function simulate({ policy, profile, schedule, seed, learning = "", hardRate = 0.42, trace = false }) {
  const engine = require(path.join(root, "recommendation-engine.js"));
  const stateTools = require(path.join(root, "state-v5.js"));
  const patterns = require(path.join(root, "data/practice-patterns.js"));
  const study = require(path.join(root, "study-catalog.js")).loadStudyCatalog();
  const history = profile === "history" ? require(path.resolve(process.env.EVAL_HISTORY)) : null;
  const level = PROFILES[profile];
  const plan = SCHEDULES[schedule];
  const rules = policyFor(policy);
  const start = history?.start || "2027-01-04";
  const state = history ? history.load() : stateTools.migrateStateToV5({ version: 5, problems: [] }, { catalog: study });
  const catalogAll = study.catalog.filter((problem) => !problem.premium || !problem.extended || state.trainingProfile?.leetcodePremium);
  const bySlug = new Map(study.catalog.map((problem) => [problem.slug, problem]));
  const key = `${profile}${seed}`;
  if (level.imports) {
    const liked = catalogAll.filter((problem) => problem.difficulty !== "Hard").sort((a, b) => (a.popularityRank || 1e9) - (b.popularityRank || 1e9)).slice(0, 700);
    state.leetcodeImportHistory = liked.map((problem) => [hash(`${key}i${problem.slug}`), problem]).sort((a, b) => a[0] - b[0]).slice(0, level.imports)
      .map(([roll, problem]) => ({ slug: problem.slug, title: problem.title, capturedAt: `${start}T08:00:00.000Z`, lastSubmitted: addDays(start, -10 - Math.floor(roll * 4000)),
        lastAccepted: hash(`${key}ok${problem.slug}`) < 0.85, everAccepted: hash(`${key}ok${problem.slug}`) < 0.85, coverage: "complete", submissions: [] }));
  }
  const techniqueOf = (slug) => {
    const problem = bySlug.get(slug);
    const pattern = patterns.describe(problem);
    return `${problem.topic}:${pattern && pattern.source !== "topic" ? pattern.id : "topic"}`;
  };
  // Same learner, same strengths and same luck on a given problem under every policy.
  const gained = new Map(); // only with --learning, where practice is assumed to help
  const gain = (name, amount) => gained.set(name, Math.min(0.4, (gained.get(name) || 0) + amount));
  const strength = (slug) => clamp(normal(key + techniqueOf(slug)) * 0.2, -0.4, 0.4)
    + (gained.get(techniqueOf(slug)) || 0) + (gained.get(bySlug.get(slug).topic) || 0) + (gained.get("all") || 0);
  const chanceOf = (slug) => clamp(level[bySlug.get(slug).difficulty] + strength(slug), 0.02, 0.97);

  const started = new Set(state.problems.map((problem) => problem.titleSlug));
  const core = catalogAll.filter((problem) => !problem.extended);
  const extra = catalogAll.filter((problem) => problem.extended && started.has(problem.slug));
  const buckets = new Map();
  for (const problem of catalogAll.filter((item) => item.extended && !started.has(item.slug)).sort((a, b) => (a.popularityRank || 1e9) - (b.popularityRank || 1e9))) {
    const name = `${problem.topic}|${problem.difficulty}`;
    buckets.set(name, [...(buckets.get(name) || []), problem]);
  }
  // The picker only looks at the most liked problems not started yet per topic and difficulty. An import
  // can push it further down the list, so those learners get a deeper one.
  const depth = level.imports ? 40 : 12;
  const near = () => [...core, ...extra, ...[...buckets.values()].flatMap((list) => list.slice(0, depth))];
  let catalog = near();

  const log = [];
  const lastPracticed = new Map();
  const mediums = core.filter((problem) => problem.difficulty === "Medium");
  const exam = () => 100 * mediums.reduce((sum, problem) => sum + chanceOf(problem.slug), 0) / mediums.length;
  const examBefore = exam();
  const visits = {};
  const daily = [];
  let lastDay = start;
  for (let day = 0; day < plan.days; day += 1) {
    const today = addDays(start, day);
    const reps = plan.reps(hash(`${seed}day${day}`), day);
    for (let index = 0; index < reps; index += 1) {
      const now = `${today}T${String(10 + index).padStart(2, "0")}:00:00.000Z`;
      const result = engine.recommendNextRepV4({ today, now, state, catalog, studyListScope: "auto", openOutsidePicks: true,
        useImportExposure: true, memoryChecks: true, v4FollowUps: rules });
      if (!result.public) {
        log.push({ day, none: true });
        continue;
      }
      const id = String(result.public.problemId);
      let problem = state.problems.find((item) => item.id === id);
      const slug = problem ? problem.titleSlug : id.replace(/^planned-/, "");
      const planned = bySlug.get(slug);
      const fresh = !problem?.reviewHistory.some((entry) => ["green", "yellow", "red"].includes(entry.grade));
      if (!problem) {
        problem = { id: `p-${slug}`, title: planned.title, titleSlug: slug, url: planned.url, topic: planned.topic, difficulty: planned.difficulty,
          patternId: planned.patternId || "", stage: 0, nextReview: "", completionCount: 0, listMemberships: planned.listMemberships || [], reviewHistory: [] };
        state.problems.push(problem);
        if (planned.extended && !started.has(slug)) {
          const list = buckets.get(`${planned.topic}|${planned.difficulty}`);
          list.splice(list.indexOf(planned), 1);
          extra.push(planned);
          catalog = near();
        }
        started.add(slug);
      }
      const visit = (visits[slug] = (visits[slug] || 0) + 1);
      const luck = (name) => hash(`${key}${slug}${visit}${name}`);
      const chance = chanceOf(slug);
      const alone = luck("solve") < (fresh ? chance : Math.min(0.95, chance + 0.35));
      const slow = alone && luck("slow") < { Easy: 0.03, Medium: 0.08, Hard: 0.12 }[planned.difficulty];
      // Weak techniques feel hard more often, also when solved alone.
      const hard = alone && !slow && luck("hard") < clamp((fresh ? hardRate : hardRate * 0.4) - strength(slug), 0.03, 0.9);
      const grade = alone ? (slow ? "yellow" : "green") : luck("help") < 0.45 ? "yellow" : "red";
      const solutionQuality = grade === "red" ? "not-applicable" : "expected";
      const entry = { id: `s${log.length}`, attemptId: `s${log.length}`, date: today, occurredAt: now, createdAt: now, grade, gradingVersion: 2,
        assistance: alone ? "none" : luck("kind") < 0.6 ? "solution" : "hint", solutionQuality, elapsedMinutes: slow ? 60 : 20,
        taskType: result.private.taskType, attemptType: fresh ? "new" : "review",
        friction: hard ? draw({ "hard-approach": 5, "hard-steps": 3, "hard-code": 3 }, luck("part")) : "none",
        ...(alone ? {} : { blocker: draw(TROUBLE[grade === "red" ? "red" : "help"], luck("why")) }) };
      if (LEARNING[learning]) {
        const rest = lastPracticed.has(techniqueOf(slug)) ? day - lastPracticed.get(techniqueOf(slug)) : 30;
        const { technique = 0, topic = 0, all = 0, spaced = false } = LEARNING[learning];
        const worth = spaced ? Math.min(1, 0.25 + rest / 14) : 1;
        gain(techniqueOf(slug), technique * worth);
        gain(planned.topic, topic * worth);
        gain("all", all);
        lastPracticed.set(techniqueOf(slug), day);
      }
      const move = stateTools.getGradeTransition(grade, Number(problem.stage) || 0, today, problem.nextReview, { solutionQuality, solvedAlone: alone });
      entry.nextReview = move.nextReview;
      problem.reviewHistory.push(entry);
      Object.assign(problem, { stage: move.newStage, nextReview: move.nextReview });
      log.push({ day, slug, fresh, topic: planned.topic, technique: techniqueOf(slug), difficulty: planned.difficulty, core: !planned.extended,
        chance, strength: strength(slug), alone, own: slow ? "slow" : hard ? "hard" : "", check: result.private.taskType === "memory-check",
        followUp: result.private.followUp, stage: result.private.topic?.stage, reasons: result.private.reasonCodes, waiting: result.private.outstandingFollowUps });
      lastDay = today;
    }
    daily.push(log.length);
  }
  const endInput = { today: lastDay, now: `${lastDay}T23:30:00.000Z`, state, catalog, studyListScope: "auto", openOutsidePicks: true, useImportExposure: true };
  const due = Object.values(engine.v4DueDates(endInput)).filter((item) => !item.retired && item.dueDate <= lastDay);
  if (trace) return log;
  return { ...measure(log, due), ...(LEARNING[learning] ? { "assumed gain on all Mediums": exam() - examBefore } : {}) };
}

function measure(log, due) {
  const reps = log.filter((item) => !item.none);
  const fresh = reps.filter((item) => item.fresh && !item.check);
  const share = (part, whole) => (whole.length ? Math.round(1000 * part.length / whole.length) / 10 : 0);
  const count = (list, field) => list.reduce((map, item) => map.set(item[field], (map.get(item[field]) || 0) + 1), new Map());
  const longestRun = (list, field) => {
    let best = 0;
    let run = 0;
    list.forEach((item, index) => {
      run = index && list[index - 1][field] === item[field] ? run + 1 : 1;
      best = Math.max(best, run);
    });
    return best;
  };
  const repeats = (list, field) => list.filter((item, index) => index && list[index - 1][field] === item[field]);
  // The longest wait between two appearances of a topic, counted from its first one to the end.
  const gaps = [...count(reps, "topic").keys()].map((topic) => {
    const at = reps.map((item, index) => [item, index]).filter(([item]) => item.topic === topic);
    const days = [...at.map(([item]) => item.day), reps.at(-1).day];
    const positions = [...at.map(([, index]) => index), reps.length - 1];
    const widest = (list) => Math.max(0, ...list.slice(1).map((value, index) => value - list[index]));
    return { days: widest(days), reps: widest(positions) };
  });
  const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] || 0;
  const targeted = fresh.filter((item) => item.followUp);
  const afterOwn = targeted.filter((item) => item.followUp.kind !== "miss");
  const primed = (item) => {
    const index = reps.indexOf(item);
    return reps.slice(0, index).some((earlier, position) => earlier.technique === item.technique && (item.day - earlier.day <= 7 || index - position <= 10));
  };
  // Judged by what came before, not by why the picker chose it.
  const cold = fresh.filter((item) => !primed(item));
  // A problem close to one that went wrong or felt hard, whatever it was called.
  const similar = fresh.filter((item) => reps.slice(0, reps.indexOf(item)).some((earlier) =>
    earlier.technique === item.technique && item.day - earlier.day <= 14 && (!earlier.alone || earlier.own)));
  // Of the problems that went wrong or felt hard, how many got a new problem with the same technique soon?
  const troubled = reps.filter((item) => (!item.alone || item.own) && item.day <= reps.at(-1).day - 14);
  const answered = share(troubled.filter((item) => reps.slice(reps.indexOf(item) + 1).some((later) =>
    later.fresh && later.technique === item.technique && later.day - item.day <= 14)), troubled);
  const freshTopics = [...count(fresh, "topic").values()];
  // How even the topics are: the number of equally used topics that would give the same mix.
  const effective = Math.exp(-freshTopics.reduce((sum, value) => sum + value / fresh.length * Math.log(value / fresh.length), 0));
  return {
    reps: reps.length,
    noPick: log.length - reps.length,
    fresh: fresh.length,
    targeted: targeted.length,
    "targeted %": share(targeted, fresh),
    "after own solve": afterOwn.length,
    "similar to recent trouble %": share(similar, fresh),
    "new after trouble in 14 days %": answered,
    "own: weak technique %": share(afterOwn.filter((item) => item.strength < -0.05), afterOwn),
    "matched technique %": share(targeted.filter((item) => item.followUp.matched), targeted),
    curriculum: fresh.length - targeted.length,
    "study list": fresh.filter((item) => item.core).length,
    topics: freshTopics.length,
    "even topics": Math.round(effective * 10) / 10,
    "largest topic %": Math.round(1000 * Math.max(0, ...freshTopics) / fresh.length) / 10,
    techniques: count(fresh, "technique").size,
    "Mediums solved alone": fresh.filter((item) => item.difficulty === "Medium" && item.alone).length,
    "Easy %": share(fresh.filter((item) => item.difficulty === "Easy"), fresh),
    "Medium %": share(fresh.filter((item) => item.difficulty === "Medium"), fresh),
    "Hard %": share(fresh.filter((item) => item.difficulty === "Hard"), fresh),
    "topic gap max days": Math.max(...gaps.map((gap) => gap.days)),
    "topic gap median days": median(gaps.map((gap) => gap.days)),
    "same topic in a row %": share(repeats(reps, "topic"), reps),
    "longest topic run": longestRun(reps, "topic"),
    "new: same topic in a row %": share(repeats(fresh, "topic"), fresh),
    "new: longest topic run": longestRun(fresh, "topic"),
    "same technique in a row %": share(repeats(reps, "technique"), reps),
    "longest technique run": longestRun(reps, "technique"),
    "well matched %": share(fresh.filter((item) => item.chance >= 0.3 && item.chance <= 0.85), fresh),
    "too hard %": share(fresh.filter((item) => item.chance < 0.15), fresh),
    "too easy %": share(fresh.filter((item) => item.chance > 0.9), fresh),
    "cold %": share(cold, fresh),
    "cold Mediums": cold.filter((item) => item.difficulty === "Medium").length,
    "reviews due": due.length,
    "follow-ups waiting": reps.at(-1).waiting,
    "most follow-ups waiting": Math.max(...reps.map((item) => item.waiting)),
  };
}

function option(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index < 0 ? fallback : process.argv[index + 1];
}

if (!isMainThread) {
  parentPort.on("message", (job) => parentPort.postMessage({ job, result: simulate(job) }));
} else if (require.main === module) {
  const list = (name, fallback) => option(name, fallback).split(",");
  const policies = list("policies", "none,A,B,C");
  const profiles = list("profiles", Object.keys(PROFILES).filter((name) => name !== "history" || process.env.EVAL_HISTORY).join(","));
  const schedules = list("schedules", Object.keys(SCHEDULES).join(","));
  const seeds = Array.from({ length: Number(option("seeds", 3)) }, (_, index) => index + 1);
  const jobs = seeds.flatMap((seed) => profiles.flatMap((profile) => schedules.flatMap((schedule) => policies.map((policy) => ({ policy, profile, schedule, seed, learning: option("learning", ""), hardRate: Number(option("hard-rate", 0.42)) })))));
  const results = [];
  const began = Date.now();
  let open = 0;
  for (let index = 0; index < Math.min(jobs.length, require("node:os").availableParallelism()); index += 1) {
    const worker = new Worker(__filename, { workerData });
    open += 1;
    const next = () => {
      const job = jobs.shift();
      if (job) return worker.postMessage(job);
      worker.terminate();
      open -= 1;
      if (!open) finish();
    };
    worker.on("message", (message) => { results.push(message); if (option("out", "")) fs.writeFileSync(option("out", ""), JSON.stringify(results)); next(); });
    worker.on("error", (error) => { throw error; });
    next();
  }
  const finish = () => {
    if (option("out", "")) fs.writeFileSync(option("out", ""), JSON.stringify(results));
    const fields = Object.keys(results[0].result);
    const mean = (policy, field) => {
      const values = results.filter(({ job }) => job.policy === policy).map(({ result }) => result[field]);
      return values.reduce((sum, value) => sum + value, 0) / values.length;
    };
    console.log(["".padEnd(28), ...policies.map((policy) => policy.padStart(10))].join(""));
    for (const field of fields) console.log([field.padEnd(28), ...policies.map((policy) => mean(policy, field).toFixed(1).padStart(10))].join(""));
    console.log(`${results.length} runs, ${Math.round((Date.now() - began) / 1000)} s`);
  };
}

module.exports = { simulate, measure, policyFor, PROFILES, SCHEDULES };
