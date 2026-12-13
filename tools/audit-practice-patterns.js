// Same offline scenarios and taxonomy for both engines. No private activity required.
// Pass an optional path to a trusted older checkout's recommendation-engine.js.
const path = require("node:path");
const { describe } = require("../data/practice-patterns");
const { kindFor, BY_SLUG } = require("../data/problem-kinds");
const { getApproachLadder } = require("../data/approach-ladders");
const study = require("../study-catalog").loadStudyCatalog();
const { catalog } = study;
if (process.argv[2] === "--gaps") {
  // Queue free titles first, in the same popularity order as the extended catalog.
  const rows = catalog.map((plan) => {
    const pattern = describe(plan);
    const missing = [];
    if (pattern.source !== "curated") missing.push("reviewed-pattern");
    if (!BY_SLUG[plan.slug]) missing.push("practice-kind");
    const approaches = getApproachLadder(plan.slug);
    if (!approaches?.some((row) => row.isExpected && row.timeComplexity && row.spaceComplexity)) {
      missing.push("approach-and-complexity");
    }
    return { slug: plan.slug, topic: plan.topic, difficulty: plan.difficulty, premium: plan.premium,
      popularityRank: plan.popularityRank, pattern: pattern.id, source: pattern.source, missing };
  }).filter((item) => item.missing.length)
    .sort((a, b) => Number(a.premium) - Number(b.premium) || a.popularityRank - b.popularityRank);
  console.log(JSON.stringify(rows, null, 2));
  return;
}
const engine = require(process.argv[2] ? path.resolve(process.argv[2]) : "../recommendation-engine");
const core = catalog.filter((p) => !p.extended && !p.premium);
const counts = { curated: 0, tag: 0, topic: 0 };
for (const plan of catalog) counts[describe(plan).source]++;
const results = { cases: 0, sameTopic: 0, sameTechnique: 0, comparableAlternative: 0, matchedAlternative: 0 };
for (const plan of core) {
  if (kindFor(plan.slug) === "drill") continue;
  results.cases++;
  const miss = {
    ...plan, id: plan.slug, titleSlug: plan.slug, stage: 0, nextReview: "2026-12-12",
    reviewHistory: [{ id: "miss", grade: "red", date: "2026-12-11", occurredAt: "2026-12-11T16:00:00Z", assistance: "solution", blocker: "wrong-approach" }],
  };
  const pick = engine.recommendNextRepV4({
    state: { version: 5, problems: [miss] }, today: "2026-12-13", now: "2026-12-13T18:00:00Z", catalog, studyListScope: "auto",
  });
  const winner = pick.public && study.match(pick.public);
  const sameTechnique = (p) => p && p.slug !== plan.slug && p.topic === plan.topic && describe(p).id === describe(plan).id;
  const comparable = (p) => sameTechnique(p) && p.difficulty !== "Hard" &&
    (p.difficulty === plan.difficulty || (plan.difficulty === "Hard" && p.difficulty === "Medium"));
  if (winner?.topic === plan.topic) results.sameTopic++;
  if (sameTechnique(winner)) results.sameTechnique++;
  if (core.some(comparable)) {
    results.comparableAlternative++;
    if (comparable(winner)) results.matchedAlternative++;
    else console.log("Missed available match:", plan.slug, "->", winner?.slug);
  }
}
console.log("Source of classification", counts);
console.log("Two days after a conceptual miss", results);
