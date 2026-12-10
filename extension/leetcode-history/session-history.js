(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LeetcodeSessionHistory = api;
})(globalThis, () => {
  const maxProblems = 5_000;
  const maxActivity = 10_000;
  const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  const submissionIdPattern = /^\d{1,20}$/;
  const languagePattern = /^[A-Za-z0-9+#._ -]{1,40}$/;
  const submissionResults = new Map([
    "Accepted", "Wrong Answer", "Time Limit Exceeded", "Memory Limit Exceeded", "Runtime Error", "Compile Error", "Output Limit Exceeded", "Restrictions Failed",
  ].map((result) => [result.toLowerCase(), result]));
  const count = (value) => Number.isSafeInteger(value) && value > 0 ? Math.min(value, 1_000_000) : 0;
  const text = (value, limit) => typeof value === "string" ? value.trim().slice(0, limit) : "";
  const timestamp = (value) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})$/.test(value)) return "";
    if (!calendarDay(value.slice(0, 10))) return "";
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : "";
  };

  function calendarDay(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
    const ms = Date.parse(value);
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value ? value : "";
  }

  function fromDetails(problem, events, { complete = false, capturedAt = new Date().toISOString() } = {}) {
    return normalizeEntry({
      ...problem, capturedAt, coverage: complete ? "complete" : "partial", submissions: events,
    });
  }

  function localDay(ms) {
    const date = new Date(ms);
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
  }

  // LeetCode's submission list gives every submission an ID and exact time, so rescans can match exactly.
  function fromApiSubmissions(problem, rows, { capturedAt = new Date().toISOString() } = {}) {
    const submissions = [];
    for (const row of Array.isArray(rows) ? rows.slice(0, maxActivity) : []) {
      const seconds = Number(row?.timestamp);
      if (!Number.isSafeInteger(seconds) || seconds <= 0) continue;
      const result = submissionResults.get(text(row.statusDisplay, 80).toLowerCase());
      submissions.push({
        id: String(row.id ?? ""), at: new Date(seconds * 1000).toISOString(), date: localDay(seconds * 1000),
        ...(result ? { result } : { accepted: null }), lang: text(row.lang, 40),
      });
    }
    const ordered = normalizeSubmissions(submissions);
    const newest = ordered[0];
    return normalizeEntry({
      ...problem, capturedAt, coverage: "complete", reportedSubmissions: ordered.length,
      lastSubmitted: newest?.date || "", lastAccepted: newest ? newest.accepted : null,
      everAccepted: ordered.some((row) => row.accepted === true) ? true : ordered.every((row) => row.accepted === false) ? false : null,
      submissions: ordered,
    });
  }

  function compareSubmissions(a, b) {
    if (a.at && b.at && a.date === b.date) return b.at.localeCompare(a.at) || (b.id || "").localeCompare(a.id || "");
    return b.date.localeCompare(a.date) || Number(a.accepted === null) - Number(b.accepted === null) ||
      Number(a.accepted) - Number(b.accepted) ||
      (a.result || "").localeCompare(b.result || "");
  }

  function normalizeSubmissions(values) {
    if (!Array.isArray(values)) return [];
    const submissions = [];
    const ids = new Set();
    for (const value of values.slice(0, maxActivity)) {
      const date = calendarDay(value?.date) || timestamp(value?.at).slice(0, 10);
      const result = submissionResults.get(text(value?.result, 80).toLowerCase());
      if (!date || (!result && value.accepted !== null && typeof value.accepted !== "boolean")) continue;
      const id = typeof value.id === "string" && submissionIdPattern.test(value.id) ? value.id : "";
      if (id && ids.has(id)) continue;
      if (id) ids.add(id);
      const at = id ? timestamp(value.at) : "";
      const lang = id && languagePattern.test(text(value.lang, 40)) ? text(value.lang, 40) : "";
      submissions.push({ date, accepted: result ? result === "Accepted" : value.accepted,
        ...(result ? { result } : {}), ...(id ? { id } : {}), ...(at ? { at } : {}), ...(lang ? { lang } : {}) });
    }
    return submissions.sort(compareSubmissions);
  }

  function normalizeEntry(value) {
    const slug = text(value?.slug, 160).toLowerCase();
    const title = text(value?.title, 200);
    if (!slugPattern.test(slug) || !title || /[\u0000-\u001f\u007f]/.test(title)) return null;
    const submissions = normalizeSubmissions(value.submissions);
    const activity = mergeDays([], value.activity);
    const sessions = [];
    if (Array.isArray(value.sessions)) {
      for (const session of value.sessions.slice(0, maxActivity)) {
        const startedAt = timestamp(session?.startedAt);
        const endedAt = timestamp(session?.endedAt);
        const submissions = count(session?.submissions);
        const outcome = session?.outcome;
        if (startedAt && endedAt >= startedAt && submissions && ["accepted", "no-acceptance", "unknown"].includes(outcome)) {
          sessions.push({ startedAt, endedAt, submissions, outcome });
        }
      }
      sessions.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    }
    const lastAccepted = typeof value.lastAccepted === "boolean" ? value.lastAccepted : null;
    const reportedSubmissions = count(value.reportedSubmissions);
    const accepted = value.everAccepted === true || lastAccepted === true || submissions.some((entry) => entry.accepted) ||
      activity.some((day) => day.accepted) || sessions.some((session) => session.outcome === "accepted");
    const observedCount = activity.length
      ? getActivity({ submissions, activity }).reduce((total, day) => total + day.submissions, 0)
      : submissions.length;
    const hasCompleteRows = !submissions.length || submissions.length === reportedSubmissions;
    const completeCoverage = value.coverage === "complete" && reportedSubmissions > 0 &&
      observedCount === reportedSubmissions && hasCompleteRows;
    const coverage = completeCoverage ? "complete" : observedCount || sessions.length ? "partial" : "summary";
    const allVerdictsKnown = completeCoverage && submissions.every((row) => row.accepted !== null);
    const everAccepted = accepted ? true : value.everAccepted === false || allVerdictsKnown ? false : null;
    return {
      slug, title, url: `https://leetcode.com/problems/${slug}/`,
      difficulty: ["Easy", "Medium", "Hard"].includes(value.difficulty) ? value.difficulty : "",
      lastSubmitted: completeCoverage && submissions.length ? submissions[0].date : calendarDay(value.lastSubmitted),
      lastAccepted, everAccepted, reportedSubmissions,
      capturedAt: timestamp(value.capturedAt), coverage, submissions,
      // Older extension captures and backups contain summaries rather than submission rows.
      ...(activity.length ? { activity } : {}),
      ...(sessions.length ? { sessions } : {}),
    };
  }

  function mergeDays(first, second) {
    const days = new Map();
    for (const entries of [first, second]) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries.slice(0, maxActivity)) {
        const date = calendarDay(entry?.date);
        const submissions = count(entry?.submissions);
        if (!date || !submissions) continue;
        const old = days.get(date);
        days.set(date, { date, submissions: Math.max(submissions, old?.submissions || 0),
          accepted: entry.accepted === true || old?.accepted === true });
      }
    }
    return [...days.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, maxActivity);
  }

  function getActivity(entry) {
    const days = new Map();
    for (const submission of entry.submissions) {
      const day = days.get(submission.date) || { date: submission.date, submissions: 0, accepted: false };
      day.submissions += 1;
      day.accepted ||= submission.accepted === true;
      days.set(submission.date, day);
    }
    return mergeDays(entry.activity, [...days.values()]);
  }

  function mergeSubmissions(older, newer) {
    const buckets = new Map();
    const dateCounts = new Map();
    for (const [index, snapshot] of [older, newer].entries()) {
      for (const { date, accepted, result } of snapshot) {
        const counts = dateCounts.get(date) || [0, 0];
        counts[index] += 1;
        dateCounts.set(date, counts);
        if (accepted === null) continue;
        const key = `${date}:${accepted}`;
        const bucket = buckets.get(key) || { date, accepted, counts: [0, 0], results: new Map() };
        bucket.counts[index] += 1;
        if (result) {
          const counts = bucket.results.get(result) || [0, 0];
          counts[index] += 1;
          bucket.results.set(result, counts);
        }
        buckets.set(key, bucket);
      }
    }
    const submissions = [];
    const knownByDate = new Map();
    for (const { date, accepted, counts, results } of buckets.values()) {
      let detailed = 0;
      // A partial scan can establish how many identical rows were seen but cannot identify them across scans.
      for (const [result, observed] of results) {
        const total = Math.max(...observed);
        for (let index = 0; index < total; index += 1) submissions.push({ date, accepted, result });
        detailed += total;
      }
      // Older rows with a generic acceptance flag can overlap the exact verdicts above.
      const total = Math.max(detailed, ...counts);
      for (let index = detailed; index < total; index += 1) submissions.push({ date, accepted });
      knownByDate.set(date, (knownByDate.get(date) || 0) + total);
    }
    // A dated row with an unavailable verdict can overlap a known verdict from another scan.
    for (const [date, counts] of dateCounts) {
      for (let index = knownByDate.get(date) || 0; index < Math.max(...counts); index += 1) {
        submissions.push({ date, accepted: null });
      }
    }
    return attachIds(submissions, [...older, ...newer], { appendUnmatched: true });
  }

  // Put identified submissions back onto the matching rows, so an ID is never counted twice.
  function attachIds(rows, candidates, { appendUnmatched }) {
    const result = rows.map((row) => row.id ? row : { ...row });
    const seen = new Set(result.map((row) => row.id).filter(Boolean));
    for (const candidate of candidates) {
      if (!candidate.id || seen.has(candidate.id)) continue;
      seen.add(candidate.id);
      const open = (row) => !row.id && row.date === candidate.date && row.accepted === candidate.accepted;
      let index = result.findIndex((row) => open(row) && row.result === candidate.result);
      if (index < 0) index = result.findIndex((row) => open(row) && !row.result);
      if (index >= 0) result[index] = { ...candidate };
      else if (appendUnmatched) result.push({ ...candidate });
    }
    return result.sort(compareSubmissions).slice(0, maxActivity);
  }

  function mergeEntries(current, incoming) {
    const bySlug = new Map();
    for (const records of [current, incoming]) {
      if (!Array.isArray(records)) continue;
      for (const record of records.slice(0, maxProblems)) {
        const entry = normalizeEntry(record);
        if (!entry) continue;
        const old = bySlug.get(entry.slug);
        if (!old) {
          if (bySlug.size < maxProblems) bySlug.set(entry.slug, entry);
          continue;
        }
        const newer = entry.capturedAt >= old.capturedAt ? entry : old;
        const older = newer === entry ? old : entry;
        const completeRows = newer.coverage === "complete" && newer.submissions.length > 0;
        const submissions = completeRows ? attachIds(newer.submissions, older.submissions, { appendUnmatched: false }) :
          mergeSubmissions(older.submissions, newer.submissions);
        const activity = completeRows ? [] : mergeDays(older.activity, newer.activity);
        const olderDetailsStillComplete = older.coverage === "complete" && newer.coverage === "summary" &&
          newer.reportedSubmissions === older.reportedSubmissions &&
          newer.lastSubmitted === older.lastSubmitted && newer.lastAccepted === older.lastAccepted;
        bySlug.set(entry.slug, normalizeEntry({
          ...newer, coverage: newer.coverage === "complete" || olderDetailsStillComplete ? "complete" : "partial",
          everAccepted: old.everAccepted === true || entry.everAccepted === true ? true : newer.everAccepted,
          submissions, activity, sessions: newer.sessions || older.sessions,
        }));
      }
    }
    return [...bySlug.values()];
  }

  function fromLegacyRows(rows, capturedAt) {
    const grouped = new Map();
    for (const row of (Array.isArray(rows) ? rows.slice(0, 50_000) : [])) {
      const entry = normalizeEntry({ ...row, capturedAt });
      if (!entry) continue;
      const group = grouped.get(entry.slug) || { entry, rows: [] };
      group.rows.push({ ...row, date: calendarDay(row.date) });
      grouped.set(entry.slug, group);
    }
    return [...grouped.values()].slice(0, maxProblems).map(({ entry, rows: problemRows }) => {
      // The old Progress fallback emitted one untagged row per title, with a lifetime count.
      // Only multiple distinct date/verdict pairs identify the old submission aggregates.
      const untaggedDays = new Set(problemRows.filter((row) => !row.observation && row.date)
        .map((row) => JSON.stringify([row.date, text(row.result, 80).toLowerCase()])));
      const events = [];
      let hasSummary = false;
      for (const row of problemRows) {
        const result = text(row.result, 80);
        const accepted = /^accepted$/i.test(result);
        if (row.observation === "submission-day" || (!row.observation && row.date && untaggedDays.size > 1)) {
          if (row.date) events.push({ date: row.date, accepted, count: row.submissions });
        } else if (!hasSummary || (row.date && row.date >= entry.lastSubmitted)) {
          hasSummary = true;
          entry.lastSubmitted = row.date;
          entry.lastAccepted = result ? accepted : null;
          entry.reportedSubmissions = count(row.submissions);
        }
      }
      if (!hasSummary && events.length) {
        const newest = events.reduce((day, event) => event.date > day ? event.date : day, "");
        const outcomes = new Set(events.filter((event) => event.date === newest).map((event) => event.accepted));
        entry.lastSubmitted = newest;
        entry.lastAccepted = outcomes.size === 1 ? outcomes.values().next().value : null;
        entry.reportedSubmissions = events.reduce((total, event) => total + (count(event.count) || 1), 0);
      }
      const days = new Map();
      for (const event of events) {
        const day = days.get(event.date) || { date: event.date, submissions: 0, accepted: false };
        day.submissions += count(event.count) || 1;
        day.accepted ||= event.accepted;
        days.set(event.date, day);
      }
      return normalizeEntry({ ...entry, activity: [...days.values()] });
    });
  }

  return { fromApiSubmissions, fromDetails, fromLegacyRows, getActivity, mergeEntries, normalizeEntry, timestamp, maxProblems };
});
