import assert from "node:assert/strict";
import test from "node:test";

import { HISTORY_TYPES, historyStatus, historyTone, historyType } from "@/lib/historyType";

test("audit actions land on the drawn activity types", () => {
  assert.equal(historyType("position.handedOver"), "Position creation");
  assert.equal(historyType("position.closed"), "Status change");
  assert.equal(historyType("position.teamSet"), "Assignment & transfer");
  assert.equal(historyType("clientSet.sent"), "CV submission");
  assert.equal(historyType("clientSet.decision.shortlisted"), "Shortlist change");
  assert.equal(historyType("interview.booked"), "Interview booking");
  assert.equal(historyType("interview.rebooking"), "Interview reschedule");
  assert.equal(historyType("interview.candidateOut"), "Withdrawal approval");
  assert.equal(historyType("requirement.saved"), "Requirement change");
  assert.equal(historyType("placement.joined"), "Offer & joining update");
  assert.equal(historyType("something.else"), "Other");
});

test("the status word follows the action, else Recorded", () => {
  assert.equal(historyStatus("interview.booked"), "Booked");
  assert.equal(historyStatus("placement.dojChanged"), "Recorded");
});

test("each line is coloured by its type, so the table reads at a glance (D22)", () => {
  assert.equal(historyTone("Interview booking"), "ok");
  assert.equal(historyTone("Offer & joining update"), "ok");
  assert.equal(historyTone("Interview reschedule"), "warn");
  assert.equal(historyTone("Withdrawal approval"), "danger");
  assert.equal(historyTone("Requirement change"), "violet");
  assert.equal(historyTone("Shortlist change"), "info");
  assert.equal(historyTone("CV submission"), "info");
  assert.equal(historyTone("Interview booking", "Cancelled"), "danger");
  for (const t of HISTORY_TYPES) assert.ok(historyTone(t));
});
