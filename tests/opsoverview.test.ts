/**
 * The Ops person's Overview tab (21 Dec): each card's count is the length of the list it opens.
 */
import assert from "node:assert/strict";
import test from "node:test";

import type { OpsInterview, OpsTask } from "@/data/types";
import { assignedStatus, assignedToMe, canSendPlan, interviewLists, interviewMode, opsCounts, pendingRows, planStatus, reminderRows } from "@/lib/opsOverview";

const NOW = Date.parse("2026-12-21T05:00:00Z"); // 10:30 in Colombo
const HOUR = 3_600_000;
const task = (o: Partial<OpsTask>): OpsTask => ({
  id: "t", kind: "remind", title: "Do it", body: "", assigneeId: "me", dueAt: NOW + HOUR, state: "open",
  subjectType: null, subjectId: null, link: null, outcome: null, doneBy: null, doneAt: null, createdAt: 0, scope: "team", ...o,
}) as OpsTask;
const iv = (o: Partial<OpsInterview>): OpsInterview => ({ id: "i", candidateName: "A", round: 1, state: "booked", at: NOW + HOUR, format: "Teams", whereOrLink: "", decision: null, positionId: null, ...o }) as OpsInterview;

test("the six numbers", () => {
  const c = opsCounts(
    [
      task({ id: "late", dueAt: NOW - HOUR, subjectType: "client" }),
      task({ id: "later", dueAt: NOW + 3 * 24 * HOUR }),
      task({ id: "done", state: "done", doneAt: NOW - HOUR }),
    ],
    [iv({}), iv({ id: "next", at: NOW + 2 * 24 * HOUR }), iv({ id: "gone", state: "cancelled" })],
    NOW,
  );
  assert.deepEqual(c, { todayTasks: 1, completed: 1, pending: 2, overdue: 1, interviews: 2, followUpsDue: 1 });
});

test("My Assigned Tasks holds only what somebody else gave me, with its status in words", () => {
  const rows = assignedToMe([task({ id: "lead", createdBy: "lead" }), task({ id: "mine", createdBy: "me" }), task({ id: "sys" })], "me");
  assert.deepEqual(rows.map((t) => t.id), ["lead"]);
  assert.equal(assignedStatus({ workState: "in_progress" }), "In Progress");
  assert.equal(assignedStatus({ workState: "waiting" }), "Pending");
  assert.equal(assignedStatus({}), "Not Started");
});

test("reminder and pending rows list what they count", () => {
  const open = [
    task({ id: "set", subjectType: "clientSet", title: "Send set 2" }),
    task({ id: "fb", subjectType: "interview", title: "Get feedback from the client" }),
    task({ id: "wait", workState: "waiting", waitingOn: "the client's answer" }),
    task({ id: "soon", dueAt: NOW + 2 * HOUR }),
  ];
  const r = Object.fromEntries(reminderRows(open, NOW).map((x) => [x.key, x.tasks.map((t) => t.id)]));
  assert.deepEqual(r.cv, ["set"]);
  assert.deepEqual(r.feedback, ["fb"]);
  assert.ok(r.deadline.includes("soon"));
  const p = Object.fromEntries(pendingRows(open, [iv({ state: "attended" })], NOW).map((x) => [x.key, x.tasks.length]));
  assert.equal(p.feedback, 1);
  assert.equal(p.client, 1);
  assert.equal(p.cvs, 1);
});

test("interviews, mode and the plan's state", () => {
  const l = interviewLists([iv({}), iv({ id: "n", at: NOW + 2 * 24 * HOUR })], NOW);
  assert.equal(l.today.length, 1);
  assert.equal(l.upcoming.length, 1);
  assert.equal(interviewMode({ format: "in person", whereOrLink: "Level 3, Colombo" }), "On-site");
  assert.equal(interviewMode({ format: "in person", whereOrLink: "https://meet.example/x" }), "Online");
  assert.equal(planStatus({ state: "submitted" }), "Pending Approval");
  assert.equal(canSendPlan({ state: "draft", items: [] }), false);
  assert.equal(canSendPlan({ state: "revision_required", items: [{}] as never }), true);
});
