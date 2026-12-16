import assert from "node:assert/strict";
import test from "node:test";

import { planSheetDates } from "@/lib/sheetDates";

const clients = [{ id: "c1", name: "Sample Co" }];
const pos = { id: "p1", clientId: "c1", title: "Sales Lead", stage: "closed" };

test("the latest event gives the dates, matched on client and title", () => {
  const plan = planSheetDates(
    [
      { client: "sample co", title: "Sales  Lead", tab: "hold", start: 10, end: 20 },
      { client: "Sample Co", title: "Sales Lead", tab: "placed", start: 12, end: 40 },
    ],
    [pos],
    clients,
  );
  assert.deepEqual(plan.patches, [{ id: "p1", receivedAt: 12, boardStageAt: 40 }]);
  assert.equal(plan.closedButSheetSaysPlaced, 1);
});

test("a typed date is never written over, and no end date where Ops disagrees", () => {
  const rows = [{ client: "Sample Co", title: "Sales Lead", tab: "hold" as const, start: 10, end: 20 }];
  assert.deepEqual(planSheetDates(rows, [{ ...pos, receivedAt: 5 }], clients).patches, []);
  assert.deepEqual(planSheetDates(rows, [pos], clients).patches, [{ id: "p1", receivedAt: 10 }]);
});
