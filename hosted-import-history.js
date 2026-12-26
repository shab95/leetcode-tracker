(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./extension/leetcode-history/session-history"));
  else root.HostedImportHistory = factory(root.LeetcodeSessionHistory);
})(globalThis, (history) => {
  // Stored local days stay as captured. Only a complete record with unique exact
  // times can establish which event supplied the last day and result.
  function correctLatest(entry) {
    const rows = entry.submissions;
    if (entry.coverage !== "complete" || (entry.activity || []).length || (entry.sessions || []).length ||
        !rows.length || rows.length !== entry.reportedSubmissions ||
        !rows.every((row) => row.at) || new Set(rows.map((row) => row.at)).size !== rows.length) return entry;
    const latest = rows.reduce((a, b) => a.at > b.at ? a : b);
    return { ...entry, lastSubmitted: latest.date, lastAccepted: latest.accepted };
  }

  function mergeEntries(current, incoming) {
    return history.mergeEntries(current, incoming).map(correctLatest);
  }

  return { mergeEntries };
});
