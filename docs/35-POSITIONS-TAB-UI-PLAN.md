# Positions tab redesign: UI first (from *Positions_Tab_Changes_Updated_Sets.docx*)

## Context

The owner sent mockups (Pic 01–15) for the Positions landing page, the cards, and every tab of a position.
`docs/OPS-REVISED-PLAN-2026-12-14.md` already lists the gaps against this document (items C1–C4, C6, C7, D1, D2, D4, and Phase 7).
This plan covers the **screen half** of those items. Each element is built now from data the desk already holds.
Anything without data shows "—" or an empty state, and is listed under *Backend after* below.
Nothing is invented and nothing new is sent.

Decisions taken (15 Dec):
- The card is **exactly as drawn**. The needs-you line and action button, priority, value, client type, Backup Ops and client grouping all leave the card. Needs-attention and priority stay as filters.
- The header shows Pic 03's **4 numbers** on every tab. Pic 05's 10-number strip appears **only on Interviews**.
- The Guarantee tab becomes a **new Accounts page**, the Post-Placement Follow-up Tracker, at `/guarantees`. Overview keeps a small "Guarantee & placement details" card.

Work goes on a new branch off `main`: `hdbinath/positions-tab-ui`. The plan is copied to `docs/35-POSITIONS-TAB-UI-PLAN.md`.
Rules: AGENTS.md screen rules apply. Use house parts (`Card`, `PillTabs`, `StatusChip`, `pillPrimary`/`pillSecondary`, `Avatar`, `EmptyState` from `app/ui/figma`) and `?panel=` drawers. Map the mockups' green tiles onto existing tokens (`bg-bg-brand`, `bg-info-soft`, `bg-warn-soft`). No new style system. No names from the mockups in code, fixtures or docs.

## Steps (in order, one commit each)

### 1. Tabs and header: `app/(positions)/positions/[id]/page.tsx`
- **Remove** the Guarantee tab. That leaves six tabs: Overview, Sets, Interviews, Offer and Joining, Requirement and Adverts, History.
  - `src/lib/roleTabs.ts`: drop `guarantee` from `ROLE_TABS` and alias `guarantee` to `overview` so old links still open.
  - Change the `view=guarantee` link in `tabs/Overview.tsx`.
  - Keep `stageWord`'s "Guarantee" label as it is.
- **Change** the title row to match Pic 03: back button, title, status pill, "Book an interview", "Not practical" and "…". The buttons exist already.
- **Change** the chips into a one-row details bar: Client, Location, **Package** (renamed from Salary), TA, **Ops (Main)**, **Parallel Ops** (renamed from Backup Ops). Drop the Client HR and Open-days chips; Open days moves to Overview.
- **Change** the numbers strip to 4 cells with icon tiles: Internal shortlist, External shortlist ("n sets" under it), Interviews, Finals.
  - Count internal and external shortlists the same way `tabs/Sets.tsx:58-74` does. Move that count into a pure helper `shortlistCounts()` in `src/lib/` (with a test), so the header, Overview and Sets all share it.
  - **Finals** = interviews whose round is the final round, or the highest round. Put this in the same helper.
  - The Placed progress bar is removed. Placed moves to Overview's Performance card.

### 2. Landing page: `app/(positions)/positions/page.tsx`
- **Change** the 6 tiles into Pic 01's coloured cards: icon, label, number and a sub-line, keeping today's tile links.
  - **Fix**: a role counts as Placed only when it is closed or placed ≥ headcount (`src/lib/positionMetrics.ts:44`). Add a test.
- **Change** the title sub-line to "N positions · Updated today, HH:MM".
- **Change** the filter row to: search (which also matches TA names), "All positions" pill, then Client, TA, Location and Status dropdowns, a filter icon (today's dropdown: ops, type, priority, value), and list/grid icons on the right. My positions and Needs my attention move into the "All positions" menu.
  - The dropdowns are GET forms like today's filter.
- **Change** the card (Pic 02), the same in both views:
  - Left: briefcase tile, title, status pill, client, "Main Ops: X | TA: Y".
  - Right: five number boxes, TA / Sets / Interviews / Offer / Joining, from `r.counts`.
  - Bottom: Salary, Headcount, "Open: N days", and an "Open position →" button.
  - **Fix** the "placed N" label that shows the offer count; it leaves along with the old title block.
  - List view puts the same card in a single row.
  - Client grouping and the "Show more clients" link are removed. The list is flat, sorted with action-required first, as today.
- **Keep** the right-hand column (Where it stands, This week). It is not in the mockup; flag it to the owner at review.

### 3. Overview: `tabs/Overview.tsx` (Pic 08, 09)
Two columns: left 2/3, right 1/3, and a row of three cards under them.
- **Add** Recruitment pipeline: Internal shortlist, External shortlist (n sets), 1st interviews, Finals. Reuses the step 1 helper.
- **Add** Position information: Client, Location, Package, Days open.
- **Add** Hand-over and team: Primary TA, Main Ops, Parallel Ops, Date handed over (`position.createdAt` or hand-over audit).
- **Add** Requirement: status chip and "View requirement" (links to `?view=requirement`).
- **Add** Job Description: status, date and "Open JD" from the JD file if one exists. Version shows "—".
- **Add** Adverts: one row each for LinkedIn, TopJobs and Talent Pulse, taken from `db.ads` for this position (channel, state, link). With no ad, the row shows "Not posted".
- **Add** Position timeline: opened, handed over, JD approved, first CV shared (first `sentAt`), last candidate activity.
- **Add** Position performance: days open, days since last activity, total CVs shared, client-approved, conversion. Also placed n of headcount, moved here from the header.
- **Add** Guarantee & placement details: placement date, guarantee period and expiry from `itsPlacements` and guarantees. Pending commission shows "—". Links to the Accounts tracker.
- **Keep** the "Action required" and "Where each person is now" cards under the new ones. Names are clickable, with one current stage per person.
- **Remove** the ORDER & CONVERSION and LATEST blocks only if the new cards fully cover them; check at build time.

### 4. Sets: `tabs/Sets.tsx` (Pic 04 + consolidated mail)
- **Change** the card title to "Sets & CV Submissions" with a sub-line and a "+ Create Set" button. The button opens the existing `build-set` panel.
- **Add** a stat strip: Total CVs shared, Internal shortlist, External shortlist (n sets), Shortlisted, Rejected.
- **Change** the pill tabs to All CVs / Internal / External with counts, and the note "All CVs shared by every TA are retained…".
- **Add** search and four filters, all GET params: TA, Set, CV status, Shortlist type.
- **Replace** the Candidates list with a table: checkbox, name (links to the candidate page), shared by, date shared, CV (view `/api/files/[id]/view`, download `/api/files/[id]`), CV status chip, shortlist type, set number, remarks.
  - Shared by, size and remarks show "—" until the backend has them.
  - The checkboxes feed "Share consolidated mail" with the ticked people.
- **Change** "Share Consolidated Mail" into a `?panel=consolidated-mail` drawer:
  - It lists only candidates who passed the internal interview.
  - It shows an editable table with the document's 8 columns: NO, NAME, NOTICE, NOTES, CURRENT COMPANY, CURRENT DESIGNATION, CURRENT REMUNERATION, EXPECTED REMUNERATION. NOTES is never pre-filled from internal interview notes (A6).
  - It shows the CV attachments list and the opening "Dear Mr. X, / Enclosed is as requested."
  - "Draft" stays disabled while a required cell is empty.
- **Change** the archive into "Submission history" rows. Each row opens a drawer showing that revision's table and CVs, so every submitted person's CV and emailed details stay viewable from Sets.
- **Keep** the set tabs (`SetTabs`), the right-hand column and the add-by-hand form.

### 5. Interviews: `tabs/Interviews.tsx` (Pic 05)
- **Add** the Recruitment progress strip (10 numbers): Internal, External (sets), 1st interviews, Reschedules, Withdrawals, 2nd interviews, Reschedules, Withdrawals, Finals, Joined. Built from `itsInterviews[].round`, `.reschedules`, the pending withdrawals and placements.
- **Add** a "Rescheduled interview – reminder" banner for the latest reschedule (`moved`), with Acknowledge and View candidate.
  - Acknowledge is a link that hides the banner via a `?ack=` param for now. Saving it is a backend item.
- **Change** the pending-withdrawals box into a "Withdrawal approval required" card with "View pending (n)". The button opens the `?panel=withdrawals` drawer, which holds today's approve/reject forms.
- **Replace** the board view with one row per round, each holding three tables:
  - Round n Interviews: candidate, date and time, TA, status, "…" menu with today's actions.
  - Reschedules.
  - Withdrawals: requested on, reason, approval, View.
  - 1st and 2nd rounds show 3 rows each, with "View all n →".
- **Add** a Finals table: candidate, date and time, TA, client feedback, status, actions.
- **Add** "Request withdrawal" to each row's "…" menu. It calls the existing `requestCandidateWithdrawalAction`, which no screen calls today (D3).
- **Keep** the client-safe schedule view (`?schedule=client`). Change "IST" to "Sri Lanka time".

### 6. Offer and Joining: `tabs/Offer.tsx` (Pic 06)
- **Change** the header to "Offer and Joining", with a sub-line and "+ Add to Offer and Joining" (opens the existing placement path, or is disabled with a reason).
- **Add** a 5-step stepper with counts: Offered, Accepted, Details collection, Pre-joining follow-up, Joined.
- **Replace** the columns with a candidate list on the left and the selected candidate on the right (`?on=`). The right side has five stage cards:
  - Offered: offer date, package, expected joining, View offer (`offerLetterFileRef`).
  - Accepted: date, confirmation, agreed package, confirmed joining.
  - Details collection: a candidate checklist (4 items) and a client checklist (3 items), shown read-only from what is known (address known, and so on); the rest are unticked.
  - Pre-joining follow-up: 2-weeks and 1-day rows with their dates worked out from `joinDate`. Shows "Reminder scheduled" only if a timer exists. Outcome select and notes post to today's record action where there is one.
  - Joined: actual date, confirmations, remarks, Edit.
- **Keep** the move-DOJ, offer-declined and did-not-join drawers in the "⋮" menu.

### 7. History: `tabs/History.tsx` (Pic 07)
- **Change** the head to: clock tile, "Activity History", search, date-range field (today's from/to), activity-type select, and an Export button (existing `/api/positions/[id]/history`).
- **Change** the list into a table with a timeline dot. Columns: Date and time, Activity type chip, Details (title plus one line), User (avatar, name, role), Status chip, and an expand chevron using `<details>` to show before → after.
- Map audit actions onto the drawn types in a pure helper `historyType()` in `src/lib/` with a test. The types are Status change, Withdrawal approval, Interview reschedule, Interview booking, Shortlist change, CV submission, Requirement change, Assignment & transfer, Offer & joining update, Position creation.
- **Keep** FILES and CONVERSATIONS WITH THE CLIENT below, unless the owner drops them.

### 8. Post-Placement Follow-up Tracker in Accounts: `app/(money)/guarantees/page.tsx`
- **Replace** the redirect with a page listing every placement on guarantee across positions. Columns: candidate, position, client, joined, guarantee day n of N, expiry, check-ins, state.
  - Reuse the row logic from `tabs/Guarantee.tsx` (`guaranteeDay`, `total`).
  - Add a `?panel=` drawer that holds the leaving-date form.
- **Add** a "Post-Placement Follow-up Tracker" link to the Accounts nav, next to Invoices and Placements.
- **Remove** `tabs/Guarantee.tsx` once its parts have moved.

### Requirement and Adverts tab
No mockup is given for it, so only its label changes.

## Backend after (not in this UI pass)
- CV status (Shortlisted/Rejected/Shared), shared-by TA, remarks and file size for each submitted CV.
- Consolidated mail fields, decided by **owner decision 1** (from the TA endpoint, or typed by Ops), plus A6, B3 and the archive-on-send. Do not send a consolidated mail until these are done.
- Saving the reschedule acknowledgement, and the Finals client feedback.
- Offer stages: acceptance date and confirmation, the details checklists, the 2-week and 1-day reminder timers, and follow-up outcomes (Phase 7).
- JD version, advert status sync, pending commission, the hand-over date if no audit holds it.
- History: fetch entries for each subject, not the last 50 (C6). The export Status column.
- Email templates M1–M6 with the document's wording and sending rules (D3).

## Verification (each step)
- `node tests/run.mjs` and `npx tsc --noEmit` stay green. New helpers (`shortlistCounts`, `historyType`, the Placed rule) get a test in `tests/`. Before renaming any text, grep `tests/` for it; today only "Guarantee" in two setting tests matched, and those are not affected.
- `sh deploy/local/start-ui.sh` (:3300): open `/positions`, then a position on each of its six tabs, then `/guarantees`. Screenshot each and compare it against its Pic. Check the phone width (375) and the console for errors.
- Old links `?view=guarantee` land on Overview.
