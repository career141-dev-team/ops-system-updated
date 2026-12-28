import assert from "node:assert/strict";
import test from "node:test";

import { filterHiringSourcingRows, hiringSourcingRows } from "@/lib/hiringSourcing";
import type { HiringView } from "@/lib/hiring";

const view: HiringView = {
  vacancies: [{
    id: "v1",
    title: "Talent Acquisition Executive",
    places: 1,
    filled: 0,
    postedAt: 0,
    status: "open",
    checks: [],
    applicants: [
      { id: "a1", name: "Asha Perera", source: "Referral", phone: null, stage: "new", since: 1, detail: "Good potential", targetPosition: "Recruitment / TA", callerId: "m1" },
      { id: "a2", name: "Nimal Silva", source: "LinkedIn", phone: null, stage: "rejected", since: 2, detail: "Not suitable" },
    ],
  }],
  slots: [],
  hiredThisMonth: [],
};

test("sourcing rows show available candidate data and distinguish reminder states", () => {
  const rows = hiringSourcingRows(
    view,
    [{ id: "m1", name: "Asma" }],
    [{ id: "a1", vacancyId: "v1", vacancyTitle: "Talent Acquisition Executive", name: "Asha Perera", reason: "Needs first call", overdue: true }],
  );

  assert.equal(rows[0].skillArea, "Recruitment / TA");
  assert.equal(rows[0].potentialFor, "Talent Acquisition Executive");
  assert.equal(rows[0].reachOutOn, null);
  assert.equal(rows[0].reminder, "overdue");
  assert.equal(rows[0].owner, "Asma");
  assert.equal(rows[0].notes, "Good potential");
  assert.equal(rows[1].reminder, "none");
});

test("sourcing defaults to potential candidates and filters search and follow-up state", () => {
  const rows = hiringSourcingRows(view, [], []);

  assert.deepEqual(filterHiringSourcingRows(rows, {}).map((row) => row.id), ["a1"]);
  assert.deepEqual(filterHiringSourcingRows(rows, { status: "all" }).map((row) => row.id), ["a1", "a2"]);
  assert.deepEqual(filterHiringSourcingRows(rows, { q: "recruitment" }).map((row) => row.id), ["a1"]);
  assert.deepEqual(filterHiringSourcingRows(rows, { status: "all", reachOut: "none" }).map((row) => row.id), ["a1", "a2"]);
});
