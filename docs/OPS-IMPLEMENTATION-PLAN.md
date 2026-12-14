# Career 141 Ops implementation plan

**14 December 2026** — Consolidated delivery plan for Operations, engineering and QA. This is the working specification for the proposed release. It replaces the earlier separate planning notes. All requirements, decisions, test scenarios and dependencies are included here.

**Start with the reliability fixes.** Today a CV submission can appear sent and received while its email is still a draft. Fix that first, then build the dashboards on verified events. In parallel, confirm who sends candidate communications and which Microsoft mailboxes Ops may access.

**Estimated work** — 63–91 engineering person-days, approximately 9–12 working weeks with two engineers and available reviewers. Re-estimate after the first verification pass. The scope includes both My Work views, Positions through joining, Outlook, uploaded WhatsApp chats and the Accounts tracker.

## Contents

1. [Scope and workflow](#1-scope-and-workflow)
2. [Decisions and unresolved questions](#2-decisions-and-unresolved-questions)
3. [Current gaps and release risks](#3-current-gaps-and-release-risks)
4. [Delivery sequence and estimates](#4-delivery-sequence-and-estimates)
5. [Shared records and permissions](#5-shared-records-and-permissions)
6. [Job orders and Positions](#6-job-orders-and-positions)
7. [My Work for members and leads](#7-my-work-for-members-and-leads)
8. [Outlook polling and action detection](#8-outlook-polling-and-action-detection)
9. [WhatsApp upload and AI review](#9-whatsapp-upload-and-ai-review)
10. [CV sets and consolidated submissions](#10-cv-sets-and-consolidated-submissions)
11. [Email delivery and approvals](#11-email-delivery-and-approvals)
12. [Interviews and candidate decisions](#12-interviews-and-candidate-decisions)
13. [Offer, joining and Accounts](#13-offer-joining-and-accounts)
14. [Acceptance tests and rollout](#14-acceptance-tests-and-rollout)
15. [Detailed gap register](#15-detailed-gap-register)

## 1. Scope and workflow

Reviewed the 10 and 11 December transcripts, both My Work images, the scope clarification, and all 16 embedded images and text in Career141_Positions_Tab_Changes_Updated_Sets.docx. Use the images for functional coverage. Example names, counts, addresses and formatting are illustrative. Keep the existing Ops shell and accessible, responsive layouts.

| Area | Delivery boundary |
|---|---|
| My Work | Team and Lead experiences, with shared tasks, approvals, activity and source links. |
| Positions | Search through joining, including order capture, CV consolidation, interviews, correspondence, history and reporting. |
| Accounts | Move the existing guarantee and post-joining tracker here under **Post-Placement Follow-up Tracker**. This explicit addition supersedes the earlier assumption that Accounts had no changes. |
| Inbox and Calendar | Preserve their screens and existing routes. Reuse conversations, scheduling and event data. Changes to shared readers or senders need regression tests. |
| Clients and Internal Hiring | Await their briefs. Preserve current screens, Scoop and internal candidate rules. Implement order-level safeguards from Positions and shared actions. Defer moving client filters, agreement board redesign and hiring changes. |
| TA and Capacity Planner | Integrate by API only. Keep manual intake. Planner-only creation is future work. No direct TA database access or deployments. |

**Verification baseline.** Synced to `origin/main` (`2706fb5`) on branch `hdbinath/p0-baseline-and-f1-f7`. Run the pilot scenarios again against the intended release branch. All local JSON test suites establish a regression baseline; they do not verify the new requirements, production settings, live mailbox permissions, TA behaviour, Convex parity or Teams delivery.

**WhatsApp is upload-only.** Members export a chat themselves, upload it in My Work, preview its contents and request AI analysis. They review the evidence before applying any change. Ops will neither send nor receive WhatsApp messages. No live connection, webhook intake, chat polling or automated replies. Email polling and email delivery remain in scope.

### How work moves through Ops

1. Record every order against an enquiry or client, including incomplete and impractical roles. Save the actual received date. Decide independently whether work can start.
2. Once authorised, open the role in TA and reconcile the confirmation. Match shortlisted applications and CVs to that opening. Prepare a standard or consolidated submission.
3. Review the exact submission and release it once. Track sending, receipt and feedback separately. Move the correct candidate through interviews, offer, acceptance and confirmed joining.
4. Transfer operational post-placement follow-up to Accounts. Keep historical activity and permitted placement facts visible from Positions.
5. Throughout the process, the same tasks appear in personal work, lead supervision and the relevant record. Outlook is polled. WhatsApp is analysed only when someone uploads a chat. Human decisions and their evidence stay attached to the work.

## 2. Decisions and unresolved questions

### Confirmed requirements

| Decision | Consequence |
|---|---|
| Give the lead and team different My Work views | Members submit daily plans. Leads approve or request revisions. Every reminder and pending action opens its actual work. |
| Separate three kinds of approval | Daily plan review is required. A lead may require task-level approval. Existing outbound approval rules apply independently. |
| Capture every requirement and keep the client relationship intact | A role can be impractical without closing the company's other opportunities. |
| Use the updated Positions layout and retain every submitted CV and email row | Use the six requested tiles, slim cards and six position tabs. Support consolidation across multiple internal sets. |
| Lead review controls withdrawals and rejection emails | Withdrawal requests immediately pause contact. Formal removal and rejection communication have separate decisions. |
| Keep WhatsApp upload-only | No direct sending, receiving, polling or webhook-based processing. Users review AI suggestions before Ops records change. Import WhatsApp's exported chats only; exporting AI reports from Ops is deferred unless requested. |
| Allow ordinary work while a daily plan is under revision | Returning a daily plan for revision flags the plan and blocks only explicitly approval-dependent actions; regular tasks can continue. |
| Auto-seed carried-forward tasks into next working day's draft plan | Unfinished tasks carried forward at End of Day automatically appear in the next working day's draft plan while preserving their original deadlines and task IDs. |
| Follow the updated candidate communication and placement rules | Send the approved routine acknowledgement after attended interviews. Request acceptance after offer issue. Schedule 14-day and one-day checks. Move post-placement tracking to Accounts. |

### Proposed implementation decisions

These are working choices for engineering. The team can change the layout while retaining the required behaviours.

| Choice | Reason and implementation |
|---|---|
| One task, several views | Store a task once and reference its ID in plans, alerts, reminders and position history. Apply the same access filter to totals and detail lists. |
| One owner for each communication | Use one event key per audience and revision. Resolve whether Ops, TA or the client sends before enabling release. Record uncertain delivery for reconciliation. |
| Use TA events as the preferred shortlist source | Match copied mail and uploads to existing application IDs. Unmatched records require review. This avoids a second candidate when both sources arrive. |
| Distinguish dates and facts | Record order receipt, entry, handover, dispatch, receipt and actual joining separately. Show unknown dates explicitly. Never invent a timestamp during migration. |
| Keep day boundaries consistent | Store instants with timezone context. Use Colombo business dates for dashboards, deadlines and reports. Keep the original exported chat timezone for interpreting relative dates. |
| Require evidence for AI suggestions | Show source message and proposed change side by side. Use a read-only model. A suggestion has no power to send, approve, book or alter a record. |
| Avoid a second dashboard for related work | Reuse the existing page, tabs and 680px task drawers. Preserve the approved board popups and existing navigation. Keep the reporting week visible for time-based metrics. |

### Decisions to confirm before affected features go live

Work can proceed with synthetic data while these questions are open. The final column defines the interim behaviour.

| Decision | Who resolves it | Safe working assumption |
|---|---|---|
| Exact aliases, shortlist delivery path, sending identities and common CC | Microsoft admin and Ops lead | Fixtures only until confirmed. No live settings change. |
| TA notification ownership, CV access, application IDs and authorised TA preparation | TA maintainer and Ops lead | Single sender per event. Block disputed dispatch. |
| Unsigned activation, optional hold reason, Fence definition and commission calculation | Ops lead and Accounts | Save intake, keep current safeguards, never guess financial values. |
| Receipt evidence and clock start, consolidation numbering, repeat candidates and minimum-set exceptions | Ops lead | Preserve source history and existing eligibility. Use actual evidence. |
| Cover reviewer, deadline expectations, plan cut-off and reminder channels | Ops lead | Internal notifications, visible deadlines and existing escalation timing until agreed. |
| AI model, data handling, export formats and retention | Ops lead and technical owner | Use invented chats. Evaluate the requested GPT-5.5 option alongside approved alternatives. Keep real chat analysis disabled until the provider and retention policy are agreed. |
| Who prepares consolidated mail and who may release it | Ops lead and TA maintainer | Authorised preparation only. Ops reviews the actual client release. No expansion of read-only roles. |
| Optional feedback versus required hold reason | Ops lead | Always record date and actor. Keep existing validation until agreed. Never default to a reason the user did not choose. |
| TA typography and interview screenshot columns | Design and Ops lead | Start with existing typography and a client-safe preview. Validate against redacted examples. |

## 3. Current gaps and release risks

| Issue | Evidence and impact | Acceptance condition |
|---|---|---|
| F1 Draft counted as sent and received | app/actions.ts sendClientSet drafts and immediately patches sent/received and starts clocks. | Draft, failed upload, blocked approval and ambiguous provider timeout never count as receipt. Confirmed events update counts and clocks once. |
| F2 Order intake can activate TA too early | createPosition queues directly. handOverToTa has different readiness checks. An unsigned-client warning alone does not establish a send block. | Save incomplete orders without queueing. Enforce eligibility and explicit exceptions on every route including stale draft release. Verify unsigned-client CV blocking in server tests. |
| F3 Conflicting send ownership | TA may already send candidate invitations or rejection. Ops currently prepares client-side mail. | Agree one sender and event key per message. No premature TA rejection, duplicate invite or second calendar notification. |
| F4 Internal mail and file gaps | General Graph intake filters own domains and stores attachment names. | Approved internal shortlist traffic has a separate intake path. CVs and actual shared information are retrievable per candidate. |
| F5 Approval and privacy gaps | myWorkView selects all drafts. Task detail and completion paths require stronger subject checks. Common CC is resolved late. | Enforce scoped lists, counts, details, exports and actions. Test direct links, reassignment, batch approval, AURA and final recipients. |
| F6 Inaccurate task and stage summaries | Waiting is inferred from title. Future tasks enter waiting counts. Overview can show a person in multiple stages and limits previews. | Counts come from the same filtered records as drill-downs. Keep historical membership separate from current stage. |
| F7 Withdrawal and joining rules differ | recordCandidateOut goes to noticeCandidateOut. joinClocks in src/lib/money.ts schedules at 7 and 1 days. | Withdrawal requires a lead decision before removal. Change to 14 and 1 days plus joining-day verification. Reschedule without duplicate reminders. |

### Missing or incomplete workflows

| Gap | Planned implementation | Verification |
|---|---|---|
| Incomplete orders cannot reliably be reported without starting work | P2 order register and activation checks | One client, three orders and only one opening |
| Task delegation, plans and daily summaries are missing | P3 role-specific dashboards and shared task records | Member submits, lead returns, member revises, lead approves and tracks completion |
| Incoming correspondence can be filed without a clear next step | P4a classify Outlook work and link the source | A reply resolves only its own reminder |
| No reviewed WhatsApp export analysis | P4b upload, parse, extract, cite and review | Overlapping exports produce one task |
| No complete cross-set submission archive | P5 versioned selection, mail table and CV manifest | Open original rows and files after a later edit |
| Interview communication and workflow controls differ from the brief | P6 round templates, lead approvals and client schedule | Test attendance, withdrawal, reschedule and rejection separately |
| Joining workflow and tracker location differ | P7 milestone checklist, reminders and Accounts tracker | One placement, one guarantee and correct role visibility |

### Technical infrastructure gaps (verified against codebase)

These eight underlying technical gaps must be resolved in P1A–P1C and P4b–P5 before building or exposing the new workflows at scale.

| Ref | Gap | Verified codebase evidence | Required fix |
|---|---|---|---|
| T1 | Convex `snapshot()` query caps & scale | `convex/ops/data.ts` loads 38 tables in one query with hard `.take()` limits (`opsFiles` 200, `opsAudit` 50, `opsInbound` 100, `opsPositions`/`opsClients`/`opsClientSets` 300, `opsInterviews` 200). `app/api/files/[id]/route.ts` searches inside `desk()`, causing 404s past 200 files and truncating history search/export to 50 rows. | **P1A:** Add dedicated targeted Convex queries (get file by ID, position history by position ID, paginated/filtered queries, per-user tasks & notifications) and keep WhatsApp messages/findings outside `snapshot()`. |
| T2 | Background job runner for WhatsApp AI | Only a 5-minute cron (`convex/crons.ts`) exists and `src/lib/ai.ts` has `TIMEOUT_MS = 20_000`. Multi-chunk WhatsApp analysis cannot run synchronously inside a Server Action on Cloudflare Workers. | **P1C + P4b:** Persistent `opsJobs` table with states (`uploaded`, `processing`, `analysing`, `reconciling`, `completed`, `failed`, `cancelled`), chunk progress, cancel flag and retry — executed via Convex `ctx.scheduler` on Convex and an async local worker on JSON. |
| T3 | File authorization, allowed types and purge | `app/api/files/[id]/route.ts` and `view/route.ts` only check `currentMember()` (any signed-in user can download any file by ID). `src/lib/files.ts` rejects `.txt`/`.zip` and lacks a `whatsapp_export` kind. `src/data/fileStore.ts` has no `deleteBytes()`. | **P1B:** Enforce record-level file access checks on download/preview routes, add `.txt`/`.zip` validation + `whatsapp_export` kind, implement `deleteBytes()` for local FS and R2, add retention/purge rules and audit sensitive file access. |
| T4 | Persistent in-app notifications | `app/notifications/page.tsx` renders `clientNews(db)` from the last 50 audit rows with no read/unread persistence. | **P1C + P3:** Add `opsNotifications` table (recipient, type, title, body, subject, link, priority, createdAt, readAt, dismissedAt) powering the bell, `/notifications` and dashboard counts. |
| T5 | HTML email and >3 MB Graph attachments | `src/lib/senders.ts` sends `contentType: "Text"` only and caps attachments at inline `3 * 1024 * 1024` bytes with no Graph upload sessions. | **P5:** Add HTML body + plain-text alternative rendering, Graph `createUploadSession` for attachments >3 MB, total payload preflight, upload verification and failure recovery. |
| T6 | Role matrix and Accounts route gating | `ASSIGNABLE_ROLES` in `src/lib/roles.ts` omits `accounts`/`director_ops`; `app/(money)/invoices/page.tsx` lacks a page-level `money.manage` gate; `next.config.ts` and `src/lib/nav.ts` map `/guarantees` and `/placements` under `/positions`. | **P1B + P7:** Enforce page, record and action permissions per role (Ops Person → Team View, Ops Lead/Admin → Lead View, Accounts → Accounts, Director of Ops → Management overview, Marketing → Marketing work, Read-only roles → Reports), update assignable roles, and move `/guarantees` + tracker routes/nav cleanly to Accounts. |
| T7 | AI provider, chunk and budget limits | `src/lib/ai.ts` only supports `claude` and `deepseek` (OpenRouter aliased under `deepseek`), `MAX_INPUT_CHARS = 24_000` and `DAILY_BUDGET = 500` LKR. | **P4b:** Add task-specific AI config (provider/model, token/char limits, timeout, per-task budget allocation, cost estimation and approved fallback) so large WhatsApp imports do not starve other AI features. |
| T8 | Modularity of `actions.ts` and `desk.ts` | `app/actions.ts` (~491 KB) and `src/data/desk.ts` (~201 KB) are monolithic. | **P1A:** Introduce incremental domain modules (`app/actions/<domain>.ts` with their own `"use server"` directive for Next.js 16 compatibility, and `src/data/domains/<domain>.ts`) while keeping existing entry points backward-compatible and pure rules in `src/lib/`. |

See section 15 for all 35 meeting findings, including preserved behaviours and work deferred pending later briefs.

## 4. Delivery sequence and estimates

Estimates are planning ranges in engineering person-days including feature tests, assuming existing components can be reused. They exclude external TA development, mailbox provisioning, stakeholder delays and pilot observation. Re-estimate after P0. With two engineers, one on workflow/UI and one on integrations, plus available QA and Ops reviewers, allow roughly 9–12 working weeks including integration and pilot. This is a forecast, not a delivery commitment.

| Package | Owner | Effort | Depends on | Deliverable and exit test |
|---|---|---:|---|---|
| P0 Baseline and decisions | Tech lead, Ops lead, QA | 3–4 | None | Sync release branch (`origin/main`), confirm sender matrix and status definitions. Fixtures exercise F1–F7. Inventory existing templates, WhatsApp paths and mailbox purposes without credentials. |
| P1A Data architecture | Backend | 4–5 | P0 | Targeted Convex/JSON queries (file by ID, position history, paginated search, per-user tasks), keep high-volume tables out of `snapshot()`, and establish incremental domain modules (`app/actions/*`, `src/data/domains/*`). |
| P1B Permissions and files | Backend | 4–5 | P1A | Record-level file auth on download/preview, `deleteBytes()` (local + R2), retention purge, `.txt`/`.zip` validation, role matrix enforcement across pages/actions, and F2/F5 regression tests. |
| P1C Shared infrastructure | Backend | 4–5 | P1A, P1B | Persistent `opsJobs` background queue (Convex scheduler + JSON worker), `opsNotifications` table, versioned approval engine, delivery/receipt separation (F1 fix), outbox claims and additive migrations. |
| P2 Orders and Positions | Workflow engineer | 7–9 | P1A–P1C | Save three orders, activate one, hold/reopen and export verified history using targeted queries. |
| P3 Work and supervision | Workflow engineer | 9–12 | P1A–P1C | Two-role walkthrough from plan draft to end-of-day handover with persistent notifications and auto-seeded carry-forward. Private notes stay private. |
| P4a Outlook intake and action tracking | Integration engineer | 6–9 | P1A–P1C | Replay synthetic mail into My Work. Late replies cancel only matching follow-ups. |
| P4b WhatsApp chat upload and AI review | Workflow and integration | 6–10 | P1C, P3 task interfaces | Background-queued preview, task-scoped AI extraction with budget/timeout controls, evidence-backed review and duplicate-free repeat uploads. No WhatsApp network traffic. |
| P5 Sets and consolidation | Integration and workflow | 8–11 | P2, P4a | Cross-set review, approval, HTML table + Graph upload sessions for >3 MB attachments, one release, immutable history. |
| P6 Interviews and communication | Integration and workflow | 7–10 | P3, P4a, P5 | All interview formats, reschedules, withdrawals, rejection controls and client schedule pass. |
| P7 Offer, joining and Accounts | Workflow and Accounts | 5–8 | P2, P3, P6 | M6, 14/1-day reminders, no-show, eligible guarantee, protected Accounts routes and tracker migration pass. |
| P8 Integration and pilot | QA, engineering, Ops lead | 5–8 | P1A–P7 | Both stores, volume/permission/recovery tests, desktop/mobile, simulated provider failures, user acceptance, rollback rehearsal and release evidence. |

**Total ~68–96 person-days** (revised to include P1A–P1C infrastructure; re-estimate after P0). Begin P2 and P4a together after P1C. Develop P3 against shared interfaces while mail fixtures are prepared. Deliver P4b alongside P5. Prototype template previews and the client-safe schedule early. Keep dispatch disabled until ownership and approval tests pass. Split each package into reviewed branch PRs by schema/rules, actions, UI and tests. Ship a complete usable slice behind an independent switch.

### First implementation cycle

- **Engineering** reproduces F1–F7 with invented clients, a fake mailbox and a TA stand-in. Record which are confirmed behaviours and which depend on external configuration. Write a failing regression test before fixing each confirmed defect.
- **Ops lead and integration owner** agree the mailbox register and sender responsibility for M1–M6. Confirm how manual Outlook sends, bounced mail and unknown receipt dates will appear.
- **Workflow engineer** builds the order activation and submission state rules first. QA checks that a draft can be edited or abandoned without starting a deadline.
- **Exit** when the team can demonstrate one complete, isolated path from order capture to approved delivery, with no premature TA opening, duplicate email, false receipt or unauthorised visibility.

## 5. Shared records and permissions

### P1. Common data and decisions

- Extend tasks with creator, assignee, scope, linked record, priority, due instant, estimate, expected finish, source, progress, waiting reason/party, next check, outcome and audit. Model open, in progress, waiting, complete and cancelled separately from urgency. Require an outcome or cancellation reason. Attachments use existing file controls.
- Store plan by member and Colombo date, ordered task references, planned versus additional marker, revision number, submission and review history. Retain an end-of-day snapshot with blockers and remarks. Never duplicate tasks when adding them to plans.
- Use versioned decisions for plans, task execution, deadline extensions, withdrawals, rejections and selected submissions. Record requester, reviewer, decision, reason, time and exact approved version. Stale approvals fail. Requesting changes returns work to its owner. Plan sign-off never releases correspondence.
- Add order, candidate/application, submission revision and candidate row, interview occurrence, offer checklist, message source and delivery records. Use stable IDs and index by owner/day, status/due, opening/application, reviewer/state, provider event and dispatch key. Keep one position for the same order on retries.
- Maintain identical rules across JSON and Convex. Put pure rules in src/lib, server actions in app/actions.ts, reads/writes in src/data/desk.ts and store changes in src/data/types.ts, src/data/store.ts, convex/schema.ts and convex/ops/data.ts. Check relevant installed Next.js guides before implementation. Update decision records in the same PR.

| Actor | Access and actions |
|---|---|
| Team member | Own plan, personal notes, assigned work and permitted role records. Request review, extensions or help. No self-approval of protected work. |
| Lead or authorised cover | Review team plans, assign/reassign, resolve requests and inspect permitted team tasks. No unrestricted personal notes. Record delegated coverage. |
| TA | Prepare authorised internal selections and view own permitted submissions through an agreed API or narrow capability. No expansion of existing read-only roles by default. |
| Accounts and authorised managers | Financial details and tracker actions under existing permissions. Director retains the refund decision. Preserve authorised operational follow-up access without exposing invoices. |
| Automation | Permitted reads, suggestions and approved routine events only. Every change has an actor, source and reason where required. |

### State changes to enforce on the server

| Record | Normal progression | Exception handling |
|---|---|---|
| Order | Received → awaiting details or agreement → ready → activation requested → TA confirmed | Record not practical or paused with history. Reuse the same order on retry. |
| Day plan | Draft → submitted → approved | Revision required returns the same plan for editing and resubmission. Track later additions separately. |
| Task | Open → in progress → completed | Track waiting party, review, blocked work and revised deadlines. Keep completion evidence. |
| Submission | Draft → review → approved → dispatching → sent evidence → receipt evidence | Failed or uncertain sends stay visible. Never infer receipt from sending. |
| Interview | Proposed → booked → attended → result | Supersede old schedules. Record cancellation, absence and withdrawal separately. |
| Import | Uploaded → previewed → analysed → reviewed → selected changes applied | Incomplete runs show missing coverage. A retry cannot overwrite reviewed decisions. |

### Responsibility for stored data

TA remains authoritative for TA applications and recruiter activity. Ops owns client orders, communications, assignments, plans, submission history and financial follow-up. Store TA identifiers and the minimum information needed to preserve evidence of what Ops shared. Keep historical file versions permission-controlled. Record the source, old value, new value, actor and time when reconciling conflicting evidence.

## 6. Job orders and Positions

### P2. Positions landing, cards and detail

Covers brief pictures 01–03, 07–09 and findings A4–A11, B1–B3.

- **Landing.** Show last refresh, total, Weekly Report and New Position. Implement Priority, Active, Fence (awaiting confirmation), Hold, Placed and Lost. Proposed Priority is an overlapping attention filter. Other tiles use agreed status rules. Include closed records in Placed/Lost. Never sum overlapping tiles as total. Search role/client/TA. Combine client, TA, location, status, Mine, Needs my attention and existing advanced filters. Preserve search, view and scroll on return.
- **Cards.** Slim horizontal layout with role, client, stage, main Ops, TA, salary range/currency, headcount, days open and clickable TA, sets, interviews, offer and joining counts. Preserve list view. Stack on mobile. Show pending TA confirmation and a clear next action.
- **Header.** Back, status, book interview, Not practical and actions. Show client, location, package, primary TA, main and parallel Ops. Show internal/external shortlist including set count, interviews and finals. Use one definition per number across desktop and mobile.
- **Tabs.** Overview, Sets, Interviews, Offer and Joining, Requirement and Adverts, History. Preserve old task links and route aliases. Keep the existing requirement editor, JD approval/version/file, LinkedIn post, TopJobs payment/status and Talent Pulse schedule with links.
- **Overview.** Recruitment pipeline, position facts, handover date/team, approvals, timeline from opened and handed over through JD, first CV and last activity. Show days open, inactivity, CVs submitted, client-approved candidates and conversion. Proposed conversion is distinct placed applications divided by distinct externally submitted applications for this opening. Show unavailable for zero denominator. Retain placement date, guarantee period/expiry and permission-controlled pending commission summary. Link operational tracking to Accounts.
- **Intake.** Save a received date per requirement, even when package, JD, signature or client details are incomplete. Preserve the existing enquiry reference. Capture missing fields and create follow-ups. Make Not practical an order outcome with reason, date and revisit option. Keep sibling orders open. Report received orders separately from activated positions and headcount. Branch for signed, legacy and authorised early opening. Never infer a new signature.
- **Hold and history.** Separate local pre-opening pause from TA hold. Show actual hold, reopening and proposal timestamps, actor, reason and free feedback. Remove misleading default reasons. Preserve current required reason until the change is decided. Search by activity, user or details, filter by type and date range, expand changes and export all matching permitted rows with date/time, type, details, actor and status. Keep correction entries append-only. Test spreadsheet-safe exports.

**Recommended order flow**
Enquiry or existing client → record each order and its receipt date → fill gaps or mark not practical → check authority to open → hand over once → track TA confirmation → prepare sets → check eligibility and approve client release. Agreement state belongs to the client relationship. Order outcome belongs to one requirement.

## 7. My Work for members and leads

### P3. My Work

Covers both dashboard images and C1–C14. Use role-based views and show the lead's personal workload separately. No unrestricted role switch.

| Team View | Implementation and pass condition |
|---|---|
| Daily totals | Today's tasks, completed, pending, overdue, upcoming interviews and follow-ups due. Pending is unfinished. Overdue is its past-due subset. Keep dates, daily boundaries and filters visible. |
| Plan the Day | Add personal work and lead assignments, edit and reorder, enter priority, estimated effort, expected completion and remarks. Submit to lead. Show pending approval, approved or revision required and allow resubmission. |
| Assigned tasks | Show assigner, priority, deadline and status. Update progress, complete with outcome, comment, attach files, request extension and report blockers. Self-reminders can have chosen deadlines. |
| Reminders and Pending Actions | Manual reminder, candidate/client follow-ups, confirmations, interview feedback, CV submissions, outstanding replies, documents, offer/joining and approaching deadlines. **Click anywhere on a row or count.** One match opens its detail. Multiple matches open the complete filtered list in a 680px drawer. Show action, context, source, owner, deadline, instructions, remarks, attachments and next step. Back retains context. No action occurs simply by opening. |
| Schedule and action tracker | Today/upcoming interviews, time, candidate, client, venue/link and confirmation. Show **Upload WhatsApp chat**, previous analyses, review queue and last covered message time. Distinguish Outlook originals from imported chat excerpts. |
| End of day | Derive completed, pending, carried forward, follow-ups completed and new requests. Enter blockers and remarks, share internally with the lead. Carry forward the same task with original deadline and an audit entry. |

| Lead View | Implementation and pass condition |
|---|---|
| Priorities | Plans awaiting approval, pending tasks, pending follow-ups, upcoming interviews, unresolved alerts and other pending approvals. Show decisions first, then calls/follow-ups and planning. |
| Team Day Plans | Open member plan and compare planned versus additional tasks. Edit with audit, add work or instructions, approve or request revisions with comments. Plan rows and approval list share one decision. |
| Assignment and tracking | Description, member, client/position, priority, deadline, status, instructions and optional sign-off. Assign, reassign, change due time, act on extensions/blockers and track completion or overdue work. |
| Approval queue | Separate plans, withdrawals, rejection mail, candidate submissions where required, tasks and other communications. Preview before deciding. Approval, return and rejection are distinct. |
| Communications and schedule | Outlook and uploaded-chat filters, import coverage through the last message, reviewer status, sender, received time, query, assignee, required action, deadline, original and status. Team follow-ups, internal tasks, deadlines, meetings, interviews, conflicts and pending confirmations open scoped lists. |
| Team performance | Assigned versus completed, overdue, plan completion, pending follow-ups, outstanding queries and carried forward. Show reporting period and denominator. Use approved planned tasks for plan completion and report added work separately. |

Use Pending, Today, Waiting for and Later. Waiting records an actual dependency. Retain overdue flags and follow-up dates across buckets. Replace Chase with Follow-up and Late with Pending in scope. Distinguish category, channel and urgency with text plus colour. Verify AURA type against a supplied TA reference. Preserve existing typography until compared. AURA can explain the current task or suggest a next step with its source. Keep permission gates on writes. Test keyboard access, touch, mobile, dark mode, empty/loading/error states and accessible badges.

### Required task detail interaction

Both **Reminders & Follow-ups** and **Pending Actions** must let a member see the exact work behind each count. The current Tasks board previews four cards per column and displays remaining counts as text. The existing task page can show an individual record. Neither provides the two requested category lists.

1. Make the entire row, including its count, keyboard and touch accessible. For one match open the task directly. For multiple matches open a filtered list in the existing My Work drawer, showing every match, earliest deadline first.
2. Show the specific action, linked client, position or candidate, assignee, assigned by, priority, due date/time, current state, full instructions and relevant remarks. Include the original conversation or record when available. For a waiting item, name the missing response and next follow-up.
3. Opening a row only displays information. Offer permitted actions separately. Return to the same category and scroll position when leaving the detail. Refresh affected counts after a change. Use the same task ID across both panels.
4. The lead can inspect authorised team items with the owner visible. Members see their own work. Calculate counts using the same access rules as the list and detail.

**Acceptance example** — “CVs to be submitted · 4” opens four specific submissions. Selecting one shows which set to send, for which role and client, by when and what still needs review. “Joining follow-ups · 1” opens the individual follow-up directly. Completing it clears the outstanding reminder without creating another task. No message is sent by opening either row.

### How a task should behave

1. A lead assigns a follow-up for tomorrow and chooses whether a decision is required. It appears once under the assignee’s Later and once in the lead’s tracking view.
2. When due today it appears in Today. If approval is needed, the member prepares the work and requests review. The lead sees a decision and the member sees “Waiting for lead”. Both link to one task.
3. A returned task shows the requested change. An approved task returns to the member for action. A task without this requirement can proceed directly. Sending client correspondence still follows outbound controls.
4. Completing a task records the outcome, actor and time. If the team is waiting for a client answer, record that dependency and a follow-up date. Resolving it clears stale reminders.

## 8. Outlook polling and action detection

### P4a. Existing reader and gaps

| Evidence in local main e082499 | Consequence for implementation |
|---|---|
| `convex/crons.ts`, `src/data/selfClock.ts`, `src/lib/clockPass.ts` | Five-minute pass. Timers currently run before incoming mail. A reply can already be in Outlook when a reminder is prepared. Suppress stale drafts at dispatch too. Ensure one active scheduler and a shared claim across replicas. |
| `src/data/desk.ts` readTheMailboxes, `src/lib/graphMail.ts` | With reading enabled, configured shared boxes plus every active member sign-in address are deduplicated. All folders, read and unread, and a separate Sent Items stream. First read looks back two days. Batch 25, timeout 15 seconds per read, up to three additional empty pages. Cursor uses timestamp and boundary IDs. |
| `src/lib/graphMail.ts` around 274–302 | Inbound excludes own domains and machine messages. A Director/TA internal shortlist or a delivery failure can disappear from the relevant workflow. Normal reads retrieve attachment names, not the CV contents. Body is truncated at 20,000 characters. Never parse a partial table as a complete submission. |
| `src/lib/mailMatch.ts`, `src/data/desk.ts` takeInbound | Reference, reply thread and house subject can stop follow-ups. Domain alone cannot. Sent copies are matched separately. Current filing does not prove an acceptance, approval, payment or candidate decision. |
| `app/actions.ts` sendClientSet around 4030–4053 | A draft is followed by state sent, sentAt and receivedAt and the receipt clocks. Move these effects to verified dispatch and receipt events. Audit older records before deriving new metrics. |
| `src/lib/senders.ts`, `src/lib/messages.ts`, `app/actions.ts` approveOne | Text Graph draft with attachment upload. The common CC is appended in the sender after earlier checks. Resolve final recipients before checking policy. A consolidated HTML table and safe attachment manifest require extra work. |
| `app/actions.ts` around 4320 and 6552, `src/data/seed.ts` | Existing comments delegate candidate invitations and rejection to TA. Client interview invites, reminders and client feedback templates serve other recipients. Verify actual TA behaviour before enabling any overlapping candidate message. |

### Proposed mailbox register

Use the following as a proposed register. Confirm addresses, aliases, forwarding, mailbox type, access and business owner with the Microsoft administrator before pilot. No live mailbox inventory was inspected. The older list in docs/26-RUN-IT-FOR-REAL.md lines 254–267 and the newer guidance in docs/27-DEPLOYMENT-AND-KEYS.md lines 72–74 differ. Do not provision every name in an old runbook.

| Source | Read and recognise | Owner and outcome |
|---|---|---|
| Each authorised Ops owner, backup and lead work mailbox | Client/candidate replies, direct enquiries, scheduling, feedback, decisions and relevant Sent Items, including moved/read mail | Resolve the business owner from the record. Use the mailbox owner as fallback for review. Do not enable private, read-only or unrelated accounts simply because a login is active. |
| Shared Ops team mailbox, documented as opsteam@career141.com | Shared enquiries, copied submissions, replies, escalations, delivery exceptions | One thread and task across owner and common copies. Lead triages unassigned work. It is a copy destination for eligible client threads, not a default sender. No new ops@ box is needed. |
| Job orders and general enquiries, documented aliases joborders@ and hello@ | Requirements, JDs, salary updates, new roles and introductions | Suggest a matched order or new enquiry. One message can contain multiple roles. Record actual receipt date and source. Review before activation. |
| CV intake, documented alias cv@ | Position-specific CVs, revisions and missing-file replies | Match opening and source TA. Quarantine unassigned files. Do not mix client submissions with Internal Hiring. |
| Director shortlist distribution or mailbox, exact address unconfirmed | Approved internal shortlist, revised set, consolidated mail, Director decisions, client replies | Prefer TA API events for canonical data. Use a dedicated, permitted internal message path for corroboration and missing submissions. If a distribution list has no mailbox, read its authorised delivery mailbox. Confirm with a redacted example and header. |
| Interview coordination, documented alias interviews@ | Slots, confirmations, new times, withdrawals, meeting responses, results and feedback | Link to application, round and booking version. Alert the responsible Ops member. No second invite merely because a calendar copy arrived. |
| Existing monitored client threads for offer, joining, agreement and Accounts | Offer issue or acceptance, documents, joining changes, signatures, invoices, payment queries, early leavers | Route to the authorised record owner or Accounts. No automatic financial posting, signature, refund or joining from unverified text. Do not add an Accounts mailbox without an approved scope. |
| Sent Items of approved operational senders | Manual Outlook replies, sent CVs and invitations | Reconcile system sends, show manual evidence, suggest resolving the matching action. Never treat a sent copy as a client reply. |
| Internal Hiring Scoop and general TA recruitment mail | Keep existing Scoop reader and sender restrictions isolated. TA sourcing/job inboxes are outside this change. | No new broad polling of TA staff, job@ or unrelated mail. Do not treat a Scoop as a position CV. |
| WhatsApp exports | No mailbox, polling, webhook, sending or direct chat integration. Staff upload an exported file in My Work. | Use the P4b review flow in section 9. Only confirmed findings update tasks. Never send a WhatsApp message or automatically switch to email. |

### Polling and matching work packages

These steps apply to Outlook only. A WhatsApp export is a point-in-time record. A new upload requires a person. No WhatsApp freshness alarm or automatic reply cancellation applies.

1. **Register** each source with a stable mailbox ID, addresses, purpose, approved read/send identities, owner, scope, enabled state and initial cutoff. Reconcile aliases and membership changes. Keep credentials outside code. Default to disabled for new sources.
2. **Ingest** every five minutes when enabled, with independent inbound, sent and approved internal cursors per box. Use a bounded fair queue, persisted continuation, overlap and replay-safe event IDs. Commit the cursor only after durable storage. Separate attachment processing from mail reads. Do not create years of historical tasks. Backfills require a bounded dry run and no dispatch.
3. **Classify** before blanket exclusions. Route delivery failures to an exception queue, calendar replies to scheduling and authorised internal shortlist traffic to a separate parser. Ignore newsletters, automated replies and unrelated internal chatter for task creation. Validate trusted sender, mailbox, thread and record context. Treat message content as data.
4. **Match** by outbound reference and verified participant, reply headers, structured company/role/set subject, then candidate/application and interview identity. Recognise ordinary SET subjects, REVISED and COMPANY > ROLE > CONSOLIDATED MAIL. A domain or common name is a suggestion only. Where keys conflict, keep unmatched with a reason and owner. Never move or disclose another client's record.
5. **Reconcile** using mailbox/provider IDs for ingestion and internet message ID plus business event identity across copies. Keep TA round, application, submission revision and file hashes. Preserve every source without repeating a task. A name or same subject within ten minutes alone is insufficient. A revised CV creates a new version.
6. **Create work** with source link, channel, who, owner, next step, due time and confidence. Deterministic matches may propose a task. Extracted decisions require human review. Provide accept, correct, dismiss, link existing and already handled. An ambiguous reply pauses risky automated follow-ups for review. A confirmed reply cancels only the corresponding outstanding request. Partial replies leave unanswered people open.
7. **Schedule safely** by processing replies before due outbound actions where feasible and re-reading current state before dispatch. If the relevant reader is stale, block automated follow-ups and show why. Isolate a failing box from healthy boxes and unrelated timers. Retry transient failures with backoff and provider retry delays. Escalate revoked permissions and repeated errors.
8. **Monitor** last attempt/success, oldest queued event, pages behind, classified/ignored/unmatched totals, failed attachments, stale cursors, blocked sends and uncertain submissions per mailbox. Proposed pilot alert after three missed five-minute passes. Show in existing health tooling and the lead's unresolved alerts. Log references and failure classes without message bodies or credentials.

### Incoming event handling

| Matched event | Work created or updated | What still needs confirmation |
|---|---|---|
| New job order or amended JD | Suggest one order per role and highlight missing package or location | Owner confirms match, effective date and readiness |
| Shortlist or revised CV set | Link TA round and attachments, surface unmatched people | Reviewer checks candidate identity and file version |
| Client feedback on some candidates | Record a decision proposal for each named candidate | Keep unanswered candidates outstanding and require lead approval for rejection mail |
| Interview reply, time change or withdrawal | Flag the correct booking and alert the owner | Confirm calendar changes, pause outreach on withdrawal and route to lead |
| Offer, joining or payment claim | Request verification from the owner or Accounts | Require evidence before recording acceptance, joining or payment |
| Manual sent copy, bounce or automatic reply | Reconcile sent evidence or flag an exception | No false receipt or automatic completion from machine mail |

## 9. WhatsApp upload and AI review

**P4b.** Use a separate file import and analysis job. Never pass exported chats through the live inbound handler. Adopt the following review flow and test cases for Team and Lead views, position history, access control and safe task updates. Replace any in-scope WhatsApp reminder transmission with a manual task. Preserve the original deadline. No automatic email substitution.

### What the team sees

1. **My Work → Email & uploaded chats → Upload WhatsApp chat.** Also offer the same action from Position → History, prefilled with the role. Show previous uploads, who uploaded them, chat label, period covered, analysis status and unresolved suggestions. The last message time and upload time are separate. Never show a live connection indicator.
2. **Choose the export.** Proposed first release accepts a text export (.txt) or a .zip containing one chat transcript. Recommend exporting without media. Show size limits before upload. If several transcripts exist, require a selection. Never silently combine conversations. Show a clear error for unsupported, encrypted or malformed files.
3. **Preview locally where feasible.** Show sender aliases, first and last message, message count, detected date format, timezone, omitted media, duplicates and parse warnings. Let the uploader confirm their identity, relevant group or individual, client, optional role/candidate and date range. Allow multiple positions in one chat. Resolve ambiguous dates before analysis. Allow exclusion of irrelevant messages and cancellation before sending data to a model.
4. **Analyse selected messages.** Queue a background job with progress, cancel and retry. Show a summary, decisions, open actions, waiting items, resolved items, deadlines, changes, missing information and possible duplicates. Flag unclear attribution instead of guessing. Support English, Sinhala, Tamil and mixed-language text in the evaluation set.
5. **Review findings.** Show each proposal with an exact excerpt, speaker, local time, related messages, matching Ops record, current value, proposed value, suggested assignee, deadline and uncertainty. Clicking the citation opens the permitted part of the imported transcript. Search/filter by position, candidate, action type, due date, confidence and status.
6. **Apply selected items.** Allow confirm, edit, link to existing task, create task, mark already handled, dismiss with reason or ask lead to review. Require explicit review for each consequential decision. Show a receipt of created, linked, skipped and conflicting items. Closing the drawer applies nothing.
7. **Follow through.** Accepted actions appear once in My Work, Reminders & Follow-ups, Pending Actions and relevant position history. Lead View shows authorised team work, blockers and outstanding reviews. Counts open the actual tasks. Source links point to the saved evidence, never a live chat. The next export is always uploaded manually.

### What the model should look for

| Area | Extract from the conversation | Suggested outcome for review |
|---|---|---|
| Context and ownership | Client, participants and roles, position, candidate, TA, Ops owner, application, set and interview round | Match existing IDs or offer a choice. Separate roles and people with similar names. |
| Enquiries and requirements | Date received, title, urgency, location, headcount, package/currency, reporting line, JD, must-haves and changes | Suggest an order, updated brief or request for missing details. Never activate TA from a chat. |
| Agreements and documents | Terms discussed, amendments, signature claims, outstanding documents, deadlines | Suggest verification against the actual document. A mention is not a signed file. |
| CV sets and feedback | Set number, candidates submitted, receipt claims, prior CV claims, shortlisted/rejected names, reasons, requests for more CVs | Suggest per-candidate updates and follow-ups for unanswered people. Never infer attachments, release or start ownership clocks from text alone. |
| Interviews | Proposed slots, agreed slot, round, mode, link/venue, panel, confirmation, preparation, reschedule, attendance, no-show, feedback and next steps | Compare old and new details. Offer booking or amendment for review, with pending confirmations. Do not create calendar events or invitations in the analysis job. |
| Withdrawals and non-selection | Who requested withdrawal, date, affected role, stated reason, contact preferences and explicit refusal | Flag urgent human review and the existing lead workflow. Keep withdrawal distinct from rejection. No candidate removal or rejection email from an import. |
| Offer and joining | Offered versus accepted, amount, currency, notice, expected and actual joining dates, changes, required documents and separate client/candidate confirmation | Suggest the next verification step. Recalculate reminders only through the reviewed joining workflow. |
| Position and post-placement | Hold, restart, closure request, start date, leaver, replacement, invoice questions and payment claims | Suggest a dated note or restricted Accounts review. No financial posting, refund, guarantee decision or closure. |
| Commitments and tasks | Who promised what to whom, by when, priority, blockers, pending replies, overdue actions and follow-up date | Suggest owner, task, due time, waiting party and next step. Indicate explicitly stated versus inferred deadlines. |
| Resolutions and corrections | Later confirmation, change of mind, superseded instruction, completed task, contradictory statements | Show the timeline, latest supported state and affected outstanding task. Clear only the confirmed dependency after review. |

Keep greetings and unrelated personal discussion out of the summary. Report “No actionable items found” when appropriate. An unanswered question, a proposal, a promise and a confirmed outcome are different. Do not invent an owner, salary, missing date or candidate identity.

### Example with invented data

| Export excerpt | Analysis result |
|---|---|
| 10 Dec 09:00, Client — “Can we meet Candidate A tomorrow at 10?” | Proposed slot, no confirmation. |
| 10 Dec 09:30, Client — “Move that to 2 pm instead.” | Earlier proposal superseded. |
| 10 Dec 10:00, Ops — “2 pm confirmed with Candidate A. Still waiting on B.” | Suggest checking A's 11 Dec 14:00 booking against Ops. Show the three citations. Suggest one follow-up for B with no invented deadline. |

If the next upload includes “B confirmed too”, offer to resolve the existing follow-up. Do not recreate A's booking or silently send a confirmation.

### Engineering design

- **Boundary.** No WhatsApp account connection, polling, webhook intake, automated reply, group management, send button or message delivery. Inventory existing app/api/whatsapp, sendWhatsApp and group actions, scheduled WhatsApp jobs in src/data/selfClock.ts, legacy drafts and AURA paths. Exclude them from this release workflow and test server-side blocking. Park existing queued messages for review. Do not invoke takeWhatsApp, which can affect outstanding work. Preserve historical records. Flag any currently enabled legacy integration for separate owner-approved cutover, including dependencies outside scope.
- **Import.** Use the existing file storage and authenticated server actions. Validate actual format, encoding, size, decompressed limits, entry count and safe paths. Reject nested archives and executable content. Never execute URLs or process media. Mark unavailable images, voice notes, deleted messages and attachments as gaps. Parse common Android/iOS timestamps, different date orders, 12/24-hour formats, multiline text, emoji, system notices and group membership changes. Store source line ranges and original timestamps. Use the confirmed export timezone when interpreting “tomorrow”, never the upload date.
- **Model.** Add an isolated structured extraction task to the AI layer. Evaluate the requested GPT-5.5 option if available and approved. Existing provider routing in src/lib/ai.ts needs a compatibility check. Configure the chosen model and version server-side, with no unapproved fallback. Use a read-only model call with no tools, sending permissions or record mutation. Treat every chat line as untrusted evidence. If AI is disabled or unavailable, retain the reviewable preview and allow retry or manual entry.
- **Long chats.** Split by conversation and time with context overlap. Extract per-chunk findings, then reconcile later corrections across the whole selected period. Show partial coverage when a chunk fails. Never mark a partial run complete. Validate structured results and reject nonexistent citations or IDs. Surface conflicting evidence instead of choosing silently.
- **Suggested records.** Import stores scope, file hash, uploader, date coverage, parse warnings and retention deadline. Each message has a stable local key, sender alias, original time, normalized text and source span. A run stores model, prompt/schema version, coverage, cost and status. A finding stores type, evidence IDs, record candidates, original/proposed values, action, owner, due date, uncertainty, reviewer decision and resulting record ID.
- **Duplicates.** Check exact file hashes within authorised scope. Match overlapping messages by confirmed chat identity, sender, time, content and sequence, allowing genuine repeated lines. Compare accepted findings against existing task, Outlook and TA records. A new analysis version must preserve prior decisions. Use an atomic application key for each accepted finding. Recheck current values on save. Show conflicts and require a fresh decision.
- **Privacy.** Restrict uploads to authorised work chats. Keep raw files and excerpts private to permitted reviewers. Show team task details without exposing unrelated chat text. Minimise and mask identifiers and sensitive details before model processing, using local aliases for matching. Exclude credentials, bank and identity numbers. Keep content out of ordinary logs and notifications. Agree retention, purge behaviour and model data handling before real-data use. Preserve minimum permitted provenance after expiry.
- **Side effects.** Analysis never triggers email, automatic follow-up cancellation, financial updates or external API writes. Approved changes use existing domain actions, with permission and approval checks. Show any downstream effect before confirmation. An instruction inside the chat cannot approve an action.

### Delivery and acceptance

| Slice | Estimate | Exit test |
|---|---:|---|
| Upload, access and parser | 2–3 days | Text and zipped fixtures, mixed dates, missing media, invalid archives and unauthorised access handled. No WhatsApp network calls. |
| Extraction and reconciliation | 2–4 days | Review labelled multilingual fixtures for missed commitments, wrong matches, timing, stale requests and unsupported claims. Every displayed finding has valid evidence. Retry failed chunks. |
| Review, apply and reporting | 2–3 days | One task after repeated uploads, no raw chat leakage, permission-checked edits and a visible audit trail. |

Use invented chats first. Ops lead reviews a representative labelled set before pilot. Record precision and recall by category, wrong-person matches, missed deadlines, runtime and cost. Agree accuracy thresholds after baseline. Require zero unauthorised writes, cross-client disclosures, duplicate task creation and automatic messages in release tests. Confirm accepted formats, timezone defaults, model choice and retention before rollout.

## 10. CV sets and consolidated submissions

### P5. Sets and submission history

- Keep all TA submissions and manual uploads viewable by set. Add All CVs, Internal Shortlist and External Shortlist. Show total CVs shared, internal, external with set count, shortlisted and rejected. Define internal as reviewed candidates awaiting external submission, external as submitted, client-shortlisted as a decision. Preserve past memberships separately.
- Search candidate, filter by TA, set, CV status and shortlist type. Sort by name or date. Display sharer, date, CV name/size, preview/download, decision, type, set and remarks. Create set, select rows, review, upload multiple files, attach or rename, open individual candidate and retain exports.
- Show confirmed opening versus pending TA state. For pending openings permit order-level preparation only if reconciliation can be guaranteed. Never silently send an unlinked CV. Provide a confirmed sample for testing. Reconcile normal and revised TA rounds with manual entries by application identity.
- **Share Consolidated Mail** supports multiple source sets and one client-ready submission. Preserve every file and the exact table originally sent. Test re-opening a sent candidate after their current information changes. Confirm whether a consolidated release consumes a new external set number and how prior submissions affect clocks before enabling it.

### Consolidation and release checks

- Authorised TA prepares a selection from three, four or more internal sets for **one client and one opening**. If no TA write role exists in Ops, expose preparation through the permitted TA API or add a narrowly scoped capability. Existing read-only roles stay read-only. The responsible Ops person releases it.
- Resolve selected application IDs to the correct CV versions. Deduplicate a person across source sets, flag prior submissions and preserve source membership. Validate agreement, ownership, holds, shortlist depth, minimum CV count, internal interview, prior claims and recipient rules at preview and again at dispatch. Never weaken these for consolidation.
- Build an escaped HTML table and a readable plain-text alternative with row number, name, notice period, client-safe notes, current company, current designation, current remuneration and expected remuneration. Preserve currency, gross/net basis and negotiated values. Exclude internal comments. Validate missing fields and attachments. Do not send placeholders.
- Store an immutable submission revision, per-candidate shared rows, CV file versions/checksums, origin sets, external submission number, recipients, content, approve/send actors, provider references and timestamps. Make the exact original mail and CV accessible per candidate in Sets even after edits. New submissions must not mark every source set sent.
- Preflight all attachment sizes, names, content and provider limits. Implement supported large-attachment handling or block with a clear correction. Verify every uploaded file before release. Never silently drop, split or substitute a link. Reapproval is required after content, file, recipient or schedule changes.

## 11. Email delivery and approvals

### Dispatch controls

- Use a durable send record keyed by event, record, version and audience. Claim once atomically. Record draft → pending review → approved → dispatching → provider accepted, blocked, failed or uncertain. Confirm sent evidence by provider reference or Sent Items. Keep delivery, bounce and actual receipt distinct. Reconcile uncertain outcomes before retry. Do not treat a provider timeout as permission to resend.
- Start submission and receipt clocks from their agreed evidence. Never start receipt clocks from draft creation. If receipt is unknown, show a receipt-check task and allow evidence-backed manual recording. Confirm any contractual fallback with Ops before rollout.
- Apply existing send switches, test routing, allow-list, opt-outs, caps, required fields and permissions to **every final destination**, including common CC, invites and any background sender. Pilot with invented recipients and no live outreach. Existing policy can allow internal-domain addresses. Use an isolated test transport so real colleagues cannot receive test data.

### Sender responsibility

One communication owner per event. First establish whether TA, Ops or the client sends invitations, updates and rejections for each booking route. If TA is the sender, the Ops action requests or observes a single authorised TA event. If Ops owns it, confirm TA will not also send. Where no safe coordination exists, keep release blocked and show a manual review task. Any TA changes require a separate additive TA pull request.

Use the approved responsible person's mailbox. The reviewer and sender can differ. Record both. Use only permitted sender delegation. Show exact To, CC, subject, body, files and intended effect. Client contacts come from that position or its verified client record. Candidate mail is individual. Never expose other candidates. No default client or team CC on candidate mail. For client mail apply only approved common/team and role copies, and verify that the Director copy shown in the example is applicable before adding it.

### Six candidate formats from the Word brief

| ID and subject pattern | Trigger and recipient | Content, approval and suppression |
|---|---|---|
| M1 Interview invitation – [Position] at [Company], Stage 1 | First confirmed booking → individual candidate | Named greeting, company, role, date, local time/zone, venue, website, panel, mode, real link if online or contact if physical, approved JD attachment and reply request. Booking operator reviews release. Block missing JD. |
| M2 Interview invitation – [Position] at [Company], Stage 2 | Second confirmed booking → candidate | Stage 2 progression, common booking details, preparation/assessment instructions when applicable and availability confirmation. Review on booking. |
| M3 Final interview with [Company] – [Position] | Explicit final booking → candidate | Final-round wording, common details, preparation and schedule-conflict request. Review on booking. Round two can be final. Only one template per session. |
| M4 Update on your interview with [Company] – Appreciation for participation | Each completed, attended session → candidate | Automatic approved routine template thanking the candidate and explaining the next update. The supplied example is an acknowledgement, separate from collecting feedback. Once per held session. Skip cancelled, moved, absent or unconfirmed sessions. Suppress stale wording if a decision has already been communicated. |
| M5 Update on your application – [Position] at [Company] | Confirmed non-selection → candidate | Draft the supplied wording and require explicit lead approval for that exact version. Never batch-approve or release by a generic task action. A withdrawal is separate. Verify wording fits attendance and retention policy. Coordinate TA before transmitting any decision that might trigger its own email. |
| M6 Offer issued – [Position] at [Company] (proposed subject) | Verified offer issued → candidate | Congratulate and ask the candidate to confirm acceptance. Prepare after issue, review and send once per authorised version. Skip if already accepted, declined or rescinded. A sent request is not acceptance. Attach an offer only if expressly authorised. |

Version the six templates using the supplied examples, approved signature and validated placeholders. Test HTML/text rendering and missing-data errors. For M4 enable automatic dispatch only for an approved routine template and eligible state through the same safety gates. If unavailable, leave a visible blocked action.

### Other operational correspondence

| Trigger | Recipient and action | Release rule |
|---|---|---|
| Standard CV set or Share Consolidated Mail | Verified client contact(s). Use the existing set format or COMPANY > ROLE > CONSOLIDATED MAIL. | Human review for every release. Where configured, lead sign-off precedes dispatch. See section 10. |
| Set receipt, outstanding feedback, prior-CV claim, hold or reopening | Relevant client contact, referencing the exact submission and remaining candidates | Reuse existing templates and due rules. Draft and review. Stop obsolete follow-ups. A hold or reopening alone must not dispatch a new message. |
| Slot request, booking, reschedule, cancellation, reconfirmation | Client scheduling contacts and separately the candidate through the designated sender | Preserve interview.slots_request, interview.invite and reminders. Show previous/new time and reason where appropriate. Replace old invitations and invalidate old reminders. Respect client-managed invitations and Teams-generated notifications. |
| Withdrawal and client feedback | After lead withdrawal approval, prepare client notice if needed. After a held session, request feedback from client contact. | Human review for client mail. Keep interview.dropout_notice, interview.client_feedback and reference.relay distinct from M4 and M5. |
| Pre-joining and joining | Candidate at 14 and 1 days before agreed start, joining-day check with candidate and client separately | Schedule reminders and candidate confirmation. Use approved routine candidate messaging only where authorised. Otherwise create call/review tasks. Review client correspondence. Cancel on date change, decline or no-show. |
| No-show, testimonials, payment details, invoice, payment follow-up, credit note, post-placement issue | Existing authorised recipient and owner for each agreement or placement | Preserve current templates, finance access, document checks and person approval. One trigger per placement. The tracker move adds no automatic external email. |
| Intro call, ESA, requirements, not practical, adverts and weekly reporting | Existing client, ad provider or internal reviewer appropriate to the record | Regression-test existing invite, document, follow-up, TopJobs and report routes. No new general mail campaign. |
| Plan submitted/revised, assignment, overdue task, extension, blocker, end-of-day report | Responsible lead or assignee | In-app notification by default. No email blast. Optional internal email requires a separate agreed preference. |

## 12. Interviews and candidate decisions

### P6. Interviews and candidate decisions

Cover B6–B8, brief picture 05 and candidate formats M1–M5.

- Track first, second and explicit final rounds, bookings, times, TA, results, reschedules, withdrawals and joined counts. Candidate drill-down stays within the role. Keep prior rounds. A final is an explicit decision stage, including a two-round process.
- On reschedule show old/new time, reason, pending/confirmed, acknowledge and view candidate. Update the event and invalidate obsolete reminders. A withdrawal request pauses candidate outreach immediately, captures reason and request time and goes to the lead. No direct removal. Preserve the candidate's decision and stop contact even while administrative approval is pending. Do not send a rejection for a withdrawal.
- Require actual attendance before automatic M4. Record client feedback separately, then next round, final, rejection, offer or hold. Protect every rejection route, including TA side effects. Retain references and records of earlier decisions.
- Provide a client-safe schedule for screenshots filtered by role, date and round. Show candidate, role, date/time and zone, mode and confirmation. Exclude internal remarks, fees and unrelated data. Confirm exact columns against a redacted example. No automatic group post.

## 13. Offer, joining and Accounts

### P7. Offer, joining, Accounts and history

Cover pictures 06–09, M6 and the explicit move to Accounts.

1. Search/select candidate and Add to Offer and Joining. Track Offered → Accepted → Details collection → Pre-joining follow-up → Joined, with counts, original offer, issue date, package, expected start, acceptance evidence, agreed package and confirmed date. Handle decline, rescission, delayed start and no-show without falsely marking joined.
2. Track candidate identity, emergency/contact, bank and required documents by completion status. Track client designation, benefits, reporting manager and joining instructions. Prefer restricted references and completion flags. Keep sensitive values out of shared dashboards, mail, exports and audit text.
3. Schedule 14-day and one-day reminders plus day-of verification. Recompute future events on date change and cancel obsolete ones. Record attempts, outcome, notes and candidate/client confirmations, actual date and remarks. Flag conflicting reports for review.
4. Reuse placement, invoice and guarantee records. Move the working tracker to Accounts with cross-links from position and historic URLs. Preserve existing 90-day window from joining, full-payment eligibility, day-75 warning, replacements, refund authority, invoice exceptions and closure checks. No new invoice for replacement. No duplicate clocks. Verify visibility for Ops owners who cannot access the full Accounts workspace.

## 14. Acceptance tests and rollout

### P8. End-to-end scenarios

These are proposed acceptance tests, not claims that the tests passed.

| Order | Test scenario | Pass condition |
|---|---|---|
| 1 | One unsigned enquiry brings three roles yesterday. One has no package, one is impractical, one can proceed later. | Three orders counted yesterday. No automatic TA opening from saving. Only the impractical role stops. Signing and handing over one role creates one opening without duplicating the order. |
| 2 | Compare direct creation, lead handover, permitted early opening and an existing client with a historic agreement. | Each route applies the agreed rules. A disallowed CV send is blocked at the server before any dispatch, including when opening early. Use an isolated fake sender. |
| 3 | Hold a role twice, with a proposal on a different date from approval. Reopen and revisit it months later. | Both hold periods show actual dates, actors, feedback if present and reopening details. The other roles remain distinguishable. No invented reason. |
| 4 | Assign two tasks, one requiring approval. Add a private note and share a plan. | Only the selected task waits for the lead. An unrelated user cannot read the note or complete restricted work. The lead sees the plan and completion outcomes. No duplicated tasks or unintended messages. |
| 5 | Review inbound email, outbound WhatsApp draft, a phone decision, a client reply and a future task. | Only genuine decisions count as approvals. Each button describes its effect. Mail and manually recorded outcomes clear the correct reminders. Future work stays separate from waiting. |
| 6 | Upload CVs manually, then receive a matching TA round twice. Include two people with the same name. | Each application is correctly linked, CVs can be opened, and no duplicate set or candidate is created. A missing TA link gives a useful recovery action. |
| 7 | Advance someone through two rounds, reschedule one and record a result. | The role shows current stage, past rounds and the next action. The calendar and client-safe schedule agree. Only selected client-facing data appears in the screenshot. |
| 8 | Review team and personal counts, terminology and typography on desktop and mobile. | Cards, filters and counts agree. Pending and Later are distinguishable. No misleading approval or send labels remain. |

### Email and import fixtures

Use invented messages for each row above. Include a rule-moved read reply, 25+ messages at a timestamp, overlapping polls, two mailboxes with one copy, unknown sender, shared domain, ambiguous candidate, forwarded/revised shortlist, duplicated TA event, missing PDF, long table, automatic reply, bounce, expired permission, sent outside Ops and a reply just before dispatch. Assert one record, correct owner, isolated failure, no duplicate send and no missed actionable reply. Test all six templates with correct and incorrect states, disabled sending, changed recipient after approval, absent lead, failed attachment and uncertain provider result. Record evidence against each M ID before pilot.

Use the export fixtures and acceptance criteria in section 9. Test the same request arriving once by Outlook and again in an uploaded conversation. Preserve both sources and create only one task.

### Test and rollout checklist

- [ ] Build invented fixtures for an owner, backup, lead, restricted viewer and Accounts. Include one client with three orders, two namesakes, four sets, missing files, a partial reply, a reschedule, withdrawal, rejection, no-show and a replacement.
- [ ] Run the eight scenarios above plus the mail fixture suite and P4b upload tests. Test every status change through both UI and server action. Verify task counts and all links, including after role change.
- [ ] Add rule, schema and integration tests for each package. Run node tests/run.mjs and npx tsc --noEmit before PR. Repeat critical flows on isolated Ops Convex and local files and test storage, with fake TA, mail and Teams. Verify no change to Inbox, Calendar or Internal Hiring workflows.
- [ ] Additive migrations with dryRun via pipeline only. Report counts of missing receipt dates, orphaned files, draft-linked sent sets, ambiguous matches, legacy task owners and future 7-day clocks. Flag uncertain history for review. No guessed dates, replayed sends or duplicated reminders.
- [ ] Pilot in stages with invented data, then approved read-only matching, then isolated test-recipient delivery. Require zero unauthorised reads/sends, duplicate messages or missing attachments in the agreed scenarios. Ops lead, owner, Accounts and QA record evidence, exceptions and sign-off.
- [ ] Roll back by pausing new dispatch and affected workers, preserving queues, versions, files and cursors, and returning to previous views. Reconcile uncertain sends before restarting. Do not reverse historical communications or delete audit data.
- [ ] No deployment, live data change or outreach activation from a laptop. Each live change requires explicit owner approval through the release pipeline. Update docs/STATUS.md and decision records only as features are implemented and verified.

## 15. Detailed gap register

Coverage describes the existing checkout. The last column contains the change or verification to perform. A1–A3 are retained for regression testing and future Clients feedback. Sections 1–14 control release scope and implementation decisions.

**How to read this** — Built means the main behaviour exists in this checkout. Partial means a related feature exists but the requested result is incomplete. Missing means I found no end-to-end implementation. Decision means the desired policy or exact presentation needs confirmation.

### A. Client intake and orders

| Ref | Coverage | What exists | Required change or check |
|---|---|---|---|
| A1 | Built | Clients → Enquiries has new enquiries, duplicate and industry checks, owner assignment, intro booking, outcomes and rebooking. Teams is configurable. | Retain the checks. Make “Book intro”, “Record call already held” and the owner easy to find. Do not infer an outcome from a booking. |
| A2 | Built | Agreement creation, fields, document preview, sending, follow-up, requested changes, client signature, countersignature and declined/expired review exist. | Keep this workflow and the separate Agreements board. Show the next action and responsible person from the enquiry. A declined agreement is a distinct outcome. |
| A3 | Partial · decision | Signed and Not signed are filters on Clients → Overview. Enquiries is a stage board. The speakers suggest moving the filters and then discuss a separate agreement pipeline. | Offer agreement status on Enquiries, including no agreement yet, and links to the relevant agreement. Ensure signed enquiries remain findable after conversion. Confirm whether to remove the Overview filters. Preserve the existing treatment of active legacy clients with an agreement on file. |
| A4 | Missing | The handoff payload uses requirement creation time. Position age uses handover time. Neither establishes when the client actually gave Ops the order. | Capture **Job order received on** for each role on both entry paths. Support backdating, show it in the client’s positions, role header/history and reports. Keep entry, handover and receipt dates separate. Mark unknown historical dates explicitly. |
| A5 | Partial | New position handles title, package, location, headcount, brief, priority and staffing. It needs an existing client and requires package and location. An enquiry can precede a complete brief. | Let Ops save multiple incomplete orders against one enquiry or client, even when salary or JD is outstanding. Keep a stable order ID when the client signs or a role opens. Show outstanding fields and a follow-up. Do not use fabricated values. |
| A6 | Partial · policy | Lead handover checks signature and completeness with an audited early-opening exception. Direct New position creates a handed-over position and queues an opening, including for an unsigned client. | Split **Save order** and **Start search**. Apply one server rule across entry paths. Recommended default is to record immediately and start after requirements and signature checks, preserving any expressly authorised early route. Clarify existing-client exceptions. Verify CV release separately. |
| A7 | Partial | “Not practical” exists on the lead requirement. It records a reason and invite-back date, drafts a response and closes the lead. It updates a requirement if one exists. | Make this an outcome on the individual order. A second viable role at the same company must stay open. Keep reason, decision date, owner and any revisit date. Distinguish not workable, waiting for information, paused and declined. |
| A8 | Missing | Weekly operational reporting and position counts exist. I found no complete intake register counting requirements never worked. | Report orders received by period, client and owner, including incomplete, unsigned, not practical and started. Count orders once across conversion and revisions. Show headcount separately. Allow drill-down to the source record. |
| A9 | Partial | Client and position calls, notes and history exist. Global quick-add resolves a client. A client-level note can be ambiguous across roles. | When logging from a client, offer an optional position selector and prefill it from a role. Keep company-only calls valid. Show who, channel, time, purpose, outcome and next action on the correct histories. |
| A10 | Partial · policy | The hold drawer has preset reasons. Dates exist for proposed, held and lifted events. History has dates and actors. The drawer can show proposal time as “since”, while the actual hold may be later. The history mapping omits the separate reason field for generic held/lifted entries. Manual hold needs a TA opening. | Surface actual hold date/time on the role and client row. Show each hold and reopening with actor, optional feedback and reason when supplied. The client explicitly said the date matters and feedback/reason can be optional. Current validation requires a reason and preselects “Client freeze”. Resolve this policy conflict before changing validation. Remove an unwarranted default. Keep close reasons mandatory. |
| A11 | Partial · future | Ops can choose main/backup Ops, TA and priority. Capacity Planner import exists. Live creation controlled exclusively by the planner was described as a future arrangement. | Keep manual intake usable now. Define the future creator, external order ID, assignment updates and duplicate handling before restricting creation. Do not assume the planner, Ops and TA are already synchronised. |

**Evidence** — `app/(clients)/leads/[id]/RequirementDecisionClient.tsx`, `app/(clients)/clients/[id]/page.tsx`, `app/(positions)/positions/Panels.tsx`, `app/actions.ts` (sendClientSet around 3983, holdByHand 4389, markRoleImpractical 4793, handOverToTa and createPosition 5002–5113), `src/lib/requirements.ts`, `clients.ts`, `clientFeedback.ts`, `timeline.ts`, `reports.ts`, `mongoImport.ts`, and position tabs `overview/HoldPanel.tsx` and `History.tsx`.

### B. Positions and recruitment

| Ref | Coverage | What exists | Required change or check |
|---|---|---|---|
| B1 | Partial | Cards/list and All, Mine, Needs you, With the client and On hold exist. Mine includes main and backup. Needs you tests the row’s action flag independently of ownership. | Explain “My positions” and “Needs my attention today”. Allow the two filters together. Make team-wide workload explicit for leads. Show the reason and next action. Verify counts and list contents use the same scope. |
| B2 | Partial | Current summary covers attention, client activity, interviews, joining and holds. | Adopt Priority, Active, Fence, Hold, Placed and Lost as specified in the later brief. Keep joining on the role and weekly intake in reporting. |
| B3 | Partial | Overview has TA shortlist, Sets, Interview 1, 2, 3+, Offer, Joining and Guarantee. It previews two people per column. Names there are text. Column links open a tab. Sent sets can still include candidates who have interviews. | Make a name open that candidate in the same role with relevant actions. Show one current stage per application and preserve prior set membership in history. Match by application ID, including namesakes. Show all people on demand and label counts as people, sets or interviews. |
| B4 | Partial | The team can start an Ops set, add people, upload multiple CVs, rename and attach files. Starting a set checks for a confirmed TA opening. Existing unsent sets are reused. | Show “Waiting for TA confirmation” with next steps. Supply a confirmed sample role with an editable set for testing. If pre-confirmation staging is required, keep it local and reconcile once on confirmation. Never release a draft accidentally. |
| B5 | Partial | Ops handles the TA client_set.ready event, reads a round and merges candidates. Mail matching recognises set-style subjects. A prepared CV flag alone does not establish that a file can be opened. | Verify the Director shortlist arrives against the correct opening with accessible CVs. Decide whether copied/end-of-day shortlist mail must also create candidates or only flag missing data. I found no complete mailbox-to-candidate-and-file import. Handle repeated mail, revised sets, missing attachments and unmatched positions without duplicating candidates. |
| B6 | Built · improve | Sets support review, recorded client decisions and starting interviews. Interview workflows include times, booking, reminders, feedback, results and subsequent rounds. | Keep the operator within the role. On selection show the next valid step, preselect the person, then refresh the stage after saving a result. Show pending results and exceptions. Moving a card alone should not invent an interview result. |
| B7 | Partial | Online and onsite booking, Teams creation when configured, calendar entries, copyable confirmations, client drafts and TA handoff exist. Some paths explicitly require manual communication. | Show separate outcomes for time saved, Teams link created, client invite drafted/sent, candidate notification handled by TA or manual action, and reconfirmation. Never equate “Booked” with “Everyone notified”. |
| B8 | Missing | Interview lists, calendar, copy controls and set exports are available. I found no dedicated client-safe, spreadsheet-like interview view for screenshots. | Add **Client interview schedule** inside Interviews. Choose role, date and round. Preview candidate, round, date, local time, mode and confirmation. Hide internal remarks, fees, private contacts, other clients and navigation. Make it screenshot-ready. Optional copy/download can follow. Confirm exact column order against the referenced WhatsApp example. No automatic posting. |
| B9 | Partial | The local sample lead had no open role in the earlier walkthrough. Later recorded demo commits add broader ownership, interviews, offers, joinings and guarantees. | Retest the newer demo before calling empty screens product gaps. Include a role before first submission, a partly answered set, upcoming interviews and a held role. Test as an owner and a lead. |
| B10 | Partial · later | AURA, summary actions and contextual prompts exist. The first meeting defers more AI work until tasks are settled. | Define useful prompts by tab and current task after the workflow is agreed. Show source context and require review before writes. No specific new AI command was agreed. |

**Evidence** — `src/lib/positionsList.ts` (375–376), `app/(positions)/positions/[id]/page.tsx` (239 onward), `tabs/Overview.tsx` (86–215), `tabs/Sets.tsx`, `tabs/Interviews.tsx`, `tabs/interviews/panels.tsx`, `app/actions.ts` (5206, 6034 onward, 6434–6576), `src/data/desk.ts` (3710–3776 and 4212), `src/lib/mailMatch.ts`, `docs/32-TA-SHORTLIST-FEED.md`. The older feed plan was cross-checked against the newer event handler.

### C. My Work and delegation

| Ref | Coverage | What exists | Required change or check |
|---|---|---|---|
| C1 | Partial | Today shows Do first, late and due work, drafts, mail and other summaries. Due tasks precede the draft summary. | For a lead, put **Decisions awaiting me** first, then **Pending calls and follow-ups**, then **Plan today**. For an owner, prioritise assigned work, follow-ups and their plan. Keep existing tabs as drill-downs. Count a linked reminder and its underlying action once. |
| C2 | Missing | Quick-add offers call, note and enquiry. Tasks already store assignee, due time, status and outcome. Assigning a lead or position does not delegate an arbitrary task. | Add **+ → Task** for leads with title, notes, assignee, due date/time, optional client/role and “Requires my approval”. Record creator. Let regular members create their own tasks without exposing team assignment controls. |
| C3 | Partial | A quick note becomes a self-reminder due at the next 9 am. My work filters tasks by assignee. The task detail lookup checks sign-in, then looks up by ID. | Keep personal notes separate from shared tasks. Enforce privacy on detail, search, assistant and action paths. Let people optionally turn a note into a task with explicit visibility and deadline. Never share notes automatically in a plan. |
| C4 | Partial | Open/done, due date movement and a required completion outcome exist. Normal My work lists open items assigned to the current person. | Add an Assigned by me view for the lead and agreed team visibility for shared tasks. Show assignee, due time, pending/waiting/completed, outcome, who completed and when. Check read, edit, reassign and completion rights on the server. |
| C5 | Missing | Outbound review and named business approvals exist. I found no general task-level optional supervisor sign-off. | Lead chooses whether sign-off is required. Member can also request a review voluntarily. Route to a named reviewer with context, draft and deadline. Allow approve or return with comments. Show the requester the result. Enforce the gate on the protected action, including direct submissions. |
| C6 | Missing · confirmed by both views | No daily team plan submission or lead review inbox was found. | Members select and order tasks, then submit their plan for lead approval. Show Pending Approval, Approved or Revision Required. Support comments, edits and resubmission. Reuse task IDs. Plan approval is distinct from optional task sign-off. |
| C7 | Partial | To approve is populated from all draft messages in the view builder. Incoming mail is added separately to Today. The meeting explanation that all unread messages are approvals does not match the code. | Keep missing updates and incoming messages out of approval counts. Provide **Read/reply**, **Record outcome**, **Review draft**, **Request lead review** and **Approve and send** according to the real effect. Scope counts and access to the intended reviewer. Avoid presenting the whole draft pool as personal approvals. |
| C8 | Partial | Draft detail already shows channel and recipients, including manual group posts. A row-level “Approve” can invoke approveAndSend. Generic categories can mislead because uncategorised drafts default to follow-ups. | Show channel, actual recipient, client/role, subject and action on the row. Open a preview before release. Label any sending action explicitly. Use a neutral fallback category and separate manual posting. Keep batch actions limited to eligible routine notices. |
| C9 | Partial | The board groups Late, Today, Waits for and Later. Waiting depends on title wording. “Waiting on others” also counts later tasks. Dates can be moved subject to rules. | Use **Pending** for passed deadlines with the original due time, **Today** for remaining work today, **Waiting for** for explicit dependencies and **Later** for future work. Record who or what is awaited and the next check date. Waiting includes client replies, documents, TA and decisions. A future personal task is not waiting on another person. |
| C10 | Missing upload workflow | Outlook intake exists. Existing live WhatsApp code is outside the requested workflow. | Manually import exported chats, analyse with AI, review cited messages and confirm, edit, link or dismiss suggestions. Prevent duplicates across repeat exports and email. |
| C11 | Largely built | A call can be logged manually and meetings can be booked. The speaker accepted the basic split. | Make **Book Teams meeting** and **Log phone call** explicit where ambiguous. Show mode, who was contacted, purpose and result. A logged call should resolve its linked reminder and retain any next step. |
| C12 | Partial | Late, Chase and Chases still appear on My work and elsewhere. The board has colour cues, while draft categories lack consistent distinctions. | Replace user-facing Late with Pending and Chase with Follow-up, including mobile, filters, summaries, reminders and empty states. Use verbs naturally, e.g. “Follow up with client”. Keep Later distinct. Preserve real Paid status, overdue calculations, contract wording and internal identifiers. The early “paid” fragment conflicts with the repeated “late” correction. |
| C13 | Partial | My work has different tones for urgency and some summary tiles. The request is to distinguish task categories too. | Give follow-up, agreement, message and invoice consistent text badges with distinct colours/icons. Keep urgency independent and readable in dark mode. Avoid colour-only meaning. |
| C14 | Decision | The app shell uses Poppins, with light through semibold weights. The client prefers the TA look, starting with AURA. | Compare actual rendered TA and Ops typography in the chat, body, controls and headings. Check weight, size, line height, fallback and scope before changing the font family. No verified TA font or final Positions visual was included. |

**Evidence** — `app/page.tsx` (37–96, 159–241, 315 onward), `src/lib/myWorkView.ts` (110–114, 220–258, 339–343), `src/lib/quickAdd.ts`, `src/lib/taskMove.ts`, `src/lib/messages.ts` (174–222), `src/lib/roles.ts`, `src/data/types.ts` (OpsTask), `app/tasks/[id]/page.tsx`, `app/actions.ts` (finishTask, quickAdd, snoozeTaskAction), `app/api/whatsapp/route.ts`, `src/lib/graphMail.ts`, `app/layout.tsx`.

The telephone conversation embedded in the second meeting illustrates incomplete briefs, urgent vacancies and missing package information. It is not a confirmed instruction to introduce mandatory fields for every detail mentioned. No personal or client-specific call content is included here.
