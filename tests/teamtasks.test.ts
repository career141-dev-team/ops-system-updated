import assert from "node:assert/strict";
import test from "node:test";

import { groupOf, priorityChip, statusChip, teamBoard, teamCounts, teamHref } from "@/lib/teamTasks";
import type { OpsDatabase, OpsMember, OpsTask } from "@/data/types";

const H = 3_600_000;
const NOW = Date.parse("2026-12-21T05:00:00Z"); // 10:30 in Colombo
const member = (id: string, name: string, role = "ops_owner"): OpsMember => ({ id, name, role, active: true }) as unknown as OpsMember;
const LEAD = member("lead", "Sample Ops lead", "ops_lead");
const task = (o: Partial<OpsTask>): OpsTask => ({
  id: "t", kind: "check", title: "Do it", body: "", assigneeId: "a", dueAt: NOW + H, state: "open",
  subjectType: null, subjectId: null, link: null, outcome: null, doneBy: null, doneAt: null, createdAt: 0, createdBy: "lead", ...o,
});
const dbOf = (tasks: OpsTask[], extra: Partial<OpsDatabase> = {}) =>
  ({
    tasks, members: [LEAD, member("a", "Amaya Perera"), member("b", "Bimal Silva")],
    clients: [{ id: "c1", name: "Lanka Tea" }], positions: [{ id: "p1", clientId: "c1", title: "Finance Manager" }],
    interviews: [], clientSets: [], placements: [], leads: [], audit: [], ...extra,
  }) as unknown as OpsDatabase;
const none = new Set<string>();

test("priority: P1-P2 High, P3 or none Medium, P4-P5 Low", () => {
  assert.deepEqual(["P1", "P2", "P3", undefined, "P4", "P5"].map(priorityChip), ["High", "High", "Medium", "Medium", "Low", "Low"]);
});

test("status chip", () => {
  assert.equal(statusChip(task({ state: "done" }), NOW), "Completed");
  assert.equal(statusChip(task({ dueAt: NOW - 1 }), NOW), "Overdue");
  assert.equal(statusChip(task({ workState: "waiting" }), NOW), "Pending");
  assert.equal(statusChip(task({ followUp: true }), NOW), "Pending");
  assert.equal(statusChip(task({ workState: "in_progress" }), NOW), "In Progress");
  assert.equal(statusChip(task({}), NOW), "Not Started");
});

test("each task is in one group: waiting, then overdue, then pending, then today", () => {
  assert.equal(groupOf(task({ workState: "waiting", dueAt: NOW - H }), NOW, none, none), "waiting");
  assert.equal(groupOf(task({ followUp: true, dueAt: NOW - H }), NOW, none, none), "overdue");
  assert.equal(groupOf(task({ followUp: true }), NOW, none, none), "pending");
  assert.equal(groupOf(task({}), NOW, none, none), "today");
  assert.equal(groupOf(task({ dueAt: NOW + 48 * H }), NOW, none, none), null);
  assert.equal(groupOf(task({ id: "x", dueAt: NOW + 48 * H }), NOW, new Set(["x"]), none), "today");
  assert.equal(groupOf(task({ state: "done", doneAt: NOW - H }), NOW, none, none), "completed");
  assert.equal(groupOf(task({ state: "done", doneAt: NOW - 48 * H }), NOW, none, none), null);
  assert.equal(groupOf(task({ state: "dismissed", doneAt: NOW - H }), NOW, none, none), "cancelled");
  assert.equal(groupOf(task({ id: "old", state: "dismissed" }), NOW, none, new Set(["old"])), "cancelled");
  assert.equal(groupOf(task({ state: "dismissed" }), NOW, none, none), null);
});

const TASKS = [
  task({ id: "a1", assigneeId: "a", priority: "P1" }),
  task({ id: "a2", assigneeId: "a", dueAt: NOW - H }),
  task({ id: "a3", assigneeId: "a", workState: "waiting" }),
  task({ id: "b1", assigneeId: "b", subjectType: "position", subjectId: "p1", title: "Send the CVs" }),
  task({ id: "b2", assigneeId: "b", state: "done", doneAt: NOW - H }),
  task({ id: "moved", assigneeId: "b", transferredFromId: "a", transferredAt: NOW - H }),
  task({ id: "gone", assigneeId: "a", state: "dismissed", doneAt: NOW - H }),
  task({ id: "mine", assigneeId: "a", scope: "personal", title: "Private note" }),
];

test("member pills count open tasks; personal notes never show", () => {
  const v = teamBoard(dbOf(TASKS), LEAD, [], NOW, {});
  assert.deepEqual(v.members.map((m) => [m.id, m.open]), [["lead", 0], ["a", 3], ["b", 2]]);
  assert.equal(v.allOpen, 5);
  const all = Object.values(v.board).flat().map((c) => c.key);
  assert.ok(!all.includes("mine"));
});

test("one person and one status show only those cards, with the right counts", () => {
  const v = teamBoard(dbOf(TASKS), LEAD, [], NOW, { member: "a", status: "overdue" });
  const counts = Object.fromEntries(v.groups.map((g) => [g.key, g.count]));
  assert.deepEqual(counts, { today: 1, pending: 0, overdue: 1, waiting: 1, completed: 0, transferred: 1, cancelled: 1 });
  assert.deepEqual(Object.values(v.board).flat().map((c) => c.key), ["a2"]);
  assert.equal(v.board.late[0].team.chip, "Overdue");
});

test("transferred shows under the person it left; the new owner has it on their board", () => {
  const was = teamBoard(dbOf(TASKS), LEAD, [], NOW, { member: "a", status: "transferred" });
  assert.deepEqual(was.list.map((c) => c.key), ["moved"]);
  assert.equal(was.list[0].team.chip, "Transferred");
  const now = teamBoard(dbOf(TASKS), LEAD, [], NOW, { member: "b" });
  assert.ok(now.board.today.some((c) => c.key === "moved"));
  assert.equal(now.list.length, 0);
});

test("cancelled lists today's deletes; completed today goes in Completed", () => {
  assert.deepEqual(teamBoard(dbOf(TASKS), LEAD, [], NOW, { status: "cancelled" }).list.map((c) => c.key), ["gone"]);
  assert.deepEqual(teamBoard(dbOf(TASKS), LEAD, [], NOW, { status: "completed" }).board.done.map((c) => c.key), ["b2"]);
});

test("search matches title, client and position; cards carry client / position and who assigned", () => {
  for (const q of ["lanka", "finance", "send the"]) {
    const v = teamBoard(dbOf(TASKS), LEAD, [], NOW, { q });
    assert.deepEqual(Object.values(v.board).flat().map((c) => c.key), ["b1"], q);
  }
  const c = teamBoard(dbOf(TASKS), LEAD, [], NOW, { q: "lanka" }).board.today[0];
  assert.equal(c.team.where, "Lanka Tea · Finance Manager");
  assert.equal(c.team.assignedBy, "Sample Ops lead");
  assert.equal(c.team.owner, "BS");
});

test("an unknown member or status is ignored; the address keeps the filter", () => {
  const v = teamBoard(dbOf(TASKS), LEAD, [], NOW, { member: "nobody", status: "nope" });
  assert.equal(v.member, null);
  assert.equal(v.status, null);
  assert.equal(teamHref({ member: "a", status: "overdue", q: "lanka tea" }), "/?view=team&member=a&status=overdue&q=lanka+tea");
});

test("plan cards: each person's counts equal the board filtered to them (OPS-02)", () => {
  const db = dbOf(TASKS);
  const counts = teamCounts(db, LEAD, [], NOW);
  for (const id of ["a", "b"]) {
    const board = Object.fromEntries(teamBoard(db, LEAD, [], NOW, { member: id }).groups.map((g) => [g.key, g.count]));
    assert.deepEqual(counts.get(id), board, id);
  }
  assert.equal(counts.get("a")?.transferred, 1);
  assert.equal(counts.has("lead"), false);
});
