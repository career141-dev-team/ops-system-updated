/**
 * The Lead's Overview tab (21 Dec): what each of the six sections counts, so the numbers on the page are the
 * numbers in its lists.
 */
import assert from "node:assert/strict";
import test from "node:test";

import type { OpsDatabase, OpsInbound, OpsMember, OpsTask } from "@/data/types";
import { approvalRows, followKind, followUpRows, mailRows, openTeamTasks, performanceOf, taskTabCounts, taskTabOf, taskTabRows } from "@/lib/leadOverview";
import type { LeadView } from "@/lib/myWorkView";
import { scheduleSummary } from "@/lib/scheduleSummary";

const NOW = Date.parse("2026-12-21T05:00:00Z"); // 10:30 in Colombo
const HOUR = 3_600_000;
const task = (o: Partial<OpsTask>): OpsTask => ({
  id: "t1", kind: "remind", title: "Do it", body: "", assigneeId: "m1", dueAt: NOW + HOUR, state: "open",
  subjectType: null, subjectId: null, link: null, outcome: null, doneBy: null, doneAt: null, createdAt: 0, scope: "team", ...o,
}) as OpsTask;
const member = (id: string, name: string, role = "ops_owner"): OpsMember => ({ id, name, email: id + "@x.test", role, active: true }) as unknown as OpsMember;
const lead = member("lead", "Lead", "ops_lead");
const mail = (o: Partial<OpsInbound>): OpsInbound => ({
  id: "i1", channel: "email", mailbox: "m1@x.test", from: "hr@client.test", fromName: "HR", receivedAt: NOW - HOUR, subject: "Feedback",
  body: "", providerId: "p", inReplyTo: null, matchedBy: "none", subjectType: null, subjectId: null, clientId: null, readState: "new", note: "", ...o,
}) as OpsInbound;

test("every open task has one follow-up home; deadlines cut across them", () => {
  assert.equal(followKind({ title: "Chase interview feedback", subjectType: "interview" }), "feedback");
  assert.equal(followKind({ title: "Confirm the interview time", subjectType: "interview" }), "candidate");
  assert.equal(followKind({ title: "Joining day check", subjectType: null }), "offer");
  assert.equal(followKind({ title: "Ask for the set's feedback", subjectType: "clientSet" }), "client");
  assert.equal(followKind({ title: "Update the tracker", subjectType: null }), "internal");

  const tasks = [
    task({ id: "a", title: "Call the client", subjectType: "client", dueAt: NOW - HOUR }),
    task({ id: "b", title: "Update the tracker", dueAt: NOW + 30 * 86_400_000 }),
  ];
  const rows = followUpRows(tasks, NOW);
  const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  assert.equal(by.client.tasks.length, 1);
  assert.equal(by.client.late, 1);
  assert.equal(by.internal.tasks.length, 1);
  assert.equal(by.deadlines.tasks.length, 1, "only what is late or due by tonight");
  assert.equal(rows.filter((r) => r.key !== "deadlines").reduce((n, r) => n + r.tasks.length, 0), tasks.length);
});

test("a private note never reaches the Lead's lists", () => {
  const db = { tasks: [task({ id: "p", scope: "personal", assigneeId: "m1" }), task({ id: "s", assigneeId: "m1" }), task({ id: "d", state: "done" })] };
  assert.deepEqual(openTeamTasks(db, lead).map((t) => t.id), ["s"]);
});

test("approvals: plans first; a rejection email only opens, it is never approved in place", () => {
  const plan = { state: "submitted", revision: 2 } as never;
  const view = {
    teamPlans: [
      { member: member("m1", "Asha"), plan, plannedCount: 3, addedCount: 1 },
      { member: member("m2", "Ravi"), plan: { state: "approved" } as never, plannedCount: 2, addedCount: 0 },
    ],
    pendingTaskApprovals: [task({ id: "g", title: "Gated", approvalState: "pending" })],
    pendingExtensions: [task({ id: "e", title: "Late one", extensionReason: "client away" })],
  } as unknown as LeadView;
  const rows = approvalRows(view, [], [{ messageId: "msg", candidate: "Sam", where: "Accountant", by: "m1" }], (id) => (id === "m1" ? "Asha" : id), (id) => "/?panel=review-plan&on=" + id);
  assert.deepEqual(rows.map((r) => r.act), ["plan", "rejection", "task", "extension"]);
  assert.equal(rows[0].sub, "3 planned + 1 added · revision 2");
  assert.equal(rows[1].href, "/messages/msg");
  assert.equal(rows[1].sub, "Accountant · drafted by Asha");
});

test("email & WhatsApp: red after 4 office hours, amber inside them, green when dealt with today; our own mail never counts", () => {
  const db = {
    members: [member("m1", "Asha")],
    clients: [{ id: "c1", name: "Acme", ownerId: "m1" }],
    inbound: [
      mail({ id: "old", receivedAt: NOW - 70 * HOUR, clientId: "c1" }), // Friday 12:30: due Friday 16:30
      mail({ id: "new", receivedAt: NOW - HOUR, channel: "whatsapp", mailbox: "nobody@x.test" }),
      mail({ id: "done", readState: "actioned", receivedAt: NOW - HOUR }),
      mail({ id: "doneBefore", readState: "actioned", receivedAt: NOW - 3 * 86_400_000 }),
      mail({ id: "ours", direction: "out" }),
    ],
  } as unknown as OpsDatabase;
  const rows = mailRows(db, NOW);
  assert.deepEqual(rows.map((r) => [r.id, r.tone]), [["old", "red"], ["new", "amber"], ["done", "green"]]);
  assert.equal(rows[0].from, "Client – Acme");
  assert.equal(rows[0].assignedTo, "Asha");
  assert.equal(rows[1].source, "WhatsApp");
  assert.equal(rows[1].assignedTo, "Unassigned");
});

test("team performance adds the people up; plan % averages only measured plans", () => {
  const view = {
    teamPlans: [
      { member: member("m1", "Asha"), planCompletionPct: 50 },
      { member: member("m2", "Ravi"), planCompletionPct: null },
    ],
    teamTasks: [
      task({ id: "a", assigneeId: "m1", dueAt: NOW - HOUR, title: "Call the client", subjectType: "client" }),
      task({ id: "b", assigneeId: "m1", state: "done", doneAt: NOW - HOUR }),
      task({ id: "c", assigneeId: "m2", carriedFromDate: "2026-12-20" }),
    ],
  } as unknown as LeadView;
  const { people, team } = performanceOf(view, [{ tone: "red", assignedTo: "Asha" }] as never, NOW);
  assert.deepEqual(people[0].p, { assigned: 2, completed: 1, overdue: 1, planPct: 50, followUps: 1, queries: 1, carried: 0 });
  assert.equal(team.assigned, 3);
  assert.equal(team.carried, 1);
  assert.equal(team.planPct, 50);
});

test("the calendar lists hold exactly what the counts count", () => {
  const s = scheduleSummary(
    {
      interviews: [
        { id: "i1", positionId: "p1", candidateName: "B", state: "booked", at: NOW + 2 * HOUR },
        { id: "i2", positionId: null, candidateName: "A", state: "reconfirmed", at: NOW + HOUR },
      ],
      meetings: [],
      tasks: [{ id: "t", title: "Send set", state: "open", dueAt: NOW + HOUR }],
    },
    NOW,
  );
  assert.equal(s.lists.today.length, s.todayInterviews);
  assert.deepEqual(s.lists.today.map((i) => i.label), ["A", "B"]);
  assert.equal(s.lists.today[1].href, "/positions/p1?view=interviews");
  assert.equal(s.lists.confirmations.length, s.pendingConfirmations);
  assert.equal(s.lists.deadlines[0].href, "/tasks/t");
});

test("each Task Assignment button lists the right tasks, and a new task lands in Just assigned", () => {
  const tasks = [
    task({ id: "new", createdBy: "lead", createdAt: NOW, dueAt: NOW + HOUR }),
    task({ id: "old", createdBy: "lead", createdAt: NOW - HOUR, dueAt: NOW - HOUR }),
    task({ id: "other", createdBy: "m2", dueAt: NOW + 2 * HOUR }),
    task({ id: "done", state: "done", doneAt: NOW - HOUR }),
    task({ id: "longAgo", state: "done", doneAt: NOW - 8 * 24 * HOUR }),
  ];
  const ids = (k: Parameters<typeof taskTabRows>[0]) => taskTabRows(k, tasks, "lead", NOW).map((t) => t.id);
  assert.deepEqual(ids("recent"), ["new", "old"]);
  assert.deepEqual(ids("overdue"), ["old"]);
  assert.deepEqual(ids("deadline"), ["old", "new", "other"]);
  assert.deepEqual(ids("done"), ["done"]);
  assert.equal(taskTabCounts(tasks, "lead", NOW).reassign, 3);
  assert.equal(taskTabOf("nonsense"), "recent");
});
