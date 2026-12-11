# Recommendation Engine: Gap Analysis — Updated Aug 28

> **Data window:** Aug 14 – Aug 28 (14 days) from production Railway database.
> Previous analysis was Aug 18. This is a 10-day follow-up with fresh evidence.

---

## Your Progress Since Last Analysis

| Metric | Aug 17 | Aug 28 | Δ |
|--------|--------|--------|---|
| Blind 75 (30-day measured) | 28/75 | **36/75** | +8 |
| Blind 75 (30-day independent) | 27/75 | **34/75** | +7 |
| NC 150 (30-day measured) | 40/150 | **52/150** | +12 |
| NC 150 (30-day independent) | 39/150 | **50/150** | +11 |
| All-time measured (B75) | 32/75 | **42/75** | +10 |
| Total sessions | 132 | **~182** | +50 |
| Imported-only problems | 63 | **56** | -7 (converted!) |

You're grinding hard — **48 sessions in 14 days** (~3.4/day). Your 30-day Blind 75 independent count jumped from 27 to 34. Good momentum.

---

## Fresh Evidence: The Flaws Are Real

### 14-Day Grade Distribution
| Grade | Count | % |
|-------|-------|---|
| 🟢 Green | 42 | 87.5% |
| 🟡 Yellow | 3 | 6.3% |
| 🔴 Red | 3 | 6.3% |

### 14-Day Task Type Distribution
| Task Type | Count | % |
|-----------|-------|---|
| retention | 25 | 52% |
| assessment | 11 | 23% |
| repair | 9 | 19% |
| transfer | **3** | **6%** |

### Currently Overdue Reviews (> 3 days late)
| Problem | Overdue By | Topic | Difficulty |
|---------|-----------|-------|-----------|
| Maximum Subarray | **12 days** | Greedy | Medium |
| Generate Parenthesis | **11 days** | Backtracking | Medium |
| Median of Two Sorted Arrays | **11 days** | Binary Search | Hard |
| Valid Parentheses | **11 days** | Stack | Easy |
| Balanced Binary Tree | 7 days | Trees | Easy |
| Binary Tree Maximum Path Sum | 7 days | Trees | Hard |
| Min Stack | 5 days | Stack | Medium |
| Sliding Window Maximum | 4 days | Sliding Window | Hard |
| Largest Rectangle in Histogram | 4 days | Stack | Hard |
| Diameter of Binary Tree | 4 days | Trees | Easy |
| Serialize and Deserialize Binary Tree | 4 days | Trees | Hard |
| Insert Interval | 4 days | Intervals | Medium |

> [!CAUTION]
> **12 overdue reviews** — up from 6 on Aug 17. The overdue problem is getting *worse*, not better, despite you doing 48 sessions. The engine is choosing assessments and repairs over these due reviews.

### Active Repair Loop
**Sum of Two Integers** (Bit Manipulation): `red → yellow` — two consecutive weak grades. The engine is forcing repair cycles on this instead of letting you build foundational Bit Manipulation knowledge on easier problems first.

---

## Validated Flaw Rankings (With Fresh Evidence)

### Tier 1: Critical — Confirmed by Your Data

#### 1. Overdue Reviews Are Being Starved (Confirmed: Getting Worse)
**Previous finding:** Retention tasks lose to assessments and repairs due to TASK_PRECEDENCE and recentTitlePenalty.

**New evidence:** You went from **6 overdue** on Aug 17 to **12 overdue** on Aug 28. Maximum Subarray is now 12 days late. Meanwhile you did 11 assessments and 9 repairs in 14 days. The retention queue is structurally losing.

**Root causes (compound):**
- [TASK_PRECEDENCE](file:///Users/shabarishnair/Documents/Projects/LeetcodeTracker/recommendation-engine.js#L13): retention (3) loses ties to assessment (1) and repair (0)
- [recentTitlePenalty](file:///Users/shabarishnair/Documents/Projects/LeetcodeTracker/recommendation-engine.js#L511-L518): applies -50/-24 to due reviews that were recently completed
- [overdueMax: 14](file:///Users/shabarishnair/Documents/Projects/LeetcodeTracker/recommendation-engine.js#L24): overdue score caps at +36 total (22 + 14), which loses to a readiness gap assessment (+42 + 18 = 60)

**Fix (multi-part):**
1. Exempt `due` tasks from `recentTitlePenalty` (1 line change)
2. Elevate `retention` above `assessment` in precedence
3. Increase `overdueMax` to 28 and scale faster (`daysOverdue / 3` instead of `/ 7`)

---

#### 2. Transfer Tasks Are Starved — Only 3 in 48 Sessions (Confirmed)
**Previous finding:** Transfer debt mechanism is a hard bypass that fires rarely and awkwardly.

**New evidence:** Only **3 transfer tasks** out of 48 sessions (6%). Two of those resulted in `red` grades (Reverse Bits, Serialize and Deserialize Binary Tree). The transfer debt mechanism fired for those, but it's not providing enough novel-problem exposure. Your 30-day independent count (34/75) vs all-time (42/75) shows **8 problems that you've mastered but aren't maintaining evidence on** — the 30-day cliff is eating your progress.

---

#### 3. Hard Problem Capacity Lockout (Still Unpatched)
**Previous finding:** `defaultSessionMinutes: 45` + 3-minute buffer = Hard problems silently filtered.

**New evidence:** Still `defaultSessionMinutes: 45` in production. Your 9 Hard attempts in 14 days were likely either manually initiated or came through as repairs/retention (which use the 20-minute review timebox, not the 45-minute new timebox). **The engine has never recommended a new Hard problem for "learn" on your default session.**

---

#### 4. The 30-Day Cliff Is Erasing Your Progress
**New evidence:** You have **42 all-time independent B75 problems** but only **34 in the 30-day window**. That means **8 problems** you've proven mastery on have been silently forgotten by the engine. As your catalog grows, this gap will widen — you'll be running on a treadmill where new progress is erased by old evidence expiring.

---

### Tier 2: High — Structural Issues

#### 5. The 24-Hour Cooldown After Red Grades
**New evidence:** "Serialize and Deserialize Binary Tree" — red on Aug 19 (transfer), repair-green on Aug 23 — a **4-day gap**. "Reverse Bits" — red on Aug 26, repair-green on Aug 28 — a **2-day gap**. The engine is unable to offer same-session re-learning.

#### 6. Sum of Two Integers Repair Loop
**New evidence:** red (Aug 23) → yellow (Aug 27) → still in repair. Two consecutive weak grades, and the engine keeps hammering the same problem rather than suggesting easier Bit Manipulation fundamentals to build up to it.

#### 7. 63→56 Imported-Only Problems — Assessment Trap Still Active
You've converted 7 imported problems to real grades in 10 days. But 56 remain as imported-only, each scoring as high-priority assessments. At the current conversion rate of ~0.7/day, clearing this backlog would take **80 more days** — time spent re-proving problems you already know rather than learning new material.

---

### Tier 3: Medium — Feature Gaps

#### 8. No Prerequisite Scaffolding
Sum of Two Integers (Bit Manipulation, Medium) keeps failing, but the engine doesn't know to suggest easier Bit Manipulation problems first (like Number of 1 Bits or Missing Number).

#### 9. No Speed/Fluency Tracking
87.5% green rate is excellent accuracy. But we don't know if those greens are 5-minute solves or 28-minute grinds. The engine can't distinguish fluent mastery from slow-but-correct.

#### 10. Binary Independence (No Partial Credit)
A minor hint for one edge case = treated same as reading the full solution.

#### 11. Timebox Too Long for Hard Problems
45 minutes encourages staying stuck. Community consensus is 20-30 min max.

#### 12. No Dynamic Intervals (Static 30-Day Window)
The engine doesn't use SM-2 or FSRS-style expanding intervals. Every problem is measured against the same flat 30-day window regardless of mastery level.

---

## Recommended Fix Priority

> [!IMPORTANT]
> The top 3 fixes are small code changes that would immediately stop the overdue review starvation problem — which is the most measurable issue in your data right now.

| Priority | Fix | Lines to Change | Impact |
|----------|-----|----------------|--------|
| **P0** | Exempt `due` tasks from `recentTitlePenalty` | 1 line (L309) | Unblocks all 12 overdue reviews |
| **P0** | Increase `overdueMax` to 28, scale by `/3` | 2 lines (L24, L301) | Overdue reviews outscore assessments |
| **P0** | Elevate `retention` above `assessment` in TASK_PRECEDENCE | 1 line (L13) | Retention wins ties |
| **P1** | Remove 3-min buffer from capacity check | 1 line (L287) | Unlocks Hard "learn" recommendations |
| **P1** | Reduce red cooldown to 30 min | ~5 lines (L520-540) | Enables same-session re-learning |
| **P1** | Reduce `WEAKNESS_WINDOW_DAYS` to 7 | 1 line (L10) | Breaks repair purgatory cycles |
| **P2** | Replace 30-day cliff with decay curve | ~15 lines | Preserves mastered evidence |
| **P2** | Convert transfer debt to score boost | ~5 lines (L50-54) | Stops hard bypass of scoring |

Ready to implement when you give the go-ahead. The P0 fixes are 4 lines of code total and would immediately fix the most visible problem in your data.
