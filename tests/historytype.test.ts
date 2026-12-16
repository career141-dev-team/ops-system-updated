import assert from "node:assert/strict";
import test from "node:test";

import { historyStatus, historyType } from "@/lib/historyType";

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
