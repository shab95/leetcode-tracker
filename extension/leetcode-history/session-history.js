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
    const source = Array.isArray(rows) ? rows : [];
    const submissions = [];
    const reportedIds = new Set();
    let unidentified = 0;
    let incomplete = source.length > maxActivity;
    for (const row of source.slice(0, maxActivity)) {
      const id = String(row?.id ?? "");
      if (submissionIdPattern.test(id)) reportedIds.add(id);
      else {
        unidentified++;
        incomplete = true;
      }
      const seconds = Number(row?.timestamp);
      if (!Number.isSafeInteger(seconds) || seconds <= 0 || seconds > 253402300799) {
        incomplete = true;
        continue;
      }
      const result = submissionResults.get(text(row.statusDisplay, 80).toLowerCase());
      submissions.push({
        id, at: new Date(seconds * 1000).toISOString(), date: localDay(seconds * 1000),
        ...(result ? { result } : { accepted: null }), lang: text(row.lang, 40),
      });
    }
    const ordered = normalizeSubmissions(submissions);
    const newest = ordered[0];
    return normalizeEntry({
      ...problem, capturedAt, coverage: incomplete ? "partial" : "complete",
      reportedSubmissions: source.length > maxActivity ? source.length : reportedIds.size + unidentified,
      lastSubmitted: newest?.date || "", lastAccepted: incomplete ? null : newest?.accepted ?? null,
      everAccepted: source.some((row) => text(row?.statusDisplay, 80).toLowerCase() === "accepted") || null,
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
    return attachIds(submissions, [...older, ...newer]);
  }

  // Put identified submissions back onto the matching rows, so an ID is never counted twice.
  function attachIds(rows, candidates) {
    const result = rows.map((row) => ({ ...row }));
    const seen = new Set(result.map((row) => row.id).filter(Boolean));
    for (const candidate of candidates) {
      if (!candidate.id || seen.has(candidate.id)) continue;
      seen.add(candidate.id);
      const open = (row) => !row.id && row.date === candidate.date && row.accepted === candidate.accepted;
      let index = result.findIndex((row) => open(row) && row.result === candidate.result);
      if (index < 0) index = result.findIndex((row) => open(row) && !row.result);
      if (index < 0) index = result.findIndex((row) => !row.id && row.date === candidate.date && row.accepted === null);
      if (index >= 0) result[index] = { ...candidate };
      else result.push({ ...candidate });
    }
    return result.sort(compareSubmissions);
  }

  // Matching IDs are one event, even if two scans use different local dates.
  // Resolve them before comparing the anonymous Progress counts by day.
  function reconcileRows(older, newer, complete, totals) {
    const known = new Map();
    for (const row of [...older, ...newer]) {
      if (!row.id) continue;
      const prior = known.get(row.id);
      if (!prior) known.set(row.id, row);
      else {
        const best = row.accepted === null || (prior.result && !row.result) ? prior : row;
        known.set(row.id, { ...prior, ...row, ...best, date: prior.date });
      }
    }
    const resolve = (row) => row.id ? known.get(row.id) : row;
    // A complete list replaces the older date-only rows; only saved IDs are carried into it.
    if (complete) return mergeShifted(older.filter((row) => row.id).map(resolve), newer.map(resolve), totals);
    if (older.every((row) => row.id) && newer.every((row) => row.id)) {
      return [...known.values()].sort(compareSubmissions);
    }
    const [first, second] = [older.map(resolve), newer.map(resolve)];
    // Without a reported total there's no telling a shifted copy from another submission.
    return totals.some(Boolean) ? mergeShifted(first, second, totals) : mergeSubmissions(first, second);
  }

  const dayMs = 86400000;
  const sameVerdict = (a, b) => a.accepted === null || b.accepted === null ||
    (a.accepted === b.accepted && (!a.result || !b.result || a.result === b.result));

  // One-to-one pairs of rows from two scans that can be the same submission, closest dates first.
  // Rows of one scan never pair with each other, and two different IDs never pair.
  // Nearer days are preferred, unless shifting a whole run of days finds more pairs.
  function pairRows(older, newer, gap) {
    const closest = matchRows(older, newer, [0, 1, 2].slice(0, gap + 1));
    const shifted = matchRows(older, newer, [gap]);
    return (shifted.length > closest.length ? shifted : closest).sort((a, b) => a.gap - b.gap);
  }

  function matchRows(older, newer, passes) {
    const byId = new Map(older.filter((row) => row.id).map((row) => [row.id, row]));
    const open = new Map();
    for (const row of [...older].reverse()) {
      const day = Date.parse(row.date) / dayMs;
      open.has(day) ? open.get(day).push(row) : open.set(day, [row]);
    }
    const pairs = [];
    let rest = [];
    for (const row of newer) {
      const match = row.id && byId.get(row.id);
      if (!match) { rest.push(row); continue; }
      const list = open.get(Date.parse(match.date) / dayMs);
      list.splice(list.indexOf(match), 1);
      pairs.push({ old: match, row, gap: 0 });
    }
    // Oldest first finds the most pairs, so a run of consecutive days can all shift together.
    // Rows without a verdict match anything, so they choose last.
    rest.sort((a, b) => Number(a.accepted === null) - Number(b.accepted === null) || a.date.localeCompare(b.date));
    for (const gap of passes) {
      rest = rest.filter((row) => {
        const day = Date.parse(row.date) / dayMs;
        for (let other = day - gap; other <= day + gap; other++) {
          const list = open.get(other) || [];
          const fits = (old) => !(old.id && row.id) && sameVerdict(old, row);
          let index = list.findLastIndex((old) => fits(old) && old.result === row.result);
          if (index < 0) index = list.findLastIndex(fits);
          if (index < 0) continue;
          pairs.push({ old: list.splice(index, 1)[0], row, gap: Math.abs(other - day) });
          return false;
        }
        return true;
      });
    }
    return pairs;
  }

  // Merge two partial lists when a date-only row can show a different day in each
  // (another time zone, or "2 days ago" rounding: up to 2 days apart).
  // Rows beyond the largest reported total must be copies. With an unchanged total nothing
  // new was submitted, so a match one day apart is a copy too.
  function mergeShifted(older, newer, totals) {
    const excess = older.length + newer.length - Math.max(...totals);
    const likely = pairRows(older, newer, totals[0] === totals[1] ? 1 : 0);
    const proven = pairRows(older, newer, 2).slice(0, Math.max(0, excess));
    const pairs = proven.length > likely.length ? proven : likely;
    const dropped = new Set();
    const kept = new Map();
    for (const { old, row } of pairs) {
      // Keep the identified row, otherwise the older one so its date stays put.
      const [keep, copy] = row.id && !old.id ? [row, old] : [old, row];
      const verdict = keep.accepted === null || (!keep.result && copy.result) ? copy : keep;
      kept.set(keep, { ...keep, accepted: verdict.accepted, ...(verdict.result ? { result: verdict.result } : {}) });
      dropped.add(copy);
    }
    // The same object can sit in both lists, so go by position: each pair removes one of the two.
    return [...older, ...newer].filter((row) => !dropped.delete(row)).map((row) => {
      const merged = kept.get(row);
      kept.delete(row);
      return merged || row;
    }).sort(compareSubmissions);
  }

  // Index exact submissions by every date and verdict a date-only copy could show.
  // Progress can be read in any time zone (UTC-12 through UTC+14), and "2 days ago"
  // can round to a day late.
  function indexCopies(identified) {
    const index = new Map();
    const add = (key, row) => index.has(key) ? index.get(key).push(row) : index.set(key, [row]);
    for (const row of identified) {
      if (!row.at) continue;
      const instant = Date.parse(row.at);
      const last = Math.floor((instant + 14 * 3600000) / dayMs) + 1;
      for (let day = Math.floor((instant - 12 * 3600000) / dayMs); day <= last; day++) {
        const gap = Math.min(3, Math.abs(day - Date.parse(row.date) / dayMs));
        const verdicts = row.accepted === null ? ["unknown"] : [row.accepted, row.result || "no result:" + row.accepted];
        for (const verdict of [...verdicts, "any"]) add([day, gap, verdict].join("/"), row);
      }
    }
    return index;
  }

  function copyKeys(row) {
    const day = Date.parse(row.date) / dayMs;
    const verdicts = row.accepted === null ? ["any"]
      : [...(row.result ? [row.result, "no result:" + row.accepted] : [row.accepted]), "unknown"];
    return [0, 1, 2, 3].flatMap((gap) => verdicts.map((verdict) => [day, gap, verdict].join("/")));
  }

  // A complete list in which every submission has an ID and a time is the full record.
  function isExact(entry) {
    return entry.coverage === "complete" && entry.submissions.length > 0 &&
      entry.submissions.every((row) => row.id && row.at);
  }

  // Remove date-only copies of submissions that are already saved with an ID.
  // Two IDs always stay two submissions. After an exact scan, every copy it explains
  // goes. Otherwise a date-only row could be a new submission, so only remove rows
  // beyond the total that a complete scan reported, one for each ID. If the scan reports
  // exactly as many submissions as there are saved IDs, it found nothing new either.
  function removeCopies(rows, older, newer) {
    const identified = rows.filter((row) => row.id).length;
    const exact = isExact(newer) || (isExact(older) && identified === older.submissions.length &&
      identified === newer.reportedSubmissions);
    const total = Math.max(older.reportedSubmissions, newer.reportedSubmissions);
    let excess = exact ? Infinity : rows.length - total;
    if (excess <= 0 || (!exact && ![older, newer].some((entry) =>
      entry.coverage === "complete" && entry.submissions.length === total))) return rows;

    const index = indexCopies(rows.filter((row) => row.id));
    const verdicts = new Map();
    const removed = new Set();
    const used = new Set();
    const explained = new Set(index.keys());
    // Spend each ID on its closest copy first. Rows with a known verdict choose before the rest.
    const copies = rows.filter((row) => !row.id).sort((a, b) => Number(a.accepted === null) - Number(b.accepted === null));
    for (const row of copies) {
      if (!excess) break;
      const keys = copyKeys(row);
      if (exact && keys.some((key) => explained.has(key))) removed.add(row);
      for (const key of keys) {
        const known = index.get(key) || [];
        while (known.length && used.has(known.at(-1).id)) known.pop();
        if (!known.length) continue;
        const match = known.pop();
        used.add(match.id);
        removed.add(row);
        excess--;
        if (match.accepted === null && row.accepted !== null) verdicts.set(match.id, row);
        break;
      }
    }
    return rows.filter((row) => !removed.has(row)).map((row) => {
      const verdict = row.id && verdicts.get(row.id);
      return verdict ? { ...row, accepted: verdict.accepted, ...(verdict.result ? { result: verdict.result } : {}) } : row;
    }).sort(compareSubmissions);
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
          if (bySlug.size >= maxProblems) throw new RangeError("Too many imported problems");
          bySlug.set(entry.slug, entry);
          continue;
        }
        const newer = entry.capturedAt >= old.capturedAt ? entry : old;
        const older = newer === entry ? old : entry;
        // Progress can report a complete page for a filtered or shorter range.
        // Don't let it replace a larger set of anonymous rows from an earlier scan.
        const completeRows = newer.coverage === "complete" && newer.submissions.length > 0 &&
          newer.submissions.length >= older.submissions.length;
        const combined = reconcileRows(older.submissions, newer.submissions, completeRows,
          [older.reportedSubmissions, newer.reportedSubmissions]);
        // An exact scan replaces the date-only rows, but they may hold a verdict it's missing.
        const replaced = completeRows && isExact(newer) ? new Set(older.submissions.filter((row) => !row.id)) : new Set();
        const submissions = removeCopies([...combined, ...replaced], older, newer).filter((row) => !replaced.has(row));
        const corrected = submissions.length < combined.length;
        // Do not silently truncate previously saved IDs at the per-title limit.
        if (submissions.length > maxActivity) throw new RangeError("Too many submissions for one problem");
        const allExact = submissions.length > 0 && submissions.every((row) => row.at);
        // Saved dates can come from different time zones, so the exact time decides which came last.
        const latestRow = allExact ? submissions.reduce((last, row) => row.at > last.at ? row : last) : submissions[0];
        // The rescan's latest date may belong to a copy that was folded into a row on another day.
        const shifted = !completeRows && newer.submissions.some((row) => row.date === newer.lastSubmitted) &&
          !submissions.some((row) => row.date === newer.lastSubmitted);
        const lastSubmitted = corrected || (allExact && isExact(newer)) ? submissions[0].date
          : [older.lastSubmitted, shifted ? submissions[0].date : newer.lastSubmitted].sort().at(-1);
        // A submission that couldn't be read may be the latest one. Don't guess its result.
        const allRead = submissions.length >= Math.max(older.reportedSubmissions, newer.reportedSubmissions);
        const lastAccepted = allRead && latestRow?.at && (allExact || (latestRow.date === lastSubmitted &&
          submissions.every((row) => row.date !== lastSubmitted || row.at)))
          ? latestRow.accepted : lastSubmitted === newer.lastSubmitted ? newer.lastAccepted
            : shifted ? newer.lastAccepted ?? older.lastAccepted : older.lastAccepted;
        const activity = completeRows ? [] : mergeDays(older.activity, newer.activity);
        const olderDetailsStillComplete = older.coverage === "complete" && newer.coverage === "summary" &&
          newer.reportedSubmissions === older.reportedSubmissions &&
          newer.lastSubmitted === older.lastSubmitted && newer.lastAccepted === older.lastAccepted;
        // A partial rescan can't undo a full record that still accounts for every reported submission.
        // Otherwise the next identical rescan would treat its shifted dates as new submissions.
        const recordStillComplete = older.coverage === "complete" && submissions.length > 0 &&
          newer.reportedSubmissions === older.reportedSubmissions && submissions.length === older.reportedSubmissions;
        bySlug.set(entry.slug, normalizeEntry({
          ...newer, lastSubmitted, lastAccepted, difficulty: newer.difficulty || older.difficulty,
          coverage: newer.coverage === "complete" || olderDetailsStillComplete || recordStillComplete ? "complete" : "partial",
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
