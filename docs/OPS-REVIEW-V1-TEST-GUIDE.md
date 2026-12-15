# Manual test guide: review v1 changes (PRs 92 and 93)

Test on the laptop with invented data. Nothing is sent to anyone.
Mark each row **P** (pass) or **F** (fail). For a fail, write what you saw and take a screenshot.

## 0. Set up

1. Stop any running local app (Ctrl+C in its terminal).
2. Get the merged code:
   ```powershell
   git switch main
   ```
   ```powershell
   git pull
   ```
3. Start Docker Desktop, then start the app. This also gives the local backend the new fields.
   ```powershell
   & "C:\Program Files\Git\bin\bash.exe" -lc "sh deploy/local/start.sh"
   ```
4. Open http://127.0.0.1:3300. Use two windows so both people stay signed in:

| Window | Sign in as | Role |
|---|---|---|
| Normal | **Chathura** | Ops person |
| Private / incognito | **Binath** | Ops lead |

## 1. Prepare the test data (Ops lead, 10 minutes)

| # | Do this | Used by |
|---|---|---|
| D1 | **Clients › Add a client**: company "Test Hotels", industry "Hospitality", countries "Sri Lanka, Maldives, sri lanka", contact name and email (use an @example.com address). No intro call. | C tests |
| D2 | **+** › **Task**: assign to Chathura, title "Follow up with Test Hotels", due **yesterday** | A, B tests |
| D3 | **+** › **Task**: assign to Chathura, title "Check the JD", due today, tick **Requires my approval** | B tests |
| D4 | **+** › **Task**: assign to Chathura, title "Call Test Hotels", due today | B tests |

---

## 2. Ops person (Chathura)

### A. My work: words

| # | Steps | Expected | P/F |
|---|---|---|---|
| A1 | My work › **Today** | The first number is **Pending**. The word "Late" is nowhere. | |
| A2 | My work › **Tasks** | The first tile and column say **Follow Up**. The subtitle says "… to follow up". D2 is in that column, tagged "Follow Up · 1 day". | |
| A3 | Same page | The **Waiting for** tile says "you wait on a client, candidate or Lead". | |
| A4 | Open D4, set the state to **Waiting on someone**, write who, save. Back to Tasks. | It moves to **Waiting for**. | |
| A5 | Open D4 again, set it back to open, save. | It leaves **Waiting for**. | |
| A6 | Open D3 and send it for approval. | It moves to **Waiting for** ("Ops Lead approval"). Leave it there for L-B1. | |
| A7 | My work › **Drafts** | The tile reads "Follow-ups". Each draft row has a coloured type chip. | |

### B. Activity colours

| # | Steps | Expected | P/F |
|---|---|---|---|
| B1 | Today › **Do first** | Each row has a type chip (Follow up, Call, Task…) with the due words under it. | |
| B2 | Compare chips on Today, Tasks and Drafts | The same type has the same colour everywhere. No type chip is amber. | |
| B3 | Today › the two category cards | Each category has a coloured dot. | |
| B4 | Narrow the window to phone width | Phone rows also show the type chip and nothing overlaps. | |

### C. Clients

| # | Steps | Expected | P/F |
|---|---|---|---|
| C1 | **Clients** | It opens on **All**. The chips are All, Active, Quiet, Leads, Mine. No Signed / Not signed. | |
| C2 | Look at the cards | Small, near-square, several per row: coloured initial, name, "Hospitality · Sri Lanka, Maldives" on D1, Open roles, Placed this year, one status chip. | |
| C3 | Click Active, Quiet, Leads, Mine, then the lit chip again | Each filters. The lit chip clears back to All. | |
| C4 | On a card: the card itself, **Open roles**, the contact circle, the **⋯** menu | Each opens its own thing. The circle and menu do not open the client page. | |
| C5 | Open D1 | Chips under the name: **Hospitality**, **Sri Lanka**, **Maldives** (Sri Lanka once). | |
| C6 | **Contacts** tab › edit the contact: job title "Head of HR", LinkedIn `https://www.linkedin.com/in/test` | Saved. The job title and a **LinkedIn** link show. | |
| C7 | Put `https://google.com` as the LinkedIn link | Refused: "A LinkedIn link starts with https://www.linkedin.com/". | |
| C8 | Check the **Sends** box still says `hr` | Still `hr`: the job title did not change who gets CV sets. | |
| C9 | **Billing and details**: change industry and countries, save, reload | The chips show the new values. | |
| C10 | **Clients › Agreements** | Chips **All · Signed · Not signed**. | |
| C11 | Press each chip | Not signed shows To send, Following up, Changes wanted. Signed shows Signed and Done. | |
| C12 | Press **Call [name]** on a client with a phone number | The computer offers a normal phone call, not Teams. | |

### D. Inbox

| # | Steps | Expected | P/F |
|---|---|---|---|
| D-1 | **Inbox › Team news** | FOLLOW shows three switches, **My clients** on. | |
| D-2 | Post a note "Test note" | It appears. The invented sample news disappears (that is expected). | |
| D-3 | Press **Placements only** | The note is hidden. Only offers and joinings show. | |
| D-4 | Press **All**, then **My clients** | The note shows in both. The switch follows your choice and the address changes. | |
| D-5 | **Inbox › WhatsApp** | The chat upload box is there. | |

### E. Calendar

| # | Steps | Expected | P/F |
|---|---|---|---|
| E1 | **Calendar** | **Mine** and **Team** show. **No** person names. | |
| E2 | Press the top button | It says **Start a Discussion**, and so does the panel title. | |
| E3 | Read the External form | "Client attendees' emails", "the discussion is booked", button **Start discussion**. | |
| E4 | Switch to **Internal** | "Leadership attendee", button **Book discussion**. | |
| E5 | Type `?person=` plus anything after the Calendar address | Nothing changes: an Ops person cannot pick a person. | |

### F. Positions

| # | Steps | Expected | P/F |
|---|---|---|---|
| F1 | **Positions** | Tiles in order: Priority, Active, Fence, Hold, Placed, Lost. | |
| F2 | Filters and colour key | **Action required**, not "Needs you". | |
| F3 | Open a role that needs something | The card title is **Action required**, with reasons and buttons. | |

### G. Notes and enquiries

| # | Steps | Expected | P/F |
|---|---|---|---|
| G1 | **+** › **Note** | No "For" list. Save: "Kept as a private personal note…". | |
| G2 | **Clients › Enquiries**, click an enquiry | The board stays. A drawer opens with the form for its step. | |
| G3 | Close the drawer | Back on the board. | |
| G4 | Open an enquiry, copy `/leads/<id>` from a link, paste it in a new tab | It lands on the right board with the drawer open, not an error page. | |
| G5 | On an enquiry with a **held** call, correct the call notes and save | "Call details saved." The requirement takes the new role, package and JD, unless someone had typed over it. | |

---

## 3. Ops lead (Binath)

Repeat A1, B2, C1, C2 and F1 once. Then:

### L-A. Notes to the team

| # | Steps | Expected | P/F |
|---|---|---|---|
| A1 | **+** › **Note** | A **For** list of Ops people and leads, nobody ticked. | |
| A2 | Write a note, tick nobody, save | Private note, for you only. | |
| A3 | Write a note, tick Chathura and one other, save | "Sent as a task to 2 people." | |
| A4 | In Chathura's window: bell and Tasks | A notification and the task are there. | |
| A5 | Chathura completes their copy | The other person's copy stays open. | |

### L-B. Approvals and tasks

| # | Steps | Expected | P/F |
|---|---|---|---|
| B1 | My work › **Approvals** | D3 is waiting. | |
| B2 | Approve it, then check Chathura's Tasks | It has left **Waiting for**. | |
| B3 | Open http://127.0.0.1:3300/?view=tasks | Your own board also says **Follow Up**. | |

### L-C. Team calendar

| # | Steps | Expected | P/F |
|---|---|---|---|
| C1 | **Calendar** | First names of the other Ops people sit beside Mine and Team. | |
| C2 | Press **Chathura** | Only Chathura's items. Mine and Team are not lit. | |
| C3 | Change week, then change the type filter | Chathura stays selected. | |
| C4 | Press **Team** | The person filter clears. | |

### L-D. Team news and clients

| # | Steps | Expected | P/F |
|---|---|---|---|
| D1 | Inbox › Team news › **My clients** | Events for clients you own, plus notes. Someone else's client events are hidden. | |
| D2 | **All** | Everything. | |

---

## 4. What cannot be tested on this laptop

| Feature | Why | Where to test it |
|---|---|---|
| **Next follow-up chip** on an agreement card | An agreement is only "sent" once its PDF is made, and the laptop has no LibreOffice. If your data already has one in **Sent · following up**, check it here: blue chip when coming, red when due. | The preview or pilot server |
| **Enquiry from an email** | No button creates mail from a stranger in opsteam@, job@, joborders@ or hello@. "Pretend a client replies" delivers to your own box only. Automated tests cover the rule, not the screen. | A server with mail reading on, using a test sender |
| Actually sending mail or WhatsApp, real Teams meetings | No credentials, on purpose | Pilot server |

For the enquiry email on a server: send a mail from an outside test address to opsteam@. Expect a "Looks like a new
enquiry" box; **Save the enquiry** creates it and files the mail; **Not an enquiry** needs a reason and the box does
not come back.

## 5. Result

| Area | Passed | Failed | Notes |
|---|---|---|---|
| Ops person | | | |
| Ops lead | | | |
