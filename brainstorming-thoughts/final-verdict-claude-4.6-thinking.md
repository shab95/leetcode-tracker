# Final Verdict: What Actually Matters

> **Date:** August 29, 2026  
> **Model:** Claude Opus 4.6 (Thinking)  
> **Context:** After 10+ AI agents, 7 research documents, and deep dives into FSRS, Elo, BKT, and Contextual Bandits, this is the honest triage of what's real, what's noise, and what to do next.

---

## The Situation

You're practicing 3.4 sessions/day with an 87.5% green rate. That's strong. But the recommendation engine has 4 verified bugs that are actively degrading your practice quality:

- 12 overdue reviews piling up (getting worse, not better)
- Word Search II trapped in an infinite Stage 0 loop across 3 consecutive greens
- 0/9 success on Hard transfer tasks (while 4/4 on Easy/Medium)
- Transfer debt silently crashing when a topic has no unattempted problems

These are not theoretical. They are observable in your production data and traceable to exact lines of code.

---

## The Top 5 Next Steps (In Order)

### 1. Fix overdue review starvation
**The bug:** Due reviews score a maximum of `+36`. A fresh assessment scores `+60`. Reviews mathematically cannot win. Meanwhile the `-50` recent title penalty buries any review you did in the last week.  
**The fix:** Exempt due tasks from `recentTitlePenalty`. Bump `overdueMax` from 14 to 28 and scale by `/3` instead of `/7`.  
**Effort:** 3 lines of code.  
**Impact:** Unblocks all 12 starving overdue reviews immediately.

### 2. Fix the Stage 0 hold loop
**The bug:** Word Search II — green on Aug 9 (4 days late), green on Aug 17 (7 days late), green on Aug 28 (10 days late). Still Stage 0, still due tomorrow. The hold rule fires whenever `daysOverdue > 2 × currentInterval`, and for Stage 0 (1-day interval), that means any return after 2 days triggers a hold. Since the engine also delays the review via title penalties, this creates an inescapable loop.  
**The fix:** When a green is returned after a delayed review, promote the stage using the actual gap as evidence of durability: `newInterval = max(scheduledInterval × 2, actualGap × 0.7)`.  
**Effort:** ~10 lines of code.  
**Impact:** Word Search II would be at Stage 3 with next review in ~2 weeks instead of consuming a daily slot forever.

### 3. Fix transfer difficulty calibration
**The bug:** The engine serves Hard problems for transfer tasks. You're 0/9 on Hard transfers. You're 4/4 on Easy/Medium transfers. It's testing you in the frustration zone, not the growth zone.  
**The fix:** Track a rolling `transferSuccessRate` by difficulty. When Hard transfer rate is below 30%, weight candidates toward Medium (80% Medium, 20% Hard). Graduate to more Hards as your Medium transfer rate stabilizes above 70%.  
**Effort:** ~10 lines of code.  
**Impact:** Transfer tasks become productive learning events instead of guaranteed failures.

### 4. Fix the transfer debt silent crash
**The bug:** `chooseTaskType` says "do a transfer." `recommendNextRep` searches for `taskType === "transfer"` but if all problems in the topic are already attempted, `.find()` returns `undefined` and the engine silently falls back to whatever's next. The debt flag never clears. Also, failing a transfer (Red) currently clears the debt — giving you a free pass.  
**The fix:** Clear the `transferDebt` flag when a topic has no unattempted problems. Only clear debt on a passing grade.  
**Effort:** A few lines of code.  
**Impact:** Transfers stop failing silently; the debt mechanic actually works as intended.

### 5. Add Elo ratings as a lightweight scoring layer (after bugs are fixed)
**Why this and not FSRS/BKT/Bandits:** The Data Pragmatist agent said it best — we have 1 user, 150 problems, and ~500 data points. Contextual Bandits need a massive exploration phase that would waste months. BKT needs dense sequential data per concept to fit its 4 parameters. FSRS needs 1,000+ reviews to train its optimizer. Elo needs zero training data. It works on Day 1.  
**The approach:** Assign a skill rating per topic (start at 1200). Assign a difficulty rating per problem (start at 1200). After every attempt, run the 3-line Elo update. Over 2-3 attempts per problem, easy problems naturally sink to 800, hard ones rise to 1800, and your per-topic skill stabilizes. The engine then targets problems where your probability of success is 65-75% — your Zone of Proximal Development.  
**Effort:** ~30-50 lines of code, additive (doesn't replace the existing engine, augments the scoring).  
**Impact:** Replaces the current tangle of competing `+38` vs `-50` heuristic weights with a single, self-calibrating metric.

---

## What We Researched But Should NOT Build Right Now

| Approach | Why not yet |
|----------|------------|
| **FSRS (17-parameter memory model)** | Needs 1,000+ reviews to train. We can hardcode default weights, but it's complex math for marginal gain over Elo + simple interval expansion. |
| **Bayesian Knowledge Tracing (concept graphs)** | Beautiful theory. Needs dense sequential data per concept for EM to converge. With 3-6 attempts per problem, the math spits out garbage. |
| **Contextual Bandits / Thompson Sampling** | The exploration phase alone would consume months of practice before the algorithm learns enough to "exploit." Dead on arrival for a single user. |
| **The "Unified Equation"** | An elegant fusion of all four models. Also a research paper, not a shipping feature. Stays in the brainstorming folder for when we have 1,000+ data points. |
| **Sub-Skill Blaming UI** | Good idea (ask "what blocked you — Trie or DFS?"). But it's a UI feature that requires frontend work. Not a priority over fixing the 4 backend bugs. |

---

## What Was Actually Useful From All That Research

1. **The 85% Rule (Wilson et al.)** — Learning is maximized at ~85% accuracy. This validates targeting a 65-75% success probability with Elo rather than maximizing green rate.
2. **Schema vs. Syntax distinction** — Your Sum of Two Integers case proved the engine can't tell the difference between forgetting an algorithm and forgetting a Python quirk. This should inform how we grade in the future.
3. **Cepeda's gap ratios** — For a 2-3 month interview prep window, optimal review gaps are 5-14 days. This validates that our fixed intervals need to expand, not stay at Stage 0 forever.
4. **The Data Pragmatist's verdict** — "Use Elo. It's cheap, proven, and thrives on sequential small-scale updates." This single sentence is worth more than the entire unified equation.
5. **The adversarial fleet's warnings** — Don't blindly remove cooldowns (causes rage-grinding). Don't uncap the retention queue (causes overdue avalanche). Apply balanced fixes, not naive reversals.

---

## Summary

Ship the 4 bug fixes. Run your practice for a week. Then add Elo. Everything else is future work.
