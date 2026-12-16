/**
 * Workstream 4 verification: WhatsApp short-name matching against internal shortlists
 * & `client_shortlist` extraction (16 Dec Ops meeting, docs/37-OPS-MEETING-16-DEC.md Section B).
 */
import assert from "node:assert/strict";
import test from "node:test";

import { validateAndReconcileFindings } from "@/lib/whatsappAi";
import {
  buildInternalCandidatePool,
  matchOneShortName,
  matchShortNamesToInternalShortlist,
  type InternalCandidatePoolItem,
} from "@/lib/whatsappMatcher";

const POOL: InternalCandidatePoolItem[] = [
  {
    positionId: "pos_1",
    positionTitle: "GM Operations",
    setId: "set_1",
    setNumber: 1,
    applicationTaId: "app_kasun",
    fullName: "Kasun Fernando",
    fileId: "file_kasun",
    phone: "+94771112222",
    alreadyExternal: false,
  },
  {
    positionId: "pos_1",
    positionTitle: "GM Operations",
    setId: "set_1",
    setNumber: 1,
    applicationTaId: "app_ruwan",
    fullName: "Ruwan Silva",
    fileId: "file_ruwan",
    phone: null,
    alreadyExternal: false,
  },
  {
    positionId: "pos_1",
    positionTitle: "GM Operations",
    setId: "set_2",
    setNumber: 2,
    applicationTaId: "app_chaminda",
    fullName: "Chaminda Perera",
    fileId: "file_chaminda",
    phone: null,
    alreadyExternal: false,
  },
  {
    positionId: "pos_1",
    positionTitle: "GM Operations",
    setId: "set_2",
    setNumber: 2,
    applicationTaId: "app_nimal",
    fullName: "Nimal Perera",
    fileId: "file_nimal",
    phone: null,
    alreadyExternal: false,
  },
];

test("Workstream 4: short names & honorifics match unambiguously; ambiguous surnames never guess silently", () => {
  const m1 = matchOneShortName("Kasun", POOL);
  assert.equal(m1.status, "exact");
  assert.equal(m1.match.applicationTaId, "app_kasun");
  assert.equal(m1.match.fileId, "file_kasun");

  const m2 = matchOneShortName("Mr. Silva", POOL);
  assert.equal(m2.status, "exact");
  assert.equal(m2.match.applicationTaId, "app_ruwan");

  const m3 = matchOneShortName("Chami", POOL);
  assert.equal(m3.status, "exact");
  assert.equal(m3.match.applicationTaId, "app_chaminda");

  // Two Pereras -> MUST be ambiguous, never silently pick one
  const m4 = matchOneShortName("Perera", POOL);
  assert.equal(m4.status, "ambiguous");
  assert.equal(m4.options.length, 2);

  // Unknown name -> unmatched
  const m5 = matchOneShortName("Unknown Person", POOL);
  assert.equal(m5.status, "unmatched");

  // Deduplicates repeated queries
  const batch = matchShortNamesToInternalShortlist(["Kasun", "kasun", "Mr. Silva"], POOL);
  assert.equal(batch.length, 2);
});

test("Workstream 4: buildInternalCandidatePool scopes to client/position and skips withdrawn sets", () => {
  const pool = buildInternalCandidatePool(
    {
      positions: [
        {
          id: "pos_1",
          clientId: "cli_1",
          openingTaId: "op_1",
          title: "Head of Finance",
          stage: "searching",
          manualCandidates: [{ id: "app_1", name: "Kasun Fernando", phone: "+94770001111" }],
        } as never,
        {
          id: "pos_2",
          clientId: "cli_2",
          openingTaId: "op_2",
          title: "Other Client Role",
          stage: "searching",
        } as never,
      ],
      clientSets: [
        {
          id: "set_1",
          openingTaId: "op_1",
          setNumber: 1,
          state: "sent",
          candidates: [
            { applicationTaId: "app_1", name: "Kasun Fernando", fileId: "f_1", problem: null },
          ],
        } as never,
        {
          id: "set_w",
          openingTaId: "op_1",
          setNumber: 2,
          state: "withdrawn",
          candidates: [
            { applicationTaId: "app_w", name: "Withdrawn Person", fileId: "f_w", problem: null },
          ],
        } as never,
      ],
    },
    { clientId: "cli_1" },
  );
  assert.equal(pool.length, 1);
  assert.equal(pool[0]?.fullName, "Kasun Fernando");
  assert.equal(pool[0]?.phone, "+94770001111");
});

test("Workstream 4: validateAndReconcileFindings preserves client_shortlist candidateNames, round, and interviewDate", () => {
  const res = validateAndReconcileFindings("Client Hiring Group", [
    {
      summary: "Client requested interviews with Kasun and Mr. Silva on Dec 18.",
      findings: [
        {
          category: "client_shortlist",
          title: "Schedule interviews for Kasun & Silva",
          proposedAction: "Mark externally shortlisted and call today",
          excerpt: "Can we interview Kasun and Mr. Silva on 18th Dec?",
          speaker: "Client HR",
          localTime: "16/12/2026, 10:05",
          candidateNames: ["Kasun", "Mr. Silva"],
          round: 1,
          interviewDate: "2026-12-18",
          confidence: "high",
        },
      ],
    },
  ]);
  assert.equal(res.findings.length, 1);
  assert.equal(res.findings[0]?.category, "client_shortlist");
  assert.deepEqual(res.findings[0]?.candidateNames, ["Kasun", "Mr. Silva"]);
  assert.equal(res.findings[0]?.round, 1);
  assert.equal(res.findings[0]?.interviewDate, "2026-12-18");
});
