# P0 Baseline & Verification Audit

**Date:** 14 December 2026  
**Branch:** `hdbinath/p0-baseline-and-f1-f7` (branched from `origin/main` at `2706fb5`)

## 1. Baseline Checks

- **Git baseline:** Fast-forwarded local `main` from `e082499` to `origin/main` (`2706fb5`, PRs #84–#87).
- **TypeScript (`npx tsc --noEmit`):** 0 errors.
- **Test runner (`node tests/run.mjs` on JSON store):** All **157** pre-existing suites passed; **158** total with `tests/p0Baseline.test.ts`.

## 2. F1–F7 & T1–T8 Verification Matrix

| ID | Status | Confirmed codebase behaviour vs external dependency | Where |
|---|---|---|---|
| **F1** | Confirmed in code | `sendClientSet` calls `draftMessage` and immediately sets `state: "sent"`, `sentAt`, `receivedAt` and starts `startReceiptClocks`. | `app/actions.ts:4030-4053` |
| **F2** | Confirmed in code | `createPosition` sets `stage: "handed_over"` and queues `/integrations/v1/openings` with no signed-agreement check; `problemWithSending` does not check agreement status. | `app/actions.ts:5002-5090`, `src/lib/clientSets.ts` |
| **F3** | Code + TA config | Candidate templates M1–M6 do not exist in `src/data/seed.ts`; TA vs Ops notification ownership must be confirmed with TA maintainer before enabling candidate dispatch. | `src/data/seed.ts`, `app/actions.ts` |
| **F4** | Confirmed in code | `graphMail.ts` excludes own domains + machine mail, truncates body at 20,000 chars, and stores attachment names only (not CV bytes). Live mailbox aliases require Microsoft admin confirmation. | `src/lib/graphMail.ts` |
| **F5** | Confirmed in code | `workView` returns all `state === "draft"` messages across the desk regardless of `memberId`; `app/api/files/[id]/route.ts` and `view/route.ts` check login only; `app/(money)/invoices/page.tsx` lacks a page-level `money.manage` gate. | `src/lib/myWorkView.ts:223`, `app/api/files/[id]/route.ts`, `app/(money)/invoices/page.tsx` |
| **F6** | Confirmed in code | `bucketOf` infers `"waits"` from title prefix regex; `waitsCount` includes future `later` tasks. | `src/lib/myWorkView.ts:110-114` |
| **F7** | Confirmed in code | `joinClocks` schedules at `-7` and `-1` days instead of `-14` and `-1` days; `recordCandidateOut` goes directly to `noticeCandidateOut` without a lead withdrawal approval step. | `src/lib/money.ts:253-260`, `app/actions.ts:6653` |
| **T1–T8** | Confirmed in code | Convex `snapshot()` caps (`opsFiles` 200, `opsAudit` 50), no background job queue for WhatsApp AI, no per-file auth or `deleteBytes()`, no `opsNotifications` table, plain-text/3 MB Graph sender, `ASSIGNABLE_ROLES` missing `accounts`, AI provider/budget caps, monolithic `actions.ts`/`desk.ts`. | `convex/ops/data.ts`, `src/data/fileStore.ts`, `src/lib/files.ts`, `src/lib/senders.ts`, `src/lib/ai.ts`, `src/lib/roles.ts` |

## 3. Existing Template Inventory (`src/data/seed.ts`, no credentials)

**28 templates currently seeded:**
- Agreements & onboarding: `esa.cover`, `esa.chase.email.1`, `esa.chase.wa.1`, `esa.chase.email.2`, `esa.chase.wa.2`, `esa.chase.email.3`, `esa.chase.1`, `role.impractical.reply`
- CV sets & feedback: `set.cover`, `set.group_post`, `feedback.chase`, `claim.noted`, `claim.refused`, `inactive.notice`
- Interviews & references: `interview.slots_request`, `interview.invite`, `interview.reminder`, `interview.dropout_notice`, `interview.client_feedback`, `reference.relay`
- Adverts & reporting: `topjobs.order`, `report.weekly`, `task.notice`
- Placement & Accounts: `placement.noshow_options`, `testimonial.ask`, `invoice.details_request`, `invoice.cover`, `invoice.remind`, `invoice.chase`, `invoice.surcharge`, `invoice.credit_note`

**Missing templates to add in P5/P6/P7:**
- `M1` (Stage 1 candidate interview invite), `M2` (Stage 2 candidate interview invite), `M3` (Final interview invite), `M4` (Post-interview routine acknowledgement), `M5` (Candidate non-selection, lead-approved), `M6` (Offer issued / acceptance request), plus Consolidated Mail HTML template.

## 4. Existing WhatsApp & Mail Surfaces (No Credentials)

- **Legacy live WhatsApp surfaces to isolate/block from release workflow (P4b):**
  - Webhook route: `app/api/whatsapp/route.ts` (`GET`/`POST` Meta Cloud API webhook → `takeWhatsApp`, `takeGroupEvents`).
  - Outbound sender & media fetch: `src/lib/senders.ts` (`sendWhatsApp`, `fetchWhatsAppMedia`).
  - Scheduled jobs: `src/data/selfClock.ts`, `src/data/desk.ts` (`takeWhatsApp`, `takeGroupEvents`, Scoop WA CV queue in `src/lib/scoop.ts`).
  - Templates/channels: `esa.chase.wa.1`, `esa.chase.wa.2`, `set.group_post`, `channel: "whatsapp" | "group_post"` in `src/data/types.ts` and `app/ui/PreviewAndSend.tsx`.
- **Outlook / Graph mail surfaces:**
  - Polling: `convex/crons.ts` (5-min interval) → `app/api/clock` → `src/lib/clockPass.ts` → `readTheMailboxes` (`src/data/desk.ts`) → `src/lib/graphMail.ts` + `src/lib/mailMatch.ts`.
  - Sending: `src/lib/senders.ts` (Graph draft + inline attachments ≤ 3 MB + send) gated by `src/lib/messages.ts`, `OPS_SEND`, `OPS_OUTBOUND_LOCK`, `OPS_OUTREACH_LIVE`, `switch.outreachLive`.

## 5. Exit Readiness for P1A

P0 baseline verification is complete. Ready to proceed to **P1A (Data architecture: targeted Convex/JSON queries + incremental domain modules)** on top of this branch.
