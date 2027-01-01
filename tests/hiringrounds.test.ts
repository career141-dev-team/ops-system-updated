/**
 * Internal Hiring per-round interview attendance & round advancement sync (1 Jan 2027).
 */
import assert from "node:assert/strict";
import test from "node:test";

import {
  nextRoundApplicantPatch,
  roundAttendanceFor,
  upsertRoundHistory,
  vacancyInterviewRows,
  type Vacancy,
} from "@/lib/hiring";

test("advancing Interview 1 -> 2 snapshots Round 1 as attended and clears Round 2 schedule & attendance", () => {
  const patch = nextRoundApplicantPatch({ interviewAt: 1_700_000_000_000, roundHistory: [] }, 1, 5, "Strong R1");
  assert.equal(patch.interviewRound, 2);
  assert.equal(patch.interviewAt, null);
  assert.equal(patch.place, null);
  assert.equal(patch.interviewer, null);
  assert.equal(patch.interviewStatus, "scheduled");
  assert.equal(patch.interviewAttended, "pending");
  assert.equal(patch.interviewNote, null);
  assert.deepEqual(patch.roundHistory, [
    { round: 1, status: "completed", attended: "yes", interviewAt: 1_700_000_000_000 },
  ]);
});

test("Round 3 booked candidate shows Round 1 & 2 Attended and Round 3 Pending (never falsely Attended)", () => {
  const h1 = upsertRoundHistory([], { round: 1, status: "completed", attended: "yes", interviewAt: 100 });
  const h2 = upsertRoundHistory(h1, { round: 2, status: "completed", attended: "yes", interviewAt: 200 });
  const h3 = upsertRoundHistory(h2, { round: 3, status: "scheduled", attended: "pending", interviewAt: 300 });

  const perRound = roundAttendanceFor({
    stage: "interview",
    interviewRound: 3,
    interviewStatus: "scheduled",
    interviewAttended: "pending",
    roundHistory: h3,
  });
  assert.deepEqual(perRound, { 1: "yes", 2: "yes", 3: "pending" });

  // Round 1 candidate has Round 2 & 3 as null (not reached yet).
  assert.deepEqual(
    roundAttendanceFor({
      stage: "interview",
      interviewRound: 1,
      interviewStatus: "scheduled",
      interviewAttended: "pending",
      roundHistory: [],
    }),
    { 1: "pending", 2: null, 3: null },
  );
});

test("vacancyInterviewRows exposes roundAttendance and unbooked Round 2 cleanly", () => {
  const vacancy = {
    id: "v1",
    title: "Ops Executive",
    applicants: [
      {
        id: "a1",
        name: "Test Candidate",
        phone: "0771234567",
        email: "test@example.com",
        stage: "interview",
        since: 1000,
        detail: "Passed interview 1 · book interview 2",
        interviewRound: 2,
        interviewStatus: "scheduled",
        interviewAttended: "pending",
        roundHistory: [{ round: 1, status: "completed", attended: "yes", interviewAt: 500 }],
        draft: {},
      },
    ],
  } as unknown as Vacancy;

  const rows = vacancyInterviewRows(vacancy);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].round, 2);
  assert.equal(rows[0].interviewAt, null);
  assert.deepEqual(rows[0].roundAttendance, { 1: "yes", 2: "pending", 3: null });
});
