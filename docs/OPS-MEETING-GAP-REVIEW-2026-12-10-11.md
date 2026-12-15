# Career 141 Ops | Meeting gap review

**Later update.** The [implementation plan](OPS-IMPLEMENTATION-PLAN.md) and [mail specification](OPS-MAIL-IMPLEMENTATION.md) incorporate the updated Positions brief. The move of post-placement tracking to Accounts and the new candidate email rules take precedence over earlier scope assumptions below. WhatsApp is now [export, upload and AI review only](OPS-WHATSAPP-IMPORT.md). This supersedes all references to live WhatsApp activity.

## Current scope after client feedback

The latest scope takes precedence over earlier meeting suggestions. This document records requirements and gaps. It does not certify implementation.

| Workspace | Direction |
|---|---|
| My Work | Feedback received for Team View and Lead View. Cover the areas below. Layout is flexible. |
| Positions | Changes shared. Use the position requirements below. Keep client intake dependencies visible without redesigning Clients. |
| Inbox and Calendar | No changes requested. Use existing messages, meetings and links within My Work. Leave both workspaces unchanged. |
| Clients and Internal Hiring | Awaiting feedback. Earlier client findings are background for review, not approved screen changes. |
| Accounts and Settings | No new direction supplied. |

The navigation image identifies the workspaces. It does not request a navigation redesign. Apply terminology and visual changes within the current scope only.

### My Work — Team View

| Area | Required coverage | Current gap |
|---|---|---|
| Daily totals | Today's tasks, completed, pending, overdue, upcoming interviews and follow-ups due | Show personal counts. Preserve overdue as a visible subset of pending work. |
| Plan the Day | Add work and personal tasks, include lead assignments, reorder and edit before submission. Show description, related client or position, priority, estimated duration, expected completion time and remarks. | Add daily plans, submission to the lead, approval, revision comments and resubmission. Keep unselected personal notes private. |
| My Assigned Tasks | Assigned by, priority, deadline and status. Update progress, complete with an outcome, add remarks, attach files, request an extension and report blockers. | Extend existing tasks and make requests visible to the lead. |
| Reminders & Follow-ups | Manual reminder, candidate and client follow-ups, interview confirmation and feedback, CV submission, offer/joining and approaching deadlines | Group by reason and open the matching tasks from every row. |
| Pending Actions | Interview feedback, CVs to submit, client and candidate responses, documentation, offer confirmations and joining follow-ups | Show exactly what is outstanding and what the member must do next. |
| Upcoming Interviews & Schedule | Today and upcoming, candidate, role, client, time, mode, meeting link or venue and confirmation | Surface the relevant existing events in My Work. |
| Email & uploaded WhatsApp chats | Upload and analyse a chat, inspect source excerpts and proposed actions, review prior imports | Link confirmed actions to existing work. Show the last message covered, not live connection status. |
| End-of-Day Summary | Completed, pending, carried forward, follow-ups completed, new requests, blockers and remarks for the lead | Derive counts from work records and retain the member's written handover. |

### My Work — Lead View

| Area | Required coverage | Current gap |
|---|---|---|
| Team totals | Plans awaiting approval, pending tasks, pending follow-ups, upcoming interviews, unresolved alerts and pending approvals | Show team scope and distinguish plan reviews from other decisions. |
| Team Day Plans | Member, planned and additional tasks, status, view/edit, add instructions or tasks, approve and request revisions | Show the submitted plan and return feedback to its author. Record who changed it and when. |
| Task Assignment & Management | Description, member, related role/client, priority, due date/time, status and instructions. Assign, reassign, change deadlines, track completion and view overdue work. | Include the optional task sign-off from the meeting. Review blockers and extension requests against the same task. |
| Pending Approvals | Daily plans, rejection emails, candidate submissions where applicable, other tasks and communications | Open the underlying item before deciding. Use one decision record wherever the plan appears. Distinguish revisions from final rejection. Preserve outbound checks. |
| Email & uploaded WhatsApp chats | Filter by source, member, client, deadline and review status. Inspect authorised evidence. | Distinguish unresolved, pending and complete with text and colour. Respect source permissions. |
| Follow-ups & Reminders | Candidate, client, feedback, offer/joining, outstanding internal tasks and deadlines | Let the lead open matching work and see who owns it. |
| Calendar & Upcoming Schedule | Today's and upcoming interviews, client and internal meetings, deadlines, conflicts and outstanding confirmations | Summarise existing events in My Work without changing Calendar. |
| Team Performance & Task Tracking | Assigned versus completed, overdue, plan completion, outstanding follow-ups and queries, carried-forward work | Show the reporting day, counting rules and the records behind each figure. |

### Required task detail interaction

Both **Reminders & Follow-ups** and **Pending Actions** must let a member see the exact work behind each count. The current Tasks board previews four cards per column and displays remaining counts as text. The existing task page can show an individual record. Neither provides the two requested category lists.

1. Make the entire row, including its count, keyboard and touch accessible. For one match open the task directly. For multiple matches open a filtered list in the existing My Work drawer, showing every match, earliest deadline first.
2. Show the specific action, linked client, position or candidate, assignee, assigned by, priority, due date/time, current state, full instructions and relevant remarks. Include the original conversation or record when available. For a waiting item, name the missing response and next follow-up.
3. Opening a row only displays information. Offer permitted actions separately. Return to the same category and scroll position when leaving the detail. Refresh affected counts after a change. Use the same task ID across both panels.
4. The lead can inspect authorised team items with the owner visible. Members see their own work. Calculate counts using the same access rules as the list and detail.

**Acceptance example** — “CVs to be submitted · 4” opens four specific submissions. Selecting one shows which set to send, for which role and client, by when and what still needs review. “Joining follow-ups · 1” opens the individual follow-up directly. Completing it clears the outstanding reminder without creating another task. No message is sent by opening either row.

**10–11 December 2026 · Reviewed 13 December 2026**
Based on the two supplied transcripts, local main at `e082499`, the recorded difference to `origin/main` at `2706fb5`, and the earlier local sample walkthrough. The eight additional commits concern the demo, sample ownership and sample coverage. They matter for testing. I found no corresponding redesign of the screens in that diff. This is a code and workflow review. Production configuration, delivery, TA data and every role combination were not tested.

The client confirmed that all the discussed areas matter and left the layout to the team. The proposed labels, controls and priorities below are recommendations. The transcripts contain interruptions and several unclear passages. Where the speakers disagree, the unresolved choice is explicit. No separate client spreadsheet, WhatsApp example, position mockup or font reference was supplied.

**How to read this** — Built means the main behaviour exists in this checkout. Partial means a related feature exists but the requested result is incomplete. Missing means I found no end-to-end implementation. Decision means the desired policy or exact presentation needs confirmation.

## 1. Highest priority findings

| Priority | Finding | Why it matters |
|---|---|---|
| P0 | Recording an order and starting a search are coupled in one entry path | Reporting an unsigned or impractical role can queue work for TA. |
| P0 | Verify the agreement check when sending CVs | The success message promises protection that I could not establish in the set send action. Test with fake recipients before relying on it. |
| P0 | Separate task sign-off from outbound authorisation | A lead's decision on a task must never silently send an email or remove the existing review of a client message. |
| P1 | Give the team a complete daily work loop | Assign, plan, request sign-off, follow up and see completion without duplicating work. |
| P1 | Make the pipeline testable from intake to interview | A manual upload exists, but a newly created role can still be blocked. The client also needs a usable interview summary. |
| P2 | Improve terminology, visual grouping and consistency | Apply across desktop and mobile after the underlying meanings are settled. |

## 2. December 10 — Clients, enquiries and orders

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

**Recommended order flow**
Enquiry or existing client → record each order and its receipt date → fill gaps or mark not practical → check authority to open → hand over once → track TA confirmation → prepare sets → check eligibility and approve client release. Agreement state belongs to the client relationship. Order outcome belongs to one requirement.

**Evidence** — `app/(clients)/leads/[id]/RequirementDecisionClient.tsx`, `app/(clients)/clients/[id]/page.tsx`, `app/(positions)/positions/Panels.tsx`, `app/actions.ts` (sendClientSet around 3983, holdByHand 4389, markRoleImpractical 4793, handOverToTa and createPosition 5002–5113), `src/lib/requirements.ts`, `clients.ts`, `clientFeedback.ts`, `timeline.ts`, `reports.ts`, `mongoImport.ts`, and position tabs `overview/HoldPanel.tsx` and `History.tsx`.

## 3. December 10 — Positions, CVs and interviews

| Ref | Coverage | What exists | Required change or check |
|---|---|---|---|
| B1 | Partial | Cards/list and All, Mine, Needs you, With the client and On hold exist. Mine includes main and backup. Needs you tests the row’s action flag independently of ownership. | Explain “My positions” and “Needs my attention today”. Allow the two filters together. Make team-wide workload explicit for leads. Show the reason and next action. Verify counts and list contents use the same scope. |
| B2 | Built · decision | Summary includes attention, client activity, interviews, joining and holds. The individual role already has TA search, ready, sets, interviews, offer, joining and placed figures. | The discussion says to ignore Joining on the summary and mentions new roles per week. Confirm whether to replace that tile with orders received this week, newly opened roles or neither. Keep joining in the role workflow. No final card design was supplied. |
| B3 | Partial | Overview has TA shortlist, Sets, Interview 1, 2, 3+, Offer, Joining and Guarantee. It previews two people per column. Names there are text. Column links open a tab. Sent sets can still include candidates who have interviews. | Make a name open that candidate in the same role with relevant actions. Show one current stage per application and preserve prior set membership in history. Match by application ID, including namesakes. Show all people on demand and label counts as people, sets or interviews. |
| B4 | Partial | The team can start an Ops set, add people, upload multiple CVs, rename and attach files. Starting a set checks for a confirmed TA opening. Existing unsent sets are reused. | Show “Waiting for TA confirmation” with next steps. Supply a confirmed sample role with an editable set for testing. If pre-confirmation staging is required, keep it local and reconcile once on confirmation. Never release a draft accidentally. |
| B5 | Partial | Ops handles the TA client_set.ready event, reads a round and merges candidates. Mail matching recognises set-style subjects. A prepared CV flag alone does not establish that a file can be opened. | Verify the Director shortlist arrives against the correct opening with accessible CVs. Decide whether copied/end-of-day shortlist mail must also create candidates or only flag missing data. I found no complete mailbox-to-candidate-and-file import. Handle repeated mail, revised sets, missing attachments and unmatched positions without duplicating candidates. |
| B6 | Built · improve | Sets support review, recorded client decisions and starting interviews. Interview workflows include times, booking, reminders, feedback, results and subsequent rounds. | Keep the operator within the role. On selection show the next valid step, preselect the person, then refresh the stage after saving a result. Show pending results and exceptions. Moving a card alone should not invent an interview result. |
| B7 | Partial | Online and onsite booking, Teams creation when configured, calendar entries, copyable confirmations, client drafts and TA handoff exist. Some paths explicitly require manual communication. | Show separate outcomes for time saved, Teams link created, client invite drafted/sent, candidate notification handled by TA or manual action, and reconfirmation. Never equate “Booked” with “Everyone notified”. |
| B8 | Missing | Interview lists, calendar, copy controls and set exports are available. I found no dedicated client-safe, spreadsheet-like interview view for screenshots. | Add **Client interview schedule** inside Interviews. Choose role, date and round. Preview candidate, round, date, local time, mode and confirmation. Hide internal remarks, fees, private contacts, other clients and navigation. Make it screenshot-ready. Optional copy/download can follow. Confirm exact column order against the referenced WhatsApp example. No automatic posting. |
| B9 | Partial | The local sample lead had no open role in the earlier walkthrough. Later recorded demo commits add broader ownership, interviews, offers, joinings and guarantees. | Retest the newer demo before calling empty screens product gaps. Include a role before first submission, a partly answered set, upcoming interviews and a held role. Test as an owner and a lead. |
| B10 | Partial · later | AURA, summary actions and contextual prompts exist. The first meeting defers more AI work until tasks are settled. | Define useful prompts by tab and current task after the workflow is agreed. Show source context and require review before writes. No specific new AI command was agreed. |

**Evidence** — `src/lib/positionsList.ts` (375–376), `app/(positions)/positions/[id]/page.tsx` (239 onward), `tabs/Overview.tsx` (86–215), `tabs/Sets.tsx`, `tabs/Interviews.tsx`, `tabs/interviews/panels.tsx`, `app/actions.ts` (5206, 6034 onward, 6434–6576), `src/data/desk.ts` (3710–3776 and 4212), `src/lib/mailMatch.ts`, `docs/32-TA-SHORTLIST-FEED.md`. The older feed plan was cross-checked against the newer event handler.

## 4. December 11 — My work, delegation and approvals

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

### How a task should behave

1. A lead assigns a follow-up for tomorrow and chooses whether a decision is required. It appears once under the assignee’s Later and once in the lead’s tracking view.
2. When due today it appears in Today. If approval is needed, the member prepares the work and requests review. The lead sees a decision and the member sees “Waiting for lead”. Both link to one task.
3. A returned task shows the requested change. An approved task returns to the member for action. A task without this requirement can proceed directly. Sending client correspondence still follows outbound controls.
4. Completing a task records the outcome, actor and time. If the team is waiting for a client answer, record that dependency and a follow-up date. Resolving it clears stale reminders.

## 5. Build order and acceptance checks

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

## 6. Decisions to settle before implementation

- Which unsigned clients may start a search, who can authorise an exception, and what constitutes proof of an existing agreement?
- May a hold truly have no reason, or does the team want an optional explanation alongside a mandatory category? Keep the date automatic either way.
- Should signed filters move or appear in both places? What weekly metric should replace Joining, if any?
- Which lead covers a member when their usual reviewer is absent? Which actions need task-level lead sign-off? Both views confirm that plans go to a lead for approval.
- Is the TA event the primary shortlist source, with email as fallback, or must both independently populate a set? Obtain a redacted sample email and the referenced interview screenshot for exact matching.
- Confirm the preferred TA typography and final position layout when available. The operational changes above do not depend on receiving a pixel-perfect mockup.

The telephone conversation embedded in the second meeting illustrates incomplete briefs, urgent vacancies and missing package information. It is not a confirmed instruction to introduce mandatory fields for every detail mentioned. No personal or client-specific call content is included here.
