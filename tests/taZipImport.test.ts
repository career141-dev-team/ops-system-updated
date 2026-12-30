/**
 * Unit tests for TA System ZIP -> Ops System migration planning, status mapping,
 * orphan client synthesis, protected-table guards, and target safety (30 Dec 2026).
 */
import assert from "node:assert/strict";
import test from "node:test";

import {
  OPS_OPERATIONAL_TABLES,
  OPS_PRESERVED_TABLES,
  TA_EXPORT_SCHEMA_VERSION,
  mapTaPositionStatus,
  planTaZipImport,
  problemWithOpsTarget,
  validateExportBundle,
  type TaExportBundle,
} from "@/lib/taZipImport";
import { primaryTileOf } from "@/lib/positionMetrics";

const now = 1_800_000_000_000;

const members = [
  { id: "m_lead", email: "asma@career141.com", role: "ops_lead" as const, active: true, taUserId: null },
  { id: "m_owner", email: "dilini@career141.com", role: "ops_owner" as const, active: true, taUserId: null },
];

const sampleBundle: TaExportBundle = {
  manifest: {
    schemaVersion: TA_EXPORT_SCHEMA_VERSION,
    source: "ta-system",
    exportedAt: "2026-12-30T07:00:00.000Z",
  },
  clients: [
    {
      id: "ta_c1",
      name: "Acme Lanka",
      nameKey: "acmelanka",
      industry: "FMCG",
      status: "active",
      esaSignedAt: 1_700_000_000_000,
      opsOwnerEmail: "dilini@career141.com",
      opsOwnerName: "Dilini",
      researchNotes: "Key retail group",
      contacts: [{ name: "Nimal", title: "HR Manager", email: "nimal@acme.lk", isPrimary: true }],
      createdAt: 1_700_000_000_000,
    },
    {
      id: "ta_c2",
      name: "Dormant Corp",
      nameKey: "dormantcorp",
      industry: "IT",
      status: "dormant",
      esaSignedAt: null,
      opsOwnerEmail: null,
      opsOwnerName: null,
      researchNotes: null,
      contacts: [],
      createdAt: 1_700_000_000_000,
    },
    {
      id: "ta_c3",
      name: "Old Archived Ltd",
      nameKey: "oldarchivedltd",
      industry: "Other",
      status: "archived",
      esaSignedAt: null,
      opsOwnerEmail: null,
      opsOwnerName: null,
      researchNotes: null,
      contacts: [],
      createdAt: 1_700_000_000_000,
    },
  ],
  positions: [
    {
      id: "ta_j_p1",
      clientId: "ta_c1",
      clientName: "Acme Lanka",
      clientIndustry: "FMCG",
      title: "Head of Finance",
      status: "active",
      positionStatus: "active",
      plannerStatus: "A&P",
      priorityTier: "P1",
      isConfidential: false,
      location: "Colombo",
      taLocations: ["Colombo"],
      workLocations: [],
      headcount: 1,
      salaryMin: 500000,
      salaryMax: 650000,
      salaryCurrency: "LKR",
      packageNotes: "Car allowance",
      positionCode: "JO-01",
      jobOrderNumber: null,
      primaryRecruiterId: "ta_u1",
      taLeadId: "ta_u2",
      assignedTaIds: ["ta_u1", "ta_u2"],
      jdStatus: "approved",
      jdApprovedAt: 1_750_000_000_000,
      requirementReceivedAt: 1_740_000_000_000,
      assignedAt: 1_745_000_000_000,
      closedAt: null,
      filledAt: null,
      createdAt: "2026-10-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "ta_j_active",
      clientId: "ta_c1",
      clientName: "Acme Lanka",
      clientIndustry: "FMCG",
      title: "Sales Executive",
      status: "active",
      positionStatus: "active",
      plannerStatus: null,
      priorityTier: "P3",
      isConfidential: false,
      location: "Kandy",
      taLocations: [],
      workLocations: [],
      headcount: 2,
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      packageNotes: null,
      positionCode: null,
      jobOrderNumber: null,
      primaryRecruiterId: "ta_u1",
      taLeadId: null,
      assignedTaIds: ["ta_u1"],
      jdStatus: "pending_ta_approval",
      jdApprovedAt: null,
      requirementReceivedAt: null,
      assignedAt: null,
      closedAt: null,
      filledAt: null,
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "ta_j_fence",
      clientId: "ta_c1",
      clientName: "Acme Lanka",
      clientIndustry: "FMCG",
      title: "Brand Manager",
      status: "active",
      positionStatus: "active",
      plannerStatus: "Fence",
      priorityTier: "P6",
      isConfidential: true,
      location: "Colombo",
      taLocations: [],
      workLocations: [],
      headcount: 1,
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      packageNotes: null,
      positionCode: null,
      jobOrderNumber: null,
      primaryRecruiterId: "ta_u1",
      taLeadId: null,
      assignedTaIds: [],
      jdStatus: null,
      jdApprovedAt: null,
      requirementReceivedAt: null,
      assignedAt: null,
      closedAt: null,
      filledAt: null,
      createdAt: "2026-11-05T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "ta_j_hold",
      clientId: "ta_c2",
      clientName: "Dormant Corp",
      clientIndustry: "IT",
      title: "QA Engineer",
      status: "on_hold",
      positionStatus: "hold",
      plannerStatus: "Hold",
      priorityTier: "P4",
      isConfidential: false,
      location: "Colombo",
      taLocations: [],
      workLocations: [],
      headcount: 1,
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      packageNotes: null,
      positionCode: null,
      jobOrderNumber: null,
      primaryRecruiterId: "ta_u1",
      taLeadId: null,
      assignedTaIds: [],
      jdStatus: null,
      jdApprovedAt: null,
      requirementReceivedAt: null,
      assignedAt: null,
      closedAt: null,
      filledAt: null,
      createdAt: "2026-11-10T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "ta_j_filled",
      clientId: "ta_c1",
      clientName: "Acme Lanka",
      clientIndustry: "FMCG",
      title: "Accountant",
      status: "filled",
      positionStatus: "filled",
      plannerStatus: "Placed",
      priorityTier: "P2",
      isConfidential: false,
      location: "Colombo",
      taLocations: [],
      workLocations: [],
      headcount: 1,
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      packageNotes: null,
      positionCode: null,
      jobOrderNumber: null,
      primaryRecruiterId: "ta_u1",
      taLeadId: null,
      assignedTaIds: [],
      jdStatus: "approved",
      jdApprovedAt: null,
      requirementReceivedAt: null,
      assignedAt: null,
      closedAt: 1_760_000_000_000,
      filledAt: "2026-11-20T00:00:00.000Z",
      createdAt: "2026-09-01T00:00:00.000Z",
      updatedAt: "2026-11-20T00:00:00.000Z",
    },
    {
      id: "ta_j_lost",
      clientId: null,
      clientName: "Legacy Unlinked Co",
      clientIndustry: "Logistics",
      title: "Fleet Lead",
      status: "cancelled",
      positionStatus: "lost",
      plannerStatus: "Lost",
      priorityTier: null,
      isConfidential: false,
      location: "Colombo",
      taLocations: [],
      workLocations: [],
      headcount: 1,
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      packageNotes: null,
      positionCode: null,
      jobOrderNumber: null,
      primaryRecruiterId: "ta_u1",
      taLeadId: null,
      assignedTaIds: [],
      jdStatus: null,
      jdApprovedAt: null,
      requirementReceivedAt: null,
      assignedAt: null,
      closedAt: null,
      filledAt: null,
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-10-15T00:00:00.000Z",
    },
  ],
  users: [
    { id: "ta_u1", fullName: "Kavindi Silva", email: "kavindi@career141.com", role: "recruiter", taRole: "ta", isActive: true },
    { id: "ta_u2", fullName: "Asma Ops", email: "asma@career141.com", role: "ops", taRole: "ops", isActive: true },
    { id: "ta_u3", fullName: "Inactive TA", email: "old@career141.com", role: "recruiter", taRole: "ta", isActive: false },
  ],
  jobPosts: [
    {
      id: "jp1",
      openingId: "ta_j_p1",
      channel: "linkedin",
      status: "live",
      externalUrl: "https://www.linkedin.com/hiring/jobs/123",
      publicUrl: "https://www.linkedin.com/jobs/view/123",
      postedAt: 1_751_000_000_000,
      createdAt: 1_751_000_000_000,
    },
  ],
};

test("target guard enforces production SSH tunnel and ops-prod admin key", () => {
  assert.equal(problemWithOpsTarget("http://127.0.0.1:3330", "ops-prod|secret"), null);
  assert.ok(problemWithOpsTarget("http://127.0.0.1:3310", "ops-prod|secret"));
  assert.ok(problemWithOpsTarget("https://ops.career141.com", "ops-prod|secret"));
  assert.ok(problemWithOpsTarget("http://127.0.0.1:3330", "ta-prod|secret"));
  assert.equal(problemWithOpsTarget("http://127.0.0.1:3310", "local-key", true), null);
});

test("preserved tables are strictly excluded from operational clear list", () => {
  const clearSet = new Set<string>(OPS_OPERATIONAL_TABLES);
  for (const kept of OPS_PRESERVED_TABLES) {
    assert.equal(clearSet.has(kept), false, `${kept} must never be in operational clear list`);
  }
});

test("validateExportBundle accepts valid bundle and rejects schema mismatch", () => {
  assert.equal(validateExportBundle(sampleBundle), null);
  assert.ok(validateExportBundle({ ...sampleBundle, manifest: { ...sampleBundle.manifest, schemaVersion: 99 } }));
});

test("planTaZipImport preserves openingTaId, separates all 6 Ops tiles, and synthesizes legacy clients", () => {
  const plan = planTaZipImport(sampleBundle, members, now);

  // 3 exported + 1 synthesized for Legacy Unlinked Co
  assert.equal(plan.summary.clientsTotal, 4);
  assert.equal(plan.summary.synthesizedClients, 1);
  assert.equal(plan.summary.positionsTotal, 6);
  assert.equal(plan.summary.positionsWithoutClient, 0);
  assert.equal(plan.summary.positionsWithLinkedIn, 1);

  // Every position carries its exact TA jobs._id in openingTaId
  const p1 = plan.positions.find((p) => p.openingTaId === "ta_j_p1")!;
  assert.equal(p1.clientTaId, "ta_c1");
  assert.equal(p1.ownerId, "m_owner", "inherits client opsOwnerEmail match");
  assert.equal(p1.priority, "P1");
  assert.equal(p1.salaryMonthly, 650000);
  assert.equal(p1.salaryCurrency, "LKR");
  assert.equal(p1.linkedInUrl, "https://www.linkedin.com/jobs/view/123");
  assert.equal(p1.team?.length, 1);
  assert.equal(p1.team?.[0].taId, "ta_u2");

  // P6 clamped to P5
  const fence = plan.positions.find((p) => p.openingTaId === "ta_j_fence")!;
  assert.equal(fence.priority, "P5");
  assert.equal(fence.boardStage, "fence");

  // Verify every migrated position lands in the exact expected Ops landing tile
  assert.deepEqual(plan.summary.positionsByTile, {
    priority: 1,
    active: 1,
    fence: 1,
    hold: 1,
    placed: 1,
    lost: 1,
  });

  for (const pos of plan.positions) {
    const computed = primaryTileOf({
      id: pos.openingTaId!,
      stage: pos.stage,
      closed: pos.stage === "closed",
      onHold: pos.stage === "on_hold",
      priority: pos.priority ?? "",
      boardStage: pos.boardStage,
      openingTaId: pos.openingTaId,
      agreementPending: false,
      orderOutcome: pos.orderOutcome,
    });
    const expected = mapTaPositionStatus(sampleBundle.positions.find((x) => x.id === pos.openingTaId)!, now).tile;
    assert.equal(computed, expected, `tile mismatch for ${pos.openingTaId}`);
  }

  // TA roster includes only active TA users; Ops member linked by email
  assert.equal(plan.summary.taRosterCount, 2);
  assert.deepEqual(plan.memberTaLinks, [{ memberId: "m_lead", taUserId: "ta_u2" }]);
});
