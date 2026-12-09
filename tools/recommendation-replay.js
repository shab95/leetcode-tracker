#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const engine = require(path.join(root, "recommendation-engine.js"));
const StateV5 = require(path.join(root, "state-v5.js"));
const { problemSlug } = require("../catalog-memberships.js");
const { loadStudyCatalog } = require("../study-catalog.js");
const today = process.env.REPLAY_START || "2026-08-01";
const repCount = Number(process.env.REPLAY_REPS || 30);
const budgets = (process.env.REPLAY_BUDGETS || "30,45,60")
  .split(",")
  .map(Number)
  .filter((value) => Number.isFinite(value) && value > 0);

function loadJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function addDays(dateString, days) {
  const date = new Date(`${dateString}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function clone(value) {
  return structuredClone(value);
}

function ensureProblem(state, result, catalog) {
  const pick = result.public;
  const planned = catalog.match(pick);
  const slug = planned?.slug || problemSlug(pick);
  const existing = state.problems.find((problem) =>
    problem.id === pick.problemId || (slug && problemSlug(problem) === slug));
  if (existing) return existing;

  const created = {
    id: String(pick.problemId),
    title: String(pick.title),
    titleSlug: slug,
    url: String(pick.url || ""),
    topic: planned?.topic || "",
    difficulty: pick.difficulty,
    patternId: planned?.patternId || planned?.pattern || "",
    stage: 0,
    nextReview: "",
    completionCount: 0,
    reviewHistory: [],
    listMemberships: planned?.listMemberships || [],
  };
  state.problems.push(created);
  return created;
}

function applySyntheticGrade(state, result, date, index, catalog) {
  const problem = ensureProblem(state, result, catalog);
  const previousStage = Number.isFinite(Number(problem.stage)) ? Number(problem.stage) : 0;
  const grade = index % 9 === 8 ? "red" : index % 5 === 4 ? "yellow" : "green";
  const solutionQuality = { green: "expected", yellow: "suboptimal", red: "not-applicable" }[grade];
  const transition = StateV5.getGradeTransition(grade, previousStage, date, problem.nextReview, { solutionQuality });
  const nextStage = transition.newStage;
  const attemptType = Array.isArray(problem.reviewHistory) && problem.reviewHistory.some((entry) => ["red", "yellow", "green"].includes(entry.grade))
    ? "review"
    : "new";
  problem.reviewHistory = Array.isArray(problem.reviewHistory) ? problem.reviewHistory : [];
  problem.reviewHistory.push({
    id: `replay-${index}`,
    date,
    occurredAt: `${date}T12:00:00.000Z`,
    createdAt: `${date}T12:00:00.000Z`,
    grade,
    taskType: result.private?.taskType || "",
    attemptType,
    assistance: grade === "yellow" ? "hint" : "none",
    solutionQuality,
    nextReview: transition.nextReview,
  });
  problem.stage = nextStage;
  problem.nextReview = transition.nextReview;
  problem.lastGrade = grade;
  problem.lastReviewedAt = date;
  problem.completionCount = Number(problem.completionCount || 0) + 1;
}

function simulate(label, recommender, baseline, catalog) {
  const state = clone(baseline);
  const trace = [];
  const laneCounts = {};
  const taskCounts = {};
  const difficultyCounts = {};
  let previousTitle = "";
  let previousSkill = "";
  let exactRepeats = 0;
  let topicRepeats = 0;
  let noOps = 0;

  for (let index = 0; index < repCount; index += 1) {
    const date = addDays(today, index);
    const capacityMinutes = budgets[index % budgets.length] || 45;
    const result = recommender({
      today: date,
      now: `${date}T12:00:00.000Z`,
      state,
      catalog: catalog.catalog,
      capacityMinutes,
    });
    const row = {
      rep: index + 1,
      date,
      capacityMinutes,
      title: result.public?.title || null,
      difficulty: result.public?.difficulty || null,
      lane: result.private?.lane || null,
      taskType: result.private?.taskType || null,
      skillId: result.private?.primarySkillIds?.[0] || null,
      reasonCodes: result.private?.reasonCodes || [],
    };
    trace.push(row);
    if (!result.public) {
      noOps += 1;
      continue;
    }
    if (row.title === previousTitle) exactRepeats += 1;
    if (row.skillId && row.skillId === previousSkill) topicRepeats += 1;
    previousTitle = row.title;
    previousSkill = row.skillId;
    laneCounts[row.lane] = (laneCounts[row.lane] || 0) + 1;
    taskCounts[row.taskType] = (taskCounts[row.taskType] || 0) + 1;
    difficultyCounts[row.difficulty] = (difficultyCounts[row.difficulty] || 0) + 1;
    applySyntheticGrade(state, result, date, index, catalog);
  }

  const served = trace.filter((row) => row.title);
  const uniqueTitles = new Set(served.map((row) => row.title)).size;
  return {
    label,
    reps: repCount,
    served: served.length,
    noOps,
    uniqueTitles,
    exactRepeatTransitions: exactRepeats,
    sameTopicTransitions: topicRepeats,
    noveltyRate: served.length ? Number((uniqueTitles / served.length).toFixed(3)) : 0,
    laneCounts,
    taskCounts,
    difficultyCounts,
    trace,
  };
}

const stateFile = process.env.REPLAY_STATE ? path.resolve(process.env.REPLAY_STATE) : [
  "data/tracker-state.json", "data/qa-tracker-state.json", "data/fixtures/qa-state.json",
].map((file) => path.join(root, file)).find((file) => fs.existsSync(file));
const catalog = loadStudyCatalog();
const baseline = StateV5.migrateStateToV5(loadJson(stateFile), { catalog });

const legacy = simulate("readiness-v1.9", engine.recommendNextRep, baseline, catalog);
const v2 = simulate(engine.V2_ALGORITHM_VERSION, engine.recommendNextRepV2, baseline, catalog);
const v3 = simulate(engine.V3_ALGORITHM_VERSION, engine.recommendNextRepV3, baseline, catalog);

console.log(JSON.stringify({ stateFile, startDate: today, repCount, budgets, comparisons: [legacy, v2, v3] }, null, 2));
