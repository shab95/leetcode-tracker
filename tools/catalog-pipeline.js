#!/usr/bin/env node
// Offline pipeline for labeling problems outside the study lists. Nothing here runs in the app.
// Labels describe a problem; data/catalog-review.js separately decides whether it may be recommended.
//
//   batch [--size 12,6]           first-batch slugs: screened candidates plus hand-picked Intervals
//                                 and Advanced Graphs problems, as JSON
//   holdout                       the curated problems used to test a labeler, as JSON
//   prompt <slugs.json> [--statements leetcode_questions.json]
//                                 one labeling request per problem (no curated answers included)
//   check <labels.jsonl>          automated consistency checks; exits 1 on errors
//   score <labels.jsonl>          accuracy against the curated holdout, per field
//   merge <a.jsonl> <b.jsonl>     fields both labelers agree on, and a queue of the rest for a person
//
// A label line: {"slug","labeler","recognized":true,
//   "topic":{"value","confidence"}, "technique":{"value","confidence"}, "kind":{"value","confidence"},
//   "approach":{"label","time","space","confidence"}, "relation":{"type","to","confidence"} | null}
// confidence is high, medium or low. A labeler that doesn't recognize a problem sets recognized:false.
const fs = require("node:fs");
const path = require("node:path");
const { describe } = require("../data/practice-patterns");
const { BY_SLUG: KINDS_BY_SLUG, KINDS } = require("../data/problem-kinds");
const { getApproachLadder } = require("../data/approach-ladders");
const study = require("../study-catalog").loadStudyCatalog();

const CATALOG = study.catalog;
const BY_SLUG = new Map(CATALOG.map((plan) => [plan.slug, plan]));
const CORE = CATALOG.filter((plan) => !plan.extended);
const TOPICS = [...new Set(CORE.map((plan) => plan.topic))];
const CONFIDENCE = ["high", "medium", "low"];
const RELATIONS = ["equivalent", "variant", "advanced"];
const curatedTechnique = (plan) => (describe(plan).source === "curated" ? describe(plan).id : "");
const CURATED = CATALOG.filter((plan) => curatedTechnique(plan) && KINDS_BY_SLUG[plan.slug]);
const TECHNIQUES = [...new Set(CURATED.map(curatedTechnique))].sort();
// Technique and topic pairs already used by curated problems; a new pair is a warning, not an error.
const PAIRS = new Set(CURATED.map((plan) => `${curatedTechnique(plan)}|${plan.topic}`));

// Hand-picked because their topics are thin or mislabeled by tag rules. Reviewed like any other.
const HAND_PICKED = {
  Intervals: ["interval-list-intersections", "remove-covered-intervals", "minimum-number-of-arrows-to-burst-balloons",
    "count-days-without-meetings", "video-stitching", "my-calendar-i", "my-calendar-ii",
    "maximum-number-of-events-that-can-be-attended", "corporate-flight-bookings", "count-ways-to-group-overlapping-ranges",
    "summary-ranges", "teemo-attacking", "determine-if-two-events-have-conflict", "points-that-intersect-with-cars"],
  "Advanced Graphs": ["path-with-maximum-probability", "find-the-city-with-the-smallest-number-of-neighbors-at-a-threshold-distance",
    "number-of-ways-to-arrive-at-destination", "number-of-restricted-paths-from-first-to-last-node",
    "find-minimum-time-to-reach-last-room-i", "find-the-safest-path-in-a-grid"],
};
// Known equivalents and near-variants from the step 2 audit; they are labeled, then reviewed as such.
const KNOWN_RELATED = new Set(["divide-array-in-sets-of-k-consecutive-numbers", "uncrossed-lines",
  "divide-intervals-into-minimum-number-of-groups", "find-the-smallest-divisor-given-a-threshold", "minimum-genetic-mutation"]);

const COMPETING_TAGS = {
  "Two Pointers": ["Two Pointers"], "Sliding Window": ["Sliding Window"], Stack: ["Stack", "Monotonic Stack"],
  "Binary Search": ["Binary Search"], "Linked List": ["Linked List"], Trees: ["Tree", "Binary Tree", "Binary Search Tree"],
  Tries: ["Trie"], "Heap / Priority Queue": ["Heap (Priority Queue)"], Backtracking: ["Backtracking"],
  Graphs: ["Graph", "Graph Theory", "Breadth-First Search", "Depth-First Search", "Union-Find", "Topological Sort"],
  "Advanced Graphs": ["Shortest Path", "Minimum Spanning Tree"], "1-D Dynamic Programming": ["Dynamic Programming"],
  "2-D Dynamic Programming": ["Dynamic Programming"], Greedy: ["Greedy"], Intervals: ["Sweep Line"],
  "Math & Geometry": ["Math", "Geometry", "Number Theory", "Combinatorics"], "Bit Manipulation": ["Bit Manipulation", "Bitmask"],
  "Arrays and Hashing": ["Array", "Hash Table", "String", "Counting", "Prefix Sum"],
};
const backedByTag = (plan) => (COMPETING_TAGS[plan.topic] || []).some((tag) => plan.tags.includes(tag));
// Traversal tags come with almost every tree and grid problem, so they don't compete with those topics.
const TRAVERSAL = new Set(["Breadth-First Search", "Depth-First Search"]);
const competing = (plan) => Object.entries(COMPETING_TAGS)
  .some(([topic, tags]) => topic !== plan.topic && topic !== "Arrays and Hashing" && !(COMPETING_TAGS[plan.topic] || []).some((t) => tags.includes(t)) &&
    tags.some((tag) => plan.tags.includes(tag) && !(TRAVERSAL.has(tag) && ["Trees", "Backtracking", "Math & Geometry"].includes(plan.topic))));

const ALL_HAND_PICKED = new Set(Object.values(HAND_PICKED).flat());

function firstBatch(medium = 12, easy = 6) {
  const out = [];
  for (const topic of TOPICS) {
    const picked = (HAND_PICKED[topic] || []).filter((slug) => BY_SLUG.get(slug)?.extended && !BY_SLUG.get(slug).premium);
    const screened = CATALOG.filter((plan) => plan.extended && !plan.premium && plan.topic === topic && plan.likes >= 500 &&
      plan.tags.length && backedByTag(plan) && !competing(plan) && !KNOWN_RELATED.has(plan.slug) && !ALL_HAND_PICKED.has(plan.slug))
      .sort((a, b) => a.popularityRank - b.popularityRank);
    for (const [difficulty, limit] of [["Medium", medium], ["Easy", easy]]) {
      const hand = picked.filter((slug) => BY_SLUG.get(slug).difficulty === difficulty);
      const rest = screened.filter((plan) => plan.difficulty === difficulty).map((plan) => plan.slug);
      for (const slug of [...hand, ...rest].slice(0, Math.max(limit, hand.length))) out.push({ slug, topic, difficulty, handPicked: hand.includes(slug) });
    }
  }
  // Hand-picked problems filed under another topic by the tag rules.
  for (const [topic, slugs] of Object.entries(HAND_PICKED)) {
    for (const slug of slugs) if (!out.some((row) => row.slug === slug) && BY_SLUG.get(slug)?.extended) {
      out.push({ slug, topic, difficulty: BY_SLUG.get(slug).difficulty, handPicked: true, catalogTopic: BY_SLUG.get(slug).topic });
    }
  }
  return out;
}

function holdout() {
  return CURATED.map((plan) => ({ slug: plan.slug, topic: plan.topic, difficulty: plan.difficulty }));
}

function readStatements(file) {
  if (!file) return new Map();
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  return new Map(raw.map((item) => item?.data?.question || item).map((q) => [q.titleSlug, q]));
}

// Upper bounds like "1 <= n <= 10^5" from a statement, used only to check complexity claims.
function constraintBound(statement) {
  const text = String(statement?.content || "").replace(/<[^>]+>/g, " ").replace(/&lt;/g, "<").replace(/&nbsp;/g, " ");
  const bounds = [...text.matchAll(/<=?\s*[\w.\[\]]+(?:\.length)?\s*<=?\s*(\d+)(?:\s*\^\s*(\d+)|\s*\*\s*10\s*\^\s*(\d+))?/g)]
    .map((m) => Number(m[1]) ** (m[2] ? Number(m[2]) : 1) * (m[3] ? 10 ** Number(m[3]) : 1));
  return bounds.length ? Math.max(...bounds.filter((n) => Number.isFinite(n) && n < 1e12)) : null;
}

function prompt(slugs, statements) {
  return slugs.map((slug) => {
    const plan = BY_SLUG.get(slug);
    const q = statements.get(slug);
    return {
      slug, title: plan.title, difficulty: plan.difficulty, leetcodeTags: plan.tags,
      ...(q ? { statement: String(q.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() } : {}),
      choose: { topic: TOPICS, technique: TECHNIQUES, kind: KINDS, relationType: RELATIONS, confidence: CONFIDENCE },
      relationTargets: "slugs from NeetCode 250 only",
    };
  });
}

const normO = (value) => String(value || "").toLowerCase().replace(/\s+/g, "").replace(/aux.*$/, "").replace(/·|\*/g, "");
// Rough rank of a time complexity, for checks only.
function timeRank(value) {
  const v = normO(value);
  if (/!|\^n|2\^|n\^n/.test(v)) return 6;
  if (/n\^3|n³/.test(v)) return 5;
  if (/n\^2|n²|n\*m|nm\)|m\*n|mn\)|n\*k|nk\)/.test(v)) return 4;
  if (/nlog|n\*log|mlog|klog|elog|vlog|\(e\+v\)log/.test(v)) return 3;
  if (/^o\((n|m|e|v|k|n\+m|m\+n|e\+v|v\+e|l|w|h)\)$/.test(v)) return 2;
  if (/log/.test(v)) return 1;
  if (v === "o(1)") return 0;
  return 3;
}

function readLabels(file) {
  return fs.readFileSync(file, "utf8").split("\n").filter((line) => line.trim()).map((line, index) => {
    try { return JSON.parse(line); } catch { return { slug: `line-${index + 1}`, parseError: true }; }
  });
}

function check(labels, statements = new Map()) {
  const errors = [];
  const warnings = [];
  const seen = new Set();
  for (const row of labels) {
    const where = row.slug || "(no slug)";
    const err = (message) => errors.push(`${where}: ${message}`);
    const warn = (message) => warnings.push(`${where}: ${message}`);
    if (row.parseError) { err("not JSON"); continue; }
    const plan = BY_SLUG.get(row.slug);
    if (!plan) { err("unknown slug"); continue; }
    if (seen.has(row.slug)) err("labeled twice");
    seen.add(row.slug);
    if (!row.labeler) err("no labeler");
    if (row.recognized === false) { warn("not recognized; send to a person"); continue; }
    for (const field of ["topic", "technique", "kind", "approach"]) {
      if (!row[field]) { err(`missing ${field}`); continue; }
      if (!CONFIDENCE.includes(row[field].confidence)) err(`${field} needs a confidence`);
    }
    if (row.topic && !TOPICS.includes(row.topic.value)) err(`topic ${row.topic.value} isn't one of the 18`);
    if (row.technique && !TECHNIQUES.includes(row.technique.value)) err(`technique ${row.technique.value} isn't on the list`);
    if (row.kind && !KINDS.includes(row.kind.value)) err(`kind ${row.kind.value} isn't on the list`);
    if (row.kind?.value === "basic" && plan.difficulty !== "Easy") warn("basic kind on a non-Easy");
    if (row.technique && row.topic && !PAIRS.has(`${row.technique.value}|${row.topic.value}`)) warn(`new pair ${row.technique.value} in ${row.topic.value}`);
    if (row.topic && row.topic.value !== plan.topic) warn(`topic differs from the catalog's ${plan.topic}`);
    if (row.approach) {
      for (const key of ["time", "space"]) if (!/^O\(.+\)/.test(String(row.approach[key] || ""))) err(`approach ${key} isn't big-O`);
      if (!String(row.approach.label || "").trim()) err("approach has no name");
      const bound = constraintBound(statements.get(row.slug));
      const rank = timeRank(row.approach.time);
      if (bound && bound >= 1e5 && rank >= 4) err(`time ${row.approach.time} is too slow for inputs up to ${bound}`);
      if (bound && bound <= 20 && rank <= 2 && row.technique?.value?.includes("search")) warn(`small inputs (${bound}) but a fast time`);
      if (rank === 6 && plan.difficulty === "Easy") warn("exponential time on an Easy");
    }
    if (row.relation) {
      const to = BY_SLUG.get(row.relation.to);
      if (!RELATIONS.includes(row.relation.type)) err(`relation ${row.relation.type} isn't on the list`);
      if (!to || to.extended) err(`relation target ${row.relation.to} isn't a study-list problem`);
      else if (row.relation.type === "equivalent" && curatedTechnique(to) && row.technique?.value !== curatedTechnique(to)) {
        err(`equivalent to ${to.slug} but a different technique`);
      }
      if (!CONFIDENCE.includes(row.relation.confidence)) err("relation needs a confidence");
    }
  }
  return { errors, warnings };
}

// Accuracy against curated problems, which the labeler must not have seen.
function score(labels) {
  const fields = { topic: [0, 0], technique: [0, 0], kind: [0, 0], time: [0, 0], space: [0, 0] };
  const misses = [];
  for (const row of labels) {
    const plan = BY_SLUG.get(row.slug);
    if (!plan || !curatedTechnique(plan) || row.recognized === false) continue;
    const expected = getApproachLadder(plan.slug).find((entry) => entry.isExpected) || {};
    const truth = { topic: plan.topic, technique: curatedTechnique(plan), kind: KINDS_BY_SLUG[plan.slug],
      time: normO(expected.timeComplexity), space: normO(expected.spaceComplexity) };
    const guess = { topic: row.topic?.value, technique: row.technique?.value, kind: row.kind?.value,
      time: normO(row.approach?.time), space: normO(row.approach?.space) };
    const ladder = getApproachLadder(plan.slug).filter((entry) => entry.tier === "interview-optimal" || entry.tier === "interview-alternative");
    for (const key of Object.keys(fields)) {
      let ok = truth[key] === guess[key];
      if (key === "time" && !ok) ok = ladder.some((entry) => normO(entry.timeComplexity) === guess.time);
      if (key === "space" && !ok) ok = ladder.some((entry) => normO(entry.spaceComplexity) === guess.space);
      fields[key][1] += 1;
      if (ok) fields[key][0] += 1;
      else misses.push({ slug: plan.slug, field: key, expected: truth[key], got: guess[key], confidence: (row[key] || row.approach)?.confidence });
    }
  }
  const byConfidence = {};
  for (const row of labels) {
    const plan = BY_SLUG.get(row.slug);
    if (!plan || !curatedTechnique(plan) || !row.technique) continue;
    const bucket = (byConfidence[row.technique.confidence] ??= [0, 0]);
    bucket[1] += 1;
    if (row.technique.value === curatedTechnique(plan)) bucket[0] += 1;
  }
  return { fields, techniqueByConfidence: byConfidence, misses };
}

function merge(a, b) {
  const right = new Map(b.map((row) => [row.slug, row]));
  const accepted = [];
  const queue = [];
  for (const left of a) {
    const other = right.get(left.slug);
    if (!other || left.recognized === false || other.recognized === false) { queue.push({ slug: left.slug, why: "missing or not recognized" }); continue; }
    const same = {
      topic: left.topic?.value === other.topic?.value,
      technique: left.technique?.value === other.technique?.value,
      kind: left.kind?.value === other.kind?.value,
      time: timeRank(left.approach?.time) === timeRank(other.approach?.time),
      space: normO(left.approach?.space) === normO(other.approach?.space),
      relation: (left.relation?.type || "") === (other.relation?.type || "") && (left.relation?.to || "") === (other.relation?.to || ""),
    };
    const low = ["topic", "technique", "kind", "approach"].filter((key) => left[key]?.confidence === "low" || other[key]?.confidence === "low");
    const disagree = Object.keys(same).filter((key) => !same[key]);
    const record = { slug: left.slug, topic: left.topic?.value, technique: left.technique?.value, kind: left.kind?.value,
      approach: { label: left.approach?.label, time: left.approach?.time, space: left.approach?.space },
      relation: left.relation || null, agreed: Object.keys(same).filter((key) => same[key]), low };
    if (disagree.length || low.length) queue.push({ ...record, why: [...disagree.map((key) => `disagree on ${key}`), ...low.map((key) => `low confidence on ${key}`)],
      a: left, b: other });
    else accepted.push(record);
  }
  return { accepted, queue };
}

function main() {
  const [command, ...args] = process.argv.slice(2);
  const option = (name) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : undefined; };
  const print = (value) => console.log(JSON.stringify(value, null, 2));
  if (command === "batch") {
    const [medium, easy] = (option("--size") || "12,6").split(",").map(Number);
    return print(firstBatch(medium, easy));
  }
  if (command === "holdout") return print(holdout());
  if (command === "prompt") {
    const slugs = JSON.parse(fs.readFileSync(args[0], "utf8")).map((row) => (typeof row === "string" ? row : row.slug));
    return print(prompt(slugs, readStatements(option("--statements"))));
  }
  if (command === "check") {
    const result = check(readLabels(args[0]), readStatements(option("--statements")));
    print({ errors: result.errors.length, warnings: result.warnings.length, ...result });
    process.exitCode = result.errors.length ? 1 : 0;
    return;
  }
  if (command === "score") return print(score(readLabels(args[0])));
  if (command === "merge") return print(merge(readLabels(args[0]), readLabels(args[1])));
  console.error(fs.readFileSync(__filename, "utf8").split("\n").slice(1, 17).join("\n"));
  process.exitCode = 2;
}

if (require.main === module) main();
module.exports = { firstBatch, holdout, check, score, merge, timeRank, constraintBound, TECHNIQUES, TOPICS, HAND_PICKED };
