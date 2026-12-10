# Next Best Moves: Optimizing Your Learning

> Synthesized from the [progress audit](file:///Users/shabarishnair/Documents/Private/LeetcodeTracker/progress-audit-2026-08-28/report.md), live production data (Aug 28), and targeted web research on each specific gap.

---

## The Big Picture

You're practicing consistently (48 sessions in 14 days, 87.5% green rate), but the audit uncovered something more important than your grade distribution:

**The engine is optimizing for a metric (green rate) that doesn't measure what you actually care about (interview readiness).**

Three numbers tell the story:

| What the engine sees | What it means | What it misses |
|---------------------|---------------|----------------|
| 87.5% green rate | You can reproduce most solutions | You report some greens are rote code recall |
| 29.4% green on truly unfamiliar problems | Transfer is genuinely hard | 9 of 17 unfamiliar attempts were Hard — difficulty is confounded |
| 12 overdue reviews | Reviews are being starved | Sum of Two Integers relapsed after 50 other reps were served first |

The audit and the data converge on **5 specific, actionable moves** — ranked by impact on your *actual learning*, not your dashboard numbers.

---

## Move 1: Fix the Overdue Review Starvation (Engine Change)

### The Evidence
- **12 problems overdue** (up from 6 ten days ago), despite 48 sessions
- **Sum of Two Integers**: green July 27 → scheduled July 30 → **50 other reps served across 12 active days** → red August 23. The engine literally let a fragile problem decay for 24 days while serving other work.
- **Word Search II**: 3 consecutive greens, still Stage 0, still due every day — while genuinely fragile reviews like Sum of Two Integers were starved

### Why It Matters (Research)
Cepeda et al. (2008) found that retention initially improves then *declines* as the review gap increases. There's an optimal window, and missing it means re-learning from scratch — which is exactly what happened with Sum of Two Integers. The engine's `TASK_PRECEDENCE` and `recentTitlePenalty` systematically push due reviews behind assessments and repairs.

### The Fix
This is the compound bug from our previous analysis. Three small code changes:

1. **Exempt due reviews from title penalty** — a scheduled review that's due should never be penalized for being "recent"
2. **Elevate retention precedence** — retention (3) should rank above assessment (2), not below it
3. **Scale overdue urgency faster** — `overdueMax` of 14 with `/7` scaling means a 2-week-overdue review only gets +24 total, losing to any assessment (+42 readiness gap + 18 imported). Change to `/3` scaling with a cap of 28.

> [!IMPORTANT]
> **This is the highest-ROI fix.** It's 4 lines of code, and it directly addresses the Sum of Two Integers relapse — the audit's central case study of the engine failing.

---

## Move 2: Fix the Stage 0 Hold Loop (Engine Change)

### The Evidence
From the audit report (Section 5A), meticulously documented:

| Problem | Attempt | Grade | Days Overdue | Result |
|---------|---------|-------|-------------|--------|
| Word Search II | Aug 4 | Red | — | Stage 0 |
| Word Search II | Aug 9 | Green (20 min) | 4 days late | **Held at Stage 0** |
| Word Search II | Aug 17 | Green (18 min) | 7 days late | **Held at Stage 0** |
| Word Search II | Aug 28 | Green (11 min) | 10 days late | **Held at Stage 0** |

The scheduling rule holds Stage 0 when `daysOverdue > 2 × currentInterval`. For Stage 0 (1-day interval), any return after 2 days triggers a hold. Since the engine also penalizes recent titles (pushing the next attempt past the 2-day window), this creates an **infinite loop**: the engine delays the review → the user returns late → the hold fires → Stage 0 repeats → the engine delays again.

The audit calculated: without overdue holds, Word Search II would be at Stage 3 with next review September 11. Instead it's Stage 0, due tomorrow, consuming a rep slot every few days for diminishing returns.

### Why It Matters (Research)
Modern SRS algorithms (FSRS) abandoned rigid learning steps precisely because of this failure mode. When a user successfully recalls something long after the scheduled date, that's **evidence the memory is stronger than expected** — the interval should be *extended*, not reset. The current behavior punishes consistency.

### The Fix
When a green is returned after a delayed review, promote the stage using the *actual* gap as evidence of durability, not just the scheduled interval:
```
If green AND overdue: new interval = max(scheduled_interval × 2, actual_gap × 0.7)
```
This respects the fact that successfully recalling after 10 days is stronger evidence than recalling after 1 day.

---

## Move 3: Calibrate Transfer Difficulty (Engine Change)

### The Evidence
All-time transfer task performance:

| Difficulty | Attempts | Green | Success Rate |
|-----------|----------|-------|-------------|
| Easy | 1 | 1 | 100% |
| Medium | 3 | 3 | 100% |
| Hard | 9 | 0 | **0%** |

**You are 0-for-9 on Hard transfer tasks.** Every single unfamiliar Hard problem resulted in a red or yellow. Meanwhile you're 4-for-4 on Easy/Medium transfers. The engine is testing transfer exclusively at a difficulty level where you consistently fail.

### Why It Matters (Research)
This is a textbook Zone of Proximal Development violation (Vygotsky). The "growth zone" is where the challenge is slightly beyond current ability but achievable with effort. At 0% success on Hard transfers, you're in the **frustration zone** — the difficulty is so far beyond your current transfer ability that each attempt produces learned helplessness rather than growth.

The audit report (Section 3) notes the same: *"The app has sampled challenging transfer much more than ordinary unfamiliar Mediums."*

### The Fix
Weight transfer candidates toward Medium difficulty when the user's Hard transfer success rate is below ~30%. Concretely:
- Track a rolling `transferSuccessRate` by difficulty
- When Hard transfer rate < 30%, apply a difficulty penalty that makes Medium transfers score higher
- Graduate to Hard transfers as the Medium transfer rate stabilizes above 70%

This ensures transfer tasks are challenging enough to be informative but achievable enough to build genuine confidence and pattern recognition.

---

## Move 4: Distinguish Rote Recall from Reconstructed Understanding (Practice + Engine)

### The Evidence
From the [user context followup](file:///Users/shabarishnair/Documents/Private/LeetcodeTracker/progress-audit-2026-08-28/user-context-followup.md):
- Word Search II: *"reproducing remembered code feels unhelpful"*
- Alien Dictionary: Stage 4, next review September 23, but the user reports rote execution
- Sum of Two Integers: July 27 green was *"recalling the learned answer"*, then relapsed

The audit's most important insight: **the engine cannot distinguish between "I reconstructed the solution through reasoning" and "I typed the code I memorized."** Both look like a green grade.

### Why It Matters (Research)
Butler (2010) showed that retrieval practice *can* support transfer, but only when the retrieval involves genuine reconstruction of reasoning — not rote reproduction. Tran, Rohrer & Pashler (2014) found no benefit to deductive inference from rote recall, despite benefits to recalled material.

The distinction matters enormously: a genuine reconstruction after 10 days is powerful evidence of learning. Typing memorized code after 10 days is maintenance, not growth.

### The Fix (Two Parts)

**Practice-side (immediate, no code change):**
Before typing a familiar solution, spend 30-60 seconds explaining *why* the approach works:
- Why does a monotonic deque solve Sliding Window Maximum? (not just "use a deque")
- Why does XOR simulate addition without carry in Sum of Two Integers?
- What invariant does the backtracking in Word Search II maintain?

If you can't explain the *why*, the rep has surfaced a real gap even before you start coding. The audit recommends exactly this: *"a brief explanation of why a familiar solution works before typing can reveal a gap without adding another problem."*

**Engine-side (medium-term):**
When the engine has the existing note/blocker metadata, use it. A green with `friction: none` and `minutes < 0.3 × timeBox` on a repeat title is likely rote. Don't downgrade the grade — but schedule the next review slightly sooner and, when appropriate, suggest a *related but different* problem instead of the same title again.

---

## Move 5: Protect Fragile Learning with Bounded Repair (Engine Change)

### The Evidence
Sum of Two Integers trajectory:

```
Jul 25: RED  (strategy blocker — couldn't figure out approach)
Jul 27: GREEN (user reports: recalled memorized answer)
Jul 30: SCHEDULED REVIEW — never served
... 50 other reps served over 12 active days ...
Aug 23: RED  (forgot the reasoning entirely)
Aug 27: YELLOW (still struggling — negative-number representation in Python)
Aug 28: DUE TODAY
```

The audit calls this *"an unresolved delayed relapse, not a title that should be retired merely because it once went green."* The July 27 green was fragile — the reasoning wasn't encoded, just the code. The engine should have protected the July 30 follow-up by not letting 50 other reps jump the queue.

### Why It Matters (Research)
Rawson & Dunlosky (2011) found that **repeated relearning** (spaced re-study after initial success) improved long-term recall across three experiments. The key: the first successful retrieval after a failure is the most fragile moment. If you don't verify it again within a few days, the memory trace decays back to baseline.

### The Fix
Introduce a "protected follow-up" concept:
- After a first green following a red/yellow, the next scheduled review gets **elevated priority** (boost its score by +20, equivalent to a near-due retention task)
- This prevents 50 other reps from jumping the queue before the fragile green is verified
- The protection expires after the follow-up is served (successful or not)
- Cap consecutive repairs at 3 to prevent the 21-day purgatory we identified earlier

---

## Summary: Implementation Priority

| Move | Type | Effort | Impact | Blocks On |
|------|------|--------|--------|-----------|
| 1. Fix overdue starvation | Engine (4 lines) | Small | 🔴 Critical — 12 reviews starving | Nothing |
| 2. Fix Stage 0 hold loop | Engine (~15 lines) | Medium | 🔴 Critical — Word Search II infinite loop | Nothing |
| 3. Calibrate transfer difficulty | Engine (~20 lines) | Medium | 🟡 High — 0% Hard transfer success | Nothing |
| 4. Rote vs. reconstruction | Practice + Engine | Small (practice) / Medium (engine) | 🟡 High — core learning quality | Nothing |
| 5. Protected follow-ups | Engine (~15 lines) | Medium | 🟡 High — prevents Sum of Two Integers relapse | Move 1 |

> [!TIP]
> **Moves 1 and 2 are independent and can be implemented in parallel.** They fix the two most visible problems in your data: overdue reviews piling up and Word Search II stuck in an infinite loop. Together they're ~20 lines of code.

### What NOT to Do (From the Audit)
The audit explicitly ruled these out — and I agree:

- ❌ **Don't reset your history.** Your existing data is valuable evidence.
- ❌ **Don't downgrade remembered greens.** Independence and familiarity are not the same thing.
- ❌ **Don't do more total problems.** Volume isn't the target; quality of each rep is.
- ❌ **Don't use time alone to detect memorization.** Fast correct solves can reflect real expertise.
- ❌ **Don't wait for complete forgetting.** Not supported as a universal scheduling rule (Cepeda et al., 2008).
