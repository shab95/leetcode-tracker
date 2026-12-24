# MVP recommendation contract

What imported LeetCode history may and may not do. It applies wherever `FEATURE_LEETCODE_IMPORT` and `FEATURE_RECOMMENDATION_V4` are both on. QA mode is not a condition.

## What decides a pick

1. **v4 scheduling is unchanged.** Repairs, drills, due reviews and topic order come only from reps graded in the tracker.
2. **Starting level.** A topic with no tracker grade can start on a Medium when LeetCode shows two accepted Mediums or harder at any age, three problems accepted within 180 days including a Medium or harder, or every available Easy accepted. The first tracker grade in a topic ends this for that topic.
3. **Repeat avoidance.** The engine chooses the topic and difficulty first. Within those, unsolved titles come before accepted ones. If everything at that level is accepted, the pick is a repeat and the card says when LeetCode accepted it.

## What an import never does

- Create, change or remove a graded attempt, session, goal or review date.
- Count toward mastery, topic stability or progress.
- Unlock a Hard or make one the pick.
- Replace a started rep, a pinned pick or a queue the user has already worked through.

## Missed attempts

Every catalog problem with ungraded LeetCode activity in the last 14 days, today included, can be logged from **View LeetCode history**. Nothing is preselected and nothing requires it. A problem graded that day or later is not offered. A date-only record within two days after a grade is treated as probably graded and is not offered.

## Accounts

- An import saves to the tracker account shown in the preview. The server rejects the save if the signed-in session changed.
- If a scan shares no submission with the saved history, the preview says it looks like a different LeetCode account and Save stays off until the user confirms.
- A first import has nothing to compare with, so the account named in the preview is the only check.

## Turning it off

Set `FEATURE_LEETCODE_IMPORT` to false. Picks go back to grades only, the import screens disappear and saved history stays stored.

## QA and production differences

`reviewedOutsidePicks` is on in QA and off in production. With it on, new problems outside the study lists need a record in `data/catalog-review.js`. With it off, production offers the same outside problems it does today. It is visible in `/api/env`.

## Known limits

- Someone who has solved every problem in their study list on LeetCode gets repeats, labelled as such, until they grade a topic here.
- When a topic's Mediums are all accepted, its first check-in is a repeat even if other topics have unsolved problems.
- Submissions without an ID can be counted twice until the next full scan. Saved IDs are never lost or duplicated.
