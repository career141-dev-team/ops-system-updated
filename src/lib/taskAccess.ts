/**
 * Record-level access control for tasks, drafts, and files (14 Dec, P1B — F5 & T3).
 *
 * Pure rules so pages, drawers, server actions, and API routes share one exact
 * definition of who may view, edit, complete, approve, or download a record.
 */
import type { OpsDatabase, OpsFile, OpsMember, OpsMessage, OpsTask } from "@/data/types";
import { can, isLeadRole } from "./roles";
import { openingKey } from "@/lib/setMembers";

type Viewer = Pick<OpsMember, "id" | "role" | "active">;

/**
 * Who may see a task (F5 privacy rule):
 * - Private personal notes/tasks (`scope === "personal"`) are visible ONLY to their owner.
 * - Team tasks are visible to the assignee, the creator, and Ops Lead / Admin.
 */
export function canViewTask(member: Viewer, task: Pick<OpsTask, "assigneeId" | "createdBy" | "scope">): boolean {
  if (!member.active) return false;
  if (task.scope === "personal") return task.assigneeId === member.id;
  if (task.assigneeId === member.id) return true;
  if (task.createdBy && task.createdBy === member.id) return true;
  return isLeadRole(member);
}

/** Who may update progress, remarks, or waiting state on a task. */
export function canEditTask(member: Viewer, task: Pick<OpsTask, "assigneeId" | "createdBy" | "scope">): boolean {
  if (!can(member, "task.do")) return false;
  if (task.scope === "personal") return task.assigneeId === member.id;
  return task.assigneeId === member.id || isLeadRole(member);
}

/**
 * Who may complete a task (enforces optional lead sign-off gate):
 * - If `requiresApproval` is true and `approvalState !== "approved"`, the assignee
 *   cannot self-complete the task — they must request lead approval first.
 */
export function problemCompletingTask(
  member: Viewer,
  task: Pick<OpsTask, "assigneeId" | "createdBy" | "scope" | "requiresApproval" | "approvalState" | "state">,
): string | null {
  if (!canEditTask(member, task)) return "You cannot close someone else's task.";
  if (task.state !== "open") return "That task is already closed.";
  if (task.requiresApproval && task.approvalState !== "approved" && !isLeadRole(member)) {
    return "This task requires Ops Lead approval before it can be completed. Request lead approval first.";
  }
  return null;
}

/** Somebody else who leads added it: the ops person's lists say so (16 Dec). */
export function addedByLead(members: Viewer[], task: Pick<OpsTask, "assigneeId" | "createdBy">): boolean {
  const by = members.find((m) => m.id === task.createdBy);
  return Boolean(by && by.id !== task.assigneeId && isLeadRole(by));
}

/**
 * Who may delete a task (31 Dec 2026):
 * - Ops Lead / Admin may delete any task (removes it from both Lead and Ops person views).
 * - An Ops person with `task.do` may delete any task assigned to them (or created by them).
 * - Already-deleted (`dismissed`) tasks cannot be deleted twice.
 */
export function problemDeletingTask(member: Viewer, task: Pick<OpsTask, "assigneeId" | "createdBy" | "state" | "subjectType">): string | null {
  if (!can(member, "task.do")) return "You cannot delete tasks.";
  if (task.state === "dismissed") return "That task is already deleted.";
  if (isLeadRole(member)) return null;
  if (task.assigneeId === member.id || task.createdBy === member.id) return null;
  return "You can only delete your own tasks.";
}

/**
 * Who may see a draft message in My Work's approval list (fixes F5):
 * - Read-only roles see no drafts.
 * - Ops Lead / Admin see all team drafts.
 * - Accounts see finance/invoice drafts and drafts they created.
 * - Ops Person sees drafts they created or drafts linked to clients/positions they own or back up.
 */
export function canViewDraft(member: Viewer, draft: OpsMessage, db: OpsDatabase): boolean {
  if (!member.active || !can(member, "message.approve")) return false;
  if (isLeadRole(member)) return true;
  if (draft.createdBy && draft.createdBy === member.id) return true;

  if (member.role === "accounts") {
    return draft.subjectType === "invoice" || draft.subjectType === "placement" || draft.subjectType === "guarantee";
  }

  // Scope to records the Ops Person owns or backs up.
  const id = draft.subjectId;
  if (!id || !draft.subjectType) return false;
  if (draft.subjectType === "lead") {
    return db.leads.some((l) => l.id === id && l.ownerId === member.id);
  }
  if (draft.subjectType === "client") {
    return db.clients.some((c) => c.id === id && c.ownerId === member.id);
  }
  if (draft.subjectType === "esa") {
    const esa = db.agreements.find((a) => a.id === id);
    if (!esa) return false;
    return db.leads.some((l) => l.id === esa.leadId && l.ownerId === member.id) ||
      (esa.clientTaId ? db.clients.some((c) => c.taClientId === esa.clientTaId && c.ownerId === member.id) : false);
  }
  if (draft.subjectType === "position") {
    const p = db.positions.find((x) => x.id === id);
    return Boolean(p && (p.ownerId === member.id || p.backupOwnerId === member.id || p.backupOwnerIds?.includes(member.id)));
  }
  if (draft.subjectType === "clientSet") {
    const set = db.clientSets.find((s) => s.id === id);
    if (!set) return false;
    const p = db.positions.find((x) => openingKey(x) === set.openingTaId || (set.clientId && x.clientId === set.clientId && x.title === set.role));
    if (p && (p.ownerId === member.id || p.backupOwnerId === member.id || p.backupOwnerIds?.includes(member.id))) return true;
    return Boolean(set.clientId && db.clients.some((c) => c.id === set.clientId && c.ownerId === member.id));
  }
  if (draft.subjectType === "interview") {
    const iv = db.interviews.find((i) => i.id === id);
    if (!iv) return false;
    const p = db.positions.find((x) => x.openingTaId === iv.openingTaId);
    if (p && (p.ownerId === member.id || p.backupOwnerId === member.id || p.backupOwnerIds?.includes(member.id))) return true;
    return Boolean(iv.clientId && db.clients.some((c) => c.id === iv.clientId && c.ownerId === member.id));
  }
  if (draft.subjectType === "placement") {
    const pl = db.placements.find((x) => x.id === id);
    return Boolean(pl && pl.ownerId === member.id);
  }
  return false;
}

/**
 * Record-level file download/preview authorization (fixes T3).
 * Replaces the bare `if (!member)` check on `/api/files/[id]`.
 */
export function canAccessFile(member: Viewer, file: OpsFile, db: OpsDatabase): boolean {
  if (!member.active) return false;
  // Client logos are non-sensitive brand thumbnails shown on client cards across all active roles.
  if (file.kind === "client_logo") return true;
  // Before the lead's pass: a file on a private note stays private.
  if (file.subjectType === "task" && file.subjectId) {
    const task = db.tasks.find((t) => t.id === file.subjectId);
    if (task) return canViewTask(member, task);
    return file.uploadedBy === member.id;
  }

  if (member.role === "admin" || member.role === "ops_lead") return true;

  // Read-only roles cannot download raw operational/private documents.
  if (member.role === "director_ro" || member.role === "ta_lead_ro") return false;

  // Financial documents require money.manage.
  if (file.kind === "invoice" || file.kind === "invoice_template" || file.kind === "credit_note_template") {
    return can(member, "money.manage");
  }

  // Director signature is restricted to leadership / settings managers.
  if (file.kind === "director_signature") {
    return can(member, "settings.manage") || member.role === "director_ops";
  }

  // Operational recruitment & client files require client.manage, money.manage, advert.manage (for flyers), or uploader match.
  if (file.kind === "flyer") {
    return can(member, "advert.manage") || can(member, "client.manage");
  }
  if (file.uploadedBy && file.uploadedBy === member.id) return true;
  return can(member, "client.manage") || can(member, "money.manage");
}
