/**
 * Two-level Ops access control & privacy tests (14 Dec, P1B — F5, T3, T6).
 */
import assert from "node:assert/strict";
import test from "node:test";

import { seed } from "@/data/seed";
import type { OpsFile, OpsMessage } from "@/data/types";
import { can, defaultWorkspaceFor, isLeadRole } from "@/lib/roles";
import { canAccessFile, canEditTask, canViewDraft, canViewTask, problemCompletingTask } from "@/lib/taskAccess";

const lead = { id: "m_lead", role: "ops_lead" as const, active: true };
const ownerA = { id: "m_a", role: "ops_owner" as const, active: true };
const ownerB = { id: "m_b", role: "ops_owner" as const, active: true };
const accounts = { id: "m_acc", role: "accounts" as const, active: true };
const ro = { id: "m_ro", role: "director_ro" as const, active: true };

test("role capabilities and default workspaces separate Ops Lead from Ops Person", () => {
  assert.equal(isLeadRole(lead), true);
  assert.equal(isLeadRole(ownerA), false);
  assert.equal(can(lead, "task.assign"), true);
  assert.equal(can(lead, "plan.review"), true);
  assert.equal(can(ownerA, "task.assign"), false);
  assert.equal(can(ownerA, "plan.review"), false);
  assert.equal(defaultWorkspaceFor("ops_owner"), "team");
  assert.equal(defaultWorkspaceFor("ops_lead"), "lead");
  assert.equal(defaultWorkspaceFor("admin"), "lead");
  assert.equal(defaultWorkspaceFor("accounts"), "accounts");
});

test("private personal notes stay invisible to Ops Lead and other team members", () => {
  const privateNote = { assigneeId: ownerA.id, createdBy: ownerA.id, scope: "personal" as const };
  assert.equal(canViewTask(ownerA, privateNote), true);
  assert.equal(canViewTask(lead, privateNote), false);
  assert.equal(canViewTask(ownerB, privateNote), false);
  assert.equal(canEditTask(lead, privateNote), false);
});

test("team tasks are visible to assignee, creator and Ops Lead, not unrelated peers", () => {
  const teamTask = { assigneeId: ownerA.id, createdBy: lead.id, scope: "team" as const };
  assert.equal(canViewTask(ownerA, teamTask), true);
  assert.equal(canViewTask(lead, teamTask), true);
  assert.equal(canViewTask(ownerB, teamTask), false);
});

test("gated task blocks self-completion by Ops Person until Ops Lead approves", () => {
  const gatedPending = {
    assigneeId: ownerA.id,
    createdBy: lead.id,
    scope: "team" as const,
    requiresApproval: true,
    approvalState: "none" as const,
    state: "open" as const,
  };
  assert.notEqual(problemCompletingTask(ownerA, gatedPending), null);
  assert.equal(problemCompletingTask(ownerA, { ...gatedPending, approvalState: "approved" }), null);
  assert.equal(problemCompletingTask(ownerB, { ...gatedPending, approvalState: "approved" }) !== null, true);
});

test("F5 fix: drafts are scoped by owner/role rather than exposing the whole desk", () => {
  const db = seed();
  db.clients.push({
    id: "c_a",
    leadId: null,
    taClientId: null,
    name: "Alpha Co",
    nameKey: "alpha co",
    stage: "active",
    billingName: "",
    billingEmail: "",
    billingAddress: "",
    groupName: "",
    notes: "",
    reason: null,
    ownerId: ownerA.id,
    createdAt: 1,
    updatedAt: 1,
  });
  const draftA: OpsMessage = {
    id: "m_1",
    channel: "email",
    to: ["hr@alpha.example"],
    subject: "Set 1",
    body: "Hello",
    templateKey: "set.cover",
    state: "draft",
    subjectType: "client",
    subjectId: "c_a",
    approvedBy: null,
    approvedAt: null,
    sentAt: null,
    providerMessageId: null,
    note: null,
    attachmentFileIds: [],
    createdAt: 1,
    createdBy: ownerA.id,
  };
  assert.equal(canViewDraft(ownerA, draftA, db), true);
  assert.equal(canViewDraft(lead, draftA, db), true);
  assert.equal(canViewDraft(ownerB, draftA, db), false);
  assert.equal(canViewDraft(ro, draftA, db), false);
});

test("T3 fix: record-level file access blocks read-only roles and protects invoices/private task files", () => {
  const db = seed();
  const invoiceFile: OpsFile = {
    id: "f_inv",
    kind: "invoice",
    key: "invoice/inv1/a.pdf",
    name: "a.pdf",
    size: 100,
    mime: "application/pdf",
    sha256: "abc",
    subjectType: "invoice",
    subjectId: "inv1",
    madeFrom: null,
    uploadedBy: accounts.id,
    uploadedAt: 1,
  };
  assert.equal(canAccessFile(accounts, invoiceFile, db), true);
  assert.equal(canAccessFile(lead, invoiceFile, db), true);
  assert.equal(canAccessFile(ownerA, invoiceFile, db), false);
  assert.equal(canAccessFile(ro, invoiceFile, db), false);
});

test("a file on a private note is closed to the lead; a file on a team task is open to them", () => {
  const task = { id: "k_1", assigneeId: ownerA.id, createdBy: ownerA.id, scope: "personal" as const };
  const file = { id: "f_1", kind: "other", subjectType: "task", subjectId: "k_1", uploadedBy: ownerA.id } as never;
  assert.equal(canAccessFile(lead, file, { tasks: [task] } as never), false);
  assert.equal(canAccessFile(ownerA, file, { tasks: [task] } as never), true);
  assert.equal(canAccessFile(lead, file, { tasks: [{ ...task, scope: "team" }] } as never), true);
  assert.equal(canAccessFile(ownerB, file, { tasks: [{ ...task, scope: "team" }] } as never), false);
});
