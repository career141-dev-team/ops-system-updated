import assert from "node:assert/strict";
import {
  projectOpsClients,
  projectOpsEvents,
  projectOpsPeople,
  projectOpsPositions,
  verifyPlannerOpsAuth,
} from "../src/lib/plannerApi.ts";
import type { OpsDatabase } from "../src/data/types.ts";

const SECRET = "b".repeat(44);

// 1. Fail-closed bearer auth
assert.equal(verifyPlannerOpsAuth(`Bearer ${SECRET}`, "").status, 503);
assert.equal(verifyPlannerOpsAuth(null, SECRET).status, 401);
assert.equal(verifyPlannerOpsAuth("Bearer invalid_token_bbbbbbbbbbbbbbbbbbbbbbbbbb", SECRET).status, 401);
assert.deepEqual(verifyPlannerOpsAuth(`Bearer ${SECRET}`, SECRET), { ok: true });

// 2. Projection mappers
const mockDb = {
  members: [
    { id: "m1", name: "Nadeeka", email: "Nadeeka@Career141.com", role: "ops_owner", active: true, taUserId: "ta_u1" },
  ],
  settings: [{ key: "feedback.chaseDays", value: 4, updatedBy: null, updatedAt: null }],
  clients: [
    {
      id: "c1",
      leadId: "l1",
      taClientId: "ta_c1",
      name: "PGP Glass",
      nameKey: "pgpglass",
      clientType: "local",
      stage: "active",
      ownerId: "m1",
      contacts: [],
      updatedAt: 1000,
    },
  ],
  agreements: [
    {
      id: "e1",
      leadId: "l1",
      clientTaId: "ta_c1",
      state: "signed",
      signedAt: 900,
      updatedAt: 950,
      fields: { feeMonths: "1.5", feeBasis: "gross", guaranteeDays: "90", paymentDays: "30" },
    },
  ],
  positions: [
    {
      id: "p1",
      openingTaId: "ta_j1",
      requirementId: null,
      clientId: "c1",
      clientTaId: "ta_c1",
      title: "Finance Manager",
      stage: "open",
      priority: "P1",
      salaryMonthly: 500000,
      salaryCurrency: "LKR",
      ownerId: "m1",
      backupOwnerIds: [],
      primaryTaId: "ta_u2",
      linkedInUrl: null,
      handedOverAt: 1000,
      closedAt: null,
      updatedAt: 2000,
    },
  ],
  ads: [],
  audit: [
    { id: "a1", actorId: "m1", action: "clientSet.sent", subjectType: "position", subjectId: "ta_j1", before: null, after: "sent", reason: null, at: 3000 },
  ],
} as unknown as OpsDatabase;

const people = projectOpsPeople(mockDb);
assert.equal(people[0].email, "nadeeka@career141.com");

const clients = projectOpsClients(mockDb);
assert.equal(clients[0].esa?.feeMonths, 1.5);
assert.equal(clients[0].agreedAnswerDays, 4);

const positions = projectOpsPositions(mockDb);
assert.equal(positions[0].expectedFeeLkr, 750000);
assert.equal(positions[0].opsOwnerEmail, "nadeeka@career141.com");

const feed = projectOpsEvents(mockDb, 0);
assert.equal(feed.events.length, 1);
assert.equal(feed.events[0].type, "set.dispatched");
assert.equal(feed.nextCursor, "3000");

console.log("All ops-system Capacity Planner read tests passed.");
