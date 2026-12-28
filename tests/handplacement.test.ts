/**
 * "Add to Offer and Joining" by hand (21 Dec): a hand placement runs the same steps as one from TA, and when
 * TA later places the same person it takes the hand row over - one person, one placement, one invoice.
 */
import assert from "node:assert/strict";
import test from "node:test";

test("a hand placement is noticed by Accounts, and TA's later placement of the same person is not a second one", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  process.env.OPS_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ops-hand-"));
  process.env.OPS_STORE = "json";
  process.env.OPS_TA_FAKE = "on";
  const { repo } = await import("@/data/store");
  const desk = await import("@/data/desk");
  repo.reset();

  const now = Date.now();
  const client = repo.addClient({
    leadId: null, taClientId: "ta_c1", name: "SAMPLE CLIENT", nameKey: "sample client", stage: "active",
    billingName: "", billingEmail: "", billingAddress: "", groupName: "", notes: "", reason: null, ownerId: "m_owner",
  });
  const position = repo.addPosition({
    requirementId: null, clientId: client.id, clientTaId: "ta_c1", openingTaId: "ta_j1", title: "Head of finance",
    stage: "searching", primaryTaId: "ta_u2", hundredPercentDay: null, taStatus: "open", jdApprovedAt: null,
    linkedInUrl: null, linkedInPostedAt: null, depthStage: null, shortlistedTotal: null, pendingCount: null,
    depthCheckedAt: null, handedOverAt: now, closedAt: null, ownerId: "m_owner",
  });

  const hand = await desk.addHandPlacement(position.id, { name: "Sample Candidate Four", applicationTaId: null, salary: null, currency: "LKR", joinDate: null }, "m_owner");
  assert(hand, "the hand placement was added");
  let db = await desk.desk();
  assert(db.messages.some((m) => m.templateKey === "placement.notice" && m.subjectId === hand.id), "Accounts gets the same-day notice");
  assert(db.tasks.some((t) => t.subjectId === hand.id && /Missing from the placement/.test(t.title)), "the missing package is asked for now");

  const fromTa = await desk.takePlacement({ placementId: "ta_p1" }, now);
  assert.equal(fromTa?.id, hand.id, "TA's placement takes the hand row over");
  db = await desk.desk();
  assert.equal(db.placements.filter((p) => p.positionId === position.id).length, 1, "one person, one placement");
  const row = db.placements.find((p) => p.id === hand.id)!;
  assert.equal(row.placementTaId, "ta_p1");
  assert.equal(row.monthlySalary, 450_000, "the blank salary is filled from TA");
});
