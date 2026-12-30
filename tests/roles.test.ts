/**
 * Who may do what. One list, read by the screens and by the backend, because
 * this is exactly where the TA System drifted apart for a year.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { adminMemberIds, can, isLeadRole, isOperationalOps, refusal, ROLE_LABEL } from "@/lib/roles";
import { problemWithNewBackup, problemWithNewHandler } from "@/lib/clientPositionTable";
import { openTeamTasks } from "@/lib/leadOverview";
import { buildLeadView } from "@/lib/myWorkView";
import { teamBoard } from "@/lib/teamTasks";
import type { OpsDatabase, OpsDayPlan, OpsMember, OpsRole, OpsTask } from "@/data/types";

const member = (role: OpsRole, active = true) => ({ role, active });

test("an ops owner runs their clients but does not touch the money", () => {
  assert.equal(can(member("ops_owner"), "message.approve"), true);
  assert.equal(can(member("ops_owner"), "client.manage"), true);
  assert.equal(can(member("ops_owner"), "money.manage"), false);
  assert.equal(can(member("ops_owner"), "settings.manage"), false);
});

test("the ops lead can do everything an owner can, and move work about", () => {
  assert.equal(can(member("ops_lead"), "task.reassign"), true);
  assert.equal(can(member("ops_lead"), "settings.manage"), true);
  assert.equal(can(member("ops_owner"), "task.reassign"), false);
});

test("accounts keeps the money, and only the Director of Operations decides a refund", () => {
  assert.equal(can(member("accounts"), "money.manage"), true);
  assert.equal(can(member("accounts"), "refund.decide"), false);
  assert.equal(can(member("director_ops"), "refund.decide"), true);
  assert.equal(can(member("ops_lead"), "refund.decide"), false);
});

test("the read-only roles read reports and nothing else", () => {
  for (const role of ["director_ro", "ta_lead_ro"] as const) {
    assert.equal(can(member(role), "report.read"), true, role);
    assert.equal(can(member(role), "message.approve"), false, role);
    assert.equal(can(member(role), "task.do"), false, role);
  }
});

test("a deactivated person may do nothing at all", () => {
  assert.equal(can(member("ops_lead", false), "inbox.read"), false);
  assert.equal(can(member("ops_lead", false), "settings.manage"), false);
});

test("every role has a label, and refusals are sentences", () => {
  for (const role of Object.keys(ROLE_LABEL) as OpsRole[]) {
    assert(ROLE_LABEL[role].length > 0, role);
  }
  assert.match(refusal("refund.decide"), /Director of Operations/);
  assert.match(refusal("money.manage"), /accounts/);
});

test("the ops lead and the Director open on the whole desk; an ops owner on their own box (9 Nov)", async () => {
  const { seesWholeDesk } = await import("@/lib/roles");
  assert.equal(seesWholeDesk({ role: "ops_lead" }), true);
  assert.equal(seesWholeDesk({ role: "director_ops" }), true);
  assert.equal(seesWholeDesk({ role: "ops_owner" }), false);
  assert.equal(seesWholeDesk({ role: "accounts" }), false);
});

test("admin has full ops lead access but is excluded from operational Ops queues and pickers", () => {
  assert.equal(isLeadRole(member("admin")), true);
  assert.equal(isLeadRole(member("ops_lead")), true);
  assert.equal(can(member("admin"), "settings.manage"), true);
  assert.equal(can(member("admin"), "task.assign"), true);
  assert.equal(can(member("admin"), "task.reassign"), true);
  assert.equal(can(member("admin"), "plan.review"), true);

  // Operational Ops queues only include active ops_owner and ops_lead — never admin.
  assert.equal(isOperationalOps(member("ops_owner")), true);
  assert.equal(isOperationalOps(member("ops_lead")), true);
  assert.equal(isOperationalOps(member("admin")), false);
  assert.equal(isOperationalOps(member("accounts")), false);
  assert.equal(isOperationalOps(member("director_ops")), false);
  assert.equal(isOperationalOps(member("ops_owner", false)), false);
  assert.equal(isOperationalOps(member("ops_lead", false)), false);

  const roster = [
    { id: "m_ops", active: true, role: "ops_owner" },
    { id: "m_lead", active: true, role: "ops_lead" },
    { id: "m_admin", active: true, role: "admin" },
  ];
  assert.match(problemWithNewHandler("m_admin", "m_ops", roster, "Reassigning workload") ?? "", /active Ops team/i);
  assert.equal(problemWithNewHandler("m_lead", "m_ops", roster, "Reassigning workload"), null);
  assert.match(problemWithNewBackup("m_admin", "m_ops", roster) ?? "", /active Ops person/i);
  assert.equal(problemWithNewBackup("m_lead", "m_ops", roster), null);
});

test("Lead and Team task views never show tasks or day plans assigned to an admin", () => {
  const now = Date.UTC(2026, 11, 30, 6, 0, 0);
  const mkMember = (id: string, name: string, role: OpsRole): OpsMember => ({
    id,
    name,
    email: `${id}@career141.com`,
    role,
    active: true,
    taUserId: null,
  });
  const lead = mkMember("m_lead", "Lead One", "ops_lead");
  const ops = mkMember("m_ops", "Ops One", "ops_owner");
  const admin = mkMember("m_admin", "Dev Admin", "admin");
  const members = [lead, ops, admin];

  assert.deepEqual([...adminMemberIds(members)], ["m_admin"]);

  const mkTask = (id: string, assigneeId: string): OpsTask => ({
    id,
    kind: "remind",
    title: `Task for ${assigneeId}`,
    body: "Body",
    assigneeId,
    dueAt: now + 3_600_000,
    state: "open",
    subjectType: null,
    subjectId: null,
    link: null,
    outcome: null,
    doneBy: null,
    doneAt: null,
    createdAt: now - 3_600_000,
    createdBy: lead.id,
    scope: "team",
  });

  const db = {
    members,
    tasks: [mkTask("t_ops", ops.id), mkTask("t_admin", admin.id)],
    clients: [],
    positions: [],
    leads: [],
    interviews: [],
    messages: [],
    audit: [],
  } as unknown as OpsDatabase;

  const plans: OpsDayPlan[] = [
    { id: "p_admin", memberId: admin.id, date: "2026-12-30", state: "submitted", revision: 1, items: [], createdAt: now, updatedAt: now, submittedAt: now, reviewedBy: null, reviewedAt: null, reviewComment: null, approvedAt: null, eod: null },
  ];

  assert.deepEqual(openTeamTasks(db, lead).map((t) => t.id), ["t_ops"]);

  const leadView = buildLeadView(db, lead, plans, [], now);
  assert.deepEqual(leadView.teamTasks.map((t) => t.id), ["t_ops"]);
  assert.equal(leadView.counts.plansAwaitingApproval, 0);

  const board = teamBoard(db, lead, plans, now, {});
  assert.equal(board.allOpen, 1);
  assert.deepEqual(board.board.today.map((c) => c.taskId), ["t_ops"]);
});
