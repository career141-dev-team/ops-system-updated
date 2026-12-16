import assert from "node:assert/strict";
import test from "node:test";

import { filterSubmissions, submissionRows } from "@/lib/setSubmissions";

const cand = (id: string, name: string, decision: string | null) => ({ applicationTaId: id, name, fileId: "f_" + id, decision, decisionReason: decision === "rejected" ? "Not a fit" : null });
const sets = [
  { id: "s1", setNumber: 1, state: "sent", sentAt: 1, candidates: [cand("a", "Test A", "shortlisted"), cand("b", "Test B", "rejected")] },
  { id: "s2", setNumber: 2, state: "ready", sentAt: null, candidates: [cand("c", "Test C", null)] },
  { id: "s3", setNumber: 3, state: "withdrawn", sentAt: null, candidates: [cand("d", "Test D", null)] },
];

test("every CV of a set that was not pulled back is a row, with External only for client-shortlisted candidates", () => {
  const rows = submissionRows(sets);
  assert.deepEqual(rows.map((r) => [r.name, r.status, r.external]), [["Test A", "Shortlisted", true], ["Test B", "Rejected", false], ["Test C", "Shared", false]]);
  assert.equal(rows[1].remarks, "Not a fit");
});

test("the filters narrow the rows", () => {
  const rows = submissionRows(sets);
  assert.equal(filterSubmissions(rows, { kind: "external" }).length, 1);
  assert.equal(filterSubmissions(rows, { kind: "internal" }).length, 2);
  assert.deepEqual(filterSubmissions(rows, { status: "Rejected" }).map((r) => r.name), ["Test B"]);
  assert.deepEqual(filterSubmissions(rows, { fs: "2" }).map((r) => r.name), ["Test C"]);
  assert.deepEqual(filterSubmissions(rows, { q: " test a " }).map((r) => r.name), ["Test A"]);
});
