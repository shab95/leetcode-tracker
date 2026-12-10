// Prepend each user-facing release with a unique ID. Keep older entries for the changelog.
module.exports = [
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
