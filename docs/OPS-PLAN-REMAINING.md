# What is left from the Ops implementation plan

14 December 2026. Checked against PR 88 (`fa9e661`). Plan: [OPS-IMPLEMENTATION-PLAN.md](OPS-IMPLEMENTATION-PLAN.md).
**Do not commit: the repository is public and this lists weaknesses.**

**Checked** = confirmed by a second look. Everything else was found by reading the code and was not reproduced.
"Done" means the code exists, not that it was run. The 160 test suites pass and the type check is clean;
they do not cover the items below.

## A. Fix before merging PR 88

| # | Problem | Where |
|---|---|---|
| 1 | Checked: any open task, including a private note, opens through `?panel=write-result&on=<id>` | `app/page.tsx:494` |
| 2 | Checked: `recordCall` closes any `taskId`, with no owner or approval check | `app/actions.ts:1567` |
| 3 | Checked: an overdue private note is escalated to the lead, who can then read it | `src/lib/escalation.ts`, no `scope` check |
| 4 | Checked: two Cloudflare builds fail on the PR and pass on `main`. Cause not looked at | PR 88 checks |
| 5 | Checked: a task added from Plan the Day after 9am is due tomorrow, so it shows as Later | `app/actions/tasks.ts:83` |
| 6 | Checked: saving or resubmitting a plan drops tasks already completed | `app/(home)/DayPlanView.tsx:40` |
| 7 | Checked: submitting with nothing ticked sends the old list again | `app/actions/dailyPlans.ts:79` |
| 8 | Checked: a lead can approve a plan never submitted, or their own | `src/lib/dailyPlans.ts:53` |
| 9 | Checked: on a phone, Today has no link to Plan the Day | `app/ui/phone/PhoneToday.tsx:57` |
| 10 | "Save draft" on an approved plan keeps it approved, even with tasks removed | `app/actions/dailyPlans.ts:50` |
| 11 | A plan not reviewed that day leaves the lead's queue | `app/page.tsx:72` |
| 12 | A blocker cannot be cleared | `app/actions/tasks.ts:214` |
| 13 | New gated tasks show "Waiting for lead approval" before anyone asks | `src/lib/myWorkView.ts:423` |
| 14 | Approval and extension actions accept duplicates and stale requests | `app/actions/tasks.ts:289-427` |
| 15 | The + Task form preselects the first member, not yourself | `app/QuickAdd.tsx:135` |
| 16 | "Today's meetings" shows every member's interviews | `src/lib/myWorkView.ts:305` |

## B. Risky problems already on `main`

| Problem | Where |
|---|---|
| Checked: the common copy address is added after the outbound lock check | `src/lib/senders.ts:321` |
| Checked: a missing attachment is skipped and the email goes without it | `app/actions.ts` `filesFor` |
| A CV set counts as sent and received at draft time, and clocks start (F1) | `app/actions.ts:4050` |
| CVs are not blocked for an unsigned client, though the screen says they are (F2) | `app/actions.ts:5118` |
| "Not practical" closes the whole enquiry, not the one role (A7) | `app/actions.ts:4842` |
| A draft can be sent twice (no claim on the message) | `src/data/store.ts:416` |
| Replies are read after timers run, so a follow-up can go to someone who replied | `src/data/selfClock.ts:12` |

## C. By package

| Package | State | Left to do |
|---|---|---|
| P0 Baseline and decisions | Partly | Sender matrix, mailbox list, status definitions. F5 and F6 are marked FIXED in `p0Baseline.test.ts` but are only partly fixed |
| P1 Shared foundations | Partly | Delivery and receipt records, send claims, versioned decisions, scoped drafts everywhere, `dryRun` migrations, background jobs table |
| P2 Orders and Positions | Barely started | Order record with received date, save without starting, Save order / Start search split, six tiles (Priority, Active, Fence, Hold, Placed, Lost), search by TA, clickable names, Overview figures, History search and export |
| P3 My Work | Furthest on | See D |
| P4a Outlook | Partly (existing reader) | Mailbox register, internal shortlist and bounce intake, proposed tasks with accept or dismiss, retry and backoff, per-mailbox monitoring |
| P4b WhatsApp upload | Not started | All of it. Plan written in `OPS-WHATSAPP-UPLOAD-PLAN.md` |
| P5 Sets and consolidation | Partly (existing sets) | Consolidated mail from several sets, HTML table, immutable submission record, search and filters, attachment preflight |
| P6 Interviews | Partly (existing flows) | Candidate templates M1-M5, lead approval for withdrawal and rejection, client-safe schedule, explicit final round |
| P7 Offer, joining, Accounts | Barely started | Add candidate by hand, accepted stage and evidence, joining checklist, 14 and 1 day reminders (still 7 and 1), M6, tracker moved to Accounts |
| P8 Testing and pilot | Not started | Acceptance scenarios, fixtures for five roles, Convex-store runs, pilot, rollback rehearsal, `docs/STATUS.md` |

## D. My Work (P3) still missing

- **Team view:** today's totals (tasks, completed, follow-ups, interviews); reorder, priority and expected finish in the plan; task comments; back to the same list from a task; categories for outstanding replies and missing documents.
- **Lead view:** edit a member's plan or add work to it; one approval queue for plans, tasks, extensions, withdrawals, rejections and submissions; communications and schedule; pending team follow-ups and interview lists; performance with assigned vs completed and a stated period.
- **Both:** next-check date on waiting tasks; keep the overdue flag on overdue waiting tasks; category badges on task rows.

## E. Decisions still waiting on people

Who sends each candidate and client message (Ops, TA or the client); which mailboxes Ops may read; whether chat
text may go to the AI model and how long it is kept; what "Fence" means; required hold reason or optional;
commission calculation; receipt evidence and when the clock starts; whether the whole team sees assigned tasks.
