# 33 · 25 Nov meeting: UI gaps and the plan to close them

Audit of 29 Nov 2026 on commit `0f7c975` (same code as `main`). **Batch 1 (G34, G1 to G9) and two of the ways into the lead pages (G35) are fixed on branch `hdbinath/nov25-ui-batch1`; the rest is not.** Mark each item
**Yes / No / Change** and the work follows your marks.

## How it was checked

- Each area was traced in the code: button → page or drawer → form → action → what shows afterwards.
- The worst items were then clicked on a throwaway **copy** of the laptop's sample data, as Ops lead and Ops owner.
  To get past blanks, a few test values were typed into that copy. Your own data was not touched.
- **●** = seen in the browser. **✔** = checked twice in the code. **○** = found by one code read, not rechecked.
- **Not done:** not every button was clicked, an automatic link check did not finish, and the Convex store,
  Microsoft and Meta were not run. Each fix must be walked in the browser.
- Two things on the sample data are sample faults, not screen faults: its interviews carry formats the booking
  action refuses ("Teams", "in person"), and the Internal Hiring people shown on an empty store cannot be saved.

## Where the meeting's requests stand

Most were built on 26 Nov. The problem is mainly buttons that fail, or steps with no way in.

| Area | In place | Partly or missing |
|---|---|---|
| Clients | Enquiry stages, draft/final agreement, requirement call per position, search, 2 positions + "more", positions inside a client | Sending the agreement, unsigned mark, client-wide export, choosing expat 1 or 2 months |
| Positions | Main/backup ops, TAs, priority filter, value, local/international, Sets/Offer/Join popups, candidate list + export | Interview 1st/2nd/Final/Dropout, booking and changing interviews, daily "set sent" message |
| Internal Hiring | Vacancy source, call form, interview rounds, email draft | Outcome lists across vacancies, assigning a caller, error messages |
| Accounts | Nationality check, expat fee, testimonial, surcharge, status board | "Sent" shown too early, edits lost, payment-details access, nationality edit |
| My Work | My positions, testimonials, clock tasks | Today's meetings, nationality/payment rows, unassigned positions |

## Batch 1 · Wrong or broken sends and records (do first)

| ID | What happens now | Fix | Where | Check |
|---|---|---|---|---|
| G34 | **The bank account number cannot be saved in Settings**, so on a desk without it already stored no invoice can be made. The form posts `accountNumber`; the save reads `accountNo` | Use one name in the form, the save and the reader | `(settings)/settings/page.tsx:330`, `app/actions.ts:6909` | ● |
| G1 | **"Send the agreement" popup always says "That agreement is gone."** | Post `esaId` | `app/(clients)/ClientSendModals.tsx:100` | ● |
| G2 | **Invoice shows "Sent" when only a draft was made**; reminders start and TA is told | Mark sent when the message actually goes | `app/actions.ts:7058-7107` | ● |
| G3 | **Candidate feedback preview fills in invented positive feedback**, can be sent; may also pick another draft (e.g. the invite) | No send without real feedback; match the right template | `positions/[id]/tabs/RoleSendModals.tsx:176-196` | ● |
| G4 | **Edits typed in some send popups are thrown away** (agreement, agreement chase, set, interview booking, weekly report, invoice) | In each of those actions, use the edited subject and body, and preview the real template | `sendAgreement`, `sendClientSet`, `bookInterview`, report and `sendInvoice` in `app/actions.ts` | ○ |
| G5 | **Signed/countersigned file lists show every client's files**, first one preselected | Show only this agreement's files; upload from the same step | `leads/[id]/page.tsx:247-248` | ✔ |
| G6 | A new client with no agreement can be **moved to Active by hand**, which removes "Agreement not signed" (an active client with none counts as signed before Ops, decided 26 Nov) | Keep that rule; refuse the hand move, or ask "signed before Ops, on file" with a reason | `src/lib/clients.ts:28-35,168-178` | ○ |
| G7 | **Weekly report can never be sent** ("recipients not set" even when set) | Pass the setting, not the whole database | `PositionSendModals.tsx:31` | ● |
| G8 | Refund request popup has an empty "To" (same mistake); it states 50% as fixed | Use the setting; the percentage is question D5 | `AccountsSendModals.tsx:127-129` | ✔ |
| G9 | Agreement chase popup never finds the waiting draft, so it **drafts the next step and skips one** | Look for `esa`, not `agreement` | `ClientSendModals.tsx:177-179` | ● |

| G35 | **Clients pages sent people to the enquiry pages and left them there**: Send on the Agreements tab jumped to Enquiries, and Back on an agreement step never returned to the client | Send opens on Agreements; Back goes to the client | `clients/agreements/page.tsx`, `leads/[id]/page.tsx` | ● |

### G35: ways from other pages into the enquiry pages

| Route | Now |
|---|---|
| Agreements tab and client page: every agreement button and link; agreement tasks; "That agreement is gone" | **Fixed (D6, 29 Nov):** the agreement is worked on the client's Agreement tab, and a link to the enquiry's agreement step goes there |
| An enquiry with no client record yet | Stays on the enquiry page: there is no client page to show |
| Meeting links (calendar, client page), the requirement step, "The original enquiry" | Still open the enquiry: the meeting and requirement forms are only there. Not moved |
| "Add a client" with a likely duplicate | Opens the check on Enquiries. Your call |

## Batch 2 · Steps with no way to do them

| ID | What happens now | Fix | Where | Check |
|---|---|---|---|---|
| G10 | **No button creates a client interview**; screens say it happens by itself | "Start interview" button; create it on shortlist and next round | `calendar/page.tsx:289`, `actions.ts:5304` | ● |
| G11 | **A booked interview cannot be moved or cancelled** on screen (only the assistant can) | Move and Cancel drawers with a reason | `actions.ts:5854,5960` | ✔ |
| G12 | Interview **no-show cannot be recorded**; "No-show" opens the did-not-join form | Add No-show to "Add result" | `tabs/interviews/panels.tsx:299` | ● |
| G13 | **"Preview & book" refuses** in normal cases (no picked time, no link field) | Time and link fields in the popup | `RoleSendModals.tsx:46-80` | ● |
| G14 | All offered times declined = dead end | Offer "new times" and "ask the client" | `tabs/interviews/panels.tsx:130` | ○ |
| G15 | **Internal Hiring errors are invisible**; drawer closes and typing is lost | Show the message, keep the drawer open | `app/hiring/*`, `actions.ts:9200+` | ● |
| G16 | Hiring send popups have **no send button** and show sample text; offer letter never generates | Wire to the real draft, or remove | `HiringSendModals.tsx:41-150` | ○ (no-send ✔) |
| G17 | Payment details cannot be requested by the ops person once an invoice exists | Show the button to ops | `invoices/[id]/page.tsx:208` | ● |
| G18 | Details can be "received" by saving TA's prefilled salary without the client | Leave blank, or require a tick "client confirmed" | `InvoicePanel.tsx:207` | ● |
| G19 | A disputed invoice cannot be settled; late charge stays stopped | Add "Settle dispute" | `actions.ts:7220` | ○ |
| G20 | Guarantee "Record the answer" opens nothing | Add the missing id to the link | `tabs/Guarantee.tsx:154` | ● |
| G21 | Nationality cannot be edited after confirming (until a draft invoice) | Edit link on the Offer tab | `tabs/Offer.tsx:142` | ○ |
| G22 | (Start button done 29 Nov with D6; close matches still open) Client page with no agreement has no "start agreement" button; "Ask the TA System" close matches never appear in the drawer | Add both | `clients/[id]/page.tsx:392`, `leads/page.tsx` | ○ |

## Batch 3 · Meeting requests still missing

| ID | Gap | Proposed UI | Check |
|---|---|---|---|
| G23 | Positions show one "Interv." count | 1st · 2nd · Final · Dropout, each opening its popup (rule already exists) | ● |
| G24 | No export of all positions for one client | "Export table" on the client page, rows removable | ○ |
| G25 | Hiring outcomes only visible inside each vacancy | Tabs: Calling · Scheduled · Not interested · Non-responsive · Offered (needs decision D1) | ○ |
| G26 | Callers can only claim themselves | "Caller" picker per applicant | ○ |
| G27 | Closed applicants cannot be opened; call checks are discarded; notes never shown; vacancies cannot be edited or closed | Details link, save and show checks and notes, Edit vacancy | ○ |
| G28 | Booked internal interview cannot be moved from the vacancy | "Move" button | ○ |
| G29 | My Work "Meetings today" ignores client meetings and internal interviews | Count the same items as Calendar | ○ |
| G30 | My Work has no rows for missing nationality or payment details, and no lists for agreements to send, sets awaiting feedback, overdue invoices | Add these sections; show "My positions" on phone too | ○ |
| G31 | Ops lead has no view of unassigned positions; assigning is one position at a time | "Unassigned" list with main and backup pickers | ○ |
| G32 | Hand-added enquiries never reach My Work | Create the task on add | ○ |
| G33 | No daily "set N sent" WhatsApp message (group posting waits on Meta) | Copy-ready text after each set | ○ |

## Batch 4 · Smaller fixes

- **Clients:** industry decline wording shows on any lead; a client added without a call shows as a duplicate of itself;
  "Approve & send" and "pause chase" labels do less than they say; some saves leave the page; client counts differ from the list;
  call JD and salary not prefilled into New position; Agreement tab cover email and "Cc: Director" differ from the real send.
- **Positions:** priority not on the card; hold notice preview differs from the draft; "100% day" is text in one form and a date in another;
  changing client in New position keeps the old call.
- **Calendar and My Work:** table view unreachable; on Sunday it opens the week just ended (seen on 29 Nov); "Mine" ignores caller
  and interviewer; task columns hide items behind "N more"; some buttons open the wrong drawer or no add form.
- **Accounts:** credit notes and written-off invoices appear in no column; "x/3 reminders" can never reach 3 in some cases;
  billing name and email cannot be added after joining; a blocked "Send invoice" button looks active; unreported-hire errors are lost;
  "Undo" on one close item always fails.

## Decisions needed from you

| # | Question | Suggested |
|---|---|---|
| D1 | On 27 Nov you removed the hiring calling lists and board. The meeting asked for outcome sections. Bring them back? | Yes, as tabs only, no board |
| D2 | The meeting says expat is 1 **or** 2 months. The system locks it to twice the fee because the Word template says so. | Keep until the template has a blank for it |
| D3 | The meeting says payment period 1 month. Due date today follows the signed agreement (days after joining). | Keep |
| D4 | May a position start before signing? It can today, marked unsigned. | Keep, fix G6 |
| D5 | Refund: the agreement text defaults to 25%, the refund request says 50% (already open in [09](09-DECISIONS-AND-QUESTIONS.md)). Which is right? | Yours to say; then read it from the agreement |
| D6 | Should the agreement steps move into the client page's Agreement tab, so a client never opens an enquiry page? | **Yes (owner, 29 Nov). Done** |

## Order of work

One branch from `origin/main` and one pull request per batch: 1, then 2, then 3, then 4. Each fix gets a test where there is a rule, and
`node tests/run.mjs` plus `npx tsc --noEmit` must pass. The sample desk's
interview formats are corrected along the way so booking can be walked.
