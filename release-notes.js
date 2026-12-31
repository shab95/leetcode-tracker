// Keep local-only copy rules out of the hosted changelog response.
function withPersonalNote(update, personalNote) {
  return Object.defineProperty(update, "personalNote", { value: personalNote });
}

function hostedOnlyNote(update) {
  return Object.defineProperty(withPersonalNote(update, false), "hostedOnly", { value: true });
}

// Hosted flag rules are non-enumerable so internal metadata never reaches clients.
function withHostedFeatures(update, features, fallbackDescription) {
  Object.defineProperties(update, {
    hostedFeatures: { value: features },
    hostedFallbackDescription: { value: fallbackDescription },
  });
  return update;
}

// Prepend each user-facing release with a unique ID. Keep older entries for the changelog.
module.exports = [
  {
    id: "2026-12-31-clearer-reflection",
    label: "Clearer answers when you reflect",
    feature: "recommendationV4",
    date: "December 31, 2026",
    updates: [
      { area: "Practice", title: "Clearer reasons for what went wrong", description: "Select every reason that applies. The first one in the list guides your next practice. Each has an example, and “working out the exact steps” is new and separate from getting the code right." },
      { area: "Practice", title: "Slow solves count as your own", description: "Solve it alone but well past the target time, and it still counts as solved on your own. Any hint counts as help. New problems and reviews share one target: 20, 30 or 45 minutes for Easy, Medium and Hard. Reviews also show a quick recall time, just for your information." },
      { area: "Memory", title: "New Mediums solved alone", description: "See how many of your last 20 first tries at unfamiliar Mediums you solved without help, and how many within 30 minutes." },
      { area: "Saving", title: "Safer saves on a bad connection", description: "If a reply gets lost, the app checks what was saved before you try again, so a rep isn’t recorded twice." },
    ],
  },
  {
    id: "2026-12-30-goals",
    label: "Practice toward a goal",
    date: "December 30, 2026",
    updates: [
      hostedOnlyNote({ area: "Settings", title: "Set a goal", description: "Add an interview date or a number of problems a week in Settings. Practice counts your week and the days left." }),
      withHostedFeatures(hostedOnlyNote({ area: "Import", title: "A truer walkthrough", description: "Watch how it works now follows the real steps, from adding the extension to saving your history." }), ["leetcodeImport"]),
    ],
  },
  {
    id: "2026-12-28-themes",
    label: "Pick your colors",
    date: "December 28, 2026",
    updates: [
      {
        area: "Settings",
        title: "Color themes",
        description: "Solve has a cleaner look by default. In Settings, pick one of ten light and dark themes, or choose your own background, text and accent colors for each mode. The earlier green look is there as Forest.",
      },
    ],
  },
  {
    id: "2026-12-28-clearer-practice",
    label: "A clearer path through practice",
    date: "December 28, 2026",
    updates: [
      { area: "Practice", title: "Save without losing your place", description: "On phones, the Save button stays in reach as you reflect. When you skip, you can see which problem Restore brings back." },
      { area: "Library", title: "Get to your notes sooner", description: "Your notes are near the top of each problem. When you log an old attempt, details you don’t remember can stay unknown." },
      withHostedFeatures(withPersonalNote({ area: "Library", title: "See what changed after a scan", description: "After importing, see your next pick and which problems from the last 14 days you can still log." }, false), ["leetcodeImport"]),
    ],
  },
  {
    id: "2026-12-28-easier-picks",
    label: "Picks that ease off when you ask",
    feature: "recommendationV4",
    date: "December 28, 2026",
    updates: [
      {
        area: "Practice",
        title: "“Too hard” now gets you an easier problem",
        description: "Choose another and select Too hard for an easier problem, or Too time-consuming for something shorter. Rate a finished problem that way and the next new one in its topic will be easier too, when one is available.",
      },
    ],
  },
  {
    id: "2026-12-28-practice-progress",
    label: "Practice for problems you haven’t seen",
    date: "December 28, 2026",
    updates: [
      hostedOnlyNote({
        area: "Welcome",
        title: "Explore eight weeks of example practice",
        description: "Move through the weeks on the sign-in page to compare distinct problems tried with problems solved on your own. See how Solve can follow a familiar problem with an unfamiliar one.",
      }),
    ],
  },
  {
    id: "2026-12-28-velocity",
    label: "See your pace and where it leads",
    date: "December 28, 2026",
    updates: [
      {
        area: "Memory",
        title: "Your weekly velocity",
        description: "See how many new problems and reviews you do each week, and when you'd reach your next milestones at that pace. Set your own goal to see its date.",
      },
    ],
  },
  {
    id: "2026-12-27-memory-example",
    label: "See how spaced practice works",
    date: "December 27, 2026",
    updates: [
      hostedOnlyNote({
        area: "Welcome",
        title: "Try the six-week memory example",
        description: "On the sign-in page, choose a day or press Play to follow a Binary Search example from the first miss to a new problem. The illustration compares four tries in one sitting with four spaced attempts.",
      }),
    ],
  },
  {
    id: "2026-12-27-solve",
    label: "Welcome to Solve",
    date: "December 2026",
    updates: [
      {
        area: "Practice",
        title: "Your next rep, ready to go",
        description: "Start with a suggested problem, then record how it went. Your results help shape what comes next.",
      },
      withHostedFeatures(withPersonalNote({
        area: "Settings",
        title: "Bring your LeetCode history",
        description: "Use the Chrome extension on a computer to scan your history and review it before saving.",
      }, false), ["leetcodeImport"]),
      withPersonalNote({
        area: "Settings",
        title: "Your account and privacy",
        description: "Find privacy, terms, and support in Settings. You can export a JSON backup or delete your account and its active data there.",
      }, false),
      withPersonalNote({
        area: "Settings",
        title: "Keep a copy of your practice",
        description: "Export a JSON backup before deleting your account if you want to keep your history. Recovery copies may remain temporarily, as may downloads and browser drafts on other devices.",
      }, "Export a JSON backup to keep a copy of your practice. Restoring one replaces the data in your active local folder."),
    ],
  },
  {
    id: "2026-12-26-first-practice",
    label: "An easier start to practice",
    date: "December 26, 2026",
    updates: [
      withHostedFeatures(withPersonalNote({
        area: "Practice",
        title: "Start your first rep",
        description: "New here? Start practicing right away, or bring your existing LeetCode history first.",
      }, "Start your first rep from Practice. Auto picks a problem and adjusts future reps based on your results."), ["leetcodeImport"],
      "New here? Start practicing right away."),
      withHostedFeatures(withPersonalNote({
        area: "Settings",
        title: "Import from desktop Chrome",
        description: "Already using LeetCode? The guide walks you through scanning your history in Chrome on a computer and reviewing it before saving.",
      }, false), ["leetcodeImport"]),
      withHostedFeatures(withPersonalNote({
        area: "Settings",
        title: "Understand a new scan",
        description: "See what changed when you scan again, including the outcomes LeetCode reported, before you save.",
      }, false), ["leetcodeImport"]),
      withHostedFeatures(withPersonalNote({
        area: "Practice",
        title: "More room for new problems",
        description: "If you have a large imported history, Practice makes a better effort to avoid repeating problems you have already seen when a suitable alternative is available.",
      }, false), ["leetcodeImport", "practiceV2", "recommendationV4"]),
    ],
  },
  {
    id: "2026-12-memory-checks",
    label: "See if old solves stuck",
    feature: "memoryChecks",
    date: "December 2026",
    updates: [
      {
        area: "Practice",
        title: "Old LeetCode solves can come back",
        description: "At most 1 in 10 reps, Practice brings back a problem you solved on LeetCode at least 60 days ago and never graded here. Solve it cleanly and it returns in four months. Miss it and you’ll get a redo.",
      },
    ],
  },
  {
    id: "2026-12-leetcode-import",
    label: "Bring your LeetCode history",
    feature: "leetcodeImport",
    date: "December 2026",
    updates: [
      {
        area: "Settings",
        title: "Import your LeetCode history",
        description: "Scan your submissions with our Chrome extension, check the preview and save. Scan again anytime and we’ll add only what’s new. You can remove it from View saved history, and your grades stay.",
      },
      {
        area: "Practice",
        title: "Start at the right level",
        description: "Topics you haven’t graded here can start on a Medium if you’ve solved enough of them on LeetCode, and problems you haven’t solved come first. Grades and reviews still come only from reps you log.",
      },
      {
        area: "Practice",
        title: "Log recent practice if you want to",
        description: "Open View LeetCode history to grade a problem from the last 14 days. It’s optional, and you can ignore the rest.",
      },
    ],
  },
  {
    id: "2026-12-drill-recovery",
    label: "Clearer review dates",
    feature: "recommendationV4",
    date: "December 2026",
    updates: [
      {
        area: "Practice",
        title: "A fresh start after a tough drill",
        description: "Solve a drill cleanly at least a week after your last red or yellow and your first long check-in is set for 60 days later. Earlier retries won’t push it out to four months. We’ve applied this to your past reps too.",
      },
      {
        area: "Practice",
        title: "Yellow still means solved",
        description: "If you solved a problem with help or heavy friction, you’ll see that same result after you save it and in History.",
      },
      {
        area: "Library",
        title: "Know when a problem can return",
        description: "Practice and Library show when a problem becomes eligible for review. Other problems may take priority that day.",
      },
    ],
  },
  {
    id: "2026-12-practice-follow-ups",
    label: "More control over your next rep",
    feature: "recommendationV4",
    date: "December 2026",
    updates: [
      {
        area: "Practice",
        title: "A different topic when you ask",
        description: "Choose “Wanted a different topic” and we’ll switch topics whenever another one is available. After two skipped retries, we’ll look for a different kind of practice.",
      },
      {
        area: "Library",
        title: "One review schedule",
        description: "Your saved rep and Library now show the same review plan. Marking a problem familiar pauses its review until the deferral ends or you undo it.",
      },
      {
        area: "Practice",
        title: "Closer matches after a missed approach",
        description: "When there’s a good match, your follow-up will test the same technique on a different problem.",
      },
      {
        area: "Practice",
        title: "More named approaches",
        description: "You can now log the approach and expected time and space costs for 27 more problems, including Next Permutation and Move Zeroes.",
      },
    ],
  },
  {
    id: "2026-12-full-leetcode-library",
    label: "Every LeetCode problem",
    date: "December 2026",
    updates: [
      {
        area: "Library",
        title: "Every LeetCode problem in your Library",
        description: "Pick All LeetCode under Study list to browse about 3,700 problems, most liked first. Search by title and log an attempt from any row.",
      },
      {
        area: "Settings",
        title: "Tell us if you have LeetCode Premium",
        description: "Premium problems stay out of Practice until you turn on I have LeetCode Premium in Settings. Your history on them is always kept.",
      },
      {
        area: "Practice",
        title: "New problems after you finish a topic",
        description: "Your study list still comes first. Once a topic has no new list problems left, Practice picks the most liked LeetCode problem you haven't tried in that topic.",
      },
    ],
  },
  {
    id: "2026-12-memory-all-time",
    label: "Memory: your whole history",
    date: "December 2026",
    updates: [
      {
        area: "Memory",
        title: "See all of your practice activity",
        description: "Practice activity has an All time tab next to 7 days and 30 days. It starts at your first graded rep and groups longer histories by week or month.",
      },
      {
        area: "Memory",
        title: "Study list progress for all time",
        description: "Switch Study list progress between 30 days and All time to see every problem you've ever graded, not just recent ones.",
      },
    ],
  },
  {
    id: "2026-12-pattern-practice",
    label: "Smarter practice",
    feature: "recommendationV4",
    date: "December 2026",
    tag: "New",
    summary: "Practice now trains you for problems you haven't seen, and spends reviews only where they help.",
    // The pop-up shows these instead of the full update list.
    highlights: [
      "New problems by topic, so you learn to spot the pattern, not remember the answer.",
      "A miss gets the right follow-up: a similar problem soon, and the original again in about 3 weeks.",
      "Problems you solved come back for a check-in after 2 months, then 4 months, then longer. Easy problems you've always solved cleanly are retired.",
    ],
    reassurance: "Your history and progress are kept. Nothing to set up.",
    firstWeek: "If you have a long history, expect more redos than usual for the first few weeks while older misses clear.",
    changes: [
      { you: "Solve a new problem cleanly", next: "You move on in that topic. It comes back for a check-in in about 2 months (an Easy you've always solved cleanly is retired)." },
      { you: "Get the approach wrong, or don't know the trick", next: "A similar problem in 2 days, then the original about 3 weeks later." },
      { you: "Have the right idea but buggy code", next: "The same problem the next day (or 3 days for a small slip). Once it's clean, it joins the check-ins." },
      { you: "Miss the same problem twice", next: "It keeps coming back until you solve it cleanly at least a week after your last miss." },
    ],
    story: {
      heading: "Why we changed it",
      personal: true,
      // Shown when there is no practice history yet: averages of 3 simulated learners (typical
      // success rates, 2 problems a day for 12 weeks) run through the old and new engines.
      defaultProjection: {
        caption: "Example learner (simulated): 2 problems a day for 12 weeks, before and after this change.",
        metrics: [
          { id: "topics", label: "Topics practiced", title: "Topics practiced so far", yLabel: "Topics", old: [0, 7, 8, 8, 8, 8, 8, 8, 8, 8, 9, 9, 9], new: [0, 5, 6, 8, 9, 10, 10, 11, 12, 13, 13, 13, 15],
            note: "Mixing topics trains you to pick the method. Now: 15 topics in 12 weeks. Before: about 9." },
          { id: "massed", label: "Crammed re-solves", title: "Problems re-solved within 3 days of the last try (total)", yLabel: "Re-solves", old: [0, 5, 8, 11, 14, 18, 23, 27, 31, 35, 40, 43, 47], new: [0, 4, 7, 10, 13, 15, 16, 18, 19, 20, 21, 22, 23],
            note: "Re-solving a problem within 3 days of the last try feels productive but fades fast. Now about half as many, with the rest spaced out." },
          { id: "seen", label: "Different problems", title: "Different problems practiced so far", yLabel: "Problems", old: [0, 9, 16, 22, 29, 35, 41, 47, 53, 60, 66, 72, 78], new: [0, 10, 20, 28, 37, 44, 51, 59, 66, 73, 80, 87, 93],
            note: "Now: 93 different problems in 12 weeks. Before: 78. Fewer repeats leave more room for new problems." },
        ],
      },
      sections: [
        {
          title: "The goal",
          body: "This tracker is for getting good at data structures and algorithms and doing well in interviews. In an interview you get a problem you have probably never seen, about 20 minutes for a Medium, and the hard part is spotting which pattern it is. Every rep should train that.",
        },
        {
          title: "What we found",
          body: "The old version scheduled single problems and tried to bring each one back on its own timer. We replayed a real practice history through it at 2 problems a day. The pile of due reviews only grew, and the oldest misses were never reached because new problems and fresh misses kept cutting in line. After 12 weeks, the oldest missed problem in one replay was more than 6 months overdue. A queue that only grows stops being a plan, so tuning it would not have been enough.",
        },
        {
          title: "Why patterns",
          body: "Re-solving a problem you remember mostly tests whether you remember that answer. Interviews test whether you can solve something new. So practice now schedules topics: when a topic is due, you get a problem from it that you haven't solved. Exact repeats are kept for the cases where they help: short building blocks you missed, code you couldn't get right, and a later check that a solve has lasted.",
        },
        {
          title: "What the research says",
          body: "Three findings from learning research shaped this. Testing yourself beats rereading. Spreading practice over growing gaps beats cramming, and for a goal months away, gaps of weeks work better than gaps of days. Mixing topics, rather than doing one topic in a block, trains you to choose the method, which is exactly what an interview asks.",
        },
      ],
      stats: [
        { value: "137 → 55", label: "reviews due on day one for the same practice history, before vs now" },
        { value: "189 → 59 days", label: "how late the oldest missed problem was after a 12-week replay at 2 a day" },
        { value: "99 → 133", label: "different problems seen in those same 168 reps" },
      ],
      sources: "Roediger & Karpicke 2006 (testing effect); Cepeda et al. 2008 (spacing for long retention); Rohrer & Taylor 2007 (mixing problem types).",
    },
    updates: [
      {
        area: "Practice",
        title: "Fresh problems by pattern",
        description: "Practice now tracks each NeetCode topic and picks a new problem from the topic that is most due.",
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
        description: "After two misses, a problem returns until you solve it cleanly at least a week after the last miss.",
        why: "Missing a problem twice is a sign the fix isn't holding. Corrected mistakes tend to come back after about a week, so a problem has to be solved cleanly at least 7 days after the last miss before it leaves the queue.",
      },
      {
        area: "Practice",
        title: "Solved problems come back later",
        description: "A problem you solved cleanly returns for a check after about 2 months, then 4 months, then 8 months, and the gap keeps doubling. Easy problems solved cleanly every time are retired, except short building-block drills.",
        why: "One clean solve months ago doesn't mean you can still do it. Long, growing gaps check that a solve has lasted without spending many reps on it. Research on spacing finds that for a goal months away, gaps of weeks beat gaps of days. Checks that were already overdue when this shipped are spread out over at least 8 weeks, about one or two a day, so they don't crowd out recent misses. Problems you missed go ahead of check-ins, unless a check-in is 2+ months late.",
      },
      {
        area: "Reflect",
        title: "Say what went wrong",
        description: "Pick from six reasons. A code bug brings the same problem back within days. Other misses bring a similar problem soon and the original about 3 weeks later. A brute-force solve counts as too slow.",
        why: "Different misses need different fixes. A code bug is a skill gap, so the same problem comes back the next day, then joins the regular check-ins once it's clean. A wrong approach, a missing trick or not knowing where to start is a recognition gap, so you get a similar problem in 2 days to test the idea somewhere new. The original returns about 3 weeks later, once you've forgotten the details, so you have to rebuild it instead of just remembering it. A brute-force answer usually fails an interview, so it is treated like a wrong-or-too-slow approach rather than a clean solve.",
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
      withPersonalNote({
        area: "Onboarding",
        title: "Start with your next rep",
        description: "The welcome screen and first-rep guide help you jump into practice or find the LeetCode import steps.",
      }, "The first-rep guide helps you start practicing and log your result."),
      withPersonalNote({
        area: "Import",
        title: "Bring your LeetCode history",
        description: "When import is enabled for your account, use the Chrome extension to scan your history and review it before saving.",
      }, false),
      withPersonalNote({
        area: "Library",
        title: "See your earlier practice",
        description: "Open a problem to see imported dates and outcomes. Find problems outside your study lists under Other.",
      }, "Open a problem to see your recorded results. Find problems outside your study lists under Other."),
      {
        area: "Tracker",
        title: "More control over each rep",
        description: "Leave elapsed time blank when you want. Refresh a stale rep and pick up from the shared recommendation.",
      },
      withPersonalNote({
        area: "Backups",
        title: "Safer restores",
        description: "Restoring an older backup keeps distinct problems and preserves activity whose problem is missing.",
      }, "Restoring a tracker backup replaces the data in your active local folder."),
    ],
  },
];
