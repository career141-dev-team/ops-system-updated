import assert from "node:assert/strict";
import type { OpsDatabase } from "../src/data/types.ts";
import {
  authorizePlannerWrite,
  confirmOpsPlacement,
  createChaseRequestFromPlanner,
  createPositionFromPlanner,
  markCandidateWithdrawnFromPlanner,
  receiveClientSetFromPlanner,
  recordMessageFromPlanner,
  recordOpsOffer,
  syncPositionFromPlanner,
  upsertClientFromPlanner,
  withIdempotency,
} from "../src/lib/plannerWrites.ts";

function emptyDb(): OpsDatabase {
  return {
    members: [{ id: "m1", name: "Nimali", email: "nimali@career141.com", role: "ops_owner", active: true, taUserId: null }],
    settings: [],
    holidays: [],
    timers: [],
    tasks: [],
    messages: [],
    inbound: [],
    templates: [],
    files: [],
    leads: [],
    clients: [],
    clientSets: [],
    holds: [],
    requirements: [],
    positions: [],
    talentPulse: [],
    reports: [],
    interviews: [],
    references: [],
    offers: [],
    placements: [],
    invoices: [],
    guarantees: [],
    closeChecklists: [],
    ads: [],
    aiRuns: [],
    chat: [],
    chatThreads: [],
    meetings: [],
    agreements: [],
    calls: [],
    baseline: [],
    taCalls: [],
    outbox: [],
    events: [],
    plannerEvents: [],
    plannerMessages: [],
    plannerApiWrites: [],
    teamNotes: [],
    vacancies: [],
    applicants: [],
    audit: [],
  };
}

// 1. Auth & feature-flag fail-closed checks
{
  const req = new Request("http://localhost/api/integrations/v1/clients", { method: "POST" });
  assert.equal(authorizePlannerWrite(req, {}, {}).status, 503);
  const reqAuth = new Request("http://localhost/api/integrations/v1/clients", {
    method: "POST",
    headers: { authorization: "Bearer secret", "idempotency-key": "idem-key-12345" },
  });
  assert.equal(authorizePlannerWrite(reqAuth, {}, { CAPACITY_PLANNER_OPS_TOKEN: "secret" }).status, 503);
  const ok = authorizePlannerWrite(reqAuth, {}, {
    CAPACITY_PLANNER_OPS_TOKEN: "secret",
    OPS_PLANNER_WRITES_ENABLED: "on",
  });
  assert.equal(ok.ok, true);
}

// 2. Full lifecycle: client -> position (P6 + backups) -> client set -> chase -> withdraw -> offer -> placement + idempotency
{
  const db = emptyDb();
  const c1 = withIdempotency(db, "clients", "idem-client-001", () =>
    upsertClientFromPlanner(db, { name: "Acme Holdings", taClientId: "ta_cli_1" }),
  );
  assert.equal(c1.created, true);
  const c1Repeat = withIdempotency(db, "clients", "idem-client-001", () =>
    upsertClientFromPlanner(db, { name: "Acme Holdings", taClientId: "ta_cli_1" }),
  );
  assert.equal(c1Repeat.repeated, true);
  assert.equal(db.clients.length, 1);

  const p1 = createPositionFromPlanner(db, {
    openingTaId: "ta_job_1",
    taClientId: "ta_cli_1",
    opsClientId: c1.clientId,
    title: "Finance Manager",
    priority: "P6",
    opsOwnerUserId: "m1",
    backupOpsUserIds: ["m2"],
    headcount: 2,
  });
  assert.equal(p1.created, true);
  assert.equal(db.positions[0].priority, "P6");
  assert.equal(db.positions[0].headcount, 2);

  syncPositionFromPlanner(db, "ta_job_1", {
    priority: "P1",
    plannerStatus: "Interviews Scheduled",
    plannerFlags: ["Urgent"],
    confident: "yes",
    parallelTaIds: ["ta_u2"],
  });
  assert.equal(db.positions[0].priority, "P1");
  assert.equal(db.positions[0].confident, "yes");

  const s1 = receiveClientSetFromPlanner(db, {
    openingTaId: "ta_job_1",
    setNumber: 1,
    sentBy: "TA Lead",
    sentAt: Date.now(),
    coverNote: "Top 2 CVs",
    candidates: [
      { applicationId: "app_1", candidateName: "Kasun Perera" },
      { applicationId: "app_2", candidateName: "Nadeesha Silva" },
    ],
  });
  assert.equal(s1.candidateCount, 2);
  assert.equal(db.tasks.length, 1);

  createChaseRequestFromPlanner(db, { openingTaId: "ta_job_1", note: "Please follow up today" });
  recordMessageFromPlanner(db, { openingTaId: "ta_job_1", text: "Client asked for lower notice period" });
  const w = markCandidateWithdrawnFromPlanner(db, "app_2", { reason: "Accepted another role" });
  assert.equal(w.updatedSets, 1);

  const off = recordOpsOffer(db, {
    openingTaId: "ta_job_1",
    applicationTaId: "app_1",
    candidateName: "Kasun Perera",
    offeredSalary: 450000,
    currency: "LKR",
    status: "pending",
  });
  assert.equal(off.event.type, "offer.made");

  const plc = confirmOpsPlacement(db, {
    openingTaId: "ta_job_1",
    applicationTaId: "app_1",
    candidateName: "Kasun Perera",
    placedSalary: 450000,
    currency: "LKR",
    joinDateMs: Date.UTC(2027, 0, 15),
  });
  assert.equal(plc.event.type, "placement.created");
  assert.equal(db.offers?.[0].status, "accepted");
  assert.equal(db.placements.length, 1);
  assert.equal(db.plannerEvents?.length, 3); // set.received, offer.made, placement.created
}

console.log("All ops-system Capacity Planner write & offer/placement tests passed.");
