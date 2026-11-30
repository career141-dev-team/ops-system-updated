# 35 · Uploading many CVs into a set, read by the TA System

**Uploading is built (30 Nov); reading the CVs is not.** The rest of this page is the note for the reading (owner, 30 Nov).

## What the owner asked

- When a set is added, Ops uploads **many CVs at once**, not one at a time.
- Those CVs are read (details extracted) with **the TA System's own CV extraction**. Ops does not build a second one
  for this (the 3 Nov decision in [09](../09-DECISIONS-AND-QUESTIONS.md) already says so).

Built 30 Nov: the Sets tab takes up to 20 CVs at once (25 MB together), on a new set or one not sent. Each file is kept in the file store (R2 when its four settings are present) and becomes a person named from the file name, which can be corrected. Nothing is read from the CV.

## What the TA System has

Checked by reading its code on 30 Nov (local checkout at `efc5ae90`, 7 commits behind its `main`). Nothing was run,
and its live settings were not checked. Paths are in the TA repository.

| | Found |
|---|---|
| Reading a CV | `convex/cvs/cvExtraction.ts`, through a queue (`convex/lib/extractionQueue.ts`): text from PDF or Word, OCR for scans, then an AI step |
| Fields | name, email, phone, location, LinkedIn, current title and employer, seniority, industries, salary, notice period, skills, education, languages, gender, job history, referees |
| **Nationality** | **Not read.** A country there means where the person lives |
| Duplicates | by file, LinkedIn, or email or phone with a matching name |
| Many files today | the headhunt and Scoop screens take 10 at a time, 10 MB each, for a signed-in TA user |
| For Ops to call | **Nothing.** No route under `/integrations/v1` starts a reading or returns its status or fields. Ops can only fetch a prepared CV |
| Client sets | no route creates a set in TA or adds somebody to one |

## What TA would need (a pull request in the TA repository, adding only)

1. A signed upload address per file, for an opening.
2. "Read this file": queues it against the opening, marked as from Ops.
3. Status and extracted fields for a list of uploads.
4. If TA should know who is in an Ops set: a route that adds an application to a client round.

## Risks to settle before building

- **It could message real candidates.** In TA, a CV assigned to an opening is scored; a good score moves it to the TA
  shortlist and starts follow-up outreach (WhatsApp or email) when the opening has follow-up on
  (`convex/cvs/cvScoringActions.ts`). Scoring is wanted (C2), so TA needs a flag that scores an Ops upload without moving its stage or starting outreach, including
  for duplicates and failed readings.
- A duplicate can overwrite the person's details in TA and replace their CV on their other openings.
- A large batch shares TA's two background reading slots with mail and WhatsApp CVs, and delays them.

## What it would look like in Ops

Choose many files on a set, see each one as *reading*, *read* or *needs a look*, correct the name and contact details,
then add them to the set. A failed file is listed with its reason and never silently dropped. Nationality stays typed
by Ops, unless TA is asked to read it.

## Decisions needed

| # | Question | Suggested |
|---|---|---|
| C1 | Should an Ops upload create the candidate and application in TA? | Yes, marked from Ops: they can then be interviewed and placed |
| C2 | Scoring, stage moves and outreach for these uploads | **30 Nov, owner:** TA scores them. No outreach and no automatic stage move for them |
| C3 | How many files in one go, and what size? | 20 files, 10 MB each (PDF or Word) |
| C4 | Who fills nationality? | Ops, as today |
