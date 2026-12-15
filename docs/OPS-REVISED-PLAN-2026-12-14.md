# Ops release: revised plan (14 December 2026)

Audit of `hdbinath/phase-5-and-6` at `0b216d6` against the anti-gravity phase plan and
*Career141_Positions_Tab_Changes_Updated_Sets.docx*. It replaces the "Done" claims for Phases 1–4.

**Checks run:** 166/166 suites and `tsc` pass, **on the JSON store only**. The Convex store was not run.
**Method:** code reading. No browser run, nothing reproduced. A1–A8 were read directly in the code; several items in B–F
come from a single read-only review pass, so confirm each as you take it. Line numbers are as of `0b216d6`.

Marks: `[P5/6]` = touches files of the Phase 5/6 work (`approveOne`, `Sets.tsx`, `Interviews.tsx`,
`candidateTemplates.ts`, `submissions.ts`, `interviews.ts`): fold into that work.

## Verdict

| Phase | Plan says | Found |
|---|---|---|
| 1 Foundation | complete | P3 polish done. F1 not fixed, F2 half done, job runner missing |
| 2 Orders and positions | complete | Tiles and History search done; most of the document's Overview, card and header are missing; "Not practical" regressed |
| 3 Outlook | complete | Classifier is live; stale-reader block, partial reply, shortlist and proposals are not wired |
| 4 WhatsApp | complete | Upload and review work; AI switch and budget ignored, citations unverified, no purge, live send not blocked |
| 5/6 (committed) | in progress | Templates do not match the document and cannot be drafted from any screen |

## Step A: fix first (safety and regressions)

| # | Problem | Where | Fix |
|---|---|---|---|
| A1 | A bounce ("Undeliverable: … [C141-…]"), or mail from our own domain with a `Client > Role > SET n` subject arriving in a polled inbox, matches and **stops the client chase** | `src/data/desk.ts:737`, `src/lib/mailMatch.ts:166`, `graphMail.ts:273` | Carry the class into `takeInbound`; call `recordReply` only for `client_or_candidate` |
| A2 | Any user with `inbox.read` can add **any address** (Director, Accounts); it is polled with the app-wide Graph token and shown to them | `app/actions/mailboxes.ts:22-67`, `desk.ts:608` | Lead/admin only, from an allow-list. Removing unapproved addresses and their pulled mail is a `dryRun` migration run by the pipeline, not a hand delete |
| A3 | TA is told a set was **sent and received** while it is still a draft | `app/actions.ts:4152-4156` | Queue the TA write in `approveOne` after a successful send, `sentAt` only; `receivedAt` from `recordSetReceived` |
| A4 | A set can be drafted twice and **sent to the client twice** | `actions.ts:4097-4120`, `approveOne` 1268 | Refuse in `approveOne` if the set has `sentAt`; honour `claimDispatch`'s `claimed:false`. `recordSetReceived` must require `sentAt` `[P5/6]` |
| A5 | "Not practical" only closes the Ops row: no client reply, no revisit timer, **TA keeps sourcing**, adverts stay up | `app/actions/positions.ts:27-68` | Reuse the draft and timer of `markRoleImpractical` (`actions.ts:4860`) and the close list |
| A6 | Consolidated mail shows **our internal interview notes to the client** | `app/actions/submissions.ts:95-100` | Never default from `internalInterview.notes` `[P5/6]` |
| A7 | WhatsApp chats go to the model with AI switched off; no daily budget, spend not recorded | `app/actions/whatsappImports.ts:190` | `problemWithRunning` before each chunk; log every run |
| A8 | Legacy WhatsApp sending has no switch of its own (only `OPS_SEND`, the number allow-list and credentials); only the webhook is closed | `actions.ts:1316`, `senders.ts:501` | Server-side block unless `OPS_WHATSAPP_LIVE=on`, with a test |

A consolidated mail should not be approved or sent until A6 and D1 are done.

## Step B: finish Phase 1

- **B1 (F2)** An order saved as draft is never queued to TA, even after signing (`actions.ts:5133-5180`). Add "Start search", or queue on signing.
- **B2 (F2)** The early-opening exception is unreachable (no `openEarly` field; `openEarlyAt` ignored). Honour `openEarlyAt` and audit the reason.
- **B3 (F2)** The signed-agreement recheck at approval covers only `subjectType: "clientSet"`, not consolidated mail (`"position"`). `[P5/6]`
- **B4 (F1)** Write the dispatch's `receivedAt`, and the `uncertain` state when the provider does not answer.
- **B5 (T2)** No runner: analysis runs inside the request and can stick on "analysing". Run it after the response, poll it, honour cancel between chunks, show progress.
- **B6 (T3)** Audit CV downloads too (`src/data/domains/files.ts:7`).
- **B7 Tests** Replace the source-text regex "proofs" for F1/F2 (`tests/p0Baseline.test.ts:25-55`) with a behaviour test: draft, approve, approve again, assert the TA writes. Run it on both stores.

## Step C: finish Phase 2 against the document

**C1 Landing (doc 01)**
- A role with 1 of 3 placed counts as Placed and leaves Active (`positionMetrics.ts:44`). Placed only when closed or placed ≥ headcount.
- Add Client, TA, Location and Status filters; make search include TA names; add "N positions · Updated <time>".

**C2 Cards (doc 02)**
- The **offer** count is labelled "placed N" (`positions/page.tsx:722-727`).
- Build the drawn card: status pill, Main Ops, TA, boxes for TA / Sets / Interviews / Offer / Joining, then salary, headcount, days open, "Open position".

**C3 Header (doc 03)**
- Strip must be Internal shortlist, External shortlist (n sets), Interviews, Finals. Rename Salary → Package, Backup Ops → Parallel Ops.

**C4 Overview (doc 04)**
- Add: Recruitment pipeline, Position information, Hand-over and team, Requirement, Job Description, Adverts (LinkedIn, TopJobs, Talent Pulse), Timeline, Performance, Guarantee and placement. Most data is already in `ctx`.
- Candidate names clickable; one current stage per person.

**C5 Orders and hold**
- "Order received on" date on New position and on enquiry hand-over (`actions.ts:5011`, `Panels.tsx:296`).
- Let incomplete orders save as draft (`requirements.ts:226-231` requires salary and location).
- Hold: show proposed, held and reopened times, who, and feedback.

**C6 History (doc 08)**
- Set, interview, placement and hold entries still come from the desk-wide last 50 (`positions/[id]/tabs/ctx.ts:143`, history `route.ts:32`), so history and export should lose entries on Convex (inferred from the 50-row limit, not reproduced). Fetch by every subject.
- Add the drawn activity types, user role, Status column (export always says "recorded") and expandable rows.

**C7** Six tabs, not seven: remove Guarantee together with Phase 7's Accounts tracker.

## Step D: documents and emails `[P5/6]`

**D1 Consolidated mail (doc 05)**
- Columns must be: NO, NAME, NOTICE, NOTES, CURRENT COMPANY, CURRENT DESIGNATION, CURRENT REMUNERATION, EXPECTED REMUNERATION. Today: six merged columns.
- The Sets form has no notice/company/salary inputs, so every row goes out "TBC" or "—". Add a per-candidate review table; block the draft on empty required cells.
- Source of those values is **owner decision 1**.
- Include only candidates who passed the internal interview; add the Director Shortlist Cc; wording "Dear Mr. X, / Enclosed is as requested."
- Archive the revision when it is **sent**, and show each person's row and CV from Sets.

**D2 Sets tab (doc 05)**
- Add the stat strip (Total, Internal, External with set count, Shortlisted, Rejected), search and TA / Set / CV status / Shortlist type filters, and the table: name, shared by, date, CV view/download, status, type, set number, remarks.

**D3 Email templates (doc 09).** None of M1–M6 carries the document's wording (`candidateTemplates.ts`, `seed.ts:700+`).

| | Subject in the document | Also missing |
|---|---|---|
| M1 | `INTERVIEW INVITATION - (POSITION) AT (COMPANY NAME)`, "INTERVIEW - STAGE 1" | Date, Time, Venue, Company Website, Panel, Mode, Link if online, Contact point if physical; **JD attached** (now `attachmentFileIds: []`) |
| M2 | same subject, "INTERVIEW - STAGE 2" | the same fields without website; assessment / presentation details |
| M3 | `Final Interview with [Company] - [Position]` | congratulations paragraph, fields, assessment details |
| M4 | `Update on Your Interview with [Company] - Appreciation of participation` | document's two paragraphs |
| M5 | `Update on Your Application – [Position] at [Company]` | document's wording (another candidate; kept in active database) |
| M6 | (no subject given) "Offer Acceptance … Confirmation" | document's wording |

- Copy each body word for word from the document, with its sign-off.
- An empty detail must block the draft; today it prints "TBC" to the candidate.
- Render the saved template, not the code constant (Settings edits are ignored). Existing desks need a `dryRun` migration.
- **No screen calls `draftCandidateEmailAction` or `requestCandidateWithdrawalAction`.** Add the buttons on Interviews and Offer.
- The browser chooses `designatedOwner`; decide it on the server. The event key is always version 1, so a rescheduled invite is refused as a duplicate.
- Sending rules: M4 after each attended interview, M5 only after Lead approval, M6 after the offer is issued. M4 and M6 have no trigger.

**D4 Interviews (doc 06)**
- Missing: progress strip, 1st and 2nd interview tables with their Reschedules and Withdrawals, Finals table, "Rescheduled – Acknowledge" banner, "View pending (n)".
- A refused withdrawal leaves the candidate unchased: clocks are cancelled on request and never restarted (`interviews.ts:47`, `actions.ts:6743`).
- Client schedule: there is no date filter control, and "IST" should read as Sri Lanka time.

## Step E: finish Phase 3

- **E1** Call `problemWithReaderFreshness` before drafting or sending automated follow-ups, and alert the lead.
- **E2** Partial reply: use `evaluatePartialReply` in `recordReply`, with a person confirming name matches.
- **E3** Bounce exception queue, calendar replies to scheduling, internal shortlist parser with CV fetch, My Work proposals (Accept / Correct / Dismiss / Link / Already handled). `proposeMailAction` has no caller.
- **E4** `runClocks()` still fires on page load without reading mail (`app/page.tsx:49` and others).
- **E5** Mailbox register with owner and enable switch instead of four hard-coded addresses.

## Step F: finish Phase 4

- **F1** Citations: any non-empty quote passes (`whatsappAi.ts:131`). Match excerpt and speaker to a transcript message.
- **F2** Re-running analysis brings confirmed items back as pending and duplicates tasks (`whatsappImports.ts:167`). Confirm atomically.
- **F3** `retentionUntil` is never read: purge in the clock pass.
- **F4** Mask phones, emails and names (`whatsappParser.ts:190`).
- **F5** Check zip size before decompressing (`:125`); add the picker for several `.txt` files.
- **F6** Withdrawal and offer findings go to the lead; add "Link existing task" and "Ask lead"; later messages supersede earlier ones; report failed chunks.
- **F7** Per-task AI provider and budget; 2,400 output tokens can cut the JSON; client and position lists stop at 50.

## Not started (unchanged)

Phase 7 (Offer and Joining screen of doc 07, 14 and 1 day reminders, Post-Placement Follow-up Tracker in Accounts) and Phase 8 (end-to-end, Convex parity, migrations, pilot).

## Order

A → D1 and D3 (as part of the current Phase 5/6 work) → B → C → rest of D → E and F → Phase 7 → Phase 8.
Each step is done when a **behaviour** test passes on both stores (`node tests/run.mjs` and `OPS_TEST_STORE=convex node tests/run.mjs`) and `npx tsc --noEmit` is clean.

## Owner decisions needed

1. Where do notice, company and salaries for the client table come from? A read-only TA endpoint (a change in the TA repository, its own PR), or typed by Ops each time.
2. Which shared mailboxes may be tracked, and by whom?
3. WhatsApp retention: the upload plan says 90 days, the code says 30.
4. The document says M4 goes automatically. That means setting `approvedForAuto` on it, an exception to "a person approves". Allow it?
5. Who sends each of M1–M6: Ops or TA?
