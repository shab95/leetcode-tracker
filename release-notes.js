// Prepend each user-facing release with a unique ID. Keep older entries for the changelog.
module.exports = [
  {
    id: "2026-12-pattern-practice",
    label: "Practice by pattern",
    updates: [
      {
        area: "Practice",
        title: "Fresh problems by pattern",
        description: "Auto now schedules each NeetCode topic and picks a new problem from the topic that is most due.",
      },
      {
        area: "Practice",
        title: "Drills come back after a miss",
        description: "Short building-block problems, such as Binary Search and Valid Parentheses, return on a short schedule once you miss them.",
      },
      {
        area: "Practice",
        title: "Problems that keep beating you",
        description: "After two misses, a problem returns until you solve it cleanly twice, at least a week apart.",
      },
      {
        area: "Practice",
        title: "Solved problems come back later",
        description: "A problem you solved cleanly returns for a check after about 6 weeks, then 4 months, then 8 months, and the gap keeps doubling.",
      },
      {
        area: "Reflect",
        title: "Say what went wrong",
        description: "Pick from six reasons. A code bug brings the same problem back within days. Other misses bring a similar problem soon and the original about 3 weeks later.",
      },
    ],
  },
  {
    id: "2026-12-library-catalog-lookup",
    label: "Library search update",
    updates: [
      {
        area: "Library",
        title: "The full NeetCode 250 in your Library",
        description: "Browse all 250 problems and log an attempt from any row. Existing practice appears on the matching problem.",
      },
      {
        area: "Library",
        title: "Older titles show in the right study list",
        description: "Saved entries such as Subsets 2 and Word Search 2 now match their NeetCode titles and keep their practice history.",
      },
    ],
  },
  {
    id: "2026-12-practice-and-import",
    label: "December 2026 update",
    updates: [
      {
        area: "Practice",
        title: "A better mix of difficulty",
        description: "Auto uses your results by topic to pick a useful challenge. Choose Too easy to steer the next pick.",
      },
      {
        area: "Onboarding",
        title: "Start with your next rep",
        description: "The welcome screen and first-rep guide help you jump into practice or find the LeetCode import steps.",
      },
      {
        area: "Import",
        title: "Bring your LeetCode history",
        description: "When import is enabled for your account, use the Chrome extension to scan your history and review it before saving.",
      },
      {
        area: "Library",
        title: "See your earlier practice",
        description: "Open a problem to see imported dates and outcomes. Find problems outside your study lists under Other.",
      },
      {
        area: "Tracker",
        title: "More control over each rep",
        description: "Leave elapsed time blank when you want. Refresh a stale rep and pick up from the shared recommendation.",
      },
      {
        area: "Backups",
        title: "Safer restores",
        description: "Restoring an older backup keeps distinct problems and preserves activity whose problem is missing.",
      },
    ],
  },
];
