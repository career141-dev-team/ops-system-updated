/**
 * The interview summary table (23 Nov): the team's four statuses, the mode, and the filters.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { filterSummary, statusOf, summaryRows } from "@/lib/interviewSummary";
import type { OpsDatabase } from "@/data/types";

// Wednesday 25 Nov 2026, 12:00 in Colombo.
const NOW = Date.UTC(2026, 10, 25, 6, 30);
const DAY = 86_400_000;

test("the team's statuses come from the interview's state, and a withdrawal is not a cancellation", () => {
  assert.equal(statusOf("slots"), "Pending");
  for (const s of ["agreed", "booked", "reconfirmed"]) assert.equal(statusOf(s), "Scheduled");
  assert.equal(statusOf("attended"), "Attended");
  assert.equal(statusOf("withdrew"), "Withdrew");
  assert.equal(statusOf("cancelled"), "Cancelled");
  assert.equal(statusOf("no_show"), "No-show");
});

const db = {
  clients: [{ id: "c1", name: "Acme Ltd" }, { id: "c2", name: "Zeta" }],
  positions: [{ id: "p1", openingTaId: "o1", clientId: "c1", title: "Head of sales" }],
  vacancies: [{ id: "v1", title: "Recruiter" }],
  interviews: [
    { id: "i1", applicationTaId: "a-i1", slots: [], candidateName: "Nimal", clientId: "c1", positionId: "p1", openingTaId: "o1", state: "booked", round: 2, format: "online", at: NOW + DAY },
    { id: "i2", applicationTaId: "a-i2", slots: [], candidateName: "Kamal", clientId: "c2", positionId: null, openingTaId: "o9", state: "withdrew", round: 1, format: "onsite", at: NOW - DAY },
    { id: "i3", applicationTaId: "a-i3", slots: [], candidateName: "Sunil", clientId: "c1", positionId: "p1", openingTaId: "o1", state: "slots", round: 1, format: "phone", at: null },
  ],
  applicants: [
    { id: "a1", name: "Ruwan", vacancyId: "v1", interviewAt: NOW + 2 * DAY, joinUrl: "https://teams.example/x", place: null },
    { id: "a2", name: "Dilani", vacancyId: "v1", interviewAt: null, joinUrl: null, place: null },
  ],
} as unknown as OpsDatabase;

test("client and internal interviews are rows with the team's words, and a row with no time comes first", () => {
  const rows = summaryRows(db, NOW);
  assert.equal(rows.length, 4, "an applicant with no interview time is not a row");
  assert.equal(rows[0].candidate, "Sunil", "no time yet needs somebody, so it leads");
  const nimal = rows.find((r) => r.candidate === "Nimal")!;
  assert.deepEqual([nimal.client, nimal.mode, nimal.status, nimal.detail], ["Acme Ltd", "Online", "Scheduled", "Head of sales · round 2"]);
  const kamal = rows.find((r) => r.candidate === "Kamal")!;
  assert.deepEqual([kamal.client, kamal.mode, kamal.status], ["Zeta", "On-site", "Withdrew"]);
  const ruwan = rows.find((r) => r.candidate === "Ruwan")!;
  assert.deepEqual([ruwan.kind, ruwan.mode, ruwan.status], ["internal", "Online", "Scheduled"]);
});

test("the filters narrow by client, mode, status and date", () => {
  const rows = summaryRows(db, NOW);
  assert.deepEqual(filterSummary(rows, { client: "acme" }).map((r) => r.candidate).sort(), ["Nimal", "Sunil"]);
  assert.deepEqual(filterSummary(rows, { mode: "On-site" }).map((r) => r.candidate), ["Kamal"]);
  assert.deepEqual(filterSummary(rows, { status: "Pending" }).map((r) => r.candidate), ["Sunil"]);
  // 26 Nov only: Nimal. Sunil has no time, so a date range leaves him out.
  assert.deepEqual(filterSummary(rows, { from: "2026-11-26", to: "2026-11-26" }).map((r) => r.candidate), ["Nimal"]);
  assert.equal(filterSummary(rows, {}).length, 4);
});

// The team's Excel sheet (18 Dec): every column from the booking, and "what I booked today".
test("the sheet's columns come from the booking, the set and the decision", async () => {
  const { decisionWords, nextActionOf } = await import("@/lib/interviewSummary");
  const sheetDb = {
    ...db,
    positions: [{ id: "p1", openingTaId: "o1", clientId: "c1", title: "Head of sales", primaryTaId: "ta1" }],
    clientSets: [{ openingTaId: "o1", candidates: [{ applicationTaId: "app1", name: "Nimal", email: "nimal@example.com", phone: "077 000 0000", taName: "Sanduni" }] }],
    interviews: [
      { id: "i1", applicationTaId: "app1", candidateName: "Nimal", clientId: "c1", positionId: "p1", openingTaId: "o1", state: "booked", round: 1, format: "onsite", at: NOW + DAY, slots: [], scheduler: "us", decision: null, interviewTaId: null, reschedules: [{ from: NOW, to: NOW + DAY, by: "m2", at: NOW - 3 * DAY, reason: "Client asked" }], bookedAt: NOW - 1000, bookedBy: "m1", ownerId: "m1", createdAt: NOW - 5 * DAY, updatedAt: NOW },
      { id: "i2", applicationTaId: "app2", candidateName: "Kamal", clientId: "c1", positionId: "p1", openingTaId: "o1", state: "attended", round: 2, format: "online", at: NOW - DAY, slots: [], scheduler: "us", decision: "next", candidateFeedback: "Went well", interviewTaId: null, ownerId: "m2", createdAt: NOW - 9 * DAY, updatedAt: NOW - DAY },
    ],
    applicants: [],
  } as unknown as OpsDatabase;
  const rows = summaryRows(sheetDb, NOW, (id) => (id === "ta1" ? "Haifa" : null));
  const nimal = rows.find((r) => r.candidate === "Nimal")!;
  assert.deepEqual(
    [nimal.position, nimal.phone, nimal.email, nimal.ta, nimal.round, nimal.status, nimal.nextAction, nimal.bookedBy],
    ["Head of sales", "077 000 0000", "nimal@example.com", "Sanduni", "First round", "Rescheduled", "Confirm the day before", "m1"],
  );
  const kamal = rows.find((r) => r.candidate === "Kamal")!;
  assert.deepEqual([kamal.ta, kamal.round, kamal.decision, kamal.nextAction, kamal.feedback], ["Haifa", "Second round", "Shortlisted", "Book the next round", "Went well"]);
  // No stamp: an old interview with a time counts as booked the day it was made.
  assert.equal(kamal.bookedAt, NOW - 9 * DAY);
  // "Booked by me today": only Nimal.
  const day = new Date(NOW + 5.5 * 3_600_000).toISOString().slice(0, 10);
  assert.deepEqual(filterSummary(rows, { bookedBy: "m1", bookedOn: day }).map((r) => r.candidate), ["Nimal"]);
  assert.equal(decisionWords(null, "withdrew"), "Dropped");
  assert.equal(nextActionOf({ state: "slots", at: null, slots: [NOW], scheduler: "us", decision: null }, NOW), "Get candidate confirmation");
});
