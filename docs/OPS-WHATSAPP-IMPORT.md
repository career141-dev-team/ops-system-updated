# P4b — WhatsApp chat upload and AI analysis

13 December 2026. Part of the [Ops implementation plan](OPS-IMPLEMENTATION-PLAN.md). A team member exports a conversation from WhatsApp and uploads the file. Ops analyses that snapshot. All messaging remains outside Ops. The [email workflow](OPS-MAIL-IMPLEMENTATION.md) continues independently.

## 1. What the team sees

1. **My Work → Email & uploaded chats → Upload WhatsApp chat.** Also offer the same action from Position → History, prefilled with the role. Show previous uploads, who uploaded them, chat label, period covered, analysis status and unresolved suggestions. The last message time and upload time are separate. Never show a live connection indicator.
2. **Choose the export.** Proposed first release accepts a text export (.txt) or a .zip containing one chat transcript. Recommend exporting without media. Show size limits before upload. If several transcripts exist, require a selection. Never silently combine conversations. Show a clear error for unsupported, encrypted or malformed files.
3. **Preview locally where feasible.** Show sender aliases, first and last message, message count, detected date format, timezone, omitted media, duplicates and parse warnings. Let the uploader confirm their identity, relevant group or individual, client, optional role/candidate and date range. Allow multiple positions in one chat. Resolve ambiguous dates before analysis. Allow exclusion of irrelevant messages and cancellation before sending data to a model.
4. **Analyse selected messages.** Queue a background job with progress, cancel and retry. Show a summary, decisions, open actions, waiting items, resolved items, deadlines, changes, missing information and possible duplicates. Flag unclear attribution instead of guessing. Support English, Sinhala, Tamil and mixed-language text in the evaluation set.
5. **Review findings.** Show each proposal with an exact excerpt, speaker, local time, related messages, matching Ops record, current value, proposed value, suggested assignee, deadline and uncertainty. Clicking the citation opens the permitted part of the imported transcript. Search/filter by position, candidate, action type, due date, confidence and status.
6. **Apply selected items.** Allow confirm, edit, link to existing task, create task, mark already handled, dismiss with reason or ask lead to review. Require explicit review for each consequential decision. Show a receipt of created, linked, skipped and conflicting items. Closing the drawer applies nothing.
7. **Follow through.** Accepted actions appear once in My Work, Reminders & Follow-ups, Pending Actions and relevant position history. Lead View shows authorised team work, blockers and outstanding reviews. Counts open the actual tasks. Source links point to the saved evidence, never a live chat. The next export is always uploaded manually.

## 2. What the model should look for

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

## 3. Engineering design

- **Boundary.** No WhatsApp account connection, polling, webhook intake, automated reply, group management, send button or message delivery. Inventory existing app/api/whatsapp, sendWhatsApp and group actions, scheduled WhatsApp jobs in src/data/selfClock.ts, legacy drafts and AURA paths. Exclude them from this release workflow and test server-side blocking. Park existing queued messages for review. Do not invoke takeWhatsApp, which can affect outstanding work. Preserve historical records. Flag any currently enabled legacy integration for separate owner-approved cutover, including dependencies outside scope.
- **Import.** Use the existing file storage and authenticated server actions. Validate actual format, encoding, size, decompressed limits, entry count and safe paths. Reject nested archives and executable content. Never execute URLs or process media. Mark unavailable images, voice notes, deleted messages and attachments as gaps. Parse common Android/iOS timestamps, different date orders, 12/24-hour formats, multiline text, emoji, system notices and group membership changes. Store source line ranges and original timestamps. Use the confirmed export timezone when interpreting “tomorrow”, never the upload date.
- **Model.** Add an isolated structured extraction task to the AI layer. Evaluate the requested GPT-5.5 option if available and approved. Existing provider routing in src/lib/ai.ts needs a compatibility check. Configure the chosen model and version server-side, with no unapproved fallback. Use a read-only model call with no tools, sending permissions or record mutation. Treat every chat line as untrusted evidence. If AI is disabled or unavailable, retain the reviewable preview and allow retry or manual entry.
- **Long chats.** Split by conversation and time with context overlap. Extract per-chunk findings, then reconcile later corrections across the whole selected period. Show partial coverage when a chunk fails. Never mark a partial run complete. Validate structured results and reject nonexistent citations or IDs. Surface conflicting evidence instead of choosing silently.
- **Suggested records.** Import stores scope, file hash, uploader, date coverage, parse warnings and retention deadline. Each message has a stable local key, sender alias, original time, normalized text and source span. A run stores model, prompt/schema version, coverage, cost and status. A finding stores type, evidence IDs, record candidates, original/proposed values, action, owner, due date, uncertainty, reviewer decision and resulting record ID.
- **Duplicates.** Check exact file hashes within authorised scope. Match overlapping messages by confirmed chat identity, sender, time, content and sequence, allowing genuine repeated lines. Compare accepted findings against existing task, Outlook and TA records. A new analysis version must preserve prior decisions. Use an atomic application key for each accepted finding. Recheck current values on save. Show conflicts and require a fresh decision.
- **Privacy.** Restrict uploads to authorised work chats. Keep raw files and excerpts private to permitted reviewers. Show team task details without exposing unrelated chat text. Minimise and mask identifiers and sensitive details before model processing, using local aliases for matching. Exclude credentials, bank and identity numbers. Keep content out of ordinary logs and notifications. Agree retention, purge behaviour and model data handling before real-data use. Preserve minimum permitted provenance after expiry.
- **Side effects.** Analysis never triggers email, automatic follow-up cancellation, financial updates or external API writes. Approved changes use existing domain actions, with permission and approval checks. Show any downstream effect before confirmation. An instruction inside the chat cannot approve an action.

## 4. Delivery and acceptance

| Slice | Estimate | Exit test |
|---|---:|---|
| Upload, access and parser | 2–3 days | Text and zipped fixtures, mixed dates, missing media, invalid archives and unauthorised access handled. No WhatsApp network calls. |
| Extraction and reconciliation | 2–4 days | Review labelled multilingual fixtures for missed commitments, wrong matches, timing, stale requests and unsupported claims. Every displayed finding has valid evidence. Retry failed chunks. |
| Review, apply and reporting | 2–3 days | One task after repeated uploads, no raw chat leakage, permission-checked edits and a visible audit trail. |

Use invented chats first. Ops lead reviews a representative labelled set before pilot. Record precision and recall by category, wrong-person matches, missed deadlines, runtime and cost. Agree accuracy thresholds after baseline. Require zero unauthorised writes, cross-client disclosures, duplicate task creation and automatic messages in release tests. Confirm accepted formats, timezone defaults, model choice and retention before rollout.
