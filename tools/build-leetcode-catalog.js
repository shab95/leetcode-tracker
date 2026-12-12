#!/usr/bin/env node
// Builds data/leetcode-catalog.js: every LeetCode algorithm problem (free and premium) with only
// its number, title, slug, difficulty, LeetCode topic tags, a NeetCode-style topic, its like count
// and whether it needs LeetCode Premium.
// No problem statements, hints or code are kept.
//
// Source: the public daily snapshot at
//   https://raw.githubusercontent.com/noworneverev/leetcode-api/main/data/leetcode_questions.json
// (MIT-licensed wrapper around LeetCode's public problem list).
//
// Usage: node tools/build-leetcode-catalog.js <leetcode_questions.json> [--check]
//   --check prints how well the topic rules agree with NeetCode 250's own topics.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const TOPICS = Object.freeze([
  "Arrays and Hashing", "Two Pointers", "Sliding Window", "Stack", "Binary Search", "Linked List",
  "Trees", "Tries", "Heap / Priority Queue", "Backtracking", "Graphs", "Advanced Graphs",
  "1-D Dynamic Programming", "2-D Dynamic Programming", "Greedy", "Intervals", "Math & Geometry",
  "Bit Manipulation",
]);

const has = (tags, ...names) => names.some((name) => tags.has(name));

// One NeetCode-style topic per problem from LeetCode's tags (first rule that matches wins).
function topicFor({ title, tags }) {
  const t = title.toLowerCase();
  if (has(tags, "Trie") && !has(tags, "Dynamic Programming", "Heap (Priority Queue)")) return "Tries";
  if (has(tags, "Doubly-Linked List") || (has(tags, "Linked List") && !has(tags, "Design", "Hash Function", "Tree", "Binary Tree"))) return "Linked List";
  if (/\binterval|\bmeeting|overlap/.test(t) || has(tags, "Line Sweep")) return "Intervals";
  if (has(tags, "Shortest Path", "Dijkstra's Algorithm", "Minimum Spanning Tree", "Eulerian Circuit", "Strongly Connected Component", "Biconnected Component")) return "Advanced Graphs";
  if (has(tags, "Backtracking")) return "Backtracking";
  if (has(tags, "Greedy") && !has(tags, "Matrix", "Heap (Priority Queue)")) return "Greedy";
  if (has(tags, "Dynamic Programming", "Memoization", "Knapsack Problem", "0-1 Knapsack", "Longest Increasing Subsequence")) {
    if (has(tags, "Tree", "Binary Tree", "DP on Trees")) return "Trees";
    const twoD = has(tags, "Matrix") ||
      /subsequence|distance|interleav|matching|stone game|unique path|grid|balloon|knapsack|coin change ii|target sum/.test(t);
    return twoD ? "2-D Dynamic Programming" : "1-D Dynamic Programming";
  }
  if (has(tags, "Tree", "Binary Tree", "Binary Search Tree")) return "Trees";
  if (has(tags, "Graph Theory", "Graph", "Breadth-First Search", "Depth-First Search", "Union-Find", "Topological Sort")) return "Graphs";
  if (has(tags, "Sliding Window")) return "Sliding Window";
  if (has(tags, "Heap (Priority Queue)")) return "Heap / Priority Queue";
  if (has(tags, "Monotonic Stack", "Stack")) return "Stack";
  if (has(tags, "Bit Manipulation", "Bitmask")) return "Bit Manipulation";
  if (has(tags, "Binary Search")) return "Binary Search";
  if (has(tags, "Two Pointers")) return "Two Pointers";
  if (has(tags, "Math", "Geometry", "Number Theory", "Combinatorics", "Matrix")) return "Math & Geometry";
  return "Arrays and Hashing";
}

function slugFromUrl(url) {
  const match = String(url || "").match(/\/problems\/([^/?#]+)/);
  return match ? match[1] : "";
}

function readSource(file) {
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  return raw.map((item) => item?.data?.question || item).map((q) => ({
    id: Number(q.questionFrontendId),
    title: String(q.title || "").trim(),
    slug: slugFromUrl(q.url) || String(q.titleSlug || ""),
    difficulty: q.difficulty,
    category: q.categoryTitle,
    paidOnly: Boolean(q.isPaidOnly),
    likes: Number(q.likes) || 0,
    dislikes: Number(q.dislikes) || 0,
    tags: new Set((q.topicTags || []).map((tag) => tag.name)),
  }));
}

function loadNeetcode250() {
  const root = {};
  for (const file of ["neetcode-150.js", "neetcode-250.js"]) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "data", file), "utf8"), { window: root });
  }
  return root.NEETCODE_250 || [];
}

function main() {
  const [file, flag] = process.argv.slice(2);
  if (!file) throw new Error("usage: node tools/build-leetcode-catalog.js <leetcode_questions.json> [--check]");
  const all = readSource(file);
  const bySlug = new Map(all.map((q) => [q.slug, q]));

  if (flag === "--check") {
    const confusion = new Map();
    let hits = 0;
    let total = 0;
    for (const plan of loadNeetcode250()) {
      const q = bySlug.get(plan.slug);
      if (!q) continue;
      total += 1;
      const guess = topicFor(q);
      if (guess === plan.topic) hits += 1;
      else confusion.set(`${plan.topic} -> ${guess}`, [...(confusion.get(`${plan.topic} -> ${guess}`) || []), plan.slug]);
    }
    console.log(`topic rules agree with NeetCode on ${hits}/${total} (${Math.round((hits / total) * 100)}%)`);
    for (const [key, slugs] of [...confusion].sort((a, b) => b[1].length - a[1].length)) console.log(`${slugs.length}\t${key}\t${slugs.slice(0, 4).join(" ")}`);
    return;
  }

  const problems = all
    .filter((q) => q.category === "Algorithms" && q.slug && q.title && Number.isInteger(q.id))
    .filter((q) => ["Easy", "Medium", "Hard"].includes(q.difficulty))
    .sort((a, b) => b.likes - a.likes || a.id - b.id);
  const tagNames = [...new Set(problems.flatMap((q) => [...q.tags]))].sort();
  const tagIndex = new Map(tagNames.map((name, index) => [name, index]));
  const rows = problems.map((q) => [
    q.id, q.title, q.slug, "EMH"["Easy Medium Hard".split(" ").indexOf(q.difficulty)],
    TOPICS.indexOf(topicFor(q)), [...q.tags].map((name) => tagIndex.get(name)).sort((a, b) => a - b), q.likes,
    q.paidOnly ? 1 : 0,
  ]);
  const premiumCount = rows.filter((row) => row[7]).length;
  const today = new Date().toISOString().slice(0, 10);
  const out = `// Generated by tools/build-leetcode-catalog.js on ${today}. Do not edit by hand.
// Every LeetCode algorithm problem (${rows.length}, ${premiumCount} of them premium), most liked first. Only the
// number, title, slug, difficulty, LeetCode topic tags, a NeetCode-style topic, the like count and
// whether it needs LeetCode Premium are kept. No problem statements.
// Row: [number, title, slug, difficulty E/M/H, topic index, tag indexes, likes, premium 1/0]
(function attachLeetcodeCatalog(root) {
  const topics = ${JSON.stringify(TOPICS)};
  const tags = ${JSON.stringify(tagNames)};
  const difficulty = { E: "Easy", M: "Medium", H: "Hard" };
  const rows = [
${rows.map((row) => JSON.stringify(row)).join(",\n")}
  ];
  root.LEETCODE_CATALOG_VERSION = "${today}";
  root.LEETCODE_CATALOG = rows.map(([number, title, slug, d, topic, tagIds, likes, premium], index) => ({
    number, title, slug, difficulty: difficulty[d], topic: topics[topic],
    tags: tagIds.map((id) => tags[id]), likes, popularityRank: index + 1, premium: premium === 1,
    url: \`https://leetcode.com/problems/\${slug}/\`,
  }));
})(typeof window === "undefined" ? globalThis : window);
`;
  fs.writeFileSync(path.join(__dirname, "..", "data", "leetcode-catalog.js"), out);
  console.log(`wrote ${rows.length} problems (${premiumCount} premium), ${tagNames.length} tags`);
}

main();
