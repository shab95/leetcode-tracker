# MVP recommendation contract

What imported LeetCode history may and may not do. It applies wherever `FEATURE_LEETCODE_IMPORT` and `FEATURE_RECOMMENDATION_V4` are both on. QA mode is not a condition.

## What decides a pick

1. **v4 scheduling is unchanged.** Repairs, drills and due reviews come only from reps graded in the tracker. The balance between reviews and new problems counts every graded rep, including problems outside the study list. An import changes topic order in one way: an unopened topic with no unsolved Easy or Medium left waits until the unopened topics that have one.
2. **Starting level.** A topic with no tracker grade can start on a Medium when LeetCode shows two accepted Mediums or harder at any age, three problems accepted within 180 days including a Medium or harder, or every available Easy accepted. The first tracker grade in a topic ends this for that topic. Without that LeetCode evidence, a topic the user named in the setup questions ("Where can you solve a Medium on your own?") starts on a Medium the same way. The answer sets nothing else: it is not practice, mastery or a review. After that, a clean first solve raises the topic's level and a missed new Easy or Medium lowers it. Missed Hards, reviews and memory checks don't lower it, though every miss still brings the topic back sooner. Once a Medium or Hard was solved cleanly in the topic, going back to Easies takes two missed new problems in a row.
3. **Repeat avoidance.** The engine chooses the topic and difficulty first. Within those, unsolved titles come before accepted ones. If everything at that level is accepted, the pick is a repeat and the card says when LeetCode accepted it. One exception: after a miss that calls for a related problem, one using the same technique comes first even if it is accepted, unless it was tried on LeetCode in the last week.
4. **Outside the study list.** When every new study-list problem at one level of a topic is accepted, Easy and Medium problems outside the lists join that level, so unsolved ones can be picked. A level with an unsolved study-list problem left gets none. Two cases let outside Easies and Mediums in sooner, with or without an import. When only Hards are left on the list for a topic, outside Easies and Mediums come first until the topic reaches the level where Hards come before Easies. When the list has no Easy left there except warm-ups, outside Easies come in if the topic is at the Easy level after a miss or the learner asked for something easier. Opening a topic still starts on the list. Accepted outside problems do not use up the pool of 12 per topic and difficulty. Fixed study-list scopes and the reviewed-only switch below still apply.

5. **Memory checks**, with `FEATURE_MEMORY_CHECKS` on (off by default). At most 1 in 10 reps goes to a problem accepted on LeetCode, never graded here and untouched for 60 days. Only Mediums and Easy drills qualify.
   - A check takes a review's turn: it always follows a new problem. A due miss goes first unless 20 reps have passed since the last check, so someone with many misses gets about 1 in 20.
   - The oldest solve comes first, one topic at a time. Two clean checks in a row rest the topic.
   - The redo is graded like any rep. A clean one returns in 4 months; a miss follows the normal redo rules. While a skipped check stays skipped, no other check appears.

## What an import never does

- Create, change or remove a graded attempt, session, goal or review date. A memory check does so only once the user grades the redo.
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

`reviewedOutsidePicks` is off by default, in QA as in production. With it on, new problems outside the study lists need a record in `data/catalog-review.js`. With it off, production offers the same outside problems it does today. It is visible in `/api/env`.

`followUpRules` (`FEATURE_FOLLOW_UP_RULES`) is on in QA and off in production until the owner approves the new follow-up rules. Off keeps production's rules: a miss or a slow solve brings a similar problem, without a limit. Grading, review dates and saving work the same either way.

## Known limits

- Someone who has solved everything on offer gets repeats, labelled as such. This comes sooner with `reviewedOutsidePicks` on, since few outside problems have a reviewed record, and at once on a fixed study list with it on.
- A topic is chosen before the difficulty, and a started topic keeps its schedule. Either can give a repeat while unsolved problems remain elsewhere or at another difficulty.
- Submissions without an ID can be counted twice until the next full scan. Saved IDs are never lost or duplicated.
