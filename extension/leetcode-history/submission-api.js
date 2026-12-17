// These functions run inside the signed-in LeetCode tab, so requests carry the user's LeetCode session.
// They read the same submission list LeetCode's own submissions page uses. Submitted code is never requested.

async function readLeetcodeSubmissionPages(cursor, maxRequests) {
  const query = `query dsaTrackerSubmissions($offset: Int!, $limit: Int!, $lastKey: String) {
    submissionList(offset: $offset, limit: $limit, lastKey: $lastKey) {
      lastKey hasNext submissions { id title titleSlug statusDisplay lang timestamp }
    }
  }`;
  const csrf = /(?:^|;\s*)csrftoken=([^;]+)/.exec(document.cookie)?.[1] || "";
  let { offset, lastKey } = cursor;
  const rows = [];
  for (let request = 0; request < maxRequests; request += 1) {
    let data;
    try {
      const response = await fetch("/graphql/", {
        method: "POST", credentials: "include",
        headers: { "content-type": "application/json", "x-csrftoken": csrf },
        body: JSON.stringify({ query, variables: { offset, limit: 20, lastKey: lastKey ?? null } }),
      });
      if (!response.ok) return { ok: false, status: response.status };
      const payload = await response.json();
      if (payload?.errors?.length) return { ok: false };
      data = payload?.data?.submissionList;
    } catch {
      return { ok: false };
    }
    if (!data || typeof data.hasNext !== "boolean" || !Array.isArray(data.submissions) || (data.hasNext && !data.submissions.length)) return { ok: false };
    for (const row of data.submissions) {
      rows.push({ id: String(row?.id ?? ""), title: row?.title, titleSlug: row?.titleSlug,
        statusDisplay: row?.statusDisplay, lang: row?.lang, timestamp: row?.timestamp });
    }
    if (!data.hasNext || !data.submissions.length) return { ok: true, rows, hasNext: false };
    offset += data.submissions.length;
    lastKey = data.lastKey ?? null;
  }
  return { ok: true, rows, hasNext: true, cursor: { offset, lastKey } };
}

async function readLeetcodeDifficulties(slugs) {
  const fields = slugs.map((slug, index) => `q${index}: question(titleSlug: ${JSON.stringify(slug)}) { titleSlug difficulty }`);
  const csrf = /(?:^|;\s*)csrftoken=([^;]+)/.exec(document.cookie)?.[1] || "";
  try {
    const response = await fetch("/graphql/", {
      method: "POST", credentials: "include",
      headers: { "content-type": "application/json", "x-csrftoken": csrf },
      body: JSON.stringify({ query: `query dsaTrackerDifficulties { ${fields.join(" ")} }` }),
    });
    if (!response.ok) return {};
    const data = (await response.json())?.data || {};
    return Object.fromEntries(Object.values(data).filter(Boolean).map((question) => [question.titleSlug, question.difficulty]));
  } catch {
    return {};
  }
}
