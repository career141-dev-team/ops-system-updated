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

import { moveToColumn } from "@/lib/taskPlacement";

test("dragging a card changes only what that column means", () => {
  const free = { dueAt: NOW - DAY, subjectType: null };
  const to = (task: Parameters<typeof moveToColumn>[0], col: string) => moveToColumn(task, col, NOW) as Extract<ReturnType<typeof moveToColumn>, { patch: unknown }>;
  assert.equal(boardColumn({ title: "x", ...to(free, "today").patch }, NOW), "today");
  assert.equal(boardColumn({ title: "x", ...to(free, "later").patch }, NOW), "later");
  assert.equal(boardColumn({ title: "x", ...to(free, "waits").patch }, NOW), "waits");
  assert.equal(boardColumn({ title: "x", ...to({ dueAt: NOW + 5 * DAY, subjectType: null }, "late").patch }, NOW), "late");
  assert.equal(to({ dueAt: NOW + 5 * DAY, subjectType: null }, "later").patch.dueAt, NOW + 5 * DAY, "a date already in the future is kept");
});

test("a system task keeps its deadline, and a task awaiting approval stays put", () => {
  assert.ok("problem" in moveToColumn({ dueAt: NOW - DAY, subjectType: "esa" }, "today", NOW));
  assert.ok("patch" in moveToColumn({ dueAt: NOW - DAY, subjectType: "esa" }, "waits", NOW));
  assert.ok("problem" in moveToColumn({ dueAt: NOW, subjectType: null, approvalState: "pending" }, "today", NOW));
});

test("a task in today's approved plan sits in Today, unless it is waiting", () => {
  const overdue = { title: "x", dueAt: NOW - 2 * DAY };
  assert.equal(boardColumn(overdue, NOW, true), "today");
  assert.equal(boardColumn({ ...overdue, followUp: true }, NOW, true), "today");
  assert.equal(boardColumn({ ...overdue, workState: "waiting" }, NOW, true), "waits");
  assert.equal(boardColumn(overdue, NOW, false), "late");
});

test("a card cannot be dropped on Completed: a line about what happened comes first", () => {
  assert.ok("problem" in moveToColumn({ dueAt: NOW, subjectType: null }, "done", NOW));
});
