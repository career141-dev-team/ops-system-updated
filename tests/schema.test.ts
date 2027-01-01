/**
 * The Convex schema against the types the app believes (6 Nov).
 *
 * Found by running the app on the real store for the first time: every screen
 * worked on the JSON file and `/mail` was a 500 on Convex, because
 * `attachmentFileIds` was `v.optional` in the schema while the TypeScript type
 * says `Id[]`. A row written without it comes back with no field at all, the
 * mapper is a plain spread, and the mailbox read `.length` of undefined.
 *
 * It is a whole class of fault, not one bug: anything optional in the schema
 * and required in the type breaks only on the real store, and only on the page
 * that happens to touch it. There are few enough optional fields to name them,
 * so this names them. Adding another is a deliberate act, and it fails here
 * until somebody says why.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const schema = readFileSync(join(process.cwd(), "convex", "schema.ts"), "utf8");
const types = readFileSync(join(process.cwd(), "src", "data", "types.ts"), "utf8");

/** Each one is optional in the type too, so the app already expects nothing. */
// slotAnswers (16 Nov): older interviews have none, and the page reads it as "not told", never as free.
// direction, to, attachments (16 Nov): mail read before Sent Items and file names were kept has none.
// reschedules (16 Nov): an interview that never moved has no history, and the page reads that as none.
const MAY_BE_OPTIONAL = ["inReplyToProviderId", "cc", "createdBy", "removedAt", "sendingAt", "thread", "ui", "slotAnswers", "direction", "to", "attachments", "reschedules",
  // Teams (17 Nov): a meeting booked before it has none of these, and the page reads that as "no link".
  "alsoRequirement", "strategies", "contacts", "manualCandidates", "testimonials", "calendarEventId", "calendarOrganiser", "calendarLengthMin", "lengthMin", "organiserId", "attendees", "joinUrl", "graphEventId", "teamsProblem",
  // "Open it now, without waiting" (17 Nov): a lead that was never marked has none of these.
  "openEarlyBy", "openEarlyAt", "openEarlyReason",
  // People on an opening besides the Primary TA (17 Nov): an opening made before has none.
  "team",
  // Candidate phone on placements & start date on unreported-hire surcharge invoices (19 Nov).
  "candidatePhone", "hiredStartDate",
  // The stage an internal-hiring applicant was in when rejected (23 Nov): a row from before has none.
  "rejectedAtStage",
  // A Scoop CV (23 Nov): read from the CV, or asked on the call.
  "nic", "targetPosition", "packageSaid", "laptop", "scoopId", "repliedAt",
  // 26 Nov: the Nov 25 ops meeting — main/backup ops, priority, salary, client type, ESA mode, expat fee, payment days, nationality, payment details, testimonials, reminders, vacancy source, caller notes.
  "backupOwnerId", "backupOwnerIds", "priority", "salaryMonthly", "salaryCurrency", "sourceRef", "importNote", "clientType", "mode", "positionId", "jd", "salaryScale", "expatFeeMonths", "paymentDays", "nationality", "nationalityFromCv", "nationalityConfirmedBy", "nationalityConfirmedAt", "paymentDetails", "testimonial", "remindersSent", "detailsRequestedAt", "source", "sourceDetail", "callerId", "currentSalary", "expectedSalary", "availability", "notInterestedReason",
  // Internal interview rounds (27 Nov): an applicant from before has none, and is read as round 1.
  "interviewRound",
  // Two-level Ops task assignment & supervision (14 Dec, P1A/P3): older tasks have none.
  "scope", "estimatedMinutes", "expectedFinishAt", "workState", "waitingOn", "nextCheckAt", "requiresApproval", "approvalState", "approvedBy", "approvedAt", "approvalNote", "instructions", "blockerNote", "extensionRequestedDueAt", "extensionReason", "carriedFromDate",
  // Job orders & Positions (14 Dec, P2 — A4/A7): older requirements & positions have none.
  "receivedAt", "orderOutcome", "impracticalReason", "impracticalAt", "revisitAt", "boardStage", "boardStageAt",
  // Per-member tracked mailboxes (14 Dec, P3): older member rows have none.
  "trackedMailboxes",
  // Optional HTML email body (14 Dec, P5 — T5): older messages have plain text only.
  "htmlBody",
  // Review item 15 (15 Dec): older client rows have neither.
  "industry", "countries", "designation", "linkedinUrl", "notEnquiry", "followUp", "reviewedBy", "reviewedAt", "reviewNote",
  // Set-mail ingestion from opsteam@career141.com & task subtasks (16 Dec): older rows have none.
  "shortCodes", "conversationId", "sourceMailId", "setVersion", "sentByTa", "approvedByMail", "approvedAtMail", "approvalStatus", "mailWarnings", "trackerRow", "steps", "workflowKind", "eventDate", "setMailMeta",
  // WhatsApp shortlist extraction (16 Dec): older findings have none.
  "candidateNames", "round", "interviewDate",
  // Moved out of today by hand (16 Dec test): older tasks were never moved.
  "leftTodayAt",
  // The interview sheet (18 Dec): an interview booked before has none, and the sheet falls back to its last move.
  "bookedAt", "bookedBy",
  // Team tasks (OPS-01): set only when a Lead reassigns a task, so older tasks have none.
  "transferredFromId", "transferredAt",
  // WhatsApp upload box (21 Dec): an upload from before the internal/client boxes has none.
  "chatKind",
  // Offer and Joining checklists (21 Dec, D17-D21): an older placement has none, and reads as nothing ticked.
  "offerJoining",
  // Internal Hiring tabs 1-4 (28 Dec): optional vacancy metadata & candidate screening fields (older rows have none).
  "department", "dueAt", "holdSince", "holdBy", "rank", "callDate", "workMode", "age", "english", "callNotes", "followUpAt",
  // Internal Hiring Interviews tracking (28 Dec): shared across top-level and per-vacancy Interviews tabs.
  "interviewStatus", "interviewAttended", "interviewNote",
  // Client company logo (30 Dec): older client rows have none and fall back to the 2-letter monogram tile.
  "logoFileId",
  // Ops member signature color (31 Dec): older member rows fall back to named/hash defaults.
  "color",
  // Client pastel card color & internal hiring per-round interview history (1 Jan 2027).
  "cardColor", "roundHistory", "interviewAt",
  // Dismissed TA Director-shortlist candidate IDs on a position in Ops (1 Jan 2027).
  "hiddenTaCandidateIds", "candidateOverrides", "email", "phone", "notice", "currentCompany", "currentDesignation", "currentRemuneration", "expectedRemuneration", "notes"];

test("only the fields we have thought about are optional in the schema", () => {
  const optional = [...schema.matchAll(/^\s+([a-zA-Z][a-zA-Z0-9]*): v\.optional\(/gm)].map((m) => m[1]);
  const surprises = optional.filter((name) => !MAY_BE_OPTIONAL.includes(name));
  assert.deepEqual(
    surprises,
    [],
    "optional in convex/schema.ts and not on the list: " +
      surprises.join(", ") +
      ". A field the app's type calls required must be required here, or the page that reads it is a 500 on the real store and fine on the JSON one.",
  );
});

test("every field the schema may leave out is optional in the type as well", () => {
  for (const name of MAY_BE_OPTIONAL) {
    // `name?: ...` in the interface. Anything else and the app would trust a
    // value the database is allowed not to have.
    assert.match(
      types,
      new RegExp("\\b" + name + "\\?:"),
      name + " may be missing from a Convex row, so src/data/types.ts has to say it is optional",
    );
  }
});

test("attachmentFileIds is required, which is the fault this file exists for", () => {
  assert.match(schema, /attachmentFileIds: v\.array\(v\.string\(\)\)/);
  assert.doesNotMatch(schema, /attachmentFileIds: v\.optional/);
  assert.match(types, /attachmentFileIds: Id\[\]/);
});

test("nothing in the schema is named after a product we do not use", () => {
  // clerkUserId sat here until 6 Nov, read by nothing, from when the plan
  // assumed Clerk. Sign-in is Microsoft, and it matches on the email address.
  assert.doesNotMatch(schema, /clerk/i);
});
