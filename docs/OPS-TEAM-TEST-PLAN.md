# Ops system: test plan for the ops team

**Status: draft for approval (10 Dec 2026).** Written against `main` as deployed on 4 Dec.

Each ops person goes through every page, tries what the page is for, and writes down two things:

1. **Does it work?** Did each thing do what you expected?
2. **What do you need?** What is missing, what is in the wrong order, and what would make your day easier?

This is not an exam. "I did not understand this page" is a useful answer. Your wish list matters as much as the ticks.

About 3 hours in total. You can do two or three pages a day.

---

## For the test lead, before handing this out

Check these on **Settings → Automation health** and tell the testers the answers. They decide which messages in the plan are faults and which are expected.

| Question | Answer |
|---|---|
| Is sending on? If yes, is the outbound lock on with **only binath@career141.com and the testers' own addresses** in the allow list? | |
| Is mail reading on (the Inbox says "Read every five minutes")? | |
| Is Teams on (meetings get a real Teams link)? | |
| Is AURA (AI) on? | |
| Is the TA link on, or on sample data? | |
| Is WhatsApp connected? | |

If sending is **not** locked to those addresses, do not start the test until it is.

---

## Rules for the test (read these first)

- **One made-up client for the whole test.** Call the company **ZZTEST** and your initials, for example **ZZTEST HB**. Use made-up names for people.
- **Every client and client contact uses the email binath@career141.com** (the test client's inbox), and your own phone number. Anything that goes "to the client" lands there and the client's replies come back from there, so client mail is easy to tell apart from your own. Nothing reaches a real client.
- **Before you press Send or Approve, read the "To" line.** It must be binath@career141.com or your own address. If it is anyone else, stop.
- **Do not change real clients, positions or invoices.** Looking is fine.
- **Delete only your own ZZTEST records**, and only at the end. Deleting cannot be undone.
- If something goes wrong, **do not keep trying.** Take a screenshot, write what happened in the "What happened" column, and move on.
- Some buttons are only for the ops lead or accounts (for example moving a client to another owner, or recording a payment). If you get "Only the ops lead…" or "kept by accounts…", that is expected. Tick **Yes**, and write it in your wish list if you think you should be able to do it.

## Messages that are expected, not faults

Depending on what the test lead says is switched on, you may see:

- "Sending is switched off." or "Test mode: sent to X instead of Y."
- "Teams is switched off in Settings, so paste a meeting link or address."
- "Mail reading is off."
- "AI is off: …" (when asking AURA, or pressing "Read it", "Summarise their history", "Say the brief instead of typing it").
- "The Ops WhatsApp number is not set up yet." or "… once WhatsApp is connected."
- "… not connected yet." (for example promoting a back-up, or adding a candidate from a CV).

Write them down if they block your work, but they are not bugs.

## How to fill it in

For each row, mark **Worked?** as **Yes**, **Partly** (it worked but something was odd), **No**, **Not clear** (you were not sure what to do or what the page meant), or **Could not test**. For anything but Yes, write what happened, and what you expected to happen. For Not clear, say what was not clear and what would make it clear.

After each page, fill in **Your thoughts**. That part is the most important.

---

## Page 1. My work (the first page after sign-in)

*For: seeing what you must do today, approving emails, your calls and tasks.*

| # | Try this | You should see | Worked? | What happened |
|---|---|---|---|---|
| 1.1 | Sign in and look at the page | Your name and a short line about today's work | | |
| 1.2 | Look at the tabs: Today, To approve, Calls, Tasks | Each opens; none is empty by mistake or shows an error | | |
| 1.3 | Press "Start with …" | The first thing to do opens | | |
| 1.4 | Open **To approve** and open one email | The To line, subject and words are clear; you can Approve, Edit or Copy | | |
| 1.5 | Edit a test email (to binath@career141.com or yourself), then approve it | Your change is kept and it is sent (or marked blocked if sending is off) | | |
| 1.6 | Open **Calls**, open a call and record an answer (Shortlisted or Rejected), then Save | "Written down." | | |
| 1.7 | Open **Tasks**, move one task to Tomorrow | "Moved to …" and it leaves today's list | | |
| 1.8 | Mark a task **Done** | It leaves the list | | |

**Your thoughts on My work**
- Is this what you need to see first thing in the morning? ☐ Yes ☐ Partly ☐ No
- What is missing from this page? ______________________________
- What would you change or move? ______________________________

---

## Page 2. Inbox: email

*For: reading and answering client email from your own mailbox.*

| # | Try this | You should see | Worked? | What happened |
|---|---|---|---|---|
| 2.1 | **Receive:** from your personal email, send a message to your work address. Wait 5 minutes or press **Read now** | It appears in **Inbox** | | |
| 2.2 | Open it | The whole conversation shows clearly, including formatting and images | | |
| 2.3 | Send yourself one with an attachment | You can see the attachment's name | | |
| 2.4 | **Reply:** type an answer and press **Send** | It goes, and shows in **Sent** | | |
| 2.5 | **Draft:** reply again, this time press **Save as draft** | "Drafted…"; it is in **Draft** and in My work → To approve | | |
| 2.6 | Approve that draft from To approve | It is sent and shows under the conversation | | |
| 2.7 | **New message** to yourself, with a subject and CC, and press **Send** | It arrives in your personal email | | |
| 2.8 | **New message** → **Save as draft** | "Drafted. Nothing goes until you approve it." | | |
| 2.9 | ⋯ → **Forward** a test email to yourself | Opens with the email quoted; it arrives | | |
| 2.10 | **File it** under your ZZTEST client | It shows on the client's History | | |
| 2.11 | **Archive** a test email | "Archived: marked as dealt with." and it leaves the Inbox | | |
| 2.12 | ⋯ → **Delete** a test conversation | "Conversation deleted." | | |
| 2.13 | Press the microphone and speak a reply | Your words appear in the box | | |
| 2.14 | Press **Read it** (AURA) on an email | A short summary, or "AI is off" | | |

**Inbox: WhatsApp and Team news**

| # | Try this | You should see | Worked? | What happened |
|---|---|---|---|---|
| 2.15 | Switch to **WhatsApp** | A list of client replies to record, or "once WhatsApp is connected" | | |
| 2.16 | Switch to **Team news**, write a note and **Post** | "Posted to Team news." | | |
| 2.17 | Delete your own note | It is gone | | |

**Your thoughts on the Inbox**
- Could you use this instead of Outlook for client email? ☐ Yes ☐ Partly ☐ No
- What do you do in Outlook that you cannot do here (attach a file, signature, folders, search…)? ______________________________
- What is missing? ______________________________

---

## Page 3. Calendar

*For: seeing interviews, client meetings and calls for the week, and starting an interview.*

| # | Try this | You should see | Worked? | What happened |
|---|---|---|---|---|
| 3.1 | Open the page | This week, with your meetings and interviews | | |
| 3.2 | Switch **Week view** / **Table view** | Both show the same things | | |
| 3.3 | Go **Earlier week** and **Later week** | The dates change correctly | | |
| 3.4 | Switch **Mine** / **Team** | The list changes | | |
| 3.5 | Use **Show**: Client interviews, Internal interviews, Client meetings, Teams / Outlook | Each narrows the list | | |
| 3.6 | Find the intro call you book in Page 4 | It is on the right day and time | | |
| 3.7 | Find the interview you book in Page 8 | It is on the right day and time | | |
| 3.8 | Compare with your Outlook calendar | Your Outlook meetings show here too (only if Teams is on); nothing is shown twice | | |
| 3.9 | Click an item | You can Open it, Move it, Copy link, Join in Teams | | |
| 3.10 | **Move** an item to another time | The new time shows | | |
| 3.11 | Press **Reconfirmed** on an interview | It is marked reconfirmed | | |
| 3.12 | **Start an interview** → External (client), for your ZZTEST position | "Started. Ask the client for times." (or "The client books it") | | |
| 3.13 | **Start an interview** → Internal (Career141) and **Book interview** | It appears on the calendar | | |

**Your thoughts on the Calendar**
- Could you plan your week from this calendar? ☐ Yes ☐ Partly ☐ No
- Which meetings or dates are missing (joining dates, guarantee dates, follow-ups…)? ______________________________
- What else do you need? ______________________________

---

## Page 4. Clients: overview and adding a client

*For: all your clients at a glance, and adding a new one.*

| # | Try this | You should see | Worked? | What happened |
|---|---|---|---|---|
| 4.1 | Open **Clients** | A card per client, with tabs Overview, Enquiries, Agreements | | |
| 4.2 | **Add a client**: ZZTEST + your initials, email binath@career141.com, your own phone, and book an intro call for tomorrow | "Saved. ZZTEST … is now a client." | | |
| 4.3 | Try to add a company with "Bank" in its name | It is refused (we do not work with banking and finance) | | |
| 4.4 | Try to add ZZTEST again | It says the client already exists | | |
| 4.5 | Use the filters: Signed, Not signed, Active, Quiet, Mine | The list narrows correctly | | |
| 4.6 | Click the contact circles on your card → **Add** a second contact (made-up name, email binath@career141.com) | The contact is saved and shows on the card | | |
| 4.7 | **Edit** that contact, then **Remove** it | It asks first, then "Removed." | | |
| 4.8 | Click **Open positions** on a card | A list of the client's positions | | |
| 4.9 | Press the check-in button → **Copy check-in** | A message ready to paste | | |
| 4.10 | ⋯ → **Edit** on your ZZTEST card | You can change the details | | |

**Your thoughts on Clients**
- Can you find a client and see where they stand quickly? ☐ Yes ☐ Partly ☐ No
- What do you want to see on the client card that is not there? ______________________________
- What is missing? ______________________________

---

## Page 5. One client's page

*For: everything about one client: calls, agreement, contacts, positions, history.*

Open your ZZTEST client.

| # | Try this | You should see | Worked? | What happened |
|---|---|---|---|---|
| 5.1 | Click through the tabs: Overview, Agreement, Contacts, History | Each opens; none shows an error | | |
| 5.2 | **Add a call note** | It saves and shows in History | | |
| 5.3 | ⋯ → **Intro call** → look at the call you booked | It is there with the date; you can Open it or **Mark held or rebook** | | |
| 5.4 | Mark the intro call **held** | It saves; the next step (agreement) is offered | | |
| 5.5 | ⋯ → **Requirement call** → **Book the requirement call** | "Booked, with a reminder the day before and an hour before." | | |
| 5.6 | In the call popup, press **New position**: ZZTEST Production Manager | The position is made and shows on the Positions card | | |
| 5.7 | **Contacts** tab → **Billing and details** → fill in and **Save the details** | "Saved." | | |
| 5.8 | **Contacts** tab → **Move them** to another stage | The stage changes | | |
| 5.9 | ⋯ → **Details, stage and owner** → try to move the owner | Refused for ops people (expected) | | |
| 5.10 | **History** tab → search for a word you wrote | It finds it | | |
| 5.11 | Overview → **Summarise their history** | A short summary, or "AI is off" | | |
| 5.12 | Overview → Positions card → **Export** on a role | A table you can copy | | |

**Your thoughts on the client page**
- Is everything you know about a client in one place? ☐ Yes ☐ Partly ☐ No
- What else do you record about a client today that has no place here? ______________________________
- What is missing? ______________________________

---

## Page 6. Clients: Enquiries

*For: a new enquiry, from first contact to the intro call and the requirement.*

| # | Try this | You should see | Worked? | What happened |
|---|---|---|---|---|
| 6.1 | **Add Enquiries**: start typing a company name | Existing clients are suggested | | |
| 6.2 | Add a new enquiry: ZZTEST2 + your initials, email binath@career141.com | "Saved. … is on the leads list with its two checks waiting." | | |
| 6.3 | Add one with a name close to your ZZTEST client | The duplicate check asks "It's this one" / "None of these" | | |
| 6.4 | Press **Check** on the card; answer the banking question | "It's not finance, keep going" moves it on | | |
| 6.5 | **Book the call** with binath@career141.com as the client | Booked, and on the Calendar | | |
| 6.6 | **It was not held**, then rebook | It lets you rebook | | |
| 6.7 | **It was held** | "Saved…" and it moves to the next stage | | |
| 6.8 | Open the enquiry page; look at the steps: Enquiry, Intro call, Agreement, Requirement, Opening | It shows where you are | | |
| 6.9 | Requirement step: fill in the requirement and **Save the requirement** | "Saved. It can go to the TA System now." | | |
| 6.10 | Try **Not practical at that package** on a second test role | A polite reply is drafted | | |
| 6.11 | **Drop this enquiry** on an extra test enquiry, with a reason | "Closed, with the reason written down." | | |

**Your thoughts on Enquiries**
- Does this follow how you really handle a new enquiry? ☐ Yes ☐ Partly ☐ No
- What do you ask a new client that has no place here? ______________________________
- What is missing? ______________________________

---

## Page 7. Clients: Agreements (and the Agreement tab)

*For: sending the agreement (ESA), chasing it and recording it signed.*

| # | Try this | You should see | Worked? | What happened |
|---|---|---|---|---|
| 7.1 | Open **Clients → Agreements** | Columns for each stage; your ZZTEST client is in the right one | | |
| 7.2 | Click your card | The agreement opens in a window | | |
| 7.3 | On the client's **Agreement** tab: **Start the agreement**, fill in fee, payment days, guarantee days, signatory | They save | | |
| 7.4 | Leave an important detail empty and try to send | It refuses and names the missing detail | | |
| 7.5 | **Make a filled draft to look at** | The agreement with the right names and numbers | | |
| 7.6 | Look at the cover email; change a few words | It uses this client's numbers, no blanks; your words are kept | | |
| 7.7 | **Send the ESA** to **binath@career141.com** → **Approve & send** | It arrives at binath@career141.com with the agreement attached | | |
| 7.8 | **Chase the agreement** | A chase is drafted | | |
| 7.9 | **They want changes** | It moves to the changes column | | |
| 7.10 | **Upload their signed file** (any test PDF) → **It is signed** | The agreement shows Signed | | |
| 7.11 | **Make the final agreement** → **Record countersigned** | It shows as done and can no longer be edited | | |
| 7.12 | Ask Binath to reply, as the client, to the agreement email | The reply appears in your Inbox filed under ZZTEST, and the chase stops | | |

**Your thoughts on Agreements**
- Is the agreement correct, as you would send it to a client? ☐ Yes ☐ No
- Can you tell at a glance who needs chasing today? ☐ Yes ☐ No
- What is wrong or missing? ______________________________

---

## Page 8. Positions

*For: every open position, who owns it and what needs you.*

| # | Try this | You should see | Worked? | What happened |
|---|---|---|---|---|
| 8.1 | Open **Positions** | Every position with client, owner and numbers | | |
| 8.2 | Switch **List view** / **Card view** | Both work | | |
| 8.3 | Use the filters: Mine, Needs you, With the client, On hold, Interviews, Joining | Each narrows the list correctly | | |
| 8.4 | **New position** for your ZZTEST client | "Saved. … is queued for the TA System." (with a warning if the agreement is not signed) | | |
| 8.5 | **Weekly report** → **Build and read it** | A readable report | | |

**One position: Overview, Requirement and adverts, History**

| # | Try this | You should see | Worked? | What happened |
|---|---|---|---|---|
| 8.6 | Open your ZZTEST position; click every tab | Overview, Sets, Interviews, Offer and joining, Guarantee, Requirement and adverts, History. None shows an error | | |
| 8.7 | ⋯ → **Edit**: change the name or priority → **Save changes** | "Saved, and the TA System will be told." | | |
| 8.8 | Overview: **Save salary**, **Save priority** | "Salary saved." | | |
| 8.9 | **Book a meeting** → **Log the call** | The call shows under "Calls logged on this position" | | |
| 8.10 | **Edit** that call, then **Delete** it | "Call updated." then it asks first, "Call deleted." | | |
| 8.11 | **Copy a chase** | A message ready to paste | | |
| 8.12 | Requirement and adverts: **Change the requirement**, **Approve the JD** | "JD approved. Advertising is now open." | | |
| 8.13 | **Request the advert** | "Asked for. Marketing has the flyer to make." | | |
| 8.14 | **Add strategies** (for example Headhunting) | It is listed | | |
| 8.15 | ⋯ → **Hold, close or reopen** → put it on hold, then reopen | Both work | | |
| 8.16 | History: **Add correction** | "Correction recorded in history." | | |
| 8.17 | Type in any window, then close it without saving | It asks before throwing away what you typed | | |

**Your thoughts on Positions**
- Can you see where each of your positions stands without opening it? ☐ Yes ☐ Partly ☐ No
- What is missing? ______________________________

---

## Page 9. One position: Sets (CVs to the client)

*For: building a set of CVs, sending it, and recording the client's answer. You need five small test PDFs.*

| # | Try this | You should see | Worked? | What happened |
|---|---|---|---|---|
| 9.1 | **New set** → **Create the set**, then **Upload** five PDFs | Each becomes a person in the set | | |
| 9.2 | **Add a candidate by hand** | They are added | | |
| 9.3 | **Take out of the set** one person | It asks first, then removes them | | |
| 9.4 | **Download CVs** | One zip with every CV | | |
| 9.5 | **Build the set** → **Preview and send** to **binath@career141.com** | After approval it arrives at binath@career141.com with the CVs | | |
| 9.6 | **Record the answer**: two shortlisted, one rejected with the client's words | It saves; a rejection with no words is refused | | |
| 9.7 | **Chase the client**, or **Log manual chase** | "Manual chase recorded." | | |
| 9.8 | **Client already had this CV** on one person | It is recorded | | |

**Your thoughts on Sets**
- Does this match how you send CVs today? ☐ Yes ☐ Partly ☐ No
- What is missing or slow? ______________________________

---

## Page 10. One position: Interviews

*For: arranging, reminding and recording client interviews.*

| # | Try this | You should see | Worked? | What happened |
|---|---|---|---|---|
| 10.1 | **Book an interview** for a shortlisted person | It asks who arranges it: us or the client | | |
| 10.2 | **Draft the request for times**, then **Record the times** the client gave | They are saved | | |
| 10.3 | **Agree on this time** → **Book it** (tick Teams if it is on) | "Booked. The invite … is drafted … and the reminders are set." It is on the Calendar | | |
| 10.4 | **Reconfirm** with the candidate | "Candidate reconfirmation recorded." | | |
| 10.5 | **Cannot come** on another test interview | It asks for a reason and lets you rebook | | |
| 10.6 | **Mark it held** → **Add the result** (another round, selected, rejected) | The person's stage changes | | |
| 10.7 | **Candidate feedback** and **Reference check** | Both save | | |

**Your thoughts on Interviews**
- Does it fit how interviews really get arranged? ☐ Yes ☐ Partly ☐ No
- What is missing? ______________________________

---

## Page 11. One position: Offer and joining, and Guarantee

*For: after the client picks someone, until 90 days after they join. Ask the TA team to place one test person on your position first.*

| # | Try this | You should see | Worked? | What happened |
|---|---|---|---|---|
| 11.1 | Open **Offer and joining** | The placement with package and joining date | | |
| 11.2 | **Confirm nationality** | It saves | | |
| 11.3 | **Move the DOJ** with no reason, then with a reason | Refused, then saved | | |
| 11.4 | **Record the address** | It saves | | |
| 11.5 | **They joined** | It is recorded; an invoice can be drafted | | |
| 11.6 | **Draft the invoice** | "The invoice is drafted. Look at it, then send it." (accounts send it) | | |
| 11.7 | **Testimonial** → write a request | It waits for approval | | |
| 11.8 | **Offer declined** or **Did not join** on another test person | It asks for a reason; no invoice is made | | |
| 11.9 | **Guarantee** tab | A 90-day count from the joining day | | |
| 11.10 | **Record a leaver** | A replacement search starts | | |

**Your thoughts on Offer, joining and guarantee**
- Did you hear about the placement the same day? ☐ Yes ☐ No
- What is missing? ______________________________

---

## Page 12. Internal Hiring (our own vacancies)

*For: hiring people for Career 141 itself.*

| # | Try this | You should see | Worked? | What happened |
|---|---|---|---|---|
| 12.1 | Open **Internal Hiring**; switch Vacancies / Table / Scoops | Each view opens | | |
| 12.2 | **Open vacancy**: ZZTEST Hiring | It is made | | |
| 12.3 | **Add applicant** (made-up name, your email) | They appear in Call | | |
| 12.4 | **Call outcome** | "Call result saved." | | |
| 12.5 | **Book interview** → Place: Office or Teams | "Internal interview booked and added to Calendar." It shows on the Calendar | | |
| 12.6 | Record the interview result | "Interview result saved." and they move on | | |
| 12.7 | **Reject** another applicant | It asks for a reason | | |
| 12.8 | **Read the CVs**: drop a test CV | The details are read in, or "AI is off" | | |

**Your thoughts on Internal Hiring**
- Does it fit how we hire? ☐ Yes ☐ Partly ☐ No
- What is missing? ______________________________

---

## Page 13. Everywhere: +, search, bell, AURA, account

| # | Try this | You should see | Worked? | What happened |
|---|---|---|---|---|
| 13.1 | **+** → **Note** on your ZZTEST client → **Keep it** | "Kept. It is on Your day tomorrow morning." | | |
| 13.2 | **+** → **Call note** → **Write it down** | "Written down." | | |
| 13.3 | **+** → **Enquiry** | The same form as on Enquiries | | |
| 13.4 | Press **/** and type ZZTEST | Your client, position and others are found | | |
| 13.5 | Click the **bell** → **Open all notifications** | A clear list of what changed on your clients | | |
| 13.6 | Ask AURA: "What is late on ZZTEST?" | A sensible answer, or "AI is off" | | |
| 13.7 | Ask AURA to draft a chase | It shows what it will do and waits for you to say yes | | |
| 13.8 | Profile → **Account & help** → change your name → **Save name** | It saves | | |
| 13.9 | Open the system on your phone | The menu and main pages still work | | |

**Your thoughts**
- What is missing? ______________________________

---

## At the end: clean up

- ⋯ → **Delete client** on your ZZTEST clients. It asks "Are you sure?". This cannot be undone, so check the name first.

---

## Your wish list: what the system still needs

Write everything you need that is missing, one per row. Small things count.

| # | What I need | Which page | Why: what I do today instead | How important |
|---|---|---|---|---|
| 1 | | | | ☐ Must have before I use it ☐ Soon ☐ Nice to have |
| 2 | | | | ☐ Must have before I use it ☐ Soon ☐ Nice to have |
| 3 | | | | ☐ Must have before I use it ☐ Soon ☐ Nice to have |
| 4 | | | | ☐ Must have before I use it ☐ Soon ☐ Nice to have |
| 5 | | | | ☐ Must have before I use it ☐ Soon ☐ Nice to have |
| 6 | | | | ☐ Must have before I use it ☐ Soon ☐ Nice to have |
| 7 | | | | ☐ Must have before I use it ☐ Soon ☐ Nice to have |
| 8 | | | | ☐ Must have before I use it ☐ Soon ☐ Nice to have |

## The whole system, in your own words

1. Does the system follow the order you really do the work? ☐ Yes ☐ Mostly ☐ No. Where is it different? ______________________________
2. What do you do every day (in Outlook, Excel, WhatsApp or on paper) that you still cannot do here? ______________________________
3. Which page was the hardest to use? ______________________________
4. What would you not trust yet? ______________________________
5. Would you use this system every day as it is now? ☐ Yes ☐ After some fixes ☐ No
6. Top three things to fix first:
   1. ______________________________
   2. ______________________________
   3. ______________________________

Name: ______________________  Role: ______________________  Date: ______________________

**Send this back to:** ______________________, with your screenshots.
