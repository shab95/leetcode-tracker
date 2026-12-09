// Chrome serializes this function when running it in the active LeetCode tab.
async function readLeetcodeProgressPage(action = "", expectedPage = null) {
  if (location.origin !== "https://leetcode.com" || !/^\/progress\/?$/.test(location.pathname)) {
    return { rows: [], skipped: 0, available: false };
  }

  const tableSelector = "table, [role=table]";
  const rowSelector = "tr, [role=row]";
  const cellSelector = "th, td, [role=columnheader], [role=cell]";
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const tables = [...document.querySelectorAll(tableSelector)].filter(visible);
  const table = tables.find((candidate) => {
    const headers = cellsOf(rowsOf(candidate)[0], candidate).map(text);
    return ["Last Submitted", "Problem", "Last Result", "Submissions"].every((header) => headers.includes(header));
  });
  if (!table) return { rows: [], skipped: 0, available: false };

  const [header, ...problemRows] = rowsOf(table);
  const headers = cellsOf(header, table).map(text);
  const problemColumn = headers.indexOf("Problem");
  const links = problemRows.map((row) => cellsOf(row, table)[problemColumn]?.querySelector('a[href*="/problems/"]'));
  const fingerprint = links.filter((link) => link && visible(link)).map((link) => link.pathname).join("|");
  const pager = findProgressPager(table);
  const query = new URL(location.href).searchParams;
  const urlPage = query.get("page");
  const pageNumber = /^\d+$/.test(urlPage || "") ? Number(urlPage) : null;
  query.delete("page");
  query.sort();
  const view = query.toString();
  const page = {
    available: true,
    pageNumber,
    view,
    fingerprint,
    hasPager: Boolean(pager),
    canGoBack: Boolean(pager && enabled(pager.prev)),
    canGoNext: Boolean(pager && enabled(pager.next)),
    canGoFirst: Boolean(pager && enabled(pager.first)),
  };
  if (action) {
    // Expanding submission details can change the URL without changing the rows.
    const samePage = expectedPage?.fingerprint === fingerprint && expectedPage?.view === view;
    if (action === "submission-history") {
      if (!samePage) return { interrupted: true };
      const index = links.findIndex((link) => link?.pathname.replace(/\/$/, "") === `/problems/${expectedPage.slug}`);
      if (index < 0) return { interrupted: true };
      return readSubmissionHistory(problemRows[index], expectedPage.submissions);
    }
    const button = pager?.[action];
    if (!samePage || !enabled(button)) return { ...page, moved: false };
    button.click();
    return { ...page, moved: true };
  }

  const problems = [];

  for (const [index, row] of problemRows.entries()) {
    const cells = cellsOf(row, table);
    const problemCell = cells[problemColumn];
    const link = links[index];
    if (!link || !visible(link)) continue;
    const url = new URL(link.href, location.href);
    const slug = /^\/problems\/([a-z\d-]+)\/?$/.exec(url.pathname)?.[1];
    const title = text(link).replace(/^\d+\.\s*/, "");
    if (url.origin !== location.origin || !slug || !title) continue;
    const difficulty = {
      Easy: "Easy", "Med.": "Medium", Medium: "Medium", Hard: "Hard",
    }[text(problemCell).match(/\b(Easy|Med\.|Medium|Hard)$/)?.[1]] || "";
    const problem = { title, slug, url: `https://leetcode.com/problems/${slug}/`, difficulty };
    const date = readDay(text(cells[headers.indexOf("Last Submitted")]));
    const result = readVerdict(cells[headers.indexOf("Last Result")]);
    const countText = text(cells[headers.indexOf("Submissions")]);
    const submissions = /^\d+(?:,\d{3})*$/.test(countText) ? Number(countText.replaceAll(",", "")) : 0;
    const everAccepted = problemCell.querySelector("svg.fa-check, svg[data-icon='check']") ? true : null;
    problems.push({ ...problem, lastSubmitted: date, lastAccepted: result ? /^accepted$/i.test(result) : null,
      everAccepted, reportedSubmissions: submissions });
  }
  return { ...page, problems };

  async function readSubmissionHistory(row, expectedCount) {
    const toggle = row.querySelector('[title="Toggle Row Expanded"], button[aria-label="Expand submissions"], button[aria-label="Collapse submissions"]');
    const existing = detailState(row);
    if (!existing && !toggle) return { events: [], complete: false };
    const events = [];
    let detail = existing;
    // Keep an already-open history open. Collapse only rows we opened during the scan.
    try {
      if (!detail) {
        toggle.click();
        detail = await waitForDetails(row);
      }
      if (!detail) return { events, complete: false };
      for (let steps = 0; enabled(detail.prev) && steps < 100; steps += 1) {
        detail.prev.click();
        detail = await waitForDetails(row, detail, -1);
        if (!detail) return { events, complete: false };
      }
      const readFromStart = !enabled(detail.prev);
      for (let steps = 0; steps < 100; steps += 1) {
        events.push(...detail.events);
        if (!enabled(detail.next)) {
          const ids = events.map((event) => event?.id).filter(Boolean);
          return { events, complete: readFromStart && expectedCount > 0 && events.length === expectedCount &&
            events.every(Boolean) && new Set(ids).size === ids.length };
        }
        detail.next.click();
        detail = await waitForDetails(row, detail, 1);
        if (!detail) break;
      }
      return { events, complete: false };
    } finally {
      if (!existing && toggle && row.isConnected) row.querySelector('[title="Toggle Row Expanded"], button[aria-label="Collapse submissions"]')?.click();
    }
  }

  function detailState(row) {
    for (const detail of [...row.querySelectorAll(tableSelector)].filter(visible)) {
      const [header, ...detailRows] = rowsOf(detail);
      const cols = cellsOf(header, detail).map(text);
      const dateColumn = cols.indexOf("Date");
      const resultColumn = cols.indexOf("Result");
      if (dateColumn < 0 || resultColumn < 0 || !detailRows.length) continue;
      const nav = [...row.querySelectorAll("nav")].find((node) => node.querySelector(':is(button, a)[aria-label="next"]'));
      const prev = nav?.querySelector(':is(button, a)[aria-label="prev"]');
      const next = nav?.querySelector(':is(button, a)[aria-label="next"]');
      const marker = text(nav?.parentElement).match(/(?<![\d/])(\d+)\s*\/\s*(\d+)(?![\d/])/);
      const pageIndex = Number(marker?.[1]) || null;
      const pageCount = Number(marker?.[2]) || null;
      const renderedCells = detailRows.map((detailRow) => cellsOf(detailRow, detail).map(text));
      const events = detailRows.map((detailRow) => {
        const cells = cellsOf(detailRow, detail);
        const dateCell = cells[dateColumn];
        const machineTime = dateCell?.querySelector("time[datetime]")?.getAttribute("datetime") || "";
        const time = machineTime || text(dateCell);
        const at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?:\:\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})$/.test(time) &&
          Number.isFinite(Date.parse(time)) ? time : "";
        const date = readDay(text(dateCell)) || at.slice(0, 10);
        const verdict = readVerdict(cells[resultColumn]);
        if (!date || !verdict) return null;
        const link = cells[resultColumn]?.querySelector('a[href*="/submissions/"]');
        const id = /\/submissions\/(\d+)\/?$/.exec(link?.pathname || "")?.[1] || "";
        return { date, at, id, accepted: /^accepted$/i.test(verdict) };
      });
      return { prev, next, pageIndex, pageCount, events, rows: detailRows,
        fingerprint: JSON.stringify([renderedCells, events]) };
    }
    return null;
  }

  async function waitForDetails(row, before = null, direction = 0) {
    const deadline = Date.now() + 4_000;
    let last = null;
    while (row.isConnected && Date.now() < deadline) {
      const detail = detailState(row);
      if (detail && (!before || pageTurnConfirmed(before, detail, direction))) {
        if (last && last.pageIndex === detail.pageIndex && last.fingerprint === detail.fingerprint &&
            !rowsChanged(last, detail)) return detail;
        last = detail;
      } else {
        last = null;
      }
      await new Promise((resolve) => setTimeout(resolve, 125));
    }
    return null;
  }

  function pageTurnConfirmed(before, after, direction) {
    const rowsDiffer = before.fingerprint !== after.fingerprint;
    if (!before.pageIndex || !after.pageIndex) return rowsDiffer;
    if (before.pageCount !== after.pageCount || after.pageIndex !== before.pageIndex + direction) return false;
    // LeetCode can update the indicator before replacing the previous page's rows.
    // Identical date-only pages are valid once the new page's rows are rendered.
    return rowsDiffer || rowsChanged(before, after);
  }

  function rowsChanged(before, after) {
    return before.rows.length !== after.rows.length || after.rows.some((row, index) => row !== before.rows[index]);
  }

  function findProgressPager(table) {
    for (let container = table.parentElement; container && container !== document.body; container = container.parentElement) {
      const buttons = [...container.querySelectorAll("button, a")].filter((button) =>
        !table.contains(button) && visible(button));
      const previous = buttons.filter((button) => /^(?:prev|previous)(?: page)?$/i.test(controlName(button)));
      const next = buttons.filter((button) => /^next(?: page)?$/i.test(controlName(button)));
      if (previous.length === 1 && next.length === 1) {
        const first = buttons.filter((button) => /^(?:1|page 1|go to page 1|first page)$/i.test(controlName(button)));
        return { prev: previous[0], next: next[0], first: first.length === 1 ? first[0] : null };
      }
      if (previous.length > 1 || next.length > 1) return null;
    }
    return null;
  }

  function controlName(button) {
    return (button.getAttribute("aria-label") || button.getAttribute("title") ||
      button.querySelector("img[alt]")?.getAttribute("alt") || text(button)).trim();
  }

  function enabled(button) {
    return Boolean(button && !button.disabled && button.getAttribute("aria-disabled") !== "true" &&
      (button.tagName !== "A" || (button.origin === location.origin && /^\/progress\/?$/.test(button.pathname))));
  }

  function visible(element) {
    return Boolean(element?.getClientRects().length) &&
      getComputedStyle(element).visibility !== "hidden";
  }

  function text(element) {
    return (element?.innerText || "").replace(/\s+/g, " ").trim();
  }

  function rowsOf(table) {
    return [...table.querySelectorAll(rowSelector)].filter((row) =>
      row.closest(tableSelector) === table && visible(row));
  }

  function cellsOf(row, table) {
    return [...(row?.querySelectorAll(cellSelector) || [])].filter((cell) =>
      cell.closest(rowSelector) === row && cell.closest(tableSelector) === table);
  }

  function readVerdict(cell) {
    const value = text(cell);
    return /^(accepted|wrong answer|time limit exceeded|memory limit exceeded|runtime error|compile error|output limit exceeded)$/i.test(value)
      ? value
      : "";
  }

  function readDay(value) {
    const relative = /^(today|yesterday|(\d+) days? ago)$/i.exec(value);
    if (relative) {
      const date = new Date(today);
      const days = /^today$/i.test(relative[1]) ? 0 : Number(relative[2] || 1);
      if (days > 36_600) return "";
      date.setDate(date.getDate() - days);
      return formatDay(date);
    }

    const numeric = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/.exec(value);
    if (numeric) return verifiedDay(Number(numeric[1]), Number(numeric[2]) - 1, Number(numeric[3]));

    const monthDay = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?$/i.exec(value);
    if (!monthDay) return "";
    const month = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ").indexOf(monthDay[1].toLowerCase());
    const day = Number(monthDay[2]);
    if (monthDay[3]) return verifiedDay(Number(monthDay[3]), month, day);
    const year = today.getFullYear();
    return verifiedDay(year, month, day) || verifiedDay(year - 1, month, day);
  }

  function verifiedDay(year, month, day) {
    const date = new Date(year, month, day);
    return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day && date <= today
      ? formatDay(date)
      : "";
  }

  function formatDay(date) {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
      .map((part) => String(part).padStart(2, "0")).join("-");
  }
}
