# 34 · 29 Nov walkthrough of the live system: plan

The owner's feedback from using ops.career141.com on 29 Nov. **A plan only: nothing here is built.** It is separate
from [33](../33-NOV25-UI-GAPS.md) (the 25 Nov gap audit). Mark the decisions at the end, then each phase is one branch
and one pull request.

**How it was checked:** by reading the code on branch `hdbinath/nov25-ui-batch1`. Nothing was run, and the live site
was not opened. Pull request 58 (33 batch 1 and the agreement move) is **not merged, so not on the live site**.

**Size:** S = about a day or less, M = a few days, L = a week or more. **Type:** UI = screens only, Back = actions,
rules or data.

## Already answered by pull request 58 (goes live when it is merged and released)

| Feedback | What changes |
|---|---|
| Editing an agreement opens `/leads/...` | The agreement is worked on the client's Agreement tab |
| The agreement is filled in but cannot be edited | A draft, or one the client wants changed, is editable there. A sent or signed one stays locked on purpose (see D2) |

Done on this branch since (29 Nov, not committed): the Agreement tab shows the email with View agreement and Edit,
and Edit opens a working form for a draft.

## Phase A · Navigation: calendar, Back and the leads page (do first)

| ID | Asked | Today | Plan | Type · Size |
|---|---|---|---|---|
| F1 | A meeting in the calendar must not open the old "leads" page | Meetings link to `/leads/<id>` with its old stage tabs (`src/lib/calendarBoard.ts:144`) | A position's meeting opens the position; a client's opens the client; a new enquiry opens its intro-call drawer on Enquiries | Both · S |
| F2 | No leads record page at all | Meeting and requirement forms, client menu, tasks and notifications still point there | Move those forms onto the client page and the enquiry drawer; keep the address only to forward old links (needs **D1**) | Both · L |
| F3 | Clicking an interview should take me to it | Only the name in the side box links on | The side box has one clear "Open the position" button, on its Interviews tab | UI · S |
| F4 | **Back does not work** | Every Back is a fixed address, so none returns to the calendar | One shared fix: links carry where they came from, Back returns there, with today's target as the fallback | UI · M |
| F5 | (found) Back from holds goes to a filter that does not exist | Link uses `filter=hold`; the page reads another name and has no hold filter | Point it at a page that exists | UI · S |

Check in a browser during F4: picking calendar items and closing drawers may add or replace history so that one Back
press appears to do nothing.

## Phase B · Clients

| ID | Asked | Today | Plan | Type · Size |
|---|---|---|---|---|
| F6 | Check the filters | Signed, Not signed, Active, Quiet, Leads, Dormant, Mine and a name search match the 26 Nov decisions. No local/international | Add Local/International; put the extra filters behind a filter icon, as on Positions | UI · S |
| F7 | Client cards are cluttered | Position titles, "positions given", status and agreement chips | Name, one open-positions count, one status; keep the "not signed" warning (needs **D3**) | UI · S |
| F8 | A client's positions are too small and hard to read | 11–12px text and five tiles per position | A normal-size table: role, stage, priority, salary, sets, interviews, offered, joined, Export | UI · S |
| F9 | **Add a position from the client page** | Only inside the requirement-call popup, which leaves for Positions | "Add position" button opens the same side panel on the client page, client already set; a refused save keeps what was typed. Positions keeps its button | Both · S |
| F10 | (Partly done 29 Nov: labelled client details in the agreement's Edit popup; "Add a client" and the Contacts tab still open) **Adding and editing** a client shows a poor form that lacks what is needed | Edit: fields without labels, one-line address and notes, no client type. The "Add a client" panel was not reviewed yet | One labelled client form used by both "Add a client" and "Edit client": client type, address and notes boxes. Review the add panel's fields with you first | Both · M |
| F11 | (found) Saving on Contacts jumps to another tab | Add, remove, save, stage and owner redirect away | Stay on Contacts | Back · S |
| F12 | History: to be worked on | Timeline, mail, stages, AI summary | Nothing planned until you say what is missing (**D4**) | – |

## Phase C · Positions list

**Built 29 Nov (screens only), branch `hdbinath/positions-ui`, merged 30 Nov (pull request 60):** F13, F14, F16, and F17 for the Positions list's black box only. F15 was built 30 Nov (branch `hdbinath/new-position-fields`); its schema change is not released. The card layout may change once the screenshot arrives (D5).

| ID | Asked | Today | Plan | Type · Size |
|---|---|---|---|---|
| F13 | Smaller cards, showing everything at once | Two wide columns; value shown, not salary | Narrower cards (three across): role, client, **priority, local/international, salary**, pipeline, ops, backup, TAs. Layout to follow your screenshot (**D5**) | UI · M |
| F14 | The colours are unclear | Blue, green, grey and warning colours with no key | One colour for "has people", one for "needs you", grey for empty, with a small key | UI · S |
| F15 | Priority 1 to 5 | P1 to P3 only | Widen to P1–P5 on card, filter and position page. Existing P1–P3 stay valid; the backend change needs your go-ahead to release | **Built 30 Nov**, P1 highest, owner's colours, changed from the card; not released |
| F16 | Hide the filters behind an icon | All fields always shown | All · Mine · Needs you · With client · On hold stay; a filter icon opens the rest with **Apply**, marked when filters are on | UI · S |
| F17 | The black box should open the assistant and work with the relevant details (client page, Positions, inside a position) | Rule-written text with links; no way to chat from it | An "Ask AURA" button on every black box opens the chat with that record's question filled in, not yet sent (works on phone too). Useful answers need F30–F32 | Both · S |

New position and Weekly report: you said they are fine. No change (33 fixes Weekly report sending).

## Phase D · Inside a position

| ID | Asked | Today | Plan | Type · Size |
|---|---|---|---|---|
| F18 | Strip: sets, interview 1, 2, 3, offer, joining, guarantee | One "Interviews" cell, no guarantee | Split interviews into 1, 2, 3 and add Guarantee back (you said keep it; this reverses 26 Nov) | Both · M |
| F19 | Candidate board: name, set, stage, Sri Lankan or international | Board shows two people per column, repeats people, hidden on phones | One card per person with name, set, stage and nationality | **Built 30 Nov** as a tab for each set; not the Overview board |
| F19b | Nationality before the offer | Known only after a placement | Show "Unknown" until recorded. Either Ops types it (new field) or TA sends it (change in the TA repository). Never guessed (**D7**) | **Built 30 Nov:** Ops types it; TA sending it is not built |
| F20 | No empty week; show only this position's dated items, however far ahead | A week of days, mostly empty | A short "Coming up" list: interviews, meetings, joining and agreement or approval due dates for this position, nearest first; hidden when empty | **Built 30 Nov** (Coming up) |
| F21 | Interviews: three rounds, needs a time, waiting, done | Columns by state; round is card text | Three round sections, each card marked Needs a time · Booked · Waiting for decision · Done | UI · M |
| F22 | Edit buttons on Requirement and adverts | Hidden text links; some cards have none | Visible Edit on requirement, hand-over, job description and adverts. A locked requirement stays locked (**D8**) | Both · M |
| F23 | Strategy list closed until wanted | Always open | Closed, with "Assign a strategy". Assignment stays manual until the capacity planner is connected | UI · S |
| F24 | History of contacts and everything on the position | Changes show as generic lines; TA changes name nobody | Plain wording, names in TA and ops changes, and a People card (TAs, Main Ops, Backup Ops). Old entries cannot gain names | Back · S |

TAs (several), Main Ops and Backup Ops already show in the position header; F24 and F13 make them visible on phones
and cards.

## Phase E · Internal hiring

| ID | Asked | Today | Plan | Type · Size |
|---|---|---|---|---|
| F25 | **Drag and drop candidates** | No drag | Dragging a card to the next column opens the same short form its button opens; the move saves when the form saves, so tries, reasons, Teams invites and counts stay right. Backward and skipping drops are refused. Buttons stay for phones and keyboard (**D9**) | **Built 30 Nov** |
| F26 | (found) Booking and results can be saved for the wrong stage | No stage check in the save | Add the checks, with tests, before F25 | **Built 30 Nov** |
| F27 | No empty week | Week strip, and it shows **all** vacancies | Only this vacancy's coming interviews; hidden when none | **Built 30 Nov** |
| F28 | Add applicants one by one **and** by Scoop upload | One by one on the vacancy; Scoop only on the main page | "Upload CVs (Scoop)" on the vacancy too; warn on a duplicate when adding by hand | **Built 30 Nov** |
| F29 | TA CVs and Ops uploads in one R2 storage | Both are already kept in the Ops store (TA's are copied through its API). R2 is used only when its four settings are present | Check the live settings. Sharing TA's own storage is not allowed by the repository's rules (**D10**) | Check · S |

## Phase F · The assistant (AURA)

Goal: whatever can be done on screen can be asked for, answered with a filled form or a link to the page. Nothing is
saved or sent without your press, as today.

| ID | Step | Today | Plan | Size |
|---|---|---|---|---|
| F30 | Open the right page | No such tool | "Open" links to any client, position, vacancy or drawer, built by the server | S |
| F31 | Add a client, a position, an internal vacancy | Not possible | AURA shows the form filled with what you said; you check and press | M |
| F32 | See and edit client details and contacts | Reads name, stage, owner only | Read the record; propose edits for approval | M |
| F33 | Reports for a client | None | "Positions and where each stands" for one client, on screen with the existing export (**D11**) | M |
| F34 | Internal hiring actions | None | Add applicant, record a call, book, record a result | M |
| F35 | Uploads | Cannot take files | AURA links to the upload panel | S |
| F36 | Everything else | About 60 actions today | List every screen action, mark which AURA lacks, add them in groups with tests | L |

Before it can work on the live site: the AI switch must be on and a model key set. Both are off by default, and their
live values were not checked. Today AURA is told not to state fees or salaries; that stays unless you say otherwise
(**D12**).

## Overlap with plan 33 (build once)

| Here | There |
|---|---|
| F18, F21 | G23 interview split; G10–G14 booking, moving, no-show |
| F25–F28 | G15, G25–G28 internal hiring |
| F20, F24 | G33 daily set message (separate) |
| F13 | G31 unassigned positions |

Do 33 batch 2 (missing interview buttons) before F18 and F21, or the new screens will show steps nobody can take.

## Suggested order

1. Merge pull request 58, then release it. ops.career141.com is released only by the manual "Deploy production" workflow
   with the owner's approval; merging alone does not release it.
2. **Phase A** (F1, F3, F4, F5), then F9 and F11.
3. 33 batch 2.
4. **Phase C**, then **D** (F19b last).
5. **Phase E** (F26 first).
6. **Phase B** remainder, F2.
7. **Phase F**, F30–F32 first; F17 lands with Phase C.

## Decisions needed

| # | Question | Suggested |
|---|---|---|
| D1 | Pull request 58 moved only the agreement; meetings and the requirement are still on the enquiry page. Move them too? | Yes, as F2, after Phase A |
| D2 | Changing a sent or signed agreement | Sent: "They want changes" makes a new version. Signed: read-only |
| D3 | Remove position titles from client cards? The ops lead asked for them on 25 Nov | A count only |
| D4 | What should client History show? | Tell me |
| D5 | **The screenshot of the card layout you mentioned did not reach me.** Please attach it | – |
| D6 | Confirm: Guarantee comes back to the position strip (removed on 26 Nov) | Yes, as you said |
| D7 | Where does a candidate's nationality come from? "Local or international" for a position: the client, or where the job is? | **30 Nov, owner:** Ops types the candidate's nationality |
| D8 | May a locked requirement be edited? | No; unlock with a reason |
| D9 | Drag and drop was ruled out for boards on purpose. Allow it for internal hiring (and the position board)? | **30 Nov, owner:** position interview board yes, through the forms (built); hiring still open |
| D10 | Does "one R2 storage" mean the Ops store (true today), or the TA System's own? | The Ops store |
| D11 | What goes in a client report? | Positions, stages, counts, people |
| D12 | May AURA tell salaries and fees? Is 1 the highest priority? | Only to people with money access. Yes |
