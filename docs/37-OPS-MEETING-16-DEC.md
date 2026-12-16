# 37 · What the ops team asked for (meeting, 16 Dec 2026)

**Status: plan, not built.** Taken from a recorded meeting between the developers and the ops
team. Client and candidate names from the meeting are left out. The sets part is in
[`36-SET-MAILS-TO-SETS.md`](36-SET-MAILS-TO-SETS.md); this file covers the rest.

## What ops said hurts most, in their order

1. **Calling externally shortlisted candidates fast.** "If a client wants it for tomorrow, I
   don't have time." Today they look in the WhatsApp group, search the mail for each name,
   find the CV and then call. The names in the chat are often short or partial.
2. **Forgetting one of the updates after an interview is set.** There are one sheet and three
   groups to update for every interview, across several clients a day, and one gets missed.
3. **The client summary sheet is never up to date.** It matters most ("how many did we send,
   from which set, who shortlisted, which TA worked on it"), but it is the slowest to update,
   so it is updated last or not at all.
4. **A task from a chat is a second job.** Today the chat upload makes one task ("arrange
   interviews for the 18th") and ops then does the work and ticks it separately. There are
   no steps inside it. The task shows as *later* (the interview date), but the calling must be
   done *today*.

## The terms, as ops use them

| Term | Means | How it gets there |
|---|---|---|
| Set | One batch of CVs sent to the client (set 1, 2, 3…) | Approved set mail ([36](36-SET-MAILS-TO-SETS.md)) or by hand |
| Internal shortlist | Everyone in an approved set: the Director or Shamra said yes | Automatic, from the set |
| External shortlist | The client said "we want to interview these" | One click by ops, per candidate |
| Interview (1st, 2nd, final) | A round booked with the client | Interviews tab, externally shortlisted only |
| Consolidated mail | All CVs at once, when the client has not reviewed sets | Already built |
| Client group | One WhatsApp group per client | Outside the system |
| Interview group | Internal: TAs + ops, the confirmed schedule goes here | Outside the system |
| Feedback group | Internal: TAs + ops, everything the client said goes here | Outside the system |

## The interview flow, step by step (what ops does today)

From the moment the client names who they want:

1. **Feedback group:** post "these are shortlisted for <round>" for the position.
2. **Mark them externally shortlisted** (in the system: one click each).
3. **Call each candidate**, get their confirmation for the date and time.
4. **Interview sheet:** add each confirmed candidate (client, position, candidate, date, time).
5. **Client group:** send the confirmed schedule (today a screenshot of the sheet).
6. **Interview group:** post the confirmed schedule, heading in bold with client and
   position, **tagging the TA** who owns the candidate.
7. **Send the invite**: a Teams meeting, which also goes on the Outlook calendar.
8. **Day before / morning of:** the TA calls again for a double confirmation and writes
   "candidate A confirmed for today" in the interview group.
9. **Forward that confirmation** to the client group.
10. **After the interview:** the TA asks the candidate how long it was, who sat on the panel,
    how they felt and whether they are still keen, then writes it in the interview group.
11. **Ops asks the client** for their feedback, and writes it in the feedback group.
12. **Good candidate feedback** is forwarded to the client. Poor feedback is kept internal.
13. **Next round:** the same steps 1–9, as a reply to the first round's message.

**Exceptions they named:** the candidate does not answer (try again, write "not responding");
confirmed but does not join; the candidate withdraws; the client withdraws.

## What the system should do

### A. Tasks with steps (the core ask)

One task, with its steps inside it, created at the moment the trigger happens. Each step
ticks itself where the system can see it happen, and otherwise ops ticks it. An unticked step
stays in **My work** until done.

**"Schedule interviews: <client> · <position> · <round> · <date>"**. Trigger: a candidate is
marked externally shortlisted, or a chat upload finds an interview request. Due **today**,
not the interview date.

| Step | Ticks itself when |
|---|---|
| Post shortlist to the feedback group | ops ticks (WhatsApp is not connected) |
| Call each candidate for confirmation, one line per candidate | ops presses **Confirmed** / **No answer** / **Declined** on the candidate |
| Send the schedule to the client group | ops ticks; the system gives the schedule ready to paste or screenshot |
| Post the schedule to the interview group, tagging the TA | ops ticks; the text is prepared, with the TA named |
| Send the Teams invite to each candidate | the system sends it |

**"Interview day: <position> · <date>"**. Trigger: the day before the interview.

| Step | Ticks itself when |
|---|---|
| TA's double confirmation, per candidate | ops presses **Attending** on the candidate |
| Forward the confirmation to the client group | ops ticks |

**"Interview feedback: <position> · <round>"**. Trigger: the interview time has passed.

| Step | Ticks itself when |
|---|---|
| Candidate's feedback (length, panel, feeling, still keen) | the feedback is recorded on the interview |
| Client's feedback | the client's answer is recorded on the interview |
| Post to the feedback group | ops ticks |
| Forward good feedback to the client | ops ticks |

The step lists are fixed in code (`src/lib`), not built per task. When WhatsApp is connected
later (`docs/28-WHATSAPP.md`), the "ops ticks" steps can tick themselves.

### B. The chat upload: what it should pull out

The chat upload already reads a `.txt` / `.zip` export and finds items with an exact quote
(`src/lib/whatsappParser.ts`, `whatsappAi.ts`). For the client groups it should pull:

| Item | Fields | Then |
|---|---|---|
| Client shortlists for interview | client, position, candidate names as written, round, date and time if given | Matches each name to the position's internal shortlist; offers **Mark externally shortlisted** for each and creates the *Schedule interviews* task |
| Client feedback after an interview | position, candidate, what the client said (quoted) | Records it on the interview; ticks the client-feedback step |
| Interview time changed or cancelled | position, candidate, new time | Updates the interview after a person confirms |
| Candidate withdrew / did not join | position, candidate | Records the exception, after a person confirms |
| Client asks for consolidated mail or more CVs | position | Creates a task |

**Name matching:** names in the chat are short ("Kasun", "Mr. Silva"). Match only against
the internal shortlist of that client's open positions: a short list, so a first name is
usually enough. Show the CV link next to each match so ops can call at once. If two match,
or none, ops picks. Never guess silently.

Ops questioned the upload step itself ("an extra step"). Keep it as the stopgap until the
WhatsApp connection works. For one urgent request, ops can also skip it: mark the candidates
by hand, and the same task with its steps is created.

### C. Per candidate on the Sets and Interviews tabs

On each externally shortlisted candidate:

- **Open CV**, phone number with a call link, and the TA who owns them;
- **Confirmation:** Confirmed · No answer (try again) · Declined, with time and who;
- **Day-of:** Attending · Not reachable · Withdrew;
- **After:** Attended · Did not join; candidate feedback; client feedback; Next round /
  Not selected / Offer.

### D. Ready-to-send texts (the screenshot replacement)

From the confirmed candidates of a round, the system builds the text ops pastes:

- **Client group / client email:** the confirmed schedule as a clean table (candidate,
  date, time, round, link). It has a **Copy** button and a **Copy as image** for WhatsApp.
- **Interview group:** a bold heading with client and position, the TA tagged by name, and
  "Above is the confirmed schedule".
- **Feedback group:** "<client> · <position>: the above are shortlisted for <round>".
- **Candidate email** with the Teams link, in the house format. Sending goes through the
  outbound checks, as all mail does.

### E. The client summary (replaces the Excel sheet)

Per client, one block per position:

- **Sets:** each set's number, date and how many CVs went.
- **Internal shortlist:** who, from which set, with their TA.
- **External shortlist:** who the client picked, from which set. A set with no pick and no
  answer shows **"Client has not reviewed set 2 and 3"**, which is the push ops wants.
- **Interviews:** round, date, attended or not.
- **Outcome:** shortlisted for the next round, offer, joined, rejected (with the client's reason).
- **TA(s)** who worked on the position.
- **Ratio:** sent vs picked ("14 sent, 2 picked"), to go back to the TA with.

`src/lib/clientPositionSummary.ts` and `shortlistCounts.ts` already count most of these.
What is missing is the per-set breakdown, the "not reviewed" line and the TA. The view
must fill itself from the sets, shortlists and interviews, so nobody types it.

### F. TA informed without the group (later)

Ops floated sending the confirmed schedule straight to the TA's My work ("you have
interviews on the 18th"), so the TA does not need the group. Park it until A–E are used;
the groups stay for now.

## The work, in order

1. Approved set mails become sets (`36-SET-MAILS-TO-SETS.md`).
2. Steps inside tasks: a `steps` list on `opsTasks` (migration with `dryRun`), the three
   step lists in `src/lib`, ticking from the candidate buttons, and My work showing what is
   left. A task due today when the calling is today.
3. Candidate status buttons (C) on the Sets and Interviews tabs.
4. Ready-to-send texts (D).
5. Chat upload: the client-shortlist item and name matching against the internal shortlist (B).
6. Client summary per position (E).

## Questions for ops

1. Which mailbox is the job orders one, exactly?
2. Is the feedback group the same for every client (one internal group)? The meeting said yes.
3. Should the Teams invite go to the candidate only, or the client and panel too? It was
   decided on 1 Dec that clients go on an invite only when a person ticks "send now".
4. Who records the TA's day-of confirmation and the candidate's feedback: the TA in Ops,
   or ops copying it from the group?
5. Is the client's "shortlisted for interview" ever by email? If so, should it be read
   like the set mails?
