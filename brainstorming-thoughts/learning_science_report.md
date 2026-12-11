# The Science of Learning Algorithms: A Research Report

> Built from targeted research agents, the progress audit, your production data, and **your crucial clarification on the Sum of Two Integers case**. This is the foundation for how the recommendation engine should think about scheduling.

---

## Part I: You're Right — And the Research Proves It

### Your insight, formalized

You said: *"If we do the review too early, it's rote memorization, which is not that helpful. When we go back and don't get it at all, that's FULL value because I go back and learn it again. But the gap shouldn't be crazy."*

This maps precisely to two established findings in cognitive science:

**1. Bjork's Desirable Difficulties (1994):** Learning conditions that make retrieval *harder* in the short term improve long-term retention. Easy, fluent retrieval (rote) feels productive but produces minimal learning. Effortful, struggled retrieval is uncomfortable but produces durable memory traces.

**2. The Temporal Ridgeline (Cepeda et al., 2008):** The relationship between review spacing and retention is **non-monotonic** — there's literally a peak. Too soon = rote (low value). Too late = complete forgetting (high re-learn cost). The sweet spot is in between where struggle is high but successful retrieval is possible.

### The Sum of Two Integers Case: A Schema Success, A Grading Failure

Your clarification about the August 23 attempt is the most important data point in this entire audit:
*   **What you remembered:** The core algorithm (XOR for addition without carry, AND + shift for the carry).
*   **What you forgot:** Python's specific arbitrary-precision integer masking (`& 0xFFFFFFFF`) and two's complement conversion (`~(a ^ 0xFFFFFFFF)`).

This completely changes the diagnosis. The 27-day gap **did not destroy your learning**. Your brain successfully retained the *deep algorithmic schema* across nearly a month without practice. 

What decayed was a **rote procedural detail** (a language quirk). But because the recommendation engine only understands binary success/failure, it graded a *conceptual success* and an *implementation failure* as a total Red-grade disaster, throwing you into a 21-day repair purgatory. 

Kapur's **Productive Failure** research perfectly validates your experience here: the struggle to remember the masking was highly productive. It highlighted the exact, narrow gap in your knowledge, allowing you to re-anchor that specific Python syntax to your already-intact mental model of the algorithm.

---

## Part II: The Numbers — When Exactly Should You Review?

### The 85% Rule (Wilson et al., 2019)

In *"The Eighty Five Percent Rule for optimal learning"* (*Nature Communications*), Wilson et al. found mathematically that learning is maximized when accuracy is approximately **85%** — meaning an error rate of ~15%.

**Applied to your practice:** The optimal time to review a problem is when your probability of successfully reconstructing the logic has dropped to roughly **85-90%**. Not 100% (rote), not 50% (coin flip), not 0% (blank).

### Cepeda's Optimal Gap Ratios

Cepeda et al. (2008) found specific numbers for the optimal review gap relative to when you need to retain the knowledge:

| Target retention window | Optimal review gap |
|------------------------|-------------------|
| 1 week | 1-3 days (20-40% of target) |
| 1 month | 3-7 days |
| 6 months | 11-21 days |
| 1 year+ | 21-35 days |

**For interview prep** (target: retain for 2-3 months), this suggests optimal review gaps of roughly **5-14 days** for a freshly learned pattern, expanding as the pattern solidifies. Rote syntax (like Python bit masking) decays much faster than deep schemas, which explains why you remembered the algorithm but forgot the mask.

---

## Part III: Pattern Recognition, Not Memorization

### What you're actually building: schemas

De Groot's chess research (1946) established something fundamental about expertise: **grandmasters don't have better memory — they have better pattern libraries.**

When shown a real chess position for 5 seconds, masters reconstructed it perfectly. When shown random piece placement, they performed no better than novices. The advantage wasn't memory — it was the ability to perceive meaningful structures (chunks/schemas).

**This maps exactly to your goal.** You're not trying to memorize 150 individual solutions. You're building ~10-15 core algorithmic schemas:

| Schema | Triggering constraint | Example problems |
|--------|-----------------------|-----------------|
| Sliding Window | Contiguous subarray/substring, $O(n)$ required | Min Window Substring, Longest Repeating Char |
| Monotonic Stack | Next greater/smaller element, histogram-type | Largest Rectangle, Daily Temperatures |
| Two Pointers | Sorted array, pair/triplet search | 3Sum, Container With Most Water |
| Binary Search | Sorted data, $O(\log n)$ required | Search Rotated Array, Median Two Arrays |
| DP | Overlapping subproblems, optimal substructure | House Robber, Longest Common Subsequence |
| Bit Manipulation | Bitwise operations, $O(1)$ space constraints | Sum of Two Integers, Reverse Bits |

When you see a new problem, the **constraints trigger the right schema**, and you adapt the template. 

### The key practice strategy: analogical encoding (Gentner)

To extract a pattern from a specific problem, you need to compare **structurally similar but surface-different problems**. Gentner's Structural Alignment Theory shows that juxtaposing two problems with the same deep structure forces the brain to identify what they have in common — the underlying pattern.

**Implication for the engine:** After you master "Minimum Window Substring," the highest-value next task is NOT doing Minimum Window Substring again. It's doing "Longest Substring Without Repeating Characters".

### Interleaving: training strategy selection

Blocked practice (doing 10 sliding window problems in a row) creates an **illusion of competence**. You know the next problem is sliding window, so you bypass the critical cognitive step of *deciding* which approach to use.

**Interleaving** (mixing different problem types) forces **discriminative contrast** — you have to look at the problem and figure out whether it's a sliding window, two pointers, or DP problem. This is exactly the skill tested in interviews.

---

## Part IV: Hard Problems — What the Data Actually Says

### Your 0-for-9 is not a failure — it's a calibration signal

The community consensus from r/leetcode, Blind, and interview coaches is consistent:

> **"Hard problems are not harder versions of the same thing. They are 2-3 Medium problems combined, or a Medium wrapped in complex edge cases."**

This reframes your 0-for-9 completely. You're not failing because you lack skill — you're failing because the engine is asking you to combine patterns before you've fully internalized each individual pattern.

### The Challenge Point Framework (Guadagnoli & Lee)

There's a crucial distinction between:
- **Nominal difficulty**: the LeetCode label (Easy/Medium/Hard)
- **Functional difficulty**: how hard it is *for you*, based on your current schema library

A Hard problem in a well-practiced pattern might be functionally Medium. A Medium in Bit Manipulation (where you have only 2 titles with graded evidence) is functionally Hard for you. The engine should factor *your* schema maturity into difficulty assessment, not just the LeetCode label.

---

## Part V: What This Means for the Engine

### The fundamental reframe

The engine should optimize for **schema acquisition and consolidation**, not problem completion or green rate. It currently fails to distinguish between a *conceptual failure* (didn't know the algorithm) and an *implementation failure* (forgot Python syntax).

| Current engine behavior | What it should be |
|--------------------|-------------------|
| Punishes all failures equally | Distinguishes algorithm failure (reset interval) from syntax failure (short drill) |
| Maximize green grades | Maximize effortful-but-successful retrieval (85% target) |
| Test transfer on any unseen problem | Test transfer on structurally similar problems at achievable difficulty |
| Treat all greens equally | Distinguish rote recall from reconstructed understanding |

### Concrete engine changes this research supports

| Change | Research basis | Impact |
|--------|---------------|--------|
| **Target 85-90% retrieval probability** instead of fixed intervals | Wilson et al. (2019), Cepeda et al. (2008) | Reviews land at the sweet spot — not too easy, not too hard |
| **Differentiate Schema vs. Syntax Grades** | Schema Theory, Chunking | Prevent syntax errors from destroying algorithmic retention intervals. |
| **Expand intervals after overdue success** instead of holding Stage 0 | FSRS algorithm, Pimsleur | Word Search II stops looping; delayed success = evidence of durability |
| **Serve transfer at Medium difficulty first** | Challenge Point Framework, ZPD | Transfer success rate rises from 0% to productive range |
| **Decompose Hard failures into component patterns** | Schema theory, "Hards = 2-3 Mediums" | After failing a Hard, practice the component Medium patterns |

---

## Part VI: What You Should Do Right Now (Before Engine Changes)

### 1. Grade the Algorithm, Not the Syntax
If you remember the algorithm but fail on a language quirk (like the 32-bit mask), **do not grade it Red**. Grade it Yellow (or even Green with a heavy "friction" note). Your brain successfully retained the hard part. Don't let the engine nuke your interval for a Python quirk. 

### 2. The "Why" check before typing
Before coding a familiar problem, spend 30-60 seconds explaining *why* the approach works:
- "This uses a monotonic deque because we need the maximum in a sliding range, and the deque maintains candidates in decreasing order so the front is always the current max."
- If you can't articulate the *why*, the rep just surfaced a gap. That's valuable.

### 3. Don't chase green rate
The audit warns: *"A lower green rate after introducing fair new challenges might accompany better learning, not regression."* An 85% green rate with genuine struggle is far more valuable than a 95% green rate from rote recall.
