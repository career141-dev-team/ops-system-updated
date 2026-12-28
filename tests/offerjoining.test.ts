/**
 * The Ops lead's Offer and Joining checklists, follow-ups and reminder chips (21 Dec, D17-D21).
 */
import assert from "node:assert/strict";
import test from "node:test";

import { offerStage } from "@/lib/offerBoard";
import { CANDIDATE_CHECKS, CLIENT_CHECKS, readAcceptanceDate, readFollowUp, reminderWords, toggleTick } from "@/lib/offerJoining";

const NOW = Date.parse("2026-12-21T05:00:00Z");

test("her words, her counts", () => {
  assert.deepEqual(CANDIDATE_CHECKS.map(([, l]) => l), ["Personal & NIC details", "Contact & emergency details", "Bank details", "Required documents (CV, refs, etc.)"]);
  assert.deepEqual(CLIENT_CHECKS.map(([, l]) => l), ["Designation confirmation", "Salary & benefits confirmation", "Reporting manager / joining instructions"]);
});

test("a tick flips, an unknown key changes nothing", () => {
  assert.deepEqual(toggleTick(undefined, "bank"), ["bank"]);
  assert.deepEqual(toggleTick(["bank", "salary"], "bank"), ["salary"]);
  assert.deepEqual(toggleTick(["bank"], "nonsense"), ["bank"]);
});

test("a follow-up needs an outcome from the list", () => {
  assert.ok("problem" in readFollowUp({ outcome: "", notes: "x" }));
  assert.ok("problem" in readFollowUp({ outcome: "Made up", notes: "" }));
  assert.deepEqual(readFollowUp({ outcome: "Confirmed joining", notes: "  ok  " }), { followUp: { outcome: "Confirmed joining", notes: "ok" } });
  assert.ok("problem" in readFollowUp({ outcome: "Confirmed joining", notes: "x".repeat(1001) }));
});

test("the acceptance date is a calendar day, not in the future", () => {
  assert.ok("problem" in readAcceptanceDate("12 Dec", NOW));
  assert.ok("problem" in readAcceptanceDate("2027-01-30", NOW));
  const r = readAcceptanceDate("2026-12-12", NOW);
  assert.ok("at" in r && new Date(r.at).toISOString().slice(0, 10) === "2026-12-12");
});

test("the reminder chip reads the real joining clocks", () => {
  const timers = [
    { kind: "doj.remind.fortnight", subjectId: "p1", state: "fired" },
    { kind: "doj.remind.day", subjectId: "p1", state: "running" },
    { kind: "doj.remind.day", subjectId: "p2", state: "cancelled" },
  ];
  assert.equal(reminderWords(timers, "p1", "doj.remind.day"), "Reminder Scheduled");
  assert.equal(reminderWords(timers, "p1", "doj.remind.fortnight"), "Reminder sent");
  assert.equal(reminderWords(timers, "p2", "doj.remind.day"), "Not scheduled");
});

test("an acceptance date recorded by hand counts as accepted", () => {
  const p = { id: "p", candidateName: "Sample", state: "placed", joinDate: null, joinedAt: null, monthlySalary: 1, offerLetterFileRef: null };
  assert.equal(offerStage(p, true), 1);
  assert.equal(offerStage({ ...p, offerJoining: { acceptedAt: NOW } }, true), 2);
});
