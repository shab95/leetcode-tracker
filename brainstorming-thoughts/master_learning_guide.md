# Master Guide: Optimizing Algorithmic Learning & The Recommendation Engine

> **Date:** August 28, 2026
> **Status:** **CONSOLIDATED SOURCE OF TRUTH.** 
> **Source Material:** 
> 1. Private Audit Report: `~/Documents/Private/LeetcodeTracker/progress-audit-2026-08-28/report.md`
> 2. User Context Clarifications: `~/Documents/Private/LeetcodeTracker/progress-audit-2026-08-28/user-context-followup.md`
> 3. Production database (V2) & Cognitive Science Research (Bjork, Cepeda, Wilson, Gentner).
> 4. **Adversarial & Clean-Room Agent Fleet Analysis (V2.0 Blueprint).**

---

## Part I: The Production Reality (Aug 14 - Aug 28)

You are practicing with high consistency, but the engine's tracking metrics are masking severe structural failures in how you are being served problems.

### The Good: Consistency & Momentum
*   **Sessions:** 48 graded attempts in 14 days (~3.4/day).
*   **Green Rate:** 87.5% (42/48).
*   **Blind 75 Independence:** Rose from 27/75 to 34/75 in the 30-day window.
*   **Capacity:** As noted in `user-context-followup.md`, you explicitly use a **60-minute session budget**, giving the engine plenty of room to serve complex problems.

### The Bad: Engine Breakdowns
*   **Transfer is Dead:** You had only **3 transfer tasks** in 48 sessions (6%). Worse, your success rate on unfamiliar Hard transfers is **0% (0/9)**, while Easy/Mediums are 100% (4/4). 
*   **Overdue Review Starvation:** You currently have **12 overdue reviews**, up from 6. *Maximum Subarray* is 12 days late. The engine is burying problems that are due in favor of high-scoring fresh assessments.
*   **The 30-Day Cliff:** You have 42 all-time independent B75 problems, but only 34 in the 30-day window. The engine has silently erased your proven mastery on 8 problems simply because you didn't practice them this month.

---

## Part II: The Science of Learning Algorithms

The engine currently optimizes for "Green Rate" and fixed intervals. Cognitive science dictates it should optimize for **Schema Consolidation** and **Desirable Difficulty**.

### 1. The Sweet Spot of Forgetting (Bjork & Wilson)
Reviewing too early = rote memorization (low value). Reviewing too late = complete blank (high re-learn cost). 
*   **The 85% Rule:** Learning is mathematically maximized when your accuracy is roughly 85% (~15% error rate). The optimal time to review a problem is when you have to *struggle* to reconstruct it, but can ultimately succeed.
*   **Productive Failure (Kapur):** Struggling and failing primes neural pathways. But if you are forced to wait too long (a complete blank), there is no prior knowledge to activate, and the re-learning is as expensive as the first time.

### 2. Cepeda's Optimal Gap Ratios
Cepeda et al. (2008) proved that to retain information for a target period (e.g., a 2-3 month interview prep window), your review gaps should scale proportionately:

| Target Retention Window | Optimal Review Gap |
|------------------------|-------------------|
| 1 week | 1-3 days |
| 1 month | 3-7 days |
| 6 months | 11-21 days |
| 1 year+ | 21-35 days |

### 3. Schema Theory & Interleaving
Expert programmers internalize ~10-15 core "schemas" (Sliding Window, Monotonic Stack).
*   **Contextual Interference (Shea & Morgan):** Standard learning uses *blocked practice* (10 Sliding Window problems in a row), creating the illusion of competence. True mastery requires *interleaving* (mixing problem types) so the brain learns *when* to apply a pattern, not just *how*.

---

## Part III: Diagnostic Case Studies

### Case 1: Sum of Two Integers (Schema Success vs. Syntax Failure)
*   **The Event:** 27-day gap between a fragile Green and a subsequent Red/Yellow failure.
*   **The Reality:** On the 27th day, you *did* remember the core algorithmic schema. What you failed on was a rote Python quirk (32-bit masking).
*   **The Engine's Failure:** The engine graded a *conceptual success* as a total Red-grade disaster, throwing you into a daily repair loop. It failed to serve the scheduled review on time, and then punished you for forgetting a language quirk.

### Case 2: Word Search II (The Infinite Stage 0 Loop)
*   **The Event:** You answer the problem correctly, but because you are 10 days late, the system holds you at Stage 0 (1-day interval). 
*   **The Engine's Failure:** In cognitive science, recalling a memory after 10 days proves it is *stronger* than recalling it after 1 day; the interval should expand massively. Instead, the system punishes your success by trapping you in a 1-day loop.

---

## Part IV: The Implementation Plan

Our adversarial AI agents concluded that the engine's fundamental flaw is relying on **additive algebraic heuristics** (e.g., `+36 for due`, `-50 for recent`). Because these values have mismatched dimensions, they inevitably collide, causing infinite loops and deadlocks. 

We must execute this plan in two phases: **Phase 1** applies balanced guardrails to the current V1.9 engine to stop the bleeding. **Phase 2** is the architectural blueprint for the V2.0 engine.

### Phase 1: Stabilization Guardrails (Immediate V1.9 Fixes)

We cannot blindly remove the `recentTitlePenalty` or the `24-hour cooldown`, as adversarial testing proved this would cause an **Overdue Avalanche** (queue flooded with reviews) and a **Rage-Grind Loop** (users brute-forcing syntax from short-term memory).

**1. The Overdue-Green Loop & The Retention Monoculture**
*   *The Balanced Fix:* Cap the daily volume of `retention` tasks to a maximum percentage of session capacity (e.g., 40%). For those tasks, bypass the `recentTitlePenalty` so they actually get served. Once the 40% cap is hit, the engine *must* seamlessly fall back to `learn` or `transfer` tasks to maintain momentum and prevent burnout.

**2. The Transfer Cadence Deadlock & Database Exhaustion**
*   *The Balanced Fix:* Allow `chooseTaskType` to select `transfer` on proven topics **only if** there are unattempted problems left in that topic pool. If the topic is exhausted, clear the `transferDebt` flag automatically to prevent a silent crash. (Also, only clear debt on a *successful* transfer grade).

**3. The "Punishment by Promotion" Trap (Transfer Miscalibration)**
*   *The Balanced Fix:* Implement probabilistic selection. If Hard transfer success is < 30%, serve Mediums 80% of the time and Hards 20% of the time. This keeps the Challenge Point optimal without creating rigid, demoralizing difficulty walls.

**4. The Rage-Grind vs. Flow State (Cooldowns)**
*   *The Balanced Fix:* Change the exact-title cooldown from 24 hours to **12 hours** (requiring one sleep cycle for consolidation). If the user fails, *immediately* serve a structurally similar, easier problem in the same session to test the underlying concept without allowing syntax memorization.

**5. Hard Problem Capacity Lockout**
*   *Your Context:* Your 60m budget bypasses this, but the `+3m` overhead buffer (L287) still silently blacklists Hards for default 45m users. Remove the buffer from the check.

---

### Phase 2: The V2.0 Architecture (The Unified Engine)

> **The 10-Agent Consensus:** A fleet of 10 AI agents (Clean Room Architects, Psychometricians, ML Engineers, and Red-Team Chaos Monkeys) debated and converged on the ultimate algorithmic design. They discarded standard spaced repetition (SM-2) and rigid heuristics entirely. 

The ultimate V2.0 engine is the **Unified Neetcode Recommendation Engine (UNRE)**, which fuses Elo Ratings, Bayesian Knowledge Tracing (BKT), Contextual Bandits, and FSRS memory decay into a single, elegant mathematical loop.

#### 1. The Core Variables
*   **User Skill ($\theta$):** Calculated via Elo/Item Response Theory. You don't have a single skill; you have a vector (e.g., $\theta_{Arrays}$, $\theta_{DP}$).
*   **Problem Difficulty ($d$):** Each problem has a continuous difficulty rating that adjusts globally as users pass/fail.
*   **Memory Retrievability ($R$):** Calculated via FSRS. The exact probability you will remember a problem today based on elapsed time and stability.
*   **Concept Graph (BKT):** Problems are mapped to a Directed Acyclic Graph of prerequisites (e.g., Arrays $\to$ Two Pointers $\to$ Sliding Window).

#### 2. The Universal Prediction Equation
To predict your chance of solving any problem, the engine fuses your skill, the problem's difficulty, and your memory decay:
$$ P(\text{success}) = \sigma \left( \theta_{\text{effective}} - d + \gamma \ln(\max(R, 0.05)) \right) $$
*(Note: As memory $R$ decays over time, the $\ln(R)$ penalty artificially drags your skill down, causing previously "easy" problems to become challenging again).*

#### 3. The Dual-Track Utility Function
The Red Team proved that optimizing strictly for learning new things starves old reviews. The engine must score all 150 problems by taking the maximum of two distinct tracks:
1.  **The Learning Track (ZPD):** $P(1-P) \times \text{Centrality} + \text{Exploration Bonus}$. This mathematically peaks when your chance of success is exactly 50%. It prioritizes "hub" concepts that unlock the rest of the graph, and uses a Bandit algorithm to organically force you to explore unseen problems.
2.  **The Maintenance Track (FSRS):** When $R$ drops below 85%, this score overrides the Learning Track, pulling the problem to the top of the queue for a spaced repetition review.

#### 4. Post-Match Cascading Updates
When you finish a 60-minute session, the engine does not just record a "Pass" or "Fail".
*   **Sub-Skill Blaming:** If you fail a multi-tag "Chimera" problem (e.g., *Word Search II*), the UI asks: *"What blocked you? A) Trie syntax, B) DFS logic."* The engine only lowers your $\theta$ for the selected bottleneck.
*   **Graph Propagation:** If you successfully solve a Hard DP problem, BKT forward-propagates the Elo increase, automatically raising your baseline skill in prerequisite concepts like Recursion and Memoization.

#### 5. Session Guardrails (The Chaos Monkey Protections)
To prevent the math from breaking the human experience:
*   **The Placement Prior:** New users get a hardcoded "Placement Test" sequence for their first 5 problems to bootstrap the Elo ratings before the Bandit algorithm activates.
*   **Intra-Session Veto:** Any problem attempted today is mathematically vetoed (Score = $-\infty$) for the rest of the day, permanently destroying the "Rage-Grind" loop.
*   **Frustration Cooling:** Failing a topic applies a 15-minute global score penalty to all problems in that topic branch, forcing the engine to pivot you to a different concept to prevent tilted, frustrated coding.
