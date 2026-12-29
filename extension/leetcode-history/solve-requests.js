// These functions run inside the signed-in leetcode.com tab, so each one must be self-contained.
// LeetCode's own requests carry the user's session. Cookies are never returned to Solve.

async function solveLoadProblem(slug) {
  const csrf = /(?:^|;\s*)csrftoken=([^;]+)/.exec(document.cookie)?.[1] || "";
  const query = `query solveProblem($slug: String!) {
    userStatus { isSignedIn }
    question(titleSlug: $slug) { questionId title isPaidOnly content exampleTestcaseList codeSnippets { lang langSlug code } }
  }`;
  try {
    const response = await fetch("/graphql/", {
      method: "POST", credentials: "include",
      headers: { "content-type": "application/json", "x-csrftoken": csrf },
      body: JSON.stringify({ query, variables: { slug } }),
    });
    if (!response.ok) return { ok: false, status: response.status };
    const data = (await response.json())?.data;
    const question = data?.question;
    if (!question) return { ok: false, status: response.status };
    if (!question.content) return { ok: false, reason: question.isPaidOnly ? "premium" : "missing" };
    return {
      ok: true, signedIn: data.userStatus?.isSignedIn === true, questionId: String(question.questionId), title: question.title,
      content: question.content, examples: question.exampleTestcaseList || [],
      snippets: (question.codeSnippets || []).map(({ lang, langSlug, code }) => ({ lang, langSlug, code })),
    };
  } catch {
    return { ok: false, status: 0 };
  }
}

async function solveSendCode(kind, { slug, questionId, lang, code, input }) {
  const csrf = /(?:^|;\s*)csrftoken=([^;]+)/.exec(document.cookie)?.[1] || "";
  if (!csrf) return { ok: false, reason: "signed-out" };
  const body = { lang, question_id: questionId, typed_code: code };
  if (kind === "run") body.data_input = input;
  try {
    const response = await fetch(`/problems/${slug}/${kind === "run" ? "interpret_solution" : "submit"}/`, {
      method: "POST", credentials: "include",
      headers: { "content-type": "application/json", "x-csrftoken": csrf },
      body: JSON.stringify(body),
    });
    if (!response.ok) return { ok: false, status: response.status };
    const payload = await response.json();
    const id = kind === "run" ? payload?.interpret_id : payload?.submission_id;
    return id ? { ok: true, id: String(id) } : { ok: false, status: response.status };
  } catch {
    // The request may have reached LeetCode, so the caller must not send it again on its own.
    return { ok: false, status: 0 };
  }
}

async function solveCheckResult(id) {
  const text = (value) => (value == null ? "" : String(value).slice(0, 4000));
  const list = (value) => (Array.isArray(value) ? value.slice(0, 20).map(text) : []);
  try {
    const response = await fetch(`/submissions/detail/${encodeURIComponent(id)}/check/`, { credentials: "include" });
    if (!response.ok) return { ok: false, status: response.status };
    const result = await response.json();
    if (result.state === "PENDING" || result.state === "STARTED") return { ok: true, done: false };
    return {
      ok: true, done: true, verdict: text(result.status_msg), correct: result.correct_answer,
      passed: Number(result.total_correct) || 0, total: Number(result.total_testcases) || 0,
      runtime: text(result.status_runtime), memory: text(result.status_memory),
      error: text(result.full_compile_error || result.compile_error || result.full_runtime_error || result.runtime_error),
      answers: list(result.code_answer), expectedAnswers: list(result.expected_code_answer), printed: list(result.std_output_list),
      failedInput: text(result.last_testcase || result.input_formatted), failedOutput: Array.isArray(result.code_output) ? "" : text(result.code_output),
      failedExpected: text(result.expected_output),
    };
  } catch {
    return { ok: false, status: 0 };
  }
}
