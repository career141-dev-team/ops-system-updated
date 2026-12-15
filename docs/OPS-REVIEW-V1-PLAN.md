# OPS review v1: what is done, what is missing, and the plan

15 December 2026. Source: *Career141_OPS_System_Review_Requirements_Draft.docx*, the initial review (version 1),
items 1 to 20. Every item below was checked against the code on `hdbinath/phase-5-and-6`. The status shows what is
on screen today, not what a document says.

**Status key:** **Done**: the screen already does it. **Partial**: some of it is there. **Missing**: not built.
**Answer**: the reviewer asked a question, and the answer is written in section 3.

## 0. Built on 15 December (branch `hdbinath/review-v1-implementation`)

Items 2, 5, 7, 9, 10, 11, 12, 13, 15, 16, 18, 20 and 21 are built. Where the build differs from the plan below:

- **Item 1:** no change. The TA and Ops nav links use the same font, size, weight and spacing in code. If a
  difference is still seen, a screenshot of both bars is needed.
- **Item 8:** no change. Inbox, WhatsApp already carries the chat upload.
- **Item 15:** no migration. The profile falls back to the enquiry's industry.
- **Item 21:** the suggestion is worked out when the mail is opened, not stored. Only "Not an enquiry" and its
  reason are stored. The mailboxes are opsteam@, job@, joborders@ and hello@.
- **Section 4:** the cards were built before the colour picture was approved (owner asked for speed). The screen
  is the thing to approve.

## 1. Summary

| # | Requirement | Status |
|---|---|---|
| 1 | Toolbar font the same as TA | Partial (same font, size and weight not checked) |
| 2 | Add Note: a Lead assigns it to one or more people | Partial |
| 3 | "Late" becomes "Pending" on the summary card | Done |
| 4 | "Chases" becomes "Follow Up" on To approve | Done ("Follow-ups") |
| 5 | A colour for each activity type | Partial (To approve only) |
| 6 | What "Messages to candidates" is | Answer |
| 7 | Tasks: "Late" becomes "Follow Up", explain "Waits for" | Missing (label), Answer (meaning) |
| 8 | Inbox › WhatsApp workflow | Answer, plus a small screen change |
| 9 | Inbox › Team news: Follow toggles work | Missing |
| 10 | Lead sees the team's calendars, filters by person | Partial |
| 11 | "Start an interview" becomes "Start a Discussion" | Missing |
| 12 | Signed / Not signed filters move to Agreements | Missing |
| 13 | Smaller, squarer client cards | Missing |
| 14 | How enquiries are captured | Answer |
| 15 | Client profile: industry and countries | Partial (industry from the lead only, no country) |
| 16 | Contacts: name, designation, LinkedIn | Partial (no designation or LinkedIn fields) |
| 17 | What "Call [Contact]" does | Answer |
| 18 | "Needs You" rules, renamed "Action Required" | Answer (rules exist), Missing (rename) |
| 19 | Positions tiles: Priority, Active, Fence, Hold, Placed, Lost | Done |
| 20 | Agreements: "Chase" becomes "Follow Up", next date prominent | Partial |
| +  | Client pages and cards: better UI and colours (owner, 15 Dec) | Missing |
| 21 | An enquiry email becomes a draft enquiry (owner, 15 Dec) | Missing |

Done: 3. Partial: 7. Missing: 7 (counting the two added on 15 Dec). Questions to answer: 7.

## 2. Item by item

### General and My Work

**1. Toolbar font. Partial.** Both systems load Poppins: Ops at `app/layout.tsx:30` (next/font/google), TA in
`ta-system/apps/new-ui/src/app/layout.tsx:4` (@fontsource). TA also loads Urbanist (`--font-ui`) for its table
controls. The Ops nav sets its own size, `text-[max(1rem,14.5px)]` at `app/TopBar.tsx:123`, and does not use a type
token. The reviewer probably sees a size or weight difference, or Urbanist on a TA control.
- **Change:** put both top bars side by side at the same width. Match the nav size, weight and letter spacing
  to TA, using a type token (`t-body` / `t-body-m`) rather than a raw size. If TA's nav really uses Urbanist,
  load it the way TA does (@fontsource) and add `--font-ui`. While there, move Ops to @fontsource too: TA moved
  away from next/font/google after a dropped connection made every page fail (11 Nov).
- **Files:** `app/TopBar.tsx`, `app/layout.tsx`, `app/globals.css`, `package.json` (if @fontsource).

**2. Add Note assigned to the team. Partial.** A note always becomes a task for its author, due tomorrow morning
(`app/QuickAdd.tsx:203`). A Lead (`canAssign`) gets a link, "Assign this as a task instead", which opens a
different panel. The text typed so far is lost, and the task goes to **one** person only (`app/actions/tasks.ts:75`
reads a single `assigneeId`).
- **Change:** when `canAssign` is true, show a "For" choice in the note panel: *Me* (the default) or team
  members, with more than one allowed (checkboxes). The note then makes one task per person chosen. Each task is
  separate, so each can be done on its own and nothing closes for everyone at once. This uses the same
  `createTask` path, called once per assignee, and the same Lead check `createTaskAction` already uses.
- **Files:** `app/QuickAdd.tsx`, `app/actions.ts` (`quickAdd`, note branch), the rule in a new
  `src/lib/noteAssign.ts` (who may be chosen; the list is cleaned), `tests/noteassign.test.ts`.

**3. "Late" becomes "Pending" (summary card). Done.** `app/page.tsx:145` and `src/lib/myWorkView.ts:195`
(`lateTag` now writes "Pending · 2 days"). There is no "Late" left on My Work. The invoice page's "Late payment"
is a different thing and stays.

**4. "Chases" becomes "Follow Up" (To approve). Done.** `src/lib/messages.ts:203`: the tile reads "Follow-ups"
with the tag "Follow-up". If the owner wants the exact words "Follow Up", it is a one-word change there.

**5. A colour for each activity type. Partial.** On To approve, each kind has its own colour (`KIND_COLOUR`,
`app/page.tsx:250`): follow-up amber, message blue, agreement violet, invoice green. Everywhere else (Do first,
the Tasks board, Calls) a row is coloured by **urgency** (`TONE_DOT`, `app/(home)/parts.tsx:59`). Amber also
means both "follow-up" and "needs you", so a reader cannot tell them apart.
- **Change:** one map in `src/lib/activityKinds.ts`: kind → label, dot colour and text colour, covering
  follow-up, message, call, meeting, agreement, invoice, note, and task. Rows show the kind as a coloured dot or
  chip and keep urgency as the text of the due line (red when pending). Use it on To approve, Do first, the Tasks
  board, Calls and the Reminders & Follow-ups category cards. The colours are new tokens in `globals.css` (see
  section 4), not hex values written into a page. Follow-up must not share amber with "needs you".
- **Files:** `src/lib/activityKinds.ts` (new), `app/page.tsx`, `app/(home)/parts.tsx`,
  `app/(home)/CategoryListDrawer.tsx`, `app/ui/phone/PhoneToday.tsx`, `app/globals.css`,
  `tests/activitykinds.test.ts`.

**6. "Messages to candidates". Answer.** See section 3, Q2. It stays under To approve.

**7. Tasks: "Late" becomes "Follow Up", and "Waits for". Missing (label).** The Tasks tab's first column and
tile say "Pending" (`app/page.tsx:408, 418`), the same word item 3 asked for on the summary card. Item 7 asks for
"Follow Up" here instead.
- **Decided (owner, 15 Dec): "Follow Up".** The Tasks column and tile say "Follow Up", knowing the same words are
  on To approve for reminder drafts (item 4). The summary card on Today keeps "Pending" (item 3).
- **"Waiting for"** gets a one-line caption on the tile that says what it is: "You are waiting on someone else:
  a client, a candidate or a Lead approval." See section 3, Q3, for the rules.
- **Files:** `app/page.tsx:406-421`, `app/ui/phone/PhoneToday.tsx` if it shows the same board.

### Inbox

**8. Inbox › WhatsApp. Answer, plus a small screen change.** See section 3, Q4. The Inbox WhatsApp view does
not say that a chat can be uploaded on My Work.
- **Change:** in `WhatsAppPanel` (`app/(inbox)/mail/ChannelViews.tsx:48`), add a line and a button,
  "Upload a WhatsApp chat", that opens My Work › WhatsApp (`/?view=whatsapp`).

**9. Team news: Follow toggles. Missing.** The three switches at `ChannelViews.tsx:195-210` are drawn, not built
(`title="not connected yet"`). `NewsItem` (`src/lib/inboxChannels.ts:67`) carries `kind` and `about`, but not the
client's owner.
- **Change:** make each option a link that sets `?follow=mine|all|placements` (the URL keeps the choice, so no
  new table). Add a pure filter in `src/lib/inboxChannels.ts`: *Placements only* keeps placement and joining
  kinds; *My clients* keeps items about clients the person owns. For that, the news builder adds the client id
  to each item. The switch that is on matches the URL. Default: *My clients*, as drawn.
- **Files:** `app/(inbox)/mail/ChannelViews.tsx`, `app/(inbox)/mail/page.tsx`, `src/lib/inboxChannels.ts`,
  `tests/inboxchannels.test.ts` (or the existing inbox suite).

### Calendar

**10. Lead sees the team's calendars. Partial.** There is a Mine / Team switch (`src/lib/calendarBoard.ts:25`)
and Team reads the Outlook week of Ops owners, Leads and admins (`app/calendar/page.tsx:95`). It is **not**
limited to Leads: everyone sees Team. And there is no choice of one person.
- **Change:** add `who=<memberId>` next to Mine and Team, as a select listing the team members.
  `filterCalendarCards` gains the case for one person. Everyone keeps Mine and Team (owner, 15 Dec); the
  one-person choice is for Leads (`isLeadRole`).
- **Files:** `src/lib/calendarBoard.ts`, `app/calendar/page.tsx`, `tests/calendarboard.test.ts`.

**11. "Start an interview" becomes "Start a Discussion". Missing.** It appears at `app/calendar/page.tsx:162`,
`:373` (panel title) and `:482` (empty state).
- **Change (owner, 15 Dec: the form too):** rename those three, and the words inside the form in
  `app/calendar/StartInterviewForms.tsx`: "Interviewer emails" becomes "Client attendees' emails" (:118), the
  explanation at :127 says "the discussion is booked", and the button "Start interview" becomes
  "Start discussion" (:128). The internal (leadership) form (:188, :219) changes the same way.
- **Stays "interview":** the code and data names, the TA stage the applicant moves to ("Interview", :218: it is
  TA's word), the Calendar filters "Client interviews" / "Internal interviews" unless the owner asks, and the
  invite drafted to the client, which is checked by a person before it goes.
- **Tests:** `tests/interviewsummary.test.ts` and any suite that checks the old button words.

### Clients

**12. Signed / Not signed move to Agreements. Missing.** The chips are on the Clients overview
(`src/lib/clientsView.ts:205-206`), and **Signed is the default view** (`chipFilter`, `filterCards`, :214-225).
- **Change:** take Signed and Not signed off Clients. Clients then lists **All** clients by default (owner, 15 Dec). On Agreements, add a filter row: *All · Signed · Not signed*, on top of the existing
  columns. "Not signed" covers To send, Following up and Changes wanted; "Signed" covers Signed and Done.
- **Tests:** `tests/clientsview.test.ts`, `tests/clientsboard.test.ts` (default view), `tests/agreementnotsigned.test.ts`.
- **Files:** `src/lib/clientsView.ts`, `app/(clients)/clients/page.tsx`, `app/(clients)/clients/agreements/page.tsx`.

**13. Smaller, squarer client cards. Missing.** The cards are two across (`clients/page.tsx:101`,
`md:grid-cols-2`) with a 22px name, `p-5`, and a status line and button under it. See section 4 for the new card.

**14. How enquiries are captured. Answer.** See section 3, Q5.

**15. Industry and countries on the profile. Partial.** `OpsClient` (`src/data/types.ts:657`) has no industry and
no country. The profile shows the **lead's** industry in its subtitle (`clients/[id]/page.tsx:184`). `clientType`
says local or international, nothing more.
- **Change:** add `industry: string` and `countries: string[]` to `OpsClient` (types and `convex/schema.ts`, both
  optional so older rows still read). Show them on the profile head as chips ("Hospitality · Sri Lanka, Maldives")
  and make them editable where the client is edited. The new-client form asks for them. Copying industry from
  each client's lead is a **migration with `dryRun`** (hard rule 7), run by the pipeline.
- **Files:** `src/data/types.ts`, `convex/schema.ts`, `src/data/store.ts` / `convex/ops/data.ts` if they list
  fields, `app/(clients)/clients/[id]/page.tsx`, `app/(clients)/clients/NewClientPanel.tsx`, `app/actions.ts`, a
  migration in `convex/`, tests for the country list rule (no blanks, no duplicates).

**16. Contacts: name, designation, LinkedIn. Partial.** A contact is `{ name, email, phone, role }`
(`types.ts:677`). `role` is **routing**, not a job title: a contact marked `hr` receives the CV sets. Reusing it
for the designation would break that.
- **Change:** add `designation?: string` and `linkedinUrl?: string`. `app/ui/Contacts.tsx` shows them
  ("Priya Perera · Head of HR") with a LinkedIn icon link, and edits them. The LinkedIn link is checked at the
  server action (an `https://` LinkedIn address only, `src/lib`). Call, WhatsApp and email stay as they are.
- **Files:** `src/data/types.ts`, `convex/schema.ts`, `app/ui/Contacts.tsx`, the contact action in
  `app/actions.ts`, `src/lib` check plus a test.

**17. "Call [Contact]". Answer.** See section 3, Q6.

**20. Agreements: "Chase" becomes "Follow Up", next date prominent. Partial.** The visible words already say
"follow-up" (column "Sent · following up", the line "Next follow-up Sun 13 Dec", `clientsView.ts:154, 354`). Only
code comments still say "chase". The date, though, is plain `t-small` text under the name
(`agreements/page.tsx:157`).
- **Change:** on each card in the following-up column, show the date as a chip at the top of the card:
  **"Next follow-up · Sun 13 Dec"**, red when it is due or past, blue when it is coming. Use the date the
  `clientsView` card already works out; do not compute it again in the page.
- **Files:** `app/(clients)/clients/agreements/page.tsx`, possibly `src/lib/clientsView.ts` to return the date
  as a value rather than inside a sentence.

### Positions

**18. "Needs You" rules, renamed "Action Required". Answer (rules exist), Missing (rename).** The rules are
written down in one place, `src/lib/positionsList.ts:231-252`. See section 3, Q7.
- **Change:** rename "Needs you" to "Action required" on Positions: the filter (`positions/page.tsx:57`), the
  colour key (`:68`), "Needs you first" (`:641`) and the role page card (`tabs/Overview.tsx:170`). Show the reason
  list on hover or under the label, so "why" is always visible. Invoices' "Needs you" is a different screen and
  stays unless the owner says otherwise.

**19. Positions tiles. Done.** `app/(positions)/positions/page.tsx:488-493`: Priority, Active, Fence, Hold,
Placed, Lost, in that order. Each counts live and filters the list when pressed.

### Added by the owner, 15 December

**21. An enquiry email becomes a draft enquiry. Missing.** Mail is read in from the Ops mailboxes
(`src/data/desk.ts:693-740`). A mail that matches nobody is saved and waits in Inbox as "needs filing". Nothing
suggests it might be a new company. `src/lib/outlookIntake.ts` already sorts mail (bounce, calendar reply,
shortlist, client or candidate) and has `proposeMailAction`, but nothing calls it yet.
- **What the team sees:** in Inbox, an unmatched mail that looks like an enquiry shows **"Looks like a new
  enquiry"** with the details filled in: company, contact name, email, phone, and the subject and first lines
  as notes, source *email*. A person presses **Make it an enquiry** (it opens the existing Add enquiry panel,
  filled in, to correct and save) or **Not an enquiry** (with a reason, so it is not suggested again). Nothing
  becomes an enquiry until a person saves it. The draft is attached to the mail, so no half-made enquiry ever
  sits in the Enquiries list.
- **Which mails:** received (not sent), in a shared or job-order mailbox (`shared_ops`, `job_orders`, so
  opsteam@, joborders@ and hello@), from outside our domains, classified `client_or_candidate`, and from nobody
  already known (no client, lead, contact or candidate). Bounces, calendar replies and automatic replies never
  qualify. A mail in a person's own mailbox can be marked "Make it an enquiry" by hand, from the same button.
- **One company, one record:** before the draft is shown, the company (from the sender's web address, or what
  the person types) is checked against existing leads and clients the way TA compares names (`nameKey`). If it
  matches, the suggestion becomes "This is <company>: file it there", and no second record is made. A free mail
  address (gmail, yahoo, outlook) gives no company; the person types it.
- **Rule (pure, tested):** `src/lib/enquiryFromMail.ts`: `looksLikeEnquiry(mail, mailbox, ourDomains, known)`
  and `enquiryDraftFrom(mail)` (company from the domain, name from the sender, phone from the signature if
  there is one). Tests cover each mailbox type, our own domain, a known contact, a bounce, a free mail address,
  an existing company, and a mail already turned down.
- **Store:** the suggestion and its outcome (made / not an enquiry, by whom, when) are kept on the inbound
  message (`types.ts`, `convex/schema.ts`, optional fields). The enquiry made from it keeps the mail as its
  source, so the history shows where it came from.
- **Files:** `src/lib/enquiryFromMail.ts` (new), `tests/enquiryfrommail.test.ts` (new), `src/data/desk.ts`
  (call the rule when a mail is read in), `app/(inbox)/mail/ReadingPane.tsx` (the suggestion and two buttons),
  `app/QuickAdd.tsx` (open Add enquiry filled in), `app/actions.ts` (record the outcome), `src/data/types.ts`,
  `convex/schema.ts`.
- **Safe on a laptop:** the local run has no Microsoft credentials, so it is tested with invented mail through
  the JSON store. Nothing is sent to anyone.

## 3. The seven questions, answered from the code

**Q1. Can a Lead assign a note to one or more people?** Not as a note. A Lead can turn it into a task for **one**
person. Item 2 adds more than one.

**Q2. What is a "message to a candidate" under To approve?** A draft written to a candidate about an interview,
a placement or a reference (`draftKind`, `src/lib/messages.ts:206`). It is written and ready, but nothing goes
until a person reads and sends it (hard rule 6). That is why it is under **To approve**, not Tasks. A follow-up
that is *due but not yet written* is a task, and is under Tasks.

**Q3. What is "Waiting for"?** A task you cannot move because you are waiting on someone else. A task goes into
it in three ways (`app/actions/tasks.ts`):
1. its owner marks it *Waiting* and writes who it waits on, and when to check again (`:210`);
2. it is sent to a Lead for approval: it waits on "Ops Lead approval" (`:245`);
3. its owner records a blocker (`:363`).

It leaves when its owner sets it back to open (the same form), or when the Lead approves or refuses it (`:317`
puts it back to open). A task with a "check again" date comes back into Today on that date.

**Q4. The WhatsApp inbox.** Ops cannot read WhatsApp. Two things are built:
- **Inbox › WhatsApp** is a desk for replies a person records by hand, and for messages Ops drafted that a person
  has to copy into WhatsApp. Nothing becomes a task by itself.
- **My Work › WhatsApp** (`app/actions/whatsappImports.ts`): a person exports a chat (.txt or .zip) and uploads
  it. AI reads it and *proposes* findings, each with the exact message it came from: a task, a follow-up with
  a date, an interview time, feedback. A person accepts, edits or dismisses each one. Only accepted ones become
  tasks with due dates. Messages are therefore **not** turned into tasks automatically; a person approves each.
  (Plan: `docs/OPS-WHATSAPP-IMPORT.md`.)

**Q5. How do enquiries come in?** Both ways. Automatically from the website form (`app/api/leads/website`), and by
hand: the + button › Enquiry, or the Enquiries page. The source is recorded from a fixed list: website, WhatsApp,
call, email, referral, Director, LinkedIn, walk-in, other (`src/lib/leads.ts:22`). It records the company,
contact name, email, phone, industry, website and notes. Whoever adds it owns it until it is given to someone. An
uploaded WhatsApp chat can *propose* an enquiry, but a person creates it. Today an email from someone unknown
only lands in Inbox as "needs filing". Decided 15 Dec: an enquiry email gets a **draft enquiry** that a person
confirms (item 21).

**Q6. "Call [Contact]".** An ordinary phone call. It is a `tel:` link (`clients/[id]/page.tsx:187`): on a phone
it dials, and on a laptop it opens whatever the computer uses for calls. It is not a Teams call. The Teams
"Intro call" / "Requirement call" next to it books a Teams **meeting**. After the call, the person writes it
down with the + button › Call note. A Teams call button would need the Teams calling permission; it is not
planned unless the owner asks.

**Q7. What puts a position in "Needs you" (to be "Action required")?** Any of these, most urgent first
(`src/lib/positionsList.ts:231-252`):
1. a joining day has passed and nobody has told us (red, "Follow up with HR");
2. no TA is chosen;
3. the client's agreement is not signed;
4. an interview round has no time;
5. a CV set has had no answer for longer than the follow-up gap (red, "Call the client");
6. someone has joined, and their nationality is not confirmed;
7. a testimonial is pending from the candidate or the client.

Closed and on-hold roles never need you. Each reason has its own button on the role.

## 4. Client pages: new card and colours (owner, 15 Dec)

The client cards and pages follow the TA look and the owner's v6 design (`docs/07-SCREENS.md`). Colours are
tokens in `app/globals.css` and used through `PILL_TONE` (`app/(clients)/parts.tsx:45`), never hex in a page.

**The card today:** two across, 22px name, a circle stack of contacts, an "Open positions" pill, a divider, a
status pill, an "Agreement not signed" chip, and a black button or a line of text. It is wide and short, and the
two statuses and the black button compete.

**The new card (items 13 and +):**
- **Grid:** 2 across at `md`, 3 at `pg-lg`, 4 at `pg-xl`. Width about 280 to 300px, so the card is close to
  square. Padding `p-4`, radius 20px.
- **Top:** a 40px initial tile coloured by the client's stage (see colours), the name (`t-body-m`, two lines at
  most), and under it industry and country (`t-small text-ink-3`, from item 15). The ⋯ menu stays at top right.
- **Middle:** two numbers side by side, *Open roles* and *Placed this year*, each a link (roles opens the existing
  popup).
- **Bottom:** **one** status chip (the one that needs action wins; "Agreement not signed" becomes that chip
  rather than a second one), the contact circles, and the action as a small outline button. A black button only
  when the action is due today.
- The whole card stays a link to the client, as now. Hover lifts the shadow slightly. Keyboard focus shows a ring.

**Colours.** Today almost everything is grey with green, amber or blue text. Proposed new tokens, each with a
soft background and a strong text colour that passes contrast (AA) on white:

| Meaning | Use | Token pair |
|---|---|---|
| Active client (has open roles) | stage tile, status | brand green (exists) |
| Onboarding / agreement out | stage tile, status | blue `info` (exists) |
| Needs action today | the one action chip | red `danger` (exists) |
| Follow-up (activity) | item 5 dot and chip | new `--color-followup` (teal) |
| Message (activity) | item 5 | `info` blue |
| Meeting / call (activity) | item 5 | new `--color-meet` (indigo) |
| Agreement (activity) | item 5 | `violet` (exists) |
| Quiet client | stage tile | `ink-3` grey |

Amber (`warn`) is kept for "waiting / needs you", and not used for an activity type, so the two never look alike.
Show the colour choices to the owner as one picture (all cards and chips together) before building.

**Client profile page (`clients/[id]`):** the head gets the industry and country chips (item 15) and the contact's
designation (item 16). The Agreement card uses the same Next follow-up chip as item 20. The summary numbers at the
top use the same number tiles as Positions, so the two pages feel the same.

## 5. Order of work

Each line is one pull request, from `main`, named `<person>/<topic>`. Both checks (`node tests/run.mjs`,
`npx tsc --noEmit`) pass before each one.

1. **Words** (half a day): items 7 ("Follow Up"), 11, 18 (rename), 20 (the chip). Tests that
   check the old words change with them.
2. **Inbox and calendar** (1 to 2 days): item 9 (Follow toggles), item 8 (upload link), item 10 (pick one person,
   for Leads).
3. **Activity colours** (1 day): item 5, with the new tokens from section 4.
4. **Clients filters** (1 day): item 12 (new default, filters on Agreements).
5. **Client data** (2 days): items 15 and 16. Types, schema, forms and a `dryRun` migration for industry. The
   migration runs through the pipeline, with the owner's go-ahead.
6. **Client card and page UI** (2 to 3 days): item 13 and section 4, after the owner approves the picture.
7. **Add Note to the team** (1 day): item 2.
8. **Enquiry emails become drafts** (2 days): item 21.
9. **Toolbar font** (half a day): item 1, after the side-by-side comparison with TA.

## 6. Decisions the owner needs to make

1. ~~Tasks tab: "Follow Up" or "Overdue"?~~ Decided 15 Dec: **"Follow Up"**.
2. ~~Clients default view once Signed leaves it: Active or All?~~ Decided 15 Dec: **All**.
3. ~~Calendar: do staff (not Leads) keep the Team view?~~ Decided 15 Dec: **yes, staff keep Team**.
4. ~~"Start a Discussion": the button and title only, or the form's fields too?~~ Decided 15 Dec: **the form too**.
5. ~~Should an enquiry email in the shared mailbox create a draft enquiry by itself?~~ Decided 15 Dec: **yes,
   a draft a person confirms** (item 21).
6. The colour picture in section 4: approve before step 6.

## 7. Before starting

The working tree holds uncommitted changes on `hdbinath/phase-5-and-6`, a branch already merged into `main`
(PR #90). Commit or move those first, then start each step above on a new branch from `main`.
