# 36 · Set mails in the ops inbox become sets on the position

**Status: built, not piloted (16 Dec 2026).** A mail becomes a set only on a position the TA System has confirmed; otherwise the mail says why it is waiting. Nothing here reads a live inbox until the owner
says so in the conversation (CLAUDE.md). Every name, company and figure below is invented.

## The goal

TAs email each shortlist set to the ops team inbox. The Director and the TA leads review it
there and reply in the same thread. Ops reads those mails and, for each one:

1. finds the **position** from the subject (client + role + location);
2. reads the **set number** and the **candidates** from the table in the body;
3. reads the **review decision** from the Director's or lead's reply on top;
4. shows the set, its candidates and its decision on the position's **Sets** tab.

A person confirms every match the system is not sure of. Nothing goes to a client from this.

## Decided at the ops meeting (16 Dec 2026)

- **Only approved sets show.** A set appears on the position only once it is approved by
  reply from the **job orders mailbox (joborders@career141.com)** or **Shamra
  (shamra@career141.com)**. A TA's mail with no such reply is not a set yet. The two
  addresses are a setting, not code. *Confirm the exact job orders address.*
- **Director shortlist = internal shortlist.** Every candidate in an approved set is on the
  position's **Internal shortlist**.
- **External shortlist is manual.** The client says who they want, mostly on WhatsApp and
  sometimes by call or email. Ops marks each one with a single click on the Sets tab.
  Nothing is read automatically for this.
- **Interviews follow the external shortlist.** Only externally shortlisted candidates
  appear on the Interviews tab, where Ops books a Teams meeting and emails the candidate
  the link. Booking already offers only these (`BookMeeting.tsx`, `level === "external"`).
- **Ops can still add or edit a set by hand**, for the weeks when a shortlist did not go
  through the mailbox.
- **Each candidate row links to the CV file attached to the mail.** The file is copied into
  the file store when the set is approved, so the link keeps working after the mail is gone.
- **The Excel client-summary sheet goes.** The position and client views replace it (see
  `docs/37-OPS-MEETING-16-DEC.md`).

## What already exists

| Piece | Where | What it does today |
|---|---|---|
| Reading the inbox | `src/lib/graphMail.ts` | Polls a mailbox with Microsoft Graph, keeps the body (HTML, cut at 20,000 characters) and the attachment **names** |
| Keeping our own set mails | `classifyInboundMail` in `src/lib/outlookIntake.ts` | A mail from our domain whose subject starts `SET n -` or has `> SET n` is kept as `internal_shortlist`; other internal mail is ignored |
| Reading the subject | `houseSubject` in `src/lib/mailMatch.ts` | Reads `SET 2 - CLIENT - ROLE - 4 CVs` and `CLIENT > ROLE > SET 2`; strips `RE:`, `FW:`, `REVISED -` |
| Sets | `opsClientSets` (`convex/schema.ts`) | One row per set: `setNumber`, `candidates`, `state`; made today from TA's `client_set.ready` event |
| The Sets tab | `app/(positions)/positions/[id]/tabs/sets/` | `SetTabs` (one tab per set), `Submissions` (All / Internal / External shortlist) |

**The missing piece:** an `internal_shortlist` mail is kept and then nothing happens to it.
No code reads its table, finds its position or makes a set (`desk.ts` never routes it).

## Sample subjects, and what each must give

| # | Subject | Set | Client | Role | Location | CVs | Result |
|---|---|---|---|---|---|---|---|
| 1 | `SET 1 - NORTHWIND - HEAD OF FINANCE - COLOMBO - 1 CV` | 1 | NORTHWIND | HEAD OF FINANCE | COLOMBO | 1 | Match |
| 2 | `SET 2 - BLKT - GENERAL MANAGER OPERATIONS - BANGLADESH - 4 CVs` | 2 | BLKT (a code) | GENERAL MANAGER OPERATIONS | BANGLADESH | 4 | Match through the client's short code |
| 3 | `SET 3 - NORTHWIND - HEAD OF FINANCE - 2 CVs` | 3 | NORTHWIND | HEAD OF FINANCE | — | 2 | Match if the client has only one such role open |
| 4 | `RE: SET 2 - BLKT - GENERAL MANAGER OPERATIONS - BANGLADESH - 4 CVs` | 2 | | | | | The Director's reply: same set, read the decision |
| 5 | `REVISED - SET 2 - BLKT - GENERAL MANAGER OPERATIONS - BANGLADESH - 3 CVs` | 2 | | | | 3 | A new **version** of set 2, not a set 5 |
| 6 | `NORTHWIND > HEAD OF FINANCE > CONSOLIDATED MAIL` | — | | | | | Consolidated mail: already handled elsewhere, not a set |
| 7 | `SET 4 - ACME - GM - OPERATIONS - KANDY - 2 CVs` | 4 | ACME | GM - OPERATIONS? | KANDY | 2 | **Ambiguous**: the role has a ` - ` in it. Goes to "Needs a person" |
| 8 | `Shortlist for Acme` | — | | | | | Not a set mail. Ignored as internal chatter |

The reading rule, left to right after the prefixes are stripped:

- `SET n` is the set number. Without it, the mail is not a set mail.
- the last part, `n CV` / `n CVs`, is the count the TA claims;
- the first part after `SET n` is the **client** (a name or a short code);
- the last part before the count is the **location** when it matches the position's location;
- everything between is the **role**.

Change needed in `houseSubject`: keep the location part instead of dropping it, and return
the claimed count. Today `SET 1 - X - ROLE - MALABE - 1 CV` loses `MALABE`.

## Sample mail thread

What lands in the inbox is a thread. The Director's reply sits on top. The TA's mail is
quoted beneath it.

```
From:    Director <director@career141.com>
To:      Nadeesha (TA) ; ops team inbox
Subject: RE: SET 2 - BLKT - GENERAL MANAGER OPERATIONS - BANGLADESH - 4 CVs

Dear Nadeesha

All Shortlisted

Thank You
<signature>

On 15 Dec 2026, at 5:22 PM, Nadeesha Perera <nadeesha@career141.com> wrote:

Dear Sir,

Please find the attached Shortlisted CV for the above-mentioned position

NO | NAME             | AGE | NOTICE    | NOTES                                      | CURRENT COMPANY  | CURRENT DESIGNATION   | CURRENT REMUNERATION | EXPECTED REMUNERATION
1  | Kasun Fernando   | 47  | 2 months  | › Total experience 21 yr › Outerwear, 2000 workforce | Riverbank Apparel | Head of Operations    | 8000 USD             | 10000 USD
2  | Ruwan Silva      | 47  | 1 Month   | › Total experience 19 yr › Jackets, SMV 3-18          | Hillside Knits    | GM - Operations       | LKR 600K take home   | 5000 USD
3  | Chaminda Perera  | 52  | Immediate | › Total experience 23 yr › 2000 employees             | Coastline Mfg     | Plant Head            | 700K basic + 180K fuel | 7000 USD
4  | Dinesh Jayasuriya| 49  | Immediate | › Total experience 25 yr › Nike, Levi's               | Lakeview Garments | Factory Manager       | 6500 USD             | 7500 USD

DATE   | ASSIGNEE | 100% / FOLLOW UP | NO.OF L EFFORT | SETS     | DA | SCOOP | L | POST | ADD-ONS | BACK-UP
15 Dec | Nadeesha | 100%             | 15             | 2 · 3 CVs| 0  |       |   |      |         |

Attachments: Kasun Fernando CV.pdf, Ruwan Silva CV.pdf, Chaminda Perera CV.pdf, Dinesh Jayasuriya CV.pdf
```

Replies seen so far, and what each means:

| Reply on top | Decision |
|---|---|
| `All Shortlisted` from job orders or Shamra | Every candidate in the table is approved; the set appears |
| Any reply from someone else | Shown on the mail, approves nothing |
| `1 and 3 only` / `Shortlisted: 1, 3` / `Drop 2` | Some approved. Read as a **suggestion**; a person confirms |
| `Hold` / `Not suitable` / anything else | No decision read. Shown as "Reply received, not read" with the text |
| No reply yet | "Waiting for the Director's review" |

## What we take from one thread

| Field | From | Example |
|---|---|---|
| Set number | subject | 2 |
| Version | `REVISED` prefix count | 1 (2 after one revision) |
| Client | subject, through name or short code | BLKT → the client record |
| Role, location | subject | GENERAL MANAGER OPERATIONS, BANGLADESH |
| Position | client + role + location (see matching) | the Ops position |
| Sent by (TA) | `From` of the quoted mail, or the first mail in the thread | Nadeesha |
| Sent at | the quoted mail's date line, else the earliest mail in the thread | 15 Dec 2026, 5:22 PM |
| Candidates | the first table: one per row | 4 rows |
| Per candidate | NO, NAME, AGE, NOTICE, NOTES, CURRENT COMPANY, CURRENT DESIGNATION, CURRENT and EXPECTED REMUNERATION, kept as written | as above |
| CV file | the attachment whose name contains the candidate's name | `Kasun Fernando CV.pdf` |
| Reviewed by | `From` of the top reply | Director |
| Decision, at | the top reply's first line, its date | All shortlisted, 16 Dec |
| Tracker row | the second table (DATE … BACK-UP) | kept as written, not used for any rule (see the questions) |
| The mail itself | message id | so the set always links back to the exact mail |

**Counts are checked, never trusted.** The subject says 4 CVs, the table has 4 rows, the
tracker row says `2 · 3 CVs`, and 4 files are attached. The **table rows** win. When the
numbers disagree the set shows "The subject says 4 CVs, the table has 3 rows" so a person
looks.

## Matching

**Position.** In this order; the first that gives exactly one open position wins:

1. a reply to a thread already filed on a set → that set's position;
2. client + role + location, where the client matches by name **or short code**, the role by
   `sameName`, and the location against the requirement's `locations`;
3. client + role, if that client has only one open position with that role.

Two or more positions, or none → the mail goes to **"Set mails to file"** with the reason.
A person picks the position once, and the thread's later replies follow it.

Client short codes (`BLKT`, `NWD`) cannot be guessed from the name. Each client gets an
optional list of short codes. When a person files a mail by hand, the code in its subject is
offered to be saved on that client, so it is asked only once.

**Set.** One set per position + set number. Whether the TA's `client_set.ready` event or the
mail arrives first, both fill the same `opsClientSets` row, never two. `REVISED` replaces
the members and keeps the earlier version visible.

**Candidates.** Names only, so a match to the TA pipeline (`candidateName` for that opening)
is a suggestion:

- one exact match → linked to that TA application;
- none, or two with the same name → kept as "Not found in TA" with the name from the mail, and a person links it.

A candidate is never dropped because TA does not know them.

## What the Sets tab shows

The existing per-set tab gains the mail's details. No new screen.

```
Sets   [ Set 1 ]  [ Set 2 · 4 CVs ]  [ Set 3 ]

Set 2 · GENERAL MANAGER OPERATIONS · BANGLADESH
Sent by Nadeesha, 15 Dec 5:22 PM · Reviewed by the Director, 16 Dec: All shortlisted
From the ops inbox · Open the mail ↗              ⚠ Tracker row says 3 CVs, the table has 4

 #  Name               Age  Notice     Now                               Expected   Review        CV     TA
 1  Kasun Fernando     47   2 months   Head of Operations, Riverbank     10000 USD  Shortlisted   View   Linked
 2  Ruwan Silva        47   1 month    GM - Operations, Hillside Knits   5000 USD   Shortlisted   View   Linked
 3  Chaminda Perera    52   Immediate  Plant Head, Coastline Mfg         7000 USD   Shortlisted   View   Not found in TA · Link
 4  Dinesh Jayasuriya  49   Immediate  Factory Manager, Lakeview         7500 USD   Shortlisted   View   Linked
    ▸ Notes and current pay open per row
```

The review column reads **Waiting for review**, **Shortlisted** or **Not shortlisted**.
Only shortlisted candidates can go into the client mail, as today.

## The work, in order

Each step is its own pull request, tests first, against invented mails only.

1. **Read the subject fully** (`src/lib/mailMatch.ts`): location, claimed count, version from
   `REVISED`. Tests: every row of the sample subjects table above.
2. **Read the body** (new `src/lib/setMail.ts`, pure): split the top reply from the quoted
   mail; read the first HTML table into candidate rows by its header names, not by column
   position; read the tracker table; read the decision line. Plain text is the fallback.
   Tests: the sample thread, a thread with no reply, a partial pick, a reply with a forwarded
   table, a table cut at 20,000 characters (must say "incomplete", never pass as whole).
3. **Short codes on the client**: an optional `shortCodes` list on `opsClients` (a migration
   with `dryRun`), editable on the client page.
4. **File it** (`takeInbound` in `src/data/desk.ts`): route `internal_shortlist` to the new
   reader, match position and set as above, write the set, link the source mail. Unsure →
   the "Set mails to file" list in the inbox screen.
5. **Show it** on `SetTabs`: the header line, the review column, the mismatch warnings, the
   link to the mail, and "Link to TA" for unmatched names.
6. **Pilot** on the real inbox, read-only, with the owner's go-ahead.

## Open questions for the owner

1. **The inbox.** What is the exact address? Do the Director's and leads' replies always
   CC it, or only sometimes?
2. **Subject order.** Is it always `SET n - CLIENT - ROLE - LOCATION - n CVs`? Is the
   location always there? Is there a list of client short codes (what each one stands for)?
3. **The review.** Approvers are decided (job orders, Shamra). How do they write a partial
   pick or a rejection?
4. **The counts.** In the example the subject says 4 CVs but the tracker row says `2 · 3 CVs`.
   What does the SETS column mean? Should we trust the table?
5. **The tracker row** (DATE, ASSIGNEE, 100%, L EFFORT, DA, SCOOP, L, POST, ADD-ONS,
   BACK-UP): store it and show it, feed the TA's effort numbers, or ignore it?
6. **Pay on screen.** Should current and expected pay be visible to everyone who opens the
   position, or only to some roles?
