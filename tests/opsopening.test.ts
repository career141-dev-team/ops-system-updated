/**
 * A set on a position TA has not confirmed (16 Dec, owner): it is keyed by the position until TA confirms it, then
 * moves to TA's opening, so it never drops off the position. Invented data on the JSON store.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { OPS_OPENING, openingKey } from "@/lib/setMembers";

test("the key is TA's opening once there is one, else the position's own", () => {
  assert.equal(openingKey({ id: "p1", openingTaId: "ta_j1" }), "ta_j1");
  assert.equal(openingKey({ id: "p1", openingTaId: null }), OPS_OPENING + "p1");
});

test("a set made before TA confirms the position stays on it after", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  process.env.OPS_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ops-opsopening-"));
  process.env.OPS_STORE = "json";
  process.env.OPS_TA_FAKE = "on";
  const { repo } = await import("@/data/store");
  const desk = await import("@/data/desk");
  repo.reset();

  const now = Date.now();
  const client = repo.addClient({ leadId: null, taClientId: "ta_c1", name: "SAMPLE CLIENT", nameKey: "sample client", stage: "active", billingName: "", billingEmail: "", billingAddress: "", groupName: "", notes: "", reason: null, ownerId: "m_owner" });
  const position = repo.addPosition({ requirementId: null, clientId: client.id, clientTaId: "ta_c1", openingTaId: null, title: "Head of finance", stage: "handed_over", primaryTaId: null, hundredPercentDay: null, taStatus: null, jdApprovedAt: null, linkedInUrl: null, linkedInPostedAt: null, depthStage: null, shortlistedTotal: null, pendingCount: null, depthCheckedAt: null, handedOverAt: now, closedAt: null, ownerId: "m_owner" });

  const first = await desk.startSetByHand(position, "m_owner", now);
  const second = await desk.startSetByHand(position, "m_owner", now);
  assert.deepEqual([first.setNumber, second.setNumber], [1, 2], "several sets can be open at once");
  assert.equal(first.openingTaId, OPS_OPENING + position.id);
  assert.equal(desk.positionForSet(await desk.desk(), first)?.id, position.id);

  await desk.takeOpeningCreated({ openingId: "ta_j1", clientId: "ta_c1", title: "Head of finance" }, now);
  const db = await desk.desk();
  assert.deepEqual(db.clientSets.map((s) => s.openingTaId), ["ta_j1", "ta_j1"]);
  assert.equal(desk.positionForSet(db, db.clientSets[0])?.id, position.id);
});

test("the name: the CV's own when it reads as a name, and a TA file name loses 'Career 141'", async () => {
  const { looksLikeName, nameFromCvFile } = await import("@/lib/setMembers");
  assert.equal(nameFromCvFile("ANOJ KUMAR - CAREER141.pdf"), "Anoj Kumar");
  assert.equal(nameFromCvFile("Nimal Perera - Career 141.pdf"), "Nimal Perera");
  assert.equal(looksLikeName("Kamal Test Perera"), true);
  assert.equal(looksLikeName("Kamal"), false, "one word is too little to trust over the file name");
  assert.equal(looksLikeName("Senior Accountant at Example Holdings PLC Colombo"), false);
  assert.equal(looksLikeName("kamal@example.com"), false);
});
