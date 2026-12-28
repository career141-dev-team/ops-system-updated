# Ops person test: day plan, lead approval, tasks moving

Run on 16 Dec 2026 on a local copy of `main` with invented data. Nothing real was sent.
Users: "Sample Ops owner" (ops person) and "Sample Ops lead".

## Answers

| Question | Result |
|---|---|
| 1. Plan the day | Works |
| 2. Does the approval request go out? | Yes. The lead sees it on Lead overview and Team plans, and a notification is saved for them |
| 3. Does the approved plan show for the ops person? | Yes. Green "approved" box, tasks in Today |
| 4. Do tasks move and update? | Partly. 3 failures below |

## Steps

| Step | Result |
|---|---|
| 1 Add tasks | Pass |
| 2 Save draft, values stay | Pass |
| 3 Submit | Pass |
| 4 Lead receives it | Pass (lead's bell list not opened; finish time is not shown to the lead) |
| 5 Request revision | Pass (ops bell list not opened) |
| 6 Resubmit, Rev 2 | Pass |
| 7 Approve | Pass |
| 8 Approved plan shows | Pass |
| 9 In progress | **Fail** |
| 10 Waiting for | Pass (set from the task page, not by dragging) |
| 11 Drag to Follow Up / Later | **Fail** |
| 12 Done | Pass |
| 13 Planned count 1/3 | Pass on the ops side; lead side not checked at that point |
| 14 Added mid-day | Pass |
| 15 Send changes for approval again | **Fail** |
| 16 Finish day, carry forward | Pass (3 tasks into 17 Dec draft) |

## Failures

**Step 9 | set TEST A to In progress | the board shows it | the board has no In progress column or label.**
The task page shows the raw word `in_progress`.
Screenshots: step09-task-page-in_progress.jpg, step09-and-11-board.jpg

**Step 11 | dragged TEST C to Follow Up, then Later | card moves | card stayed in Today, no message.**
The move was saved: the due date became 17 Dec 09:00, but the card read "Today · 09:00".
Cause: `src/lib/myWorkView.ts`, `boardColumn` keeps approved-plan tasks in Today.
Screenshot: step09-and-11-board.jpg

**Step 15 | finished TEST A, added TEST D, sent the plan again | A stays in the plan, count 1/3 planned |
A was removed from the plan, count 0/2 planned.** The lead loses sight of the finished work.
Cause: `app/(home)/DayPlanView.tsx` posts only open tasks.
Screenshot: step15-done-task-gone.jpg

Also at step 15: while the plan waits for re-approval, TEST C left Today and showed under Later
(step15-board-while-pending.jpg).

## Small things
- Pressing Done with an empty line is refused (correct) but sends you back to the board, not the task.
- After Finish day, today's plan shows "Carried from 2026-12-16", which is today.

## Review document items
- Item 3, "Pending" label: present in the code, not looked at on screen.
- Items 4 and 7, "Follow Up" and "Waiting for" columns: seen.
- Item 5, activity colours: not checked (only one activity type in this test).
