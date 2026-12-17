/** What the Edit popup of a position accepts (1 Dec). */
import assert from "node:assert/strict";
import test from "node:test";

import { readOpeningId, readPositionEdit } from "@/lib/positionEdit";
import { REQUIREMENT_FIELDS } from "@/lib/requirements";

const input = { title: "Merchandiser", locations: "Biyagama", salary: "180,000", headcount: "2", salaryMonthly: "180,000", currency: "lkr", priority: "P2" };
const complete = Object.fromEntries(REQUIREMENT_FIELDS.filter((f) => f.required).map((f) => [f.key, "x"]));

test("an unfinished requirement takes the four fields and keeps its others", () => {
  const got = readPositionEdit(input, { jdNotes: "keep" });
  assert.ok("edit" in got);
  assert.equal(got.edit.fields?.title, "Merchandiser");
  assert.equal(got.edit.fields?.jdNotes, "keep");
  assert.equal(got.edit.salaryMonthly, 180000);
  assert.equal(got.edit.salaryCurrency, "LKR");
});

test("a complete requirement is locked: its fields are left alone, salary and priority still change", () => {
  const got = readPositionEdit({ ...input, title: "", locations: "Elsewhere" }, complete);
  assert.ok("edit" in got);
  assert.equal(got.edit.fields, null);
  assert.equal(got.edit.priority, "P2");
});

test("no name, a bad number, salary without a currency and a made-up priority are refused", () => {
  const bad = (over: Partial<typeof input>) => "problem" in readPositionEdit({ ...input, ...over }, null);
  assert.ok(bad({ title: " " }));
  assert.ok(bad({ headcount: "two" }));
  assert.ok(bad({ salaryMonthly: "a lot" }));
  assert.ok(bad({ currency: "" }));
  assert.ok(bad({ priority: "P9" }));
});

test("empty salary and priority clear them", () => {
  const got = readPositionEdit({ ...input, salaryMonthly: "", priority: "" }, null);
  assert.ok("edit" in got);
  assert.deepEqual([got.edit.salaryMonthly, got.edit.salaryCurrency, got.edit.priority], [0, "", ""]);
});

test("the TA pipeline ID: trimmed, cleared when empty, refused when odd or already held (17 Dec)", () => {
  assert.deepEqual(readOpeningId("  abc12345xyz ", null), { openingTaId: "abc12345xyz" });
  assert.deepEqual(readOpeningId("", null), { openingTaId: null });
  assert.ok("problem" in readOpeningId("two words here", null));
  assert.ok("problem" in readOpeningId("short", null));
  assert.ok("problem" in readOpeningId("abc12345xyz", "Merchandiser"));
});
