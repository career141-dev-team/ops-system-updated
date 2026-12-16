import assert from "node:assert/strict";
import test from "node:test";

import { seed } from "@/data/seed";
import type { OpsDatabase } from "@/data/types";
import {
  clientPositionDetailSummary,
  formatNotReviewedLine,
  positionSummary,
} from "@/lib/clientPositionSummary";

const position = { id: "p1", openingTaId: "o1" };
const set = (setNumber: number, state: string, decisions: (string | undefined)[]) => ({ id: "s" + setNumber, setNumber, state, openingTaId: "o1", candidates: decisions.map((decision, i) => ({ applicationTaId: setNumber + "-" + i, decision })) });
const rec = (over: Record<string, unknown>) => ({ id: "x", positionId: "p1", openingTaId: "o1", applicationTaId: "", candidateName: "A", round: 1, ...over });

test("the five numbers of a position, counted as the positions table counts them", () => {
  const db = {
    positions: [position],
    clientSets: [set(1, "sent", ["shortlisted", "rejected", "shortlisted"]), set(2, "sent", [undefined]), set(3, "ready", ["shortlisted"])],
    // A dropout (no show, withdrew) and a cancelled one are not interviews; a record TA sent before the position was known counts.
    interviews: [rec({ state: "booked" }), rec({ state: "attended", round: 3, positionId: null }), rec({ state: "no_show" }), rec({ state: "withdrew" }), rec({ state: "cancelled" })],
    placements: [rec({ state: "placed" }), rec({ state: "joined", positionId: null }), rec({ state: "cancelled" }), rec({ state: "no_show" })],
  } as unknown as OpsDatabase;
  assert.deepEqual(positionSummary(db, position), { setsSent: 2, shortlisted: 2, interviews: 2, offered: 2, joined: 1 });
});

test("a position with no opening and nothing yet is all zeros", () => {
  const p = { id: "p2", openingTaId: null };
  const db = { positions: [p], clientSets: [{ ...set(1, "sent", ["shortlisted"]), openingTaId: null }], interviews: [], placements: [] } as unknown as OpsDatabase;
  assert.deepEqual(positionSummary(db, p), { setsSent: 0, shortlisted: 0, interviews: 0, offered: 0, joined: 0 });
});

test("Workstream 5: formatNotReviewedLine formats 1, 2, and 3+ unreviewed sets cleanly", () => {
  assert.equal(formatNotReviewedLine([]), null);
  assert.equal(formatNotReviewedLine([2]), "Client has not reviewed set 2");
  assert.equal(formatNotReviewedLine([3, 2]), "Client has not reviewed set 2 and 3");
  assert.equal(formatNotReviewedLine([2, 3, 4]), "Client has not reviewed set 2, 3 and 4");
});

test("Workstream 5: clientPositionDetailSummary computes per-set breakdown, unreviewed push line, TAs, outcomes, and sent-vs-picked ratio", () => {
  const db = seed();
  const now = Date.UTC(2026, 11, 16, 6, 0);
  const pos = {
    id: "pos_1",
    openingTaId: "op_1",
    primaryTaId: "ta_nadeesha",
    team: [{ taId: "ta_kasun", addedBy: "m1", addedAt: now }],
  };

  db.clientSets = [
    {
      id: "set_1",
      openingTaId: "op_1",
      clientTaId: "cli_ta_1",
      clientId: "cli_1",
      name: "NORTHWIND > GM OPS > SET 1",
      role: "GM Operations",
      setNumber: 1,
      state: "sent",
      dueAt: now,
      sentAt: now - 3 * 86_400_000,
      receivedAt: now - 3 * 86_400_000,
      sentMessageId: "m_1",
      sentTo: ["hr@northwind.test"],
      createdAt: now - 4 * 86_400_000,
      sentByTa: "Nadeesha",
      candidates: [
        {
          applicationTaId: "app_1",
          name: "Kasun Fernando",
          fileId: "f_1",
          problem: null,
          shortlistStage: "external",
          decision: "shortlisted",
        },
        {
          applicationTaId: "app_2",
          name: "Ruwan Silva",
          fileId: "f_2",
          problem: null,
          shortlistStage: "external",
          decision: "shortlisted",
        },
        {
          applicationTaId: "app_3",
          name: "Chaminda Perera",
          fileId: "f_3",
          problem: null,
          decision: "rejected",
          decisionReason: "Salary too high",
        },
      ],
    } as never,
    {
      id: "set_2",
      openingTaId: "op_1",
      clientTaId: "cli_ta_1",
      clientId: "cli_1",
      name: "NORTHWIND > GM OPS > SET 2",
      role: "GM Operations",
      setNumber: 2,
      state: "sent",
      dueAt: now,
      sentAt: now - 86_400_000,
      receivedAt: now - 86_400_000,
      sentMessageId: "m_2",
      sentTo: ["hr@northwind.test"],
      createdAt: now - 2 * 86_400_000,
      candidates: [
        { applicationTaId: "app_4", name: "Dinesh Jayasuriya", fileId: "f_4", problem: null },
        { applicationTaId: "app_5", name: "Sunil Bandara", fileId: "f_5", problem: null },
      ],
    } as never,
    {
      id: "set_3",
      openingTaId: "op_1",
      clientTaId: "cli_ta_1",
      clientId: "cli_1",
      name: "NORTHWIND > GM OPS > SET 3",
      role: "GM Operations",
      setNumber: 3,
      state: "sent",
      dueAt: now,
      sentAt: now,
      receivedAt: now,
      sentMessageId: "m_3",
      sentTo: ["hr@northwind.test"],
      createdAt: now,
      candidates: [
        { applicationTaId: "app_6", name: "Amal Dias", fileId: "f_6", problem: null },
      ],
    } as never,
  ];

  db.interviews = [
    {
      id: "iv_1",
      positionId: "pos_1",
      openingTaId: "op_1",
      applicationTaId: "app_1",
      candidateName: "Kasun Fernando",
      round: 1,
      at: now - 86_400_000,
      state: "attended",
      decision: "next_round",
      decisionReason: null,
    } as never,
    {
      id: "iv_2",
      positionId: "pos_1",
      openingTaId: "op_1",
      applicationTaId: "app_2",
      candidateName: "Ruwan Silva",
      round: 1,
      at: now - 86_400_000,
      state: "attended",
      decision: "rejected",
      decisionReason: "Lacked apparel experience",
    } as never,
  ];

  db.placements = [];

  const summary = clientPositionDetailSummary(db, pos, (id) =>
    id === "ta_nadeesha" ? "Nadeesha" : id === "ta_kasun" ? "Kasun TA" : null,
  );

  assert.equal(summary.sets.length, 3);
  assert.equal(summary.notReviewedLine, "Client has not reviewed set 2 and 3");
  assert.deepEqual(summary.unreviewedSetNumbers, [2, 3]);
  assert.equal(summary.ratio.label, "6 sent, 2 picked");
  assert.deepEqual(summary.taNames, ["Nadeesha", "Kasun TA"]);
  assert.equal(summary.externalShortlist.length, 2);
  assert.equal(
    summary.externalShortlist.find((c) => c.applicationTaId === "app_1")?.outcome,
    "Shortlisted for next round",
  );
  const ruwan = summary.externalShortlist.find((c) => c.applicationTaId === "app_2");
  assert.equal(ruwan?.outcome, "Rejected");
  assert.equal(ruwan?.rejectionReason, "Lacked apparel experience");
  assert.equal(summary.interviewsList.length, 2);
  assert.equal(summary.interviewsList[0]?.attended, true);
});
