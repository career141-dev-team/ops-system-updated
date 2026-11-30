# 36 · Plan 34: what is built, and what is left

As of 30 Nov, on branch `hdbinath/position-book-feedback` (pull request 61, **not merged, so not live**). It covers
plan [34](34-NOV29-FEEDBACK-PLAN.md), the work asked for on 30 Nov, and plan [35](35-SET-CV-UPLOAD.md).

**How it was checked:** the commits since plan 34 was written, and code searches for the open items. Items built in pull request 61
were tried on sample data unless noted; the earlier merged ones were not re-tried. Nothing was run on the Convex store or on a phone-sized screen.

Sizes are plan 34's: **S** about a day or less, **M** a few days, **L** a week or more.

# Part 1 · Built

## Merged to `main` before 30 Nov's work (pull request 60)

Whether the live site has it was not checked: it needs the manual "Deploy production" run.

| ID | What |
|---|---|
| Pull request 58 | The agreement is worked on the client's Agreement tab; broken sends fixed (plan 33 batch 1) |
| F13 | Narrower position cards, following the owner's role card |
| F14 | Three card colours with a key |
| F16 | Filters behind an icon |

## In pull request 61

### Creating a position and the list

| ID | What |
|---|---|
| F15 | Priority P1 to P5, in colour, changed from the card |
| New | New position takes client type, priority and primary TA; location is required |

### Inside a position

| ID | What |
|---|---|
| New | Header details as tags (the client tag opens the client); three-dot menu with icons |
| New | **Book a meeting**: client or candidate, Teams or phone, with a four-step progress line |
| New | **Candidate feedback**: who was asked, and where each testimonial was added |
| New | Interview board cards drag one column forward (a real mouse drag is not confirmed) |
| F20 | **Coming up** replaces the week view |
| F19b | Nationality typed by Ops, "Not recorded" until then |
| New | **Sets**: a tab for each set; Ops makes sets, adds people, exports one set or all |
| New | Many CVs uploaded to a set at once (stored on the laptop only; **never tried on R2**) |
| F25–F28 | Internal hiring: stage checks, drag and drop, this vacancy's coming interviews, CV upload on the vacancy with a duplicate warning |

### Partly built

| ID | Done | Still to do |
|---|---|---|
| F17 | "Ask AURA" on the Positions list's black box | The black boxes on the client page and inside a position |
| F19 | The Sets tabs show each person with set, stage and nationality | The Overview "Where each person is now" board: one card per person |
| F24 | Main Ops, Backup Ops and TA show as tags | Plain history wording, names on TA and Ops changes, a People card |
| F10 | Labelled client details in the agreement's Edit popup | One labelled form for Add and Edit client; the Contacts tab |

# Part 2 · To build

## A · Before pull request 61 is released

| What | Why |
|---|---|
| Connect R2 to **Ops' own bucket** (`R2_BUCKET` and its three keys) and upload one test CV | Not connected. The local `.env` named `recruitment-cvs-prod`, which must not be used |
| Redeploy the Convex functions, then run on the Convex store | New fields: priority P4/P5 and testimonials |
| Drag a card with a real mouse | Only scripted drag events worked |
| Decide the client Teams meeting | It is booked as the requirement call: the TA lead is told the client has signed, and the invite is ticked to send |
| Confirm clients may see Nationality | "Copy for the client" now includes it |
| Try: send an Ops-made set; record an answer for a hand-added person | Not tried |
| Look at the failing Cloudflare "Workers Builds" checks | They also failed on earlier branches and pass on `main`; cause not read |
| Review, merge, then run "Deploy production" with the owner's approval | Merging alone releases nothing |

## B · Navigation (plan 34 Phase A)

| ID | What | Size |
|---|---|---|
| F1 | A meeting in the calendar (and in Coming up) must not open the old leads page | S |
| F2 | Remove the leads record page: move its forms to the client page and enquiry drawer (needs D1) | L |
| F3 | One clear "Open the position" button on a calendar interview | S |
| F4 | Back returns to where you came from | M |
| F5 | Back from holds points at a filter that does not exist | S |

## C · Clients (Phase B)

| ID | What | Size |
|---|---|---|
| F6 | Local and international filter; extra filters behind an icon | S |
| F7 | Less cluttered client cards (D3) | S |
| F8 | A client's positions as a readable table | S |
| F9 | Add a position without leaving the client page | S |
| F10 | The rest of the client form | M |
| F11 | Saving on Contacts stays on Contacts | S |
| F12 | Client history (D4) | – |

## D · Interview actions (plan 33 batch 2, do before F18 and F21)

| ID | What |
|---|---|
| G10 | Starting an interview: the booking panel now does it for a shortlisted candidate; creation on shortlist and next round to check |
| G11 | Move and cancel a booked interview |
| G12 | Record a no-show |
| G13 | "Preview & book" with time and link fields |
| G14 | When every offered time is declined |

## E · Rest of the position page

| ID | What | Size |
|---|---|---|
| F18 | Strip: interviews 1, 2, 3 and Guarantee (D6) | M |
| F21 | Three interview round sections | M |
| F22 | Visible Edit buttons on requirement, hand-over, job description and adverts (D8) | M |
| F23 | Strategy list closed until "Assign a strategy" | S |
| F17, F19, F24 | The remaining parts above | S–M |

## F · Reading the uploaded CVs (plan 35)

| Where | What |
|---|---|
| TA repository (its own pull request, adding only) | Routes to take a CV, queue it, and return status and fields; an Ops flag that **scores without outreach or stage moves** |
| Ops | Show each file as reading, read or needs a look; correct details; add to the set |
| Open | C1 create the person in TA? · C3 limits (built today: 20 files, 25 MB together) · C4 who fills nationality |

## G · Internal hiring (Phase E)

| ID | What | Size |
|---|---|---|
| F29 | Check the live storage settings | S |

## H · The assistant, AURA (Phase F)

| ID | What | Size |
|---|---|---|
| F30 | Open the right page | S |
| F31 | Add a client, position or vacancy | M |
| F32 | See and edit client details and contacts | M |
| F33 | Client reports (D11) | M |
| F34 | Internal hiring actions | M |
| F35 | Link to the upload panel | S |
| F36 | Every other screen action | L |

On the live site AURA also needs the AI switch on and a model key.

## Related gaps from plan 33 not rechecked here

G15 and G25–G28 (internal hiring), G23 (interview split), G24 (export all of a client's positions), G30 (My Work
lists), G31 (unassigned positions), G33 (daily set message). The rest of plan 33 was not reviewed for this page.

# Decisions still needed

| # | Question | Suggested |
|---|---|---|
| D1 | Move meetings and the requirement off the enquiry page? | Yes |
| D2 | Changing a sent or signed agreement | Sent: a new version. Signed: read-only |
| D3 | Remove position titles from client cards? | A count only |
| D4 | What should client History show? | Owner to say |
| D6 | Confirm Guarantee returns to the position strip | Yes |
| D8 | May a locked requirement be edited? | No; unlock with a reason |
| D10 | "One R2 storage": the Ops store? | Yes, Ops' own bucket |
| D11 | What goes in a client report? | Positions, stages, counts, people |
| D12 | May AURA tell salaries and fees? (1 as highest priority is built) | Only to people with money access |
| C1, C3, C4 | Plan 35 | See that page |

# Suggested order

1. Part 2 **A**, then release pull request 61.
2. **B** (F1, F3, F4, F5), then F9 and F11.
3. **D**, then **E**.
4. **F** (the TA pull request first).
5. **G**, then **C**, F2.
6. **H**.
