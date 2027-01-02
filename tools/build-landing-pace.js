#!/usr/bin/env node
"use strict";
// Writes solve-landing-data.js: the six-month estimates and graph on the landing page. Every run is the
// app's own v4 picker, with the rules production uses, for a new account and one simulated person, who stays at the same level throughout.
// Each pace and level gets three runs, spread over that level's share of new Mediums solved unaided.
// The graph shows the middle run. The range is the lowest and highest of the three. Takes over an hour.
const fs = require("node:fs");
const path = require("node:path");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const root = path.resolve(__dirname, "..");
const DAY_PACES = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15];
const WEEK_PACES = [1, 2, 3, 4, 5, 6, 7, 10, 14, 20, 25, 30, 35];
const PACES = [...new Set([...DAY_PACES.map((pace) => pace * 7), ...WEEK_PACES])].sort((a, b) => a - b);
const LEVELS = { beginner: [0.1, 0.2, 0.3], intermediate: [0.4, 0.5, 0.6], expert: [0.7, 0.8, 0.9] };
const SHOW_REPEATS_UP_TO = 35;
const DAYS = 182;
const START = "2027-01-04";

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function simulate(perWeek, seed, mediums) {
  const SOLVES = { Easy: mediums + (1 - mediums) * 0.4, Medium: mediums, Hard: mediums * 0.6 };
  const engine = require(path.join(root, "recommendation-engine.js"));
  const stateTools = require(path.join(root, "state-v5.js"));
  const study = require(path.join(root, "study-catalog.js")).loadStudyCatalog();
  // The whole catalog: once a topic's study list problems run out, the picker moves on to others.
  const full = study.catalog.filter((problem) => !problem.premium || !problem.extended);
  const core = full.filter((problem) => !problem.extended);
  const buckets = new Map();
  for (const problem of full.filter((item) => item.extended).sort((a, b) => (a.popularityRank || 1e9) - (b.popularityRank || 1e9))) {
    const key = `${problem.topic}|${problem.difficulty}`;
    buckets.set(key, [...(buckets.get(key) || []), problem]);
  }
  const started = [];
  // The picker only looks at the twelve most liked problems not started yet per topic and difficulty.
  const near = () => [...core, ...started, ...[...buckets.values()].flatMap((list) => list.slice(0, 12))];
  let catalog = near();
  const bySlug = new Map(full.map((problem) => [problem.slug, problem]));
  const next = random(seed * 97 + perWeek);
  const state = stateTools.migrateStateToV5({ version: 5, problems: [] }, { catalog: study });
  const visits = new Map();
  let reps = 0;
  for (let day = 0; day < DAYS; day += 1) {
    const date = new Date(`${START}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + day);
    const today = date.toISOString().slice(0, 10);
    const due = Math.floor((day + 1) * perWeek / 7);
    for (let minutes = 7 * 60; reps < due; minutes += 60, reps += 1) {
      const now = `${today}T${String(Math.floor(minutes / 60)).padStart(2, "0")}:00:00.000Z`;
      const pick = engine.recommendNextRepV4({ today, now, state, catalog, studyListScope: "auto", openOutsidePicks: true, releasedFollowUps: true }).public;
      if (!pick) throw new Error(`No pick on day ${day}`);
      const slug = pick.problemId.startsWith("planned-") ? pick.problemId.slice(8) : study.match(pick).slug;
      const planned = bySlug.get(slug);
      let problem = state.problems.find((item) => item.titleSlug === slug);
      const fresh = !problem;
      if (fresh) {
        problem = { id: `planned-${slug}`, title: planned.title, titleSlug: slug, url: planned.url, topic: planned.topic,
          difficulty: planned.difficulty, patternId: planned.patternId || "", stage: 0, nextReview: "", completionCount: 0,
          reviewHistory: [], listMemberships: planned.listMemberships || [] };
        state.problems.push(problem);
        if (planned.extended) {
          started.push(planned);
          buckets.get(`${planned.topic}|${planned.difficulty}`).splice(buckets.get(`${planned.topic}|${planned.difficulty}`).indexOf(planned), 1);
          catalog = near();
        }
        visits.set(slug, []);
      }
      const chance = fresh ? SOLVES[planned.difficulty] : Math.min(0.95, SOLVES[planned.difficulty] + 0.25);
      const roll = next();
      const cause = next();
      const grade = roll < chance ? "green" : roll < chance + (1 - chance) / 2 ? "yellow" : "red";
      const solutionQuality = { green: "expected", yellow: "suboptimal", red: "not-applicable" }[grade];
      const move = stateTools.getGradeTransition(grade, Number(problem.stage) || 0, today, problem.nextReview, { solutionQuality });
      problem.reviewHistory.push({ id: `s${reps}`, date: today, occurredAt: now, createdAt: now, grade, taskType: "assessment",
        attemptType: "review", assistance: grade === "yellow" ? "hint" : "none", solutionQuality, nextReview: move.nextReview, elapsedMinutes: 20,
        blocker: grade === "green" ? null : cause < 0.5 ? "wrong-approach" : cause < 0.85 ? "implementation" : "time" });
      Object.assign(problem, { stage: move.newStage, nextReview: move.nextReview, lastGrade: grade, lastReviewedAt: today });
      visits.get(slug).push(grade === "green" ? day + 1 : -(day + 1));
    }
  }
  return [...visits].map(([slug, days]) => ({ title: bySlug.get(slug).title, difficulty: bySlug.get(slug).difficulty, days }));
}

if (!isMainThread) parentPort.postMessage(simulate(...workerData));
else {
  // The biggest runs start first, so none is left running alone at the end.
  const jobs = PACES.flatMap((pace) => Object.entries(LEVELS).flatMap(([level, shares]) => shares.map((share, index) => ({ pace, level, index, share }))));
  const runs = {};
  const work = () => {
    const job = jobs.pop();
    if (!job) return Promise.resolve();
    return new Promise((resolve, reject) => {
      new Worker(__filename, { workerData: [job.pace, job.index + 1, job.share] }).once("message", (result) => {
        ((runs[job.level] ??= {})[job.pace] ??= [])[job.index] = result;
        console.log(job.level, job.share, "at", job.pace, "a week:", result.length);
        resolve();
      }).once("error", reject);
    }).then(work);
  };
  Promise.all(Array.from({ length: Math.max(1, require("node:os").availableParallelism() - 1) }, work)).then(() => {
    const titles = [];
    const levels = {};
    const numbers = new Map();
    const numberOf = (title, difficulty) => {
      if (!numbers.has(title)) numbers.set(title, titles.push([title, difficulty[0]]) - 1);
      return numbers.get(title);
    };
    // The best-known problems come first, because the dial and the import list show those.
    for (const { title, difficulty } of runs.intermediate[14][1]) numberOf(title, difficulty);
    for (const level of Object.keys(LEVELS)) {
      levels[level] = {};
      for (const pace of PACES) {
        const three = runs[level][pace];
        const bySize = [...three].sort((a, b) => a.length - b.length);
        levels[level][pace] = {
          // How many problems were started by the end of each week, in the lowest and the highest run.
          range: [bySize[0], bySize[2]].map((run) => Array.from({ length: DAYS / 7 }, (_, week) => run.filter(({ days }) => Math.abs(days[0]) <= (week + 1) * 7).length)),
          // One problem per row: [title number, day of each visit]. A negative day is a miss.
          // Bigger plans keep only the first visit, because their repeats would be a blur.
          rows: bySize[1].map(({ title, difficulty, days }) => (pace <= SHOW_REPEATS_UP_TO ? [numberOf(title, difficulty), ...days] : days[0])),
        };
      }
    }
    fs.writeFileSync(path.join(root, "solve-landing-data.js"),
      `// Generated by tools/build-landing-pace.js. Do not edit by hand.\nwindow.SOLVE_LANDING_DATA = ${JSON.stringify({ days: DAYS, dayPaces: DAY_PACES, weekPaces: WEEK_PACES, titles, levels })};\n`);
  });
}
