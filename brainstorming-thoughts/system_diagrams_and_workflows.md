# LeetCode Tracker: System Architecture & Workflow Diagrams

This document outlines the architecture, state machines, recommendation engine pipeline, and data flow of the LeetCode Tracker application (v4 schema / `readiness-v1.9` engine).

---

## 1. High-Level System Architecture & Data Flow

The app operates in two primary modes: **Local/QA JSON persistence** and **Hosted OAuth + SQLite persistence**. The full tracker document is serialized on state changes with revision conflict detection.

```mermaid
flowchart TD
    subgraph Client ["Browser / Single Page Application"]
        UI["UI Layer (index.html / styles.css)"]
        APP["App Controller (app.js)"]
        V2WF["Practice V2 Workflow (practice-v2-workflow.js)"]
        REC["Recommendation Engine (recommendation-engine.js)"]
        STATE["State Normalization v4 (state-v4.js)"]
        SESS_STORE[("Tab sessionStorage\n(Active Draft State)")]
    end

    subgraph Server ["Node.js / Express Server (server.js)"]
        AUTH{"AUTH_REQUIRED?"}
        GOOG["Google OAuth 2.0"]
        REV_CHECK{"Revision Check\n(Client vs Server Rev)"}
        LOCAL_FS[("Local File System\ndata/tracker-state.json")]
        DB[("SQLite Database\nuser_data.db")]
    end

    UI --> APP
    APP --> V2WF
    APP --> REC
    V2WF <--> SESS_STORE
    APP --> STATE

    APP -- "Save State (JSON + expectedRevision)" --> Server
    Server --> AUTH
    AUTH -- "Yes (Hosted Mode)" --> GOOG
    AUTH -- "No (Local/QA Mode)" --> LOCAL_FS
    GOOG --> REV_CHECK
    REV_CHECK -- "Matches" --> DB
    REV_CHECK -- "Conflict (Stale)" --> HTTP409["409 Conflict Response"]
```

---

## 2. Practice V2 Workflow State Machine

The Practice V2 user lifecycle manages a single active rep per tab, isolating transient attempt drafts in `sessionStorage` while syncing completed evidence across tabs.

```mermaid
flowchart TD
    START(["Open Practice V2"]) --> READY["READY State\n(Shows 1 Adaptive Rep)"]
    
    READY -- "Click Start Attempt" --> ATTEMPT["ATTEMPT State\n(Stopwatch running, Solution hidden)"]
    READY -- "Click Skip Rep" --> ROTATE["Rotate Candidate Exclusion"] --> READY
    
    ATTEMPT -- "Click Finish Attempt" --> REFLECT["REFLECT State\n(Multi-dimensional Evidence Form)"]
    ATTEMPT -- "Click Cancel / Back" --> READY
    
    REFLECT -- "Select Outcome & Friction" --> SUBMIT["Click Save Reflection"]
    REFLECT -- "Click Back to Attempt" --> ATTEMPT
    
    SUBMIT --> SAVING["SAVING State\n(Serialize & Commit State)"]
    
    SAVING -- "Save Acknowledged" --> COMPLETE["COMPLETED State\n(Targeted Undo Receipt Generated)"]
    SAVING -- "Save Error / Timeout" --> RETRY["REFLECT State (with Retry option)"]
    
    COMPLETE -- "Click Next Rep" --> READY
    COMPLETE -- "Click Undo Last Rep" --> UNDO["Revert History Event Pair\nRecompute Schedules"] --> READY
    
    subgraph StaleDraft ["Multi-Tab Conflict Handling"]
        EXT_SAVE["Newer Save from Another Tab"] --> STALE{"Active Local Draft?"}
        STALE -- "No (Ready)" --> RECALC["Invalidate & Recalculate Recommendation"] --> READY
        STALE -- "Yes (Attempting/Reflecting)" --> LOCK["Mark Attempt Stale (Cannot Save)"]
    end
```

---

## 3. Adaptive Recommendation Engine Pipeline (`readiness-v1.9`)

The recommendation engine is a pure, deterministic function that evaluates candidate problems from all seeded lists and user history to pick the single highest-value rep.

```mermaid
flowchart TD
    INIT(["Trigger Recommendation Engine"]) --> GATHER["1. Gather All Candidates\n(Blind 75, NeetCode 150, Custom Problems)"]
    
    GATHER --> FILTER_COOLDOWN["2. Filter Cooldowns\n(Exclude titles attempted in last 24 hrs)"]
    FILTER_COOLDOWN --> FILTER_FUTURE["3. Exclude Future Evidence\n(Ignore future-dated logs/schedules)"]
    FILTER_FUTURE --> FILTER_TIME["4. Filter Time Budget\n(Exclude problems exceeding selected time box)"]
    
    FILTER_TIME --> SCORE["5. Score & Priority Evaluation"]
    
    subgraph Prioritization ["Priority Order (Top to Bottom)"]
        P1["Priority 1: Transfer Debt\n(Guaranteed 1 transfer rep per 12 non-transfer reps)"]
        P2["Priority 2: Due Retention Reviews\n(Scheduled exact-title review date reached)"]
        P3["Priority 3: Repair & Optimization Gaps\n(Recent Red/Yellow or Suboptimal solves)"]
        P4["Priority 4: Pending Assessment\n(Imported-only unverified titles)"]
        P5["Priority 5: New Coverage\n(Unseen titles from active seeded lists)"]
    end
    
    SCORE --> Prioritization
    Prioritization --> RANK["6. Rank Candidates & Generate Reason Codes"]
    RANK --> PICK["7. Select Top Candidate ('Next Rep')"]
    PICK --> MASK["8. Mask Internal Rationale & Category\n(Prevent spoiling solution approach)"]
    MASK --> OUTPUT(["Return Recommendation Object"])
```

---

## 4. Multi-Dimensional Reflection & Evidence Grading Matrix

Practice V2 captures independent outcome, speed, and approach efficiency as distinct evidence dimensions so that speed or suboptimality does not mislabel an independent solve as assisted.

```mermaid
flowchart TD
    subgraph Inputs ["Reflection Form Inputs"]
        TIME["Elapsed Time\n(Stopwatch Minutes OR Untracked)"]
        OUTCOME["Outcome Grade\n(Red / Yellow / Green)"]
        BLOCKER["Main Blocker / Friction\n(Syntax, Edge Cases, Pattern, Logic, etc.)"]
        EFFICIENCY["Approach Efficiency\n(Optimal, Suboptimal, Bruteforce)"]
        COMPLEXITY["Complexity Confidence\n(High, Medium, Low)"]
    end

    subgraph Normalization ["Evidence Processing"]
        OUTCOME -- "Could Not Solve" --> RED["Grade: RED (Stage 0)\nRequires Blocker + Assistance info"]
        OUTCOME -- "Solved with Help / Heavy Friction" --> YELLOW["Grade: YELLOW (Stage 1)\nRequires Blocker + Assistance info"]
        OUTCOME -- "Solved Independently" --> GREEN["Grade: GREEN (Stage +1)\nClears Blocker / Assistance requirement"]
        
        TIME --> SPEED_GAP{"Elapsed > Time Ceiling?"}
        SPEED_GAP -- "Yes" --> SPEED_FLAG["Flag: Speed Gap\n(Stored separately; grade stays Green)"]
        SPEED_GAP -- "No / Untracked" --> SPEED_OK["Normal Speed Evidence"]
    end

    subgraph ScheduleImpact ["Schedule & Readiness Impact"]
        RED --> SCHED_RED["Next Review: 1 Day\nStage set to 0"]
        YELLOW --> SCHED_YEL["Next Review: Short Interval\nStage set to 1"]
        GREEN --> SCHED_GRN["Next Review: Expanded Spaced Interval\nStage incremented"]
        
        GREEN --> MEMORY["Updates Blind 75 / NeetCode 150\nReal Graded Evidence Progress"]
        SPEED_FLAG --> COACH["Feeds Future Optimization / Speed Coaching"]
    end
```
