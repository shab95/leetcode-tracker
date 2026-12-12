(function catalogMembershipsFactory(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.CatalogMemberships = api;
})(typeof window === "undefined" ? null : window, () => {
  const MEMBERSHIPS = Object.freeze(["blind75", "neetcode150", "neetcode250"]);
  const SLUG_ALIASES = Object.freeze({
    "combination-sum-2": "combination-sum-ii",
    "course-schedule-2": "course-schedule-ii",
    "generate-parenthesis": "generate-parentheses",
    "implement-trie": "implement-trie-prefix-tree",
    "reconstruct-itenerary": "reconstruct-itinerary",
    "subsets-2": "subsets-ii",
    "valid-parenthesis": "valid-parentheses",
    "valid-soduku": "valid-sudoku",
    "word-search-2": "word-search-ii",
  });
  const aliasSlug = (slug) => Object.hasOwn(SLUG_ALIASES, slug) ? SLUG_ALIASES[slug] : "";
  const canonicalSlug = (value) => {
    const slug = String(value || "").trim().toLowerCase().replace(/\/+$/g, "");
    return aliasSlug(slug) || slug;
  };
  const normalizeTitle = (value) => String(value || "").toLowerCase().replace(/\bsoduku\b/g, "sudoku").replace(/[^a-z0-9]+/g, " ").trim();
  const problemSlug = (problem = {}) => canonicalSlug(problem.titleSlug || problem.slug || slugFromUrl(problem.url));
  function slugFromUrl(value) {
    try { return new URL(value || "").pathname.split("/").filter(Boolean).at(-1) || ""; } catch { return ""; }
  }
  // leetcode: the full LeetCode catalog (data/leetcode-catalog.js). It is not a study list: its
  // problems get no membership, only `extended: true` when they are in none of the lists above,
  // plus LeetCode metadata (number, tags, likes, popularityRank, premium) on every matching entry.
  function buildCatalog({ blind75 = [], neetcode150 = [], neetcode250 = [], leetcode = [] } = {}) {
    const lists = { blind75, neetcode150, neetcode250 };
    const bySlug = new Map();
    const byTitle = new Map();
    for (const membership of MEMBERSHIPS) {
      for (const item of lists[membership] || []) {
        const slug = problemSlug(item);
        const title = normalizeTitle(item.title);
        const key = slug || title;
        if (!key) continue;
        const existing = bySlug.get(key) || {
          ...item,
          slug: slug || item.slug,
          listMemberships: [],
          listOrders: {},
        };
        existing.listMemberships = [...new Set([...existing.listMemberships, membership])];
        const rank = Number(item.order);
        if (Number.isInteger(rank) && rank > 0) existing.listOrders[membership] = rank;
        bySlug.set(key, existing);
        if (title) byTitle.set(title, existing);
      }
    }
    for (const item of leetcode || []) {
      const slug = problemSlug(item);
      if (!slug) continue;
      const meta = { number: item.number, tags: item.tags || [], likes: item.likes, popularityRank: item.popularityRank, premium: Boolean(item.premium) };
      const existing = bySlug.get(slug);
      if (existing) {
        Object.assign(existing, meta);
        continue;
      }
      const entry = { ...item, slug, listMemberships: [], listOrders: {}, extended: true };
      bySlug.set(slug, entry);
      const title = normalizeTitle(item.title);
      if (title && !byTitle.has(title)) byTitle.set(title, entry);
    }
    const catalog = [...bySlug.values()];
    const match = (problem) => {
      const title = normalizeTitle(problem?.title);
      return bySlug.get(problemSlug(problem)) || byTitle.get(title) || bySlug.get(aliasSlug(title.replace(/\s+/g, "-"))) || null;
    };
    return {
      catalog,
      membershipsFor(problem) {
        const entry = match(problem);
        return entry ? [...entry.listMemberships] : [];
      },
      match,
      orderFor(problem, scope) {
        const entry = match(problem);
        if (!entry) return Number.MAX_SAFE_INTEGER;
        const membership = scope === "all" ? "neetcode250" : scope;
        const rank = Number(entry.listOrders?.[membership]);
        return Number.isInteger(rank) && rank > 0 ? rank : Number.MAX_SAFE_INTEGER;
      },
    };
  }
  return { MEMBERSHIPS, SLUG_ALIASES, canonicalSlug, normalizeTitle, problemSlug, buildCatalog };
});
