import assert from "node:assert/strict";
import test from "node:test";

import { boardColumn } from "@/lib/myWorkView";
import { placeNewTask, type Placed } from "@/lib/taskPlacement";

// 15:00 in Colombo on 15 Dec 2026.
const NOW = Date.UTC(2026, 11, 15, 9, 30);
const DAY = 86_400_000;
const column = (placement: string, dueAt: number | null = null, waitingOn = "") => {
  const p = placeNewTask({ placement, dueAt, waitingOn }, NOW) as Placed;
  return boardColumn({ title: "x", ...p }, NOW);
};

test("a new task lands in the column that was picked", () => {
  assert.equal(column("today"), "today");
  assert.equal(column("followup"), "late");
  assert.equal(column("followup", NOW + 3 * DAY), "late");
  assert.equal(column("waiting", null, "Client HR"), "waits");
  assert.equal(column("later"), "later");
});

test("the date still counts: earlier today is today, a future date is later, a past day needs a follow up", () => {
  assert.equal(column("today", NOW - 3_600_000), "today");
  assert.equal(column("today", NOW + 3 * DAY), "later");
  assert.equal(column("today", NOW - 2 * DAY), "late");
});

test("waiting needs a name", () => {
  assert.ok("problem" in placeNewTask({ placement: "waiting", dueAt: null, waitingOn: " " }, NOW));
});
