/**
 * Phase 2 verification: Job Orders & Positions (14 Dec, P2 — A4–A10, B1–B3).
 */
import assert from "node:assert/strict";
import test from "node:test";

import {
  csvSafeCell,
  historyCsv,
  isPriorityTileRow,
  orderRegisterSummary,
  positionConversion,
  positionTileCounts,
  primaryTileOf,
  type PositionTileInput,
} from "@/lib/positionMetrics";

test("P2 tiles: Priority overlaps without inflating total; Fence, Active, Hold, Placed, Lost partition all rows", () => {
  const rows: PositionTileInput[] = [
    { id: "p1", stage: "handed_over", closed: false, onHold: false, needsYou: true, priority: "P1", openingTaId: "ta_1" },
    { id: "p2", stage: "draft", closed: false, onHold: false, needsYou: false, priority: "P3", openingTaId: null, agreementPending: true },
    { id: "p3", stage: "handed_over", closed: false, onHold: true, needsYou: false, priority: "P2", openingTaId: "ta_3" },
    { id: "p4", stage: "closed", closed: true, onHold: false, needsYou: false, priority: "P3", openingTaId: "ta_4", placedCount: 1 },
    { id: "p5", stage: "closed", closed: true, onHold: false, needsYou: false, priority: "P3", openingTaId: null, orderOutcome: "impractical" },
  ];

  assert.equal(primaryTileOf(rows[0]), "active");
  assert.equal(primaryTileOf(rows[1]), "fence");
  assert.equal(primaryTileOf(rows[2]), "hold");
  assert.equal(primaryTileOf(rows[3]), "placed");
  assert.equal(primaryTileOf(rows[4]), "lost");
  assert.equal(isPriorityTileRow(rows[0]), true);
  assert.equal(isPriorityTileRow(rows[2]), true);
  assert.equal(isPriorityTileRow(rows[4]), false);

  const counts = positionTileCounts(rows);
  assert.equal(counts.total, 5);
  assert.equal(counts.priority, 2);
  assert.equal(counts.active + counts.fence + counts.hold + counts.placed + counts.lost, counts.total);
});

test("P2 conversion: distinct placed / distinct externally submitted, Unavailable when 0 submitted", () => {
  const empty = positionConversion([], []);
  assert.equal(empty.pct, null);
  assert.equal(empty.label, "Unavailable");

  const conv = positionConversion(
    [
      {
        state: "sent",
        candidates: [
          { applicationTaId: "app_1", name: "A", fileId: "f1", problem: null },
          { applicationTaId: "app_2", name: "B", fileId: "f2", problem: null },
          { applicationTaId: "app_3", name: "C", fileId: "f3", problem: null },
          { applicationTaId: "app_4", name: "D", fileId: "f4", problem: null },
        ],
      },
      // Repeat submission of app_1 in Set 2 does not double-count denominator.
      {
        state: "sent",
        candidates: [{ applicationTaId: "app_1", name: "A", fileId: "f1", problem: null }],
      },
    ],
    [
      { state: "joined", applicationTaId: "app_1", candidateName: "A" },
      { state: "no_show", applicationTaId: "app_2", candidateName: "B" },
    ],
  );
  assert.equal(conv.submitted, 4);
  assert.equal(conv.placed, 1);
  assert.equal(conv.pct, 25);
  assert.equal(conv.label, "25% (1/4)");
});

test("P2 order register counts received orders separately from activated positions and headcount", () => {
  const summary = orderRegisterSummary(
    [
      { id: "p1", stage: "draft", orderOutcome: "open", openingTaId: null, requirementId: "r1" },
      { id: "p2", stage: "closed", orderOutcome: "impractical", openingTaId: null, requirementId: "r2" },
      { id: "p3", stage: "handed_over", orderOutcome: "activated", openingTaId: "ta_3", requirementId: "r3" },
    ],
    [
      { id: "r1", fields: { headcount: "2" }, practical: true },
      { id: "r2", fields: { headcount: "1" }, practical: false },
      { id: "r3", fields: { headcount: "3" }, practical: true },
    ],
  );
  assert.equal(summary.received, 3);
  assert.equal(summary.draft, 1);
  assert.equal(summary.impractical, 1);
  assert.equal(summary.activated, 1);
  assert.equal(summary.headcount, 6);
});

test("P2 history CSV export defuses formula injection (=, +, -, @)", () => {
  assert.equal(csvSafeCell("=CMD|' /C calc'!A0"), `"'=CMD|' /C calc'!A0"`);
  assert.equal(csvSafeCell("+1+1"), `"'+1+1"`);
  assert.equal(csvSafeCell("@SUM(A1:A2)"), `"'@SUM(A1:A2)"`);
  const csv = historyCsv([
    { at: Date.UTC(2026, 11, 14, 4, 30), kind: "change", said: "=HYPERLINK(\"bad\")", by: "Chathuta", status: "recorded" },
  ]);
  assert.match(csv, /Date\/Time \(Colombo\)/);
  assert.match(csv, /'=HYPERLINK/);
});

test("a role with 1 of 3 placed stays active; all 3 placed is Placed", () => {
  const base = { id: "p", stage: "handed_over", closed: false, onHold: false, needsYou: false, priority: "P3", openingTaId: "ta" };
  assert.equal(primaryTileOf({ ...base, placedCount: 1, headcount: 3 }), "active");
  assert.equal(primaryTileOf({ ...base, placedCount: 3, headcount: 3 }), "placed");
  assert.equal(primaryTileOf({ ...base, placedCount: 1 }), "placed");
});
