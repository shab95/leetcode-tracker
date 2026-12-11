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
        why: "Interviews give you problems you haven't seen. Re-solving a problem you remember mostly tests memory, while a new problem in the same topic tests whether you can spot and use the pattern. Practice that mixes topics also trains you to pick the right method, which repeating one problem doesn't.",
      },
      {
        area: "Practice",
        title: "Drills come back after a miss",
        description: "Short building-block problems, such as Binary Search and Valid Parentheses, return on a short schedule once you miss them.",
        why: "Drills are short building blocks, such as binary search bounds, stack matching and bit tricks, where exact recall matters. Spaced repeats suit them well. Once you've missed one, it comes back at growing gaps (1, 3, 7, 14, 30, then 60 days) until it sticks.",
      },
      {
        area: "Practice",
        title: "Problems that keep beating you",
        description: "After two misses, a problem returns until you solve it cleanly twice, at least a week apart.",
        why: "Missing a problem twice is a sign the fix isn't holding. Corrected mistakes tend to come back after about a week, so a problem has to be solved cleanly twice, at least 7 days apart, before it leaves the queue.",
      },
      {
        area: "Practice",
        title: "Solved problems come back later",
        description: "A problem you solved cleanly returns for a check after about 6 weeks, then 4 months, then 8 months, and the gap keeps doubling.",
        why: "One clean solve months ago doesn't mean you can still do it. Long, growing gaps check that a solve has lasted without spending many reps on it. Research on spacing finds that for a goal months away, gaps of weeks beat gaps of days. Checks that were already overdue when this shipped are spread over 8 weeks, so they don't crowd out recent misses.",
      },
      {
        area: "Reflect",
        title: "Say what went wrong",
        description: "Pick from six reasons. A code bug brings the same problem back within days. Other misses bring a similar problem soon and the original about 3 weeks later. A brute-force solve counts as too slow.",
        why: "Different misses need different fixes. A code bug is a skill gap, so the same problem comes back soon and again about 2 weeks later. A wrong approach, a missing trick or not knowing where to start is a recognition gap, so you get a similar problem in 2 days to test the idea somewhere new. The original returns about 3 weeks later, once you've forgotten the details, so you have to rebuild it instead of just remembering it. A brute-force answer usually fails an interview, so it is treated like a wrong-or-too-slow approach rather than a clean solve.",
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
