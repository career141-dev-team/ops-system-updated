import assert from "node:assert/strict";
import test from "node:test";

import { gate } from "@/lib/messages";
import { interviewsToCheckInOutlook, shouldCancelFromOutlookCheck } from "@/lib/outlookSync";
import { filterHiddenTaShortlist } from "@/lib/setBulkActions";
import { submissionRows } from "@/lib/setSubmissions";
import { shortlistCounts } from "@/lib/shortlistCounts";
import { eventFor } from "@/lib/teams";
import type { TaShortlistPerson } from "@/lib/ta";

function taPerson(id: string, name: string): TaShortlistPerson {
  return {
    id,
    candidateId: "c_" + id,
    candidateName: name,
    candidateEmail: `${id}@example.test`,
    candidatePhone: null,
    candidateTitle: "Manager",
    candidateExperience: 5,
    currentSalary: 200000,
    expectedSalary: 250000,
    noticePeriodDays: 30,
    noticePeriodText: null,
    shortlistedAt: Date.UTC(2027, 0, 1),
    hasCv: true,
    cvPath: null,
  };
}

test("Header, Sets, and Interviews compute identical Internal and External shortlist counts (1 Jan 2027)", () => {
  const sets = [
    {
      id: "s1",
      setNumber: 1,
      state: "ready",
      sentAt: null,
      candidates: [
        { applicationTaId: "a1", name: "Ext 1", fileId: null, shortlistStage: "external" as const },
        { applicationTaId: "a2", name: "Ext 2", fileId: null, shortlistStage: "external" as const },
        { applicationTaId: "a3", name: "Int 1", fileId: null, shortlistStage: "internal" as const },
        { applicationTaId: "a4", name: "Int 2", fileId: null, shortlistStage: "internal" as const },
        { applicationTaId: "a5", name: "Rej 1", fileId: null, decision: "rejected" },
      ],
    },
  ];
  const taRaw = [taPerson("a6", "Ungrouped Director Shortlist"), taPerson("a7", "Hidden By Ops")];
  const visibleTa = filterHiddenTaShortlist(taRaw, ["a7"]);
  const rows = submissionRows(sets, visibleTa, "pos1");

  // Extra raw TA pipeline candidates in allCandidates (that are NOT Director-shortlisted) must NOT inflate Internal!
  const inflatedCandidates = [
    ...Array.from({ length: 15 }, (_, i) => ({ id: "raw_" + i, level: "internal" })),
  ];
  const counts = shortlistCounts({
    candidates: inflatedCandidates,
    sets,
    interviews: [],
    submissionRows: rows,
  });

  // 2 in-set internal + 1 ungrouped Director-shortlisted = 3 internal; 2 external; rejected & hidden excluded
  assert.equal(counts.internal, 3);
  assert.equal(counts.external, 2);
});

test("gate skips 4-message daily cap for interview invites and uses clear recipient wording otherwise", () => {
  const msg = { to: ["candidate@example.com"], channel: "email" as const, state: "approved" as const, subject: "Interview", body: "Hello" };
  const baseCtx = {
    outreachLive: true,
    testRecipient: "test@example.test",
    doNotContact: [],
    dailyMessagesSent: 6,
    dailyMessageLimit: 4,
    dailyLimitScope: "recipient" as const,
  };

  // Standard outreach is still capped with accurate "this recipient" wording
  const blocked = gate(msg, baseCtx);
  assert.equal(blocked.ok, false);
  if (!blocked.ok) {
    assert.match(blocked.note, /this recipient has received 4 sent messages today/);
    assert.doesNotMatch(blocked.note, /This client/);
  }

  // Interview invites bypass the daily cap while keeping doNotContact enforced
  const allowed = gate(msg, { ...baseCtx, skipDailyCap: true });
  assert.equal(allowed.ok, true);

  const dncBlocked = gate(msg, { ...baseCtx, skipDailyCap: true, doNotContact: ["candidate@example.com"] });
  assert.equal(dncBlocked.ok, false);
});

test("Outlook sync only cancels booked interviews when Graph confirms deletion/cancellation", () => {
  const now = Date.UTC(2027, 0, 1, 10, 0);
  const candidates = interviewsToCheckInOutlook(
    [
      { id: "iv1", state: "booked", at: now + 3_600_000, positionId: "p1", calendarEventId: "ev1", calendarOrganiser: "ops@c141.com" },
      { id: "iv2", state: "cancelled", at: now + 3_600_000, positionId: "p1", calendarEventId: "ev2", calendarOrganiser: "ops@c141.com" },
      { id: "iv3", state: "booked", at: now + 3_600_000, positionId: "p2", calendarEventId: "ev3", calendarOrganiser: "ops@c141.com" },
      { id: "iv4", state: "booked", at: now + 3_600_000, positionId: "p1", calendarEventId: null, calendarOrganiser: null },
    ],
    now,
    "p1",
  );
  assert.deepEqual(candidates.map((x) => x.id), ["iv1"]);

  assert.deepEqual(shouldCancelFromOutlookCheck({ status: "deleted", reason: "Deleted in Outlook" }), {
    cancel: true,
    reason: "Deleted in Outlook",
  });
  assert.deepEqual(shouldCancelFromOutlookCheck({ status: "active" }), { cancel: false });
  assert.deepEqual(shouldCancelFromOutlookCheck({ status: "unknown" }), { cancel: false });
});

test("ONE native Outlook calendar event includes Client + Candidate attendees and full interview details in body", () => {
  const payload = eventFor({
    company: "Delmo Holding",
    kind: "interview",
    subject: "INTERVIEW CONFIRMATION - STAGE 1 - Supun - Supply Chain",
    at: Date.UTC(2027, 0, 2, 4, 30),
    lengthMin: 60,
    online: true,
    body: "INTERVIEW - STAGE 1\n\nDear Supun,\nInterview details here.",
    clientAttendees: [
      { name: "hr@delmo.com", email: "hr@delmo.com" },
      { name: "supun@example.com", email: "supun@example.com" },
    ],
    internalAttendees: [{ name: "ta@career141.com", email: "ta@career141.com" }],
  });

  assert.equal(payload.isOnlineMeeting, true);
  assert.equal(payload.body?.content, "INTERVIEW - STAGE 1\n\nDear Supun,\nInterview details here.");
  assert.deepEqual(
    payload.attendees.map((a) => a.emailAddress.address),
    ["ta@career141.com", "hr@delmo.com", "supun@example.com"],
  );
});
