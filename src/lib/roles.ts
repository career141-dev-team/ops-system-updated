/**
 * Who may do what (15, D2 roles; owner's rule: one ops owner per client).
 *
 * The web app and the backend must agree, which is exactly where the TA System
 * drifted for a year, so there is one list and both sides read it (2 Nov).
 */

import type { OpsMember, OpsRole } from "@/data/types";

export type Capability =
  | "inbox.read"
  | "task.do"
  | "task.assign"
  | "task.reassign"
  | "plan.review"
  | "message.approve"
  | "client.manage"
  | "money.manage"
  | "refund.decide"
  | "settings.manage"
  | "template.edit"
  | "file.keep"
  | "advert.manage"
  | "report.read";

const MATRIX: Record<OpsRole, Capability[]> = {
  ops_owner: ["inbox.read", "task.do", "message.approve", "client.manage", "advert.manage", "file.keep", "report.read"],
  ops_lead: [
    "inbox.read",
    "task.do",
    "task.assign",
    "task.reassign",
    "plan.review",
    "message.approve",
    "client.manage",
    "money.manage",
    "settings.manage",
    "template.edit",
    "advert.manage",
    "file.keep",
    "report.read",
  ],
  admin: [
    "inbox.read",
    "task.do",
    "task.assign",
    "task.reassign",
    "plan.review",
    "message.approve",
    "client.manage",
    "money.manage",
    "refund.decide",
    "settings.manage",
    "template.edit",
    "advert.manage",
    "file.keep",
    "report.read",
  ],
  accounts: ["inbox.read", "task.do", "message.approve", "money.manage", "file.keep", "report.read"],
  director_ops: ["inbox.read", "task.do", "money.manage", "refund.decide", "file.keep", "report.read"],
  marketing: ["inbox.read", "task.do", "advert.manage", "file.keep"],
  director_ro: ["report.read"],
  ta_lead_ro: ["report.read"],
};

export function can(member: Pick<OpsMember, "role" | "active">, capability: Capability): boolean {
  if (!member.active) return false;
  return MATRIX[member.role].includes(capability);
}

/** Plain words for a refusal, so a screen never says "forbidden". */
export function refusal(capability: Capability): string {
  switch (capability) {
    case "money.manage":
      return "Invoices and payments are kept by accounts, the ops lead or a director.";
    case "refund.decide":
      return "Only the Director of Operations decides a refund.";
    case "settings.manage":
      return "Only the ops lead can change the settings.";
    case "template.edit":
      return "Only the ops lead can change the wording we send.";
    case "file.keep":
      return "A read-only account cannot keep files. Ask the ops owner for this client.";
    case "task.assign":
      return "Only an ops lead or admin can assign tasks to team members.";
    case "task.reassign":
      return "Only the ops lead can pass a task to someone else.";
    case "plan.review":
      return "Only an ops lead or admin can approve or return daily plans.";
    case "client.manage":
      return "Only an ops person or the ops lead can change client records.";
    default:
      return "Your role does not include that.";
  }
}

export const ROLE_LABEL: Record<OpsRole, string> = {
  ops_owner: "Ops person",
  ops_lead: "Ops lead",
  admin: "Admin",
  accounts: "Accounts",
  director_ops: "Director of Operations",
  marketing: "Marketing",
  director_ro: "Director (read only)",
  ta_lead_ro: "TA lead (read only)",
};

/** Active access levels offered when adding or managing team members (14 Dec, P1B/T6). */
export const ASSIGNABLE_ROLES: OpsRole[] = ["ops_owner", "ops_lead", "accounts", "director_ops", "admin"];

export type DefaultWorkspace = "team" | "lead" | "accounts" | "management" | "marketing" | "reports";

/** True for Ops Lead and Admin roles that supervise the team and review plans/tasks. */
export function isLeadRole(member: Pick<OpsMember, "role" | "active">): boolean {
  return member.active && (member.role === "ops_lead" || member.role === "admin");
}

/**
 * Active Ops team members who work operational queues (tasks, positions, clients, day plans).
 * Excludes `admin` (external developers/system admins) so they keep full Ops Lead access
 * without showing up in operational pickers or workloads.
 */
export function isOperationalOps(member: Pick<OpsMember, "role" | "active">): boolean {
  return member.active && (member.role === "ops_owner" || member.role === "ops_lead");
}

/** Member IDs whose role is `admin` (external devs): excluded from all operational tasks and day plans. */
export function adminMemberIds(members: readonly Pick<OpsMember, "id" | "role">[] = []): Set<string> {
  return new Set(members.filter((m) => m.role === "admin").map((m) => m.id));
}

/** Default workspace per role (14 Dec, P1B/T6). */
export function defaultWorkspaceFor(role: OpsRole): DefaultWorkspace {
  switch (role) {
    case "ops_lead":
    case "admin":
      return "lead";
    case "accounts":
      return "accounts";
    case "director_ops":
      return "management";
    case "marketing":
      return "marketing";
    case "director_ro":
    case "ta_lead_ro":
      return "reports";
    default:
      return "team";
  }
}

/**
 * Who opens on the whole desk rather than their own box (9 Nov, the owner:
 * "show all for the ops admin"). Admins, the ops lead, and the Director of
 * Operations run the desk, so their mail page and their day count
 * everyone's mail; an ops person opens on their own and is one click from
 * the rest. Nothing is hidden from anybody either way: this is only where
 * a page starts.
 */
export function seesWholeDesk(member: Pick<OpsMember, "role">): boolean {
  return member.role === "admin" || member.role === "ops_lead" || member.role === "director_ops";
}

/** Every role, for tests and screens that list them. */
export const ROLES = Object.keys(MATRIX) as OpsRole[];
