#!/usr/bin/env node
"use strict";
// Writes solve-landing-data.js: the six-month graph on the landing page. Each pace is a run of the
// app's own v4 picker for a new account, one simulated person who solves about half of new Mediums
// unaided. Of five runs per pace, the one with the middle number of problems is kept.
const fs = require("node:fs");
const path = require("node:path");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const root = path.resolve(__dirname, "..");
const PACES = [3, 5, 7, 10, 14];
const RUNS = 5;
const DAYS = 182;
const START = "2027-01-04";
const SOLVES = { Easy: 0.65, Medium: 0.5, Hard: 0.3 };

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function simulate(perWeek, seed) {
  const engine = require(path.join(root, "recommendation-engine.js"));
  const stateTools = require(path.join(root, "state-v5.js"));
  const study = require(path.join(root, "study-catalog.js")).loadStudyCatalog();
  const catalog = study.catalog.filter((problem) => !problem.extended);
  const bySlug = new Map(catalog.map((problem) => [problem.slug, problem]));
  const next = random(seed * 97 + perWeek);
  const state = stateTools.migrateStateToV5({ version: 5, problems: [] }, { catalog: study });
  const visits = new Map();
  let reps = 0;
  for (let day = 0; day < DAYS; day += 1) {
    const date = new Date(`${START}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + day);
    const today = date.toISOString().slice(0, 10);
    const due = Math.floor((day + 1) * perWeek / 7);
    for (let hour = 10; reps < due; hour += 3, reps += 1) {
      const now = `${today}T${hour}:00:00.000Z`;
      const pick = engine.recommendNextRepV4({ today, now, state, catalog, studyListScope: "auto", openOutsidePicks: true }).public;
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
        visits.set(slug, []);
      }
      const chance = fresh ? SOLVES[planned.difficulty] : Math.min(0.92, SOLVES[planned.difficulty] + 0.25);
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
  const jobs = PACES.flatMap((pace) => Array.from({ length: RUNS }, (_, seed) => [pace, seed + 1]));
  const runs = new Map(PACES.map((pace) => [pace, []]));
  const work = () => {
    const job = jobs.pop();
    if (!job) return Promise.resolve();
    return new Promise((resolve, reject) => {
      new Worker(__filename, { workerData: job }).once("message", (result) => { runs.get(job[0]).push(result); resolve(); }).once("error", reject);
    }).then(work);
  };
  Promise.all(Array.from({ length: Math.max(1, require("node:os").availableParallelism() - 1) }, work)).then(() => {
    const titles = [];
    const paces = {};
    for (const pace of [...PACES].reverse()) {
      const sorted = runs.get(pace).sort((a, b) => a.length - b.length);
      console.log(pace, "a week:", sorted.map((run) => run.length).join(", "));
      paces[pace] = sorted[Math.floor(RUNS / 2)].map(({ title, difficulty, days }) => {
        let at = titles.findIndex((item) => item[0] === title);
        if (at < 0) at = titles.push([title, difficulty[0]]) - 1;
        return [at, ...days];
      });
    }
    // One problem per row: [title index, day of each visit]. A negative day is a miss.
    fs.writeFileSync(path.join(root, "solve-landing-data.js"),
      `// Generated by tools/build-landing-pace.js. Do not edit by hand.\nwindow.SOLVE_LANDING_DATA = ${JSON.stringify({ days: DAYS, titles, paces })};\n`);
  });
}
