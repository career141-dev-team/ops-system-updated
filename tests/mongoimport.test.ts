import assert from "node:assert/strict";
import test from "node:test";

import { nameKey } from "@/lib/leads";
import { planImport, priorityOf } from "@/lib/mongoImport";

const oid = (s: string) => ({ $oid: s });
const date = (s: string) => ({ $date: s });

const mongo = {
  clients: [
    { _id: oid("c1"), clientName: "Acme Ltd", clientId: "ACME", isEngaged: false },
    { _id: oid("c2"), clientName: "Quiet Co", clientId: "QUIET", isEngaged: false },
    { _id: oid("c3"), clientName: "Known Holdings", clientId: "KNOWN", isEngaged: true },
  ],
  positions: [
    {
      _id: oid("p1"), jobOrderId: "JO-001", client: oid("c1"), position: "Plant Manager ", pLevel: "P6", status: "Hold", pipelineStage: "Hunting",
      assignee: oid("t1"), parallelAssignees: [oid("t2"), null], remarks: "call back", thisWeekFocus: "", cvCount: 3,
      salary: { currency: "USD", minAmount: 3000, maxAmount: 4500, period: "monthly", basis: "net", notes: "" },
      receivedDate: date("2026-10-01T00:00:00Z"),
    },
    { _id: oid("p2"), jobOrderId: "JO-002", client: oid("c1"), position: "CEO", pLevel: "P1", status: "Placed", placedAt: date("2026-11-02T00:00:00Z") },
    { _id: oid("p3"), jobOrderId: "JO-003", client: oid("c3"), position: "Finance Head", pLevel: "P2", status: "Fence" },
    { _id: oid("p4"), jobOrderId: "JO-004", client: oid("c3"), position: "Sales Lead", status: "A&P" },
    { _id: oid("p5"), jobOrderId: "JO-005", client: oid("gone"), position: "Orphan", status: "Hold" },
  ],
  tas: [{ _id: oid("t1"), name: "Recruiter One" }, { _id: oid("t2"), name: "Recruiter Two" }],
};

test("P levels: P1-P5 as they are, P6 becomes P5, nonsense is none", () => {
  assert.equal(priorityOf("P2"), "P2");
  assert.equal(priorityOf("P6"), "P5");
  assert.equal(priorityOf("X"), undefined);
});

test("clients: new ones added once, existing ones matched by name, stage from open work", () => {
  const ops = { clients: [{ id: "ops_known", nameKey: nameKey("KNOWN HOLDINGS") }], positions: [] };
  const plan = planImport(mongo, ops, "owner", Date.UTC(2026, 10, 30));
  assert.deepEqual(plan.clients.add.map((c) => [c.name, c.stage]), [["Acme Ltd", "active"], ["Quiet Co", "dormant"]]);
  assert.equal(plan.clients.matched, 1);
  assert.equal(plan.clients.add[0].ownerId, "owner");
});

test("positions: stage, priority, salary, closed date, note, and orphans counted", () => {
  const plan = planImport(mongo, { clients: [], positions: [] }, "owner", Date.UTC(2026, 10, 30));
  const [p1, p2, p3, p4] = plan.positions.add;
  assert.equal(plan.positions.add.length, 4);
  assert.equal(plan.positions.noClient, 1);
  assert.deepEqual([p1.title, p1.stage, p1.priority, p1.salaryMonthly, p1.salaryCurrency, p1.sourceRef], ["Plant Manager", "on_hold", "P5", 3000, "USD", "mongo:JO-001"]);
  assert.equal(p1.handedOverAt, Date.parse("2026-10-01T00:00:00Z"));
  assert.match(p1.importNote!, /TAs: Recruiter One, Recruiter Two\./);
  assert.match(p1.importNote!, /USD 3,000 - 4,500 a month \(net\)/);
  assert.match(p1.importNote!, /Remarks: call back/);
  assert.deepEqual([p2.stage, p2.closedAt], ["closed", Date.parse("2026-11-02T00:00:00Z")]);
  assert.equal(p3.stage, "searching");
  assert.equal(p4.priority, undefined);
  assert.deepEqual(plan.adjusted, { p6ToP5: 1, fenceAsSearching: 1, unknownStatus: 0 });
});

test("a second run adds nothing, and a TA-imported opening with the same title is not doubled", () => {
  const first = planImport(mongo, { clients: [], positions: [] }, "owner", 0);
  const ops = {
    clients: first.clients.add.map((c, i) => ({ id: "ops" + i, nameKey: c.nameKey })),
    positions: first.positions.add.map((p) => ({ clientId: "x", title: p.title, sourceRef: p.sourceRef })),
  };
  const again = planImport(mongo, ops, "owner", 0);
  assert.equal(again.clients.add.length, 0);
  assert.equal(again.positions.add.length, 0);

  const fromTa = planImport(mongo, { clients: [{ id: "k", nameKey: nameKey("Known Holdings") }], positions: [{ clientId: "k", title: "FINANCE HEAD", sourceRef: undefined }] }, "owner", 0);
  assert.equal(fromTa.positions.already, 1);
});
