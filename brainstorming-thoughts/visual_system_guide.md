# The Visual Guide to LeetCode Tracker (Practice V2)

This guide breaks down how LeetCode Tracker works using **color-coded diagrams**, **real-world scenarios**, and **plain-English explanations**.

---

## 🎨 Color Legend for Diagrams

To make the system easy to scan, components in the diagrams use this consistent color scheme:

- 🟦 **Blue (`#1E88E5`)**: Frontend UI & User Interaction
- 🟩 **Green (`#2E7D32`)**: Success States & Independent Solves
- 🟨 **Yellow/Gold (`#F57F17`)**: Friction, Assisted Solves & Cooldowns
- 🟥 **Red (`#C62828`)**: Could Not Solve & Error/Conflict Handling
- 🟪 **Purple (`#6A1B9A`)**: Recommendation Engine Logic
- 🟧 **Orange (`#E65100`)**: Data Persistence & Server Operations

---

## 🧠 The 4 Core Concepts Explained Simply

### 1. "One Adaptive Rep" (Why the app changed from V0 to V2)
* **The Old Way (V0):** Showed 1 fixed Review problem + 1 fixed New problem every day. If you had 50 overdue reviews, it stressed you out with a massive backlog.
* **The New Way (V2):** The app acts like an **adaptive personal trainer**. It looks at your available time (e.g. 30 mins) and current skill gaps, then picks **exactly ONE best problem** for you right now.

---

### 2. Multi-Dimensional Reflection (Honest Feedback)
Traditional trackers classify a solve as "Failed" if you took too long or had messy code. Practice V2 separates your performance into **3 independent dimensions**:

| Dimension | What it measures | Example Options | Why it matters |
| :--- | :--- | :--- | :--- |
| **Independence Grade** | Did you get help? | `Red` (Stuck), `Yellow` (Needed hint), `Green` (Solo) | Controls future review scheduling |
| **Speed / Time** | How fast were you? | `Within Target` vs `Over Target` | Stored as a **Speed Gap**, does *not* downgrade a solo solve |
| **Friction / Blocker** | *Why* was it hard? | Syntax error, Off-by-one, Didn't see pattern | Guides what topic to coach next |

---

### 3. Draft Isolation vs. Cloud Ledger
* **Your Active Attempt (`sessionStorage`):** Lives **only in your current browser tab**. If you switch tabs, you won't lose your place or overwrite work in progress.
* **Your History Ledger (`SQLite / tracker-state.json`):** Holds completed reps. When you click **Save Reflection**, the complete rep is committed and synced across all your devices.

---

## 🗺️ Visual Diagram 1: The Life of a Single Practice Rep

Follow a user ("Alex") from opening the app to completing an adaptive practice session.

```mermaid
flowchart TD
    classDef blue fill:#1565C0,stroke:#0D47A1,color:#fff,font-weight:bold;
    classDef green fill:#2E7D32,stroke:#1B5E20,color:#fff,font-weight:bold;
    classDef yellow fill:#F57F17,stroke:#E65100,color:#fff,font-weight:bold;
    classDef red fill:#C62828,stroke:#B71C1C,color:#fff,font-weight:bold;
    classDef purple fill:#6A1B9A,stroke:#4A148C,color:#fff,font-weight:bold;
    classDef orange fill:#EF6C00,stroke:#E65100,color:#fff,font-weight:bold;

    A["1. Open Practice Tab"]:::blue --> B["2. Engine Recommends 1 Rep\n(e.g., '3Sum' - 30 min budget)"]:::purple
    
    B --> C{"Alex's Choice"}
    C -- "Click Skip" --> D["Rotate Exclusion List"]:::yellow --> B
    C -- "Click Start Attempt" --> E["3. ATTEMPT PHASE\nStopwatch Starts | Solution Hidden"]:::blue
    
    E --> F["4. Alex Solves on LeetCode"]:::blue
    F --> G["5. Click Finish Attempt"]:::blue
    
    G --> H["6. REFLECTION PHASE\nEnter Minutes, Grade & Blocker"]:::purple
    
    H --> I{"Select Independence"}:::purple
    I -- "Red: Could Not Solve" --> J1["Grade = RED\nSet Next Review: Tomorrow"]:::red
    I -- "Yellow: Needed Hints" --> J2["Grade = YELLOW\nSet Next Review: 3 Days"]:::yellow
    I -- "Green: Solved Solo" --> J3["Grade = GREEN\nSet Next Review: Spaced Out"]:::green
    
    J1 --> K["7. SAVE REFLECTION\nCommit to Permanent Ledger"]:::orange
    J2 --> K
    J3 --> K
    
    K --> L["8. COMPLETED!\nTargeted Undo Receipt Ready"]:::green
```

---

## 🗺️ Visual Diagram 2: How the Recommendation Engine Thinks (`readiness-v1.9`)

Every time you open the app or change your time budget, the engine runs this 5-step filter funnel in under 5 milliseconds.

```mermaid
flowchart TD
    classDef blue fill:#1565C0,stroke:#0D47A1,color:#fff,font-weight:bold;
    classDef green fill:#2E7D32,stroke:#1B5E20,color:#fff,font-weight:bold;
    classDef yellow fill:#F57F17,stroke:#E65100,color:#fff,font-weight:bold;
    classDef red fill:#C62828,stroke:#B71C1C,color:#fff,font-weight:bold;
    classDef purple fill:#6A1B9A,stroke:#4A148C,color:#fff,font-weight:bold;
    classDef orange fill:#EF6C00,stroke:#E65100,color:#fff,font-weight:bold;

    ALL[("All Problems Pool\n(Blind 75 + NeetCode 150 + Custom)")]:::blue --> F1["Filter 1: Cooldowns\nHas title been done in last 24 hrs?"]:::yellow
    
    F1 -- "Keep Unattempted" --> F2["Filter 2: Future Safeguard\nIgnore future-dated timestamps"]:::yellow
    
    F2 --> F3["Filter 3: Time Budget\nDoes estimated time fit user's setting?"]:::yellow
    
    F3 --> SCORE["Priority Scoring Funnel"]:::purple
    
    subgraph Funnel ["Priority Ladder (Top Wins)"]
        direction TB
        P1["🏆 Priority 1: Transfer Debt\n(Forces 1 Transfer problem every 12 reps)"]:::green
        P2["📅 Priority 2: Due Retention Reviews\n(Spaced Repetition review date has arrived)"]:::blue
        P3["🛠️ Priority 3: Repair & Optimization\n(Fix recent Red/Yellow or slow attempts)"]:::orange
        P4["🔍 Priority 4: Pending Assessment\n(Imported LeetCode problems needing verification)"]:::yellow
        P5["🆕 Priority 5: New Coverage\n(Unseen Blind 75 / NeetCode 150 problems)"]:::purple
    end
    
    SCORE --> Funnel
    Funnel --> WINNER["Top Ranked Candidate Picked!"]:::green
    WINNER --> MASK["Mask Pattern Name\n(Don't spoil 'Two Pointers' before attempt!)"]:::blue
```

---

## 🗺️ Visual Diagram 3: Architecture & Conflict Resolution

How data flows between your browser, multi-tab local storage, and the backend database.

```mermaid
flowchart LR
    classDef blue fill:#1565C0,stroke:#0D47A1,color:#fff,font-weight:bold;
    classDef green fill:#2E7D32,stroke:#1B5E20,color:#fff,font-weight:bold;
    classDef yellow fill:#F57F17,stroke:#E65100,color:#fff,font-weight:bold;
    classDef red fill:#C62828,stroke:#B71C1C,color:#fff,font-weight:bold;
    classDef purple fill:#6A1B9A,stroke:#4A148C,color:#fff,font-weight:bold;
    classDef orange fill:#EF6C00,stroke:#E65100,color:#fff,font-weight:bold;

    subgraph Tab1 ["Browser Tab 1 (Active Solving)"]
        T1_UI["UI Screen"]:::blue
        T1_DRAFT["sessionStorage\n(Draft Attempt #42)"]:::yellow
    end

    subgraph Tab2 ["Browser Tab 2 (Idle)"]
        T2_UI["UI Screen"]:::blue
    end

    subgraph Server ["Backend & Data Storage"]
        API["Express Server (server.js)"]:::orange
        REV{"Revision Check"}:::purple
        DB[("SQLite Database / File")]:::orange
    end

    T1_UI -- "Save Reflection (Rev 10)" --> API
    API --> REV
    REV -- "Rev 10 Matches Server" --> DB
    DB -- "Save Ack (New Rev 11)" --> T1_UI
    
    T2_UI -- "Background Sync" --> API
    API -- "Returns Rev 11" --> T2_UI
    T2_UI -- "Recalculates Rec" --> T2_UI
```

---

## 💡 Summary Checklist: How to Think About the System

1. **Practice Screen = Your Coach:** It presents **one** targeted action. Don't worry about the rest of your list; trust the recommendation engine to schedule them.
2. **Reflect Honestly:** If you solved a problem independently but took 50 minutes, mark it **Green (Independent)** and enter 50 minutes. The system tracks your speed improvement without penalizing your mastery rank!
3. **Safe Multi-Tab Usage:** Drafts stay in your active tab until saved, so you won't overwrite ongoing work if you open the Library in another tab.
