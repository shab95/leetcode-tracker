# Recommendation Engine Improvement Plan

After running three specialized AI agents (Adversarial Evaluator, Algorithmic Modeler, and Pedagogy Expert) against `recommendation-engine.js`, we have identified 9 critical gaps spanning edge-case logic, mathematical scoring, and learning theory. 

Here is the ranked roadmap of improvements to fix these issues.

## User Review Required
Please review the 3 phases below. The **Critical Bugs** (Phase 1) are actively breaking the core experience today and should be fixed immediately. Let me know if you agree with this prioritization or if you'd like to tackle specific items first!

## Phase 1: Critical Bugs & Adversarial Traps (Immediate Fixes)
These are unintended edge cases where the algorithm mathematically locks up, demoralizes the user, or creates inescapable loops.

1. **The Default "Hard Problem" Lockout**
   - **The Bug:** By default, session capacity is 45 minutes. Hard problems are time-boxed to 45 minutes, but the engine adds a 3-minute hidden buffer (48 total). The capacity filter strictly requires `requiredMinutes <= capacityMinutes`. Thus, a user on default settings will *never* be recommended a Hard problem.
   - **Your Data Impact:** This is actively blocking you. Unless you've manually increased your session length in the app settings, the engine has been silently throwing away every single Hard problem candidate.
   - **The Fix:** Remove the 3-minute buffer for capacity exclusion, or allow a problem to be recommended if it is the *only* task fitting within the base 45-minute window.
2. **The Infinite "Repair" Purgatory**
   - **The Bug:** A failed problem (Red) becomes a "repair" task (+38 points) for 21 days. Critically, "repair" tasks are explicitly exempt from the `recentTitlePenalty`. The only cooldown is a flat 24 hours. A user stuck on a problem will be forced to fail it every single day for 3 weeks before the engine lets them move on or practice easier foundational skills.
   - **Your Data Impact:** With your current history, if you encounter a "Red" fail on a complex problem, the engine's lack of progressive cooldowns means you are forced into a 3-week loop where the algorithm ignores your other skill gaps in favor of the failing task.
   - **The Fix:** Apply an escalating repeat penalty (e.g., failed twice = 3-day cooldown, failed thrice = 7-day cooldown) and automatically lower difficulty/shift to prerequisites when consecutive failures occur.
3. **The Imported History "Assessment" Trap**
   - **The Bug:** Importing LeetCode history tags problems as "importedOnly". These become "Assessment" tasks, which have top precedence (1) and a massive staleness boost (+18). They will constantly outrank new "Learn" tasks (precedence 4). A user who imports history is completely blocked from learning new material until they manually re-solve their entire historical catalog.
   - **Your Data Impact:** We pulled your stats earlier and found **97 problems** with imported history. Because of this trap, all 97 of those problems are currently sitting at the very top of your queue as "Assessment" tasks, completely starving the engine's ability to recommend new Blind 75 / NeetCode 150 problems.
   - **The Fix:** Lower "Assessment" task precedence below "Learn" tasks, or pace assessments (e.g., maximum 1 assessment task per session).

## Phase 2: Mathematical Imbalances (Short-term Adjustments)
These are flaws in the `scoreCandidate` weights that cause sub-optimal scheduling.

4. **The 30-Day Evidence Cliff**
   - **The Flaw:** Any attempt older than 30 days is instantly discarded. A 31-day-old "Green" grade causes the skill's readiness gap to jump from 0 to +42 instantly.
   - **The Fix:** Replace the hard 30-day cutoff with a continuous decay curve (e.g., 100% value up to 14 days, decaying gradually to 0% at 45 days).
5. **Transfer Debt Override Bypassing Math**
   - **The Flaw:** If the user does 12 non-transfer tasks, `transferDebt` triggers and forces the engine to pick a transfer task, completely bypassing the scoring math. This can starve desperately overdue spaced-repetition reviews.
   - **The Fix:** Convert transfer debt into a heavy score boost (e.g., +25) inside `scoreCandidate` rather than a hard algorithmic bypass.
6. **"Red" Repair Starving Spaced Repetition**
   - **The Flaw:** A recent Red failure scores +38. The absolute maximum an overdue retention review can score is +36. A recent failure will *always* starve an overdue review, breaking spaced-repetition principles.
   - **The Fix:** Increase the cap on overdue scaling so an extremely overdue review can eventually surpass a recent failure.

## Phase 3: Pedagogical & Structural Gaps (Feature Roadmap)
These are structural limits in how the engine models learning and cognitive science.

7. **Lack of Spaced Repetition (Forgetting Curves)**
   - **The Gap:** The engine uses flat due dates and linear penalties. It does not model exponential memory decay (like Anki's SM-2 or FSRS algorithms).
   - **The Fix:** Implement an ease-factor per problem. A green grade multiplies the interval by 2.5; a red grade resets it.
8. **Missing Prerequisite Scaffolding (Skill Trees)**
   - **The Gap:** "Two Pointers" and "Arrays" are treated as flat, isolated buckets. The engine can recommend a Hard Two Pointers problem before the user has proven mastery of foundational Arrays.
   - **The Fix:** Implement a Directed Acyclic Graph (DAG) for topics. Gate advanced topics until prerequisite topics cross an `independent` threshold.
9. **Absence of a Fluency (Speed) Metric**
   - **The Gap:** The engine grades purely on discrete accuracy (Red/Yellow/Green). Solving an Easy problem in 4 minutes vs. 19 minutes both yield "Green", but represent vastly different levels of fluency.
   - **The Fix:** Integrate `elapsedMinutes` into the engine's memory model. Schedule "fluency polishing" reps for correct but slow solutions to build automaticity.

## Proposed Changes
To address **Phase 1 and Phase 2**, we will modify the following file:

### `recommendation-engine.js`
- **[MODIFY]** Fix capacity constraints to prevent the Hard Problem Lockout.
- **[MODIFY]** Apply escalating cooldowns to "repair" tasks to prevent Infinite Purgatory.
- **[MODIFY]** Lower "Assessment" precedence to avoid the Imported History Trap.
- **[MODIFY]** Replace the 30-day cutoff with a continuous decay curve in `scoreCandidate`.
- **[MODIFY]** Remove `transferDebt` hard bypass, convert to a score weight.
- **[MODIFY]** Increase `overdueMax` to prevent Red Repair starvation.

## Verification Plan
### Automated Tests
- Run `npm run check` to ensure all 53 existing routing and scoring tests pass.
- Write new unit tests for:
  - Hard problem capacity inclusion at default session limits.
  - Escalating cooldowns on consecutive repair failures.
  - Transfer debt operating as a weight rather than a bypass.
