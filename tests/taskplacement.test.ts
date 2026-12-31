import assert from "node:assert/strict";
import test from "node:test";

import { boardColumn } from "@/lib/myWorkView";
import { placeNewTask, setStatus, statusOf, type Placed } from "@/lib/taskPlacement";
import { pinnedToday } from "@/lib/dailyPlans";
import { problemDeletingTask } from "@/lib/taskAccess";
import type { OpsDayPlan, OpsTask } from "@/data/types";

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

test("the date still counts: earlier today is refused, a future date is later, a past day needs a follow up", () => {
  assert.ok("problem" in placeNewTask({ placement: "today", dueAt: NOW - 3_600_000, waitingOn: "" }, NOW));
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

test("a task in today's approved plan sits in Today, unless it is waiting or marked Follow Up", () => {
  const overdue = { title: "x", dueAt: NOW - 2 * DAY };
  assert.equal(boardColumn(overdue, NOW, true), "today");
  assert.equal(boardColumn({ ...overdue, followUp: true }, NOW, true), "late");
  assert.equal(boardColumn({ ...overdue, workState: "waiting" }, NOW, true), "waits");
  assert.equal(boardColumn(overdue, NOW, false), "late");
});

test("a card cannot be dropped on Completed: a line about what happened comes first", () => {
  assert.ok("problem" in moveToColumn({ dueAt: NOW, subjectType: null }, "done", NOW));
});

test("a task moved out of today is let go by the approved plan until the Lead approves again", () => {
  const plan = { state: "approved", reviewedAt: NOW, items: [{ taskId: "a", order: 1 }] } as unknown as OpsDayPlan;
  const task = (leftTodayAt: number | null) => [{ id: "a", leftTodayAt }] as unknown as OpsTask[];
  assert.deepEqual(pinnedToday(plan, task(null)), ["a"]);
  assert.deepEqual(pinnedToday(plan, task(NOW + 1)), []);
  assert.deepEqual(pinnedToday({ ...plan, reviewedAt: NOW + 2 }, task(NOW + 1)), ["a"]);
  const later = moveToColumn({ dueAt: NOW, subjectType: null, workState: "in_progress" }, "later", NOW);
  assert.ok("patch" in later && later.patch.leftTodayAt === NOW && later.patch.workState === "in_progress");
});

test("status can be set, and a task waiting on the Lead cannot", () => {
  const followUp = setStatus({}, "followup", "", NOW);
  assert.ok("patch" in followUp && followUp.patch.followUp && followUp.patch.leftTodayAt === NOW);
  assert.equal(statusOf({ state: "open", workState: "in_progress" }), "in_progress");
  assert.ok("problem" in setStatus({ approvalState: "pending" }, "open", "", NOW));
});

test("ops persons can delete their own tasks, leads can delete any task, and read-only roles cannot", () => {
  const me = { id: "m", role: "ops_owner" as const, active: true };
  const lead = { id: "lead", role: "ops_lead" as const, active: true };
  const ro = { id: "ro", role: "director_ro" as const, active: true };
  const mine = { createdBy: "m", assigneeId: "m", state: "open" as const, subjectType: null };
  assert.equal(problemDeletingTask(me, mine), null);
  assert.equal(problemDeletingTask(me, { ...mine, createdBy: "lead" }), null);
  assert.equal(problemDeletingTask(me, { ...mine, subjectType: "esa" }), null);
  assert.ok(problemDeletingTask(me, { ...mine, createdBy: "other", assigneeId: "other" }));
  assert.equal(problemDeletingTask(lead, { ...mine, createdBy: "other", assigneeId: "other" }), null);
  assert.ok(problemDeletingTask(lead, { ...mine, state: "dismissed" as const }));
  assert.ok(problemDeletingTask(ro, mine));
});

test("tasks stay in Today while changes to an approved plan wait for the Lead", () => {
  const items = [{ taskId: "a", order: 1 }];
  const tasks = [{ id: "a" }] as unknown as OpsTask[];
  assert.deepEqual(pinnedToday({ state: "submitted", approvedAt: NOW, items } as unknown as OpsDayPlan, tasks), ["a"]);
  assert.deepEqual(pinnedToday({ state: "submitted", reviewedAt: NOW, items } as unknown as OpsDayPlan, tasks), []);
});
