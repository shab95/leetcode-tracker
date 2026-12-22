#!/usr/bin/env node
// Offline pipeline for labeling problems outside the study lists. Nothing here runs in the app.
// Labels describe a problem; data/catalog-review.js separately decides whether it may be recommended.
//
//   batch [--size 12,6]           first-batch slugs: screened candidates plus hand-picked Intervals
//                                 and Advanced Graphs problems, as JSON
//   holdout                       the curated problems used to test a labeler, as JSON
//   pack <slugs.json> <out-dir> [--statements file] [--chunks 2] [--labeler id]
//                                 self-contained labeling files: guide, study-list slugs and problems in
//                                 one file per agent, so each agent needs one read and one write
//   check <labels.jsonl>          automated consistency checks; exits 1 on errors
//   score <labels.jsonl>          accuracy against the curated holdout, per field
//   resolve-pack <a.jsonl> <b.jsonl> <out-dir> [--statements file]
//                                 the problems two labelers disagree on, for a stronger third model: part 1
//                                 has only the problems, part 2 the two answers to compare afterwards
//   select <labels.jsonl> [--sample 60]
//                                 problems a second model should label independently, with reasons
//   verify-combine <primary.jsonl> <verifier.jsonl> <selected.json>
//                                 primary labels checked by the verifier where selected (see combineVerified)
//   combine <a.jsonl> <b.jsonl> [<resolver.jsonl>]
//                                 one record per problem with every field's value, status, confidence and
//                                 sources, plus whether it may interpret imports and whether it still needs
//                                 a person before it can be recommended
//
// A label line: {"slug","labeler","recognized":true,
//   "topic":{"value","confidence"}, "technique":{"value","confidence"}, "kind":{"value","confidence"},
//   "approach":{"label","time","space","confidence"}, "relation":{"type","to","confidence"} | null}
// confidence is high, medium or low. A labeler that doesn't recognize a problem sets recognized:false.
const fs = require("node:fs");
const path = require("node:path");
const { describe } = require("../../data/practice-patterns");
const { BY_SLUG: KINDS_BY_SLUG, KINDS } = require("../../data/problem-kinds");
const { getApproachLadder } = require("../../data/approach-ladders");
const study = require("../../study-catalog").loadStudyCatalog();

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
  return new Map(raw.map((item) => item?.data?.question || item)
    .map((q) => [q.titleSlug || String(q.url || "").match(/problems\/([^/?#]+)/)?.[1], q]));
}

// Upper bounds like "1 <= n <= 10^5" from a statement, used only to check complexity claims.
function constraintBound(statement) {
  const text = String(statement?.content || "").replace(/<[^>]+>/g, " ").replace(/&lt;/g, "<").replace(/&nbsp;/g, " ");
  const bounds = [...text.matchAll(/<=?\s*[\w.\[\]]+(?:\.length)?\s*<=?\s*(\d+)(?:\s*\^\s*(\d+)|\s*\*\s*10\s*\^\s*(\d+))?/g)]
    .map((m) => Number(m[1]) ** (m[2] ? Number(m[2]) : 1) * (m[3] ? 10 ** Number(m[3]) : 1));
  return bounds.length ? Math.max(...bounds.filter((n) => Number.isFinite(n) && n < 1e12)) : null;
}

// The opening of the statement and its constraints: enough to label it, without copying the whole text.
function shortStatement(html) {
  const text = String(html || "").replace(/<sup>/g, "^").replace(/<[^>]+>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const cut = text.search(/Constraints:/);
  const constraints = cut >= 0 ? text.slice(cut, cut + 260) : "";
  const example = text.search(/Example 1:/);
  const opening = text.slice(0, Math.min(380, example >= 0 ? example : 380)).trim();
  return `${opening}${opening.length < text.length && example !== opening.length ? " …" : ""}${constraints ? ` ${constraints}` : ""}`;
}

const GUIDE = () => fs.readFileSync(path.join(__dirname, "guide.md"), "utf8");
const LISTS = () => `## Topics (exactly one of these 18)\n\n${TOPICS.join("; ")}\n\n## Kinds\n\n${KINDS.join(", ")}\n\n`;
const STUDY_SLUGS = () => CORE.map((plan) => plan.slug).join(" ");
// One compact line per problem: slug | title | difficulty | tags | statement excerpt.
const problemLine = (slug, statements) => {
  const plan = BY_SLUG.get(slug);
  return [slug, plan.title, plan.difficulty, plan.tags.join(", "), statements.has(slug) ? shortStatement(statements.get(slug).content) : ""].join(" | ");
};

// Problems outside the study lists are never drills automatically: the study lists hold the canonical
// building blocks. A person can still make an exception (KIND_EXCEPTIONS).
const OUTSIDE_NOTE = "## This batch\n\nEvery problem below is outside the study lists. For kind, choose basic, trick or pattern only; " +
  "never drill. If a problem truly is a standard building block, choose pattern and add \"drillCandidate\": true to the line.\n\n";
// Existing drill labels in data/problem-kinds.js are kept until reviewed separately.
const KIND_EXCEPTIONS = Object.freeze({});

function pack(slugs, outDir, statements, chunks = 2, labeler = "labeler") {
  fs.mkdirSync(outDir, { recursive: true });
  const size = Math.ceil(slugs.length / chunks);
  const files = [];
  for (let index = 0; index < chunks; index += 1) {
    const part = slugs.slice(index * size, (index + 1) * size);
    if (!part.length) continue;
    const file = path.join(outDir, `${labeler}-${index + 1}.md`);
    const outside = part.every((slug) => BY_SLUG.get(slug)?.extended);
    fs.writeFileSync(file, `${GUIDE()}\n${LISTS()}${outside ? OUTSIDE_NOTE : ""}## NeetCode 250 slugs (relation targets)\n\n${STUDY_SLUGS()}\n\n` +
      `## Problems (${part.length}): slug | title | difficulty | LeetCode tags | statement excerpt\n\n${part.map((slug) => problemLine(slug, statements)).join("\n")}\n`);
    files.push({ file, problems: part.length });
  }
  return files;
}

const FIELDS = ["topic", "technique", "kind", "time", "space", "relation"];
// Fields a problem needs settled before it can be recommended; the relation only gates transfer credit.
const RECOMMEND_FIELDS = FIELDS.filter((field) => field !== "relation");
const SOLUTION_FIELDS = ["technique", "time", "space"];
function fieldValue(row, field) {
  if (!row || row.recognized === false) return undefined;
  if (field === "time") return row.approach?.time;
  if (field === "space") return row.approach?.space;
  if (field === "relation") return row.relation ? `${row.relation.type} ${row.relation.to}` : "none";
  return row[field]?.value;
}
const fieldConfidence = (row, field) => (field === "time" || field === "space" ? row?.approach?.confidence
  : field === "relation" ? row?.relation?.confidence || "high" : row?.[field]?.confidence);
// Complexities agree when they grow at the same rate; other fields must match exactly.
function sameValue(field, a, b) {
  if (a === undefined || b === undefined) return false;
  return field === "time" || field === "space" ? timeRank(a) === timeRank(b) : a === b;
}

function disagreements(a, b) {
  const right = new Map(b.map((row) => [row.slug, row]));
  return a.map((left) => ({ slug: left.slug, left, right: right.get(left.slug) }))
    .map((item) => ({ ...item, fields: FIELDS.filter((field) => !sameValue(field, fieldValue(item.left, field), fieldValue(item.right, field)) ||
      fieldConfidence(item.left, field) === "low" || fieldConfidence(item.right, field) === "low") }))
    .filter((item) => item.fields.length);
}

function resolvePack(a, b, outDir, statements) {
  fs.mkdirSync(outDir, { recursive: true });
  const items = disagreements(a, b);
  const show = (row) => row && row.recognized !== false
    ? { topic: row.topic?.value, technique: row.technique?.value, kind: row.kind?.value, time: row.approach?.time,
      space: row.approach?.space, relation: row.relation ? `${row.relation.type} ${row.relation.to}` : "none" }
    : "not recognized";
  fs.writeFileSync(path.join(outDir, "part-1.md"), `${GUIDE()}\n## Resolving\n\nYou are the third, independent labeler. ` +
    "Label every problem below yourself, following the guide, before you open part 2. Reason through each problem: what the input size allows, " +
    "the standard solution, its time and auxiliary space. Write your own labels first. Then open part 2, which shows two other labelers' answers " +
    "for the fields they disagree on. Change one of your answers only if their reasoning shows you made a mistake. " +
    "Mark a field low confidence when you are still unsure, so it stays unresolved for a person.\n\n" +
    `${LISTS()}## NeetCode 250 slugs (relation targets)\n\n${STUDY_SLUGS()}\n\n## Problems (${items.length})\n\n` +
    `${items.map((item) => problemLine(item.slug, statements)).join("\n")}\n`);
  fs.writeFileSync(path.join(outDir, "part-2.md"), `## Two labelers' answers on the disputed fields\n\n` +
    items.map((item) => `${item.slug}: disputed ${item.fields.join(", ")}. A: ${JSON.stringify(show(item.left))} B: ${JSON.stringify(show(item.right))}`).join("\n") + "\n");
  return { problems: items.length, byField: Object.fromEntries(FIELDS.map((field) => [field, items.filter((item) => item.fields.includes(field)).length])) };
}

// Field status: agreed (both labelers, not low), resolved (the resolver sided with one labeler, not low)
// or unresolved (left for a person). Unresolved fields keep every labeler's answer as provenance.
function combine(a, b, resolver = []) {
  const right = new Map(b.map((row) => [row.slug, row]));
  const third = new Map(resolver.map((row) => [row.slug, row]));
  return a.map((left) => {
    const rows = { [left.labeler || "a"]: left, [right.get(left.slug)?.labeler || "b"]: right.get(left.slug) };
    const tie = third.get(left.slug);
    if (tie) rows[tie.labeler || "resolver"] = tie;
    const fields = {};
    for (const field of FIELDS) {
      const [va, vb] = [fieldValue(left, field), fieldValue(right.get(left.slug), field)];
      const [ca, cb] = [fieldConfidence(left, field), fieldConfidence(right.get(left.slug), field)];
      const sources = Object.fromEntries(Object.entries(rows).filter(([, row]) => row).map(([name, row]) =>
        [name, { value: fieldValue(row, field), confidence: fieldConfidence(row, field) }]));
      let status = "unresolved";
      let value;
      let confidence = "low";
      if (sameValue(field, va, vb) && ca !== "low" && cb !== "low") {
        status = "agreed"; value = va; confidence = ca === "high" && cb === "high" ? "high" : "medium";
      } else if (tie && fieldValue(tie, field) !== undefined && fieldConfidence(tie, field) !== "low" &&
        (sameValue(field, fieldValue(tie, field), va) || sameValue(field, fieldValue(tie, field), vb))) {
        status = "resolved"; value = fieldValue(tie, field); confidence = fieldConfidence(tie, field) === "high" ? "medium" : "low";
      }
      fields[field] = { status, ...(value !== undefined ? { value } : {}), confidence, sources };
    }
    const settled = (field) => fields[field].status !== "unresolved";
    const plan = BY_SLUG.get(left.slug);
    return {
      slug: left.slug,
      fields,
      approachName: left.approach?.label || "",
      // Imported history can use a problem's topic and difficulty once its topic and technique are settled.
      interpret: settled("topic") && settled("technique"),
      needsPerson: FIELDS.filter((field) => !settled(field)),
      // Recommending needs every field but the relation settled, plus a person's check, which this pipeline
      // never supplies. A missing relation only withholds transfer credit.
      recommendCandidate: RECOMMEND_FIELDS.every(settled) && (plan?.difficulty === "Easy" || plan?.difficulty === "Medium"),
      transferEligible: settled("relation"),
    };
  });
}

const normO = (value) => String(value || "").toLowerCase().replace(/\s+/g, "").replace(/aux.*$/, "").replace(/·|\*/g, "");
// Rough rank of a time complexity, for checks only.
// Rough growth class of a big-O expression, for checks and for comparing writers who name variables
// differently: 0 constant, 1 logarithmic, 2 linear, 3 linearithmic, 4 quadratic or a product of two
// sizes, 5 cubic, 6 exponential or factorial. Words such as "expected" or "per query" are ignored.
// Inside O(...), longer words are size names (amount, edges, rowIndex) unless they qualify the bound.
const QUALIFIER_WORDS = new Set(["expected", "amortized", "worst", "average", "per", "each", "bits", "digits", "aux", "auxiliary", "for", "and", "the"]);
function timeRank(value) {
  const text = String(value || "").toLowerCase();
  const start = text.indexOf("o(");
  if (start < 0) return 3;
  let depth = 0;
  let end = start + 1;
  for (; end < text.length; end += 1) {
    if (text[end] === "(") depth += 1;
    if (text[end] === ")" && --depth === 0) break;
  }
  const inner = text.slice(start + 2, end).replace(/α\([^)]*\)|alpha\([^)]*\)|alpha|α/g, "").replace(/\b(min|max)\s*\([^)]*\)/g, " v ").replace(/\ba\([^)]*\)|inverseackermann/g, "").replace(/_/g, "");
  if (/!|\^\s*[a-z(]|\b[2-9]\^/.test(inner)) return 6;
  if (/\^\s*3|³/.test(inner)) return 5;
  if (/\^\s*2|²/.test(inner)) return 4;
  const terms = inner.replace(/log\s*\([^)]*\)|log\s*[a-z0-9]*/g, " logterm ").replace(/sqrt\s*\([^)]*\)|sqrt\s*[a-z]*/g, " ").split("+");
  let best = 0;
  for (const term of terms) {
    const tokens = term.split(/[^a-z]+/).filter(Boolean);
    const hasLog = tokens.includes("logterm");
    let variables = 0;
    for (const token of tokens) {
      if (token === "logterm") continue;
      if (token.length === 1) variables += 1;
      else if (token.length === 2 && token[0] !== token[1] && !["of", "to", "in", "or", "by"].includes(token)) variables += 2;
      else if (token.length >= 3 && !QUALIFIER_WORDS.has(token)) variables += 1;
    }
    const rank = variables >= 2 ? 4 : variables === 1 ? (hasLog ? 3 : 2) : hasLog ? 1 : 0;
    best = Math.max(best, rank);
  }
  return best;
}

function readLabels(file) {
  return fs.readFileSync(file, "utf8").split("\n").filter((line) => line.trim()).map((line, index) => {
    try { return normalize(JSON.parse(line)); } catch { return { slug: `line-${index + 1}`, parseError: true }; }
  });
}

// Small spelling differences from labelers: a relation's target as "slug", or an empty relation object.
// Short forms of topic names that labelers write anyway.
const TOPIC_ALIASES = { "Arrays & Hashing": "Arrays and Hashing", "1-D DP": "1-D Dynamic Programming", "2-D DP": "2-D Dynamic Programming",
  "Heap": "Heap / Priority Queue", "Priority Queue": "Heap / Priority Queue", "Trie": "Tries", "Graph": "Graphs" };

function normalize(row) {
  if (row.topic && TOPIC_ALIASES[row.topic.value]) row.topic.value = TOPIC_ALIASES[row.topic.value];
  const relation = row.relation;
  if (relation && !relation.to && relation.slug) relation.to = relation.slug;
  if (relation && !relation.type && !relation.to) row.relation = null;
  return row;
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
    if (row.kind?.value === "drill" && plan.extended && !KIND_EXCEPTIONS[row.slug] && KINDS_BY_SLUG[row.slug] !== "drill") err("drill outside the study lists needs a manual exception");
    if (row.technique && row.topic && !PAIRS.has(`${row.technique.value}|${row.topic.value}`)) warn(`new pair ${row.technique.value} in ${row.topic.value}`);
    if (row.topic && row.topic.value !== plan.topic) warn(`topic differs from the catalog's ${plan.topic}`);
    if (row.approach) {
      for (const key of ["time", "space"]) if (!/O\(.+\)/.test(String(row.approach[key] || ""))) err(`approach ${key} isn't big-O`);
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
  const skipped = [];
  for (const row of labels) {
    const plan = BY_SLUG.get(row.slug);
    if (!plan || !curatedTechnique(plan) || row.recognized === false) continue;
    const expected = getApproachLadder(plan.slug).find((entry) => entry.isExpected) || {};
    const truth = { topic: plan.topic, technique: curatedTechnique(plan), kind: KINDS_BY_SLUG[plan.slug],
      time: normO(expected.timeComplexity), space: normO(expected.spaceComplexity) };
    const guess = { topic: row.topic?.value, technique: row.technique?.value, kind: row.kind?.value,
      time: normO(row.approach?.time), space: normO(row.approach?.space) };
    const ladder = getApproachLadder(plan.slug).filter((entry) => entry.tier === "interview-optimal" || entry.tier === "interview-alternative");
    // A few reference entries count the output, against the conventions; they aren't scored for space.
    const offConvention = /output|incl/i.test(expected.spaceComplexity || "");
    if (offConvention) skipped.push(plan.slug);
    for (const key of Object.keys(fields)) {
      if (key === "space" && offConvention) continue;
      let ok = truth[key] === guess[key];
      // Variable names differ between writers (n vs m·n vs r·c), so compare growth classes, and accept
      // any interview-level approach on the ladder.
      const sameClass = (value) => timeRank(value) === timeRank(guess[key]);
      if (key === "time" && !ok) ok = sameClass(truth.time) || ladder.some((entry) => sameClass(entry.timeComplexity));
      if (key === "space" && !ok) ok = sameClass(truth.space) || ladder.some((entry) => sameClass(entry.spaceComplexity));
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
  return { fields, techniqueByConfidence: byConfidence, misses, spaceNotScored: skipped };
}

// Which problems a second, independent model should label: uncertain or risky fields, possible
// duplicates, and a seeded random sample of the rest. Returns [{ slug, reasons }].
// Techniques that often hide a more specific one, or that labelers mix up.
const AMBIGUOUS_TECHNIQUES = new Set(["greedy", "simulation", "sorting", "string-scan"]);
function selectForVerification(labels, sample = 60, seed = 20261222) {
  const picked = [];
  const rest = [];
  for (const row of labels) {
    const plan = BY_SLUG.get(row.slug);
    const reasons = [];
    if (row.recognized === false) reasons.push("not recognized");
    for (const field of ["topic", "technique", "kind", "approach"]) {
      // A low-confidence kind goes straight to a person: a second model doesn't settle kinds reliably.
      if (row[field]?.confidence === "low" && field !== "kind") reasons.push(`${field} low confidence`);
    }
    const tech = row.technique?.value;
    if (row.technique?.confidence === "medium") reasons.push("technique medium confidence");
    if (tech && AMBIGUOUS_TECHNIQUES.has(tech)) reasons.push(`ambiguous technique ${tech}`);
    if (tech && row.topic && !PAIRS.has(`${tech}|${row.topic.value}`)) reasons.push("new technique and topic pair");
    const time = row.approach?.time || "";
    if (row.approach?.confidence === "medium") reasons.push("complexity medium confidence");
    if (timeRank(time) >= 5 || /,|amortized|α|alpha|log.*log/i.test(time)) reasons.push("complex time");
    if (row.relation && row.relation.type !== "advanced") reasons.push(`possible ${row.relation.type} of ${row.relation.to}`);
    if (row.drillCandidate) reasons.push("drill candidate");
    if (KNOWN_RELATED.has(row.slug)) reasons.push("known near-duplicate");
    if (row.topic && plan && row.topic.value !== plan.topic) reasons.push(`topic differs from the catalog's ${plan.topic}`);
    (reasons.length ? picked : rest).push({ slug: row.slug, reasons });
  }
  let state = seed;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const shuffled = rest.map((item) => [random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);
  return [...picked, ...shuffled.slice(0, sample).map((item) => ({ ...item, reasons: ["random sample"] }))];
}

// Primary labels plus an independent verifier on the selected problems. A field is "single" when only
// the primary labeled it (accepted only at high confidence), "verified" when both agree, else "unresolved".
// Two labelers can describe two different correct solutions. When they disagree on technique, time or
// space, compare their solutions instead of asking a person to pick one:
//   equivalent   different technique, same time and space: both accepted, both optimal
//   tradeoff     one is at most one step faster, the other uses less space: both accepted, both optimal
//   dominates    different technique, one at least as good on both and better on one: the better one is
//                optimal; the other earns expected credit if it is at most one step slower (O(n) vs
//                O(n log n), or only more space), and better-than-brute credit otherwise
//   dp-variant   the same DP technique with a space-saving version: the table earns expected credit and
//                the space-saving version is optimal, as in the reference ladders
//   analysis     the same technique with different complexities: one analysis is wrong, so a person decides
// Fields settled this way get status "multiple" and are listed for a person to confirm as a group.
const approachOf = (row) => row && row.recognized !== false && row.approach && {
  labeler: row.labeler, technique: row.technique?.value, label: row.approach.label,
  time: row.approach.time, space: row.approach.space, timeRank: timeRank(row.approach.time), spaceRank: timeRank(row.approach.space),
};
function relateSolutions(a, b) {
  const dt = Math.sign(a.timeRank - b.timeRank);
  const ds = Math.sign(a.spaceRank - b.spaceRank);
  const sameTechnique = a.technique === b.technique;
  if (!dt && !ds) return sameTechnique ? "same" : "equivalent";
  // A trade-off counts only when the faster one is at most one step faster (O(n) vs O(n log n)); an
  // O(n^2) solution that saves space is not optimal beside an O(n) one.
  if (dt * ds < 0) return Math.abs(a.timeRank - b.timeRank) <= 1 ? "tradeoff" : "dominates";
  if (!sameTechnique) return "dominates";
  return !dt && /-dp$/.test(a.technique || "") ? "dp-variant" : "analysis";
}
function acceptedSolutions(a, b) {
  const relation = relateSolutions(a, b);
  if (relation === "same" || relation === "analysis") return { relation, solutions: null };
  const strip = ({ timeRank: _t, spaceRank: _s, ...rest }) => rest;
  if (relation === "equivalent" || relation === "tradeoff") {
    return { relation, solutions: [a, b].map((s) => ({ ...strip(s), tier: "interview-optimal" })) };
  }
  const better = a.timeRank !== b.timeRank ? (a.timeRank < b.timeRank ? a : b) : (a.spaceRank <= b.spaceRank ? a : b);
  const worse = better === a ? b : a;
  const gap = worse.timeRank - better.timeRank;
  return { relation, solutions: [
    { ...strip(better), tier: "interview-optimal" },
    { ...strip(worse), tier: gap >= 2 ? "better-than-brute" : "interview-alternative" },
  ] };
}

function combineVerified(primary, verifier, selected) {
  const check = new Map(verifier.map((row) => [row.slug, row]));
  const why = new Map(selected.map((item) => [item.slug, item.reasons]));
  return primary.map((row) => {
    const other = check.get(row.slug);
    const fields = {};
    for (const field of FIELDS) {
      const a = fieldValue(row, field);
      const ca = fieldConfidence(row, field);
      const sources = { [row.labeler || "primary"]: { value: a, confidence: ca } };
      let status;
      let value;
      if (other) {
        const b = fieldValue(other, field);
        sources[other.labeler || "verifier"] = { value: b, confidence: fieldConfidence(other, field) };
        status = sameValue(field, a, b) && ca !== "low" && fieldConfidence(other, field) !== "low" ? "verified" : "unresolved";
      } else {
        status = ca === "high" && a !== undefined ? "single" : "unresolved";
      }
      if (status !== "unresolved") value = a;
      fields[field] = { status, ...(value !== undefined ? { value } : {}), confidence: status === "verified" ? "high" : status === "single" ? "medium" : "low", sources };
    }
    // A real disagreement on technique, time or space may be two correct solutions.
    let solutions = null;
    let solutionRelation = "";
    const differ = SOLUTION_FIELDS.filter((field) => fields[field].status === "unresolved" &&
      Object.keys(fields[field].sources).length === 2 && !sameValue(field, ...Object.values(fields[field].sources).map((s) => s.value)));
    const a = approachOf(row);
    const b = approachOf(other);
    if (differ.length && a && b) {
      const result = acceptedSolutions(a, b);
      solutionRelation = result.relation;
      if (result.solutions) {
        solutions = result.solutions;
        for (const field of differ) {
          fields[field].status = "multiple";
          fields[field].values = Object.values(fields[field].sources).map((s) => s.value);
          fields[field].value = fields[field].sources[row.labeler || "primary"].value;
        }
      }
    }
    const settled = (field) => fields[field].status !== "unresolved";
    const plan = BY_SLUG.get(row.slug);
    return {
      slug: row.slug, title: plan?.title, difficulty: plan?.difficulty, catalogTopic: plan?.topic,
      fields, approachName: row.approach?.label || "", why: row.why || "", whyVerifier: other?.why || "",
      checkedBecause: why.get(row.slug) || [],
      ...(solutions ? { solutions, solutionRelation } : solutionRelation ? { solutionRelation } : {}),
      confirmSolutions: Boolean(solutions),
      interpret: settled("topic") && settled("technique"),
      needsPerson: FIELDS.filter((field) => !settled(field)),
      recommendCandidate: RECOMMEND_FIELDS.every(settled) && (plan?.difficulty === "Easy" || plan?.difficulty === "Medium"),
      transferEligible: settled("relation"),
    };
  });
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
  if (command === "pack") {
    const slugs = JSON.parse(fs.readFileSync(args[0], "utf8")).map((row) => (typeof row === "string" ? row : row.slug));
    return print(pack(slugs, args[1], readStatements(option("--statements")), Number(option("--chunks") || 2), option("--labeler") || "labeler"));
  }
  if (command === "check") {
    const result = check(readLabels(args[0]), readStatements(option("--statements")));
    print({ errors: result.errors.length, warnings: result.warnings.length, ...result });
    process.exitCode = result.errors.length ? 1 : 0;
    return;
  }
  if (command === "score") return print(score(readLabels(args[0])));
  if (command === "select") return print(selectForVerification(readLabels(args[0]), Number(option("--sample") || 60)));
  if (command === "verify-combine") {
    return print(combineVerified(readLabels(args[0]), readLabels(args[1]), JSON.parse(fs.readFileSync(args[2], "utf8"))));
  }
  if (command === "resolve-pack") return print(resolvePack(readLabels(args[0]), readLabels(args[1]), args[2], readStatements(option("--statements"))));
  if (command === "combine") return print(combine(readLabels(args[0]), readLabels(args[1]), args[2] ? readLabels(args[2]) : []));
  console.error(fs.readFileSync(__filename, "utf8").split("\n").slice(1, 25).join("\n"));
  process.exitCode = 2;
}

if (require.main === module) main();
module.exports = { selectForVerification, combineVerified, relateSolutions, acceptedSolutions, KIND_EXCEPTIONS, firstBatch, holdout, check, score, pack, resolvePack, combine, disagreements, FIELDS, timeRank, constraintBound, TECHNIQUES, TOPICS, HAND_PICKED };
