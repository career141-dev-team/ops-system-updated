/**
 * My work > Team tasks as a board of cards (OPS-01, the Ops lead's review 17-18 Dec): who has what, by status,
 * like the TA System's Openings page. Pure: computed from the desk's data, nothing read or sent.
 */

import type { OpsDatabase, OpsDayPlan, OpsMember, OpsTask } from "../data/types";
import { activityOfTask } from "./activityKinds";
import { initialsOf } from "./myWork";
import { boardColumn, contextOf, dayBounds, dayShort, dueLabel, isSystemTask, type BoardCard } from "./myWorkView";
import { adminMemberIds } from "./roles";
import { canViewTask } from "./taskAccess";
import { statusOf } from "./taskPlacement";

/** The status groups, in the Ops lead's words and order. */
export const TEAM_GROUPS = [
  { key: "today", label: "Today" },
  { key: "pending", label: "Pending" },
  { key: "overdue", label: "Overdue" },
  { key: "waiting", label: "Waiting for" },
  { key: "completed", label: "Completed" },
  { key: "transferred", label: "Transferred" },
  { key: "cancelled", label: "Cancelled" },
] as const;
export type TeamGroup = (typeof TEAM_GROUPS)[number]["key"];

export type PriorityChip = "High" | "Medium" | "Low";
export type StatusChip = "In Progress" | "Not Started" | "Pending" | "Overdue" | "Completed" | "Transferred" | "Cancelled";

export interface TeamCard extends BoardCard {
  team: { priority: PriorityChip; owner: string; ownerName: string; ownerColor?: string | null; chip: StatusChip; assignedBy: string | null; where: string };
}

export interface TeamBoard {
  members: { id: string; name: string; color?: string | null; initials: string; open: number }[];
  /** Open tasks across the whole team: the All pill. */
  allOpen: number;
  groups: { key: TeamGroup; label: string; count: number }[];
  board: Record<"late" | "today" | "waits" | "later" | "done", TeamCard[]>;
  /** Transferred and Cancelled have no board column: their cards, when one of them is picked. */
  list: TeamCard[];
  member: string | null;
  status: TeamGroup | null;
  q: string;
}

/** P1-P2 High, P3 Medium, P4-P5 Low (the Ops lead, 18 Dec). A task with none is P3. */
export function priorityChip(p: string | undefined): PriorityChip {
  if (p === "P1" || p === "P2") return "High";
  if (p === "P4" || p === "P5") return "Low";
  return "Medium";
}

export function statusChip(t: Pick<OpsTask, "state" | "dueAt" | "workState" | "followUp">, now: number): StatusChip {
  if (t.state === "done") return "Completed";
  if (t.state === "dismissed") return "Cancelled";
  if (t.workState !== "waiting" && t.dueAt < now) return "Overdue";
  const s = statusOf(t);
  if (s === "waiting" || s === "followup") return "Pending";
  return s === "in_progress" ? "In Progress" : "Not Started";
}

/**
 * The one group an open or closed task is in today, or null (an open task due after today).
 * Waiting for wins, then Overdue, then Pending (marked Follow Up), then Today.
 */
export function groupOf(
  t: OpsTask,
  now: number,
  plannedToday: Set<string>,
  deletedToday: Set<string>,
): Exclude<TeamGroup, "transferred"> | null {
  const { start, end } = dayBounds(now);
  const closedToday = t.doneAt !== null && t.doneAt >= start && t.doneAt < end;
  if (t.state === "done") return closedToday ? "completed" : null;
  // A delete stamps doneAt (OPS-01); older deletes are found by their audit row.
  if (t.state === "dismissed") return closedToday || deletedToday.has(t.id) ? "cancelled" : null;
  if (t.state !== "open") return null;
  if (t.workState === "waiting") return "waiting";
  if (t.dueAt < now) return "overdue";
  if (t.followUp) return "pending";
  return t.dueAt < end || plannedToday.has(t.id) ? "today" : null;
}

/** Every task the Lead may see, each (task, group) pair once; shared by the board and the plan cards so they agree. */
function placeTasks(db: OpsDatabase, lead: OpsMember, todayPlans: OpsDayPlan[], now: number) {
  const { start, end } = dayBounds(now);
  const admins = adminMemberIds(db.members ?? []);
  // Never another person's private notes, and never tasks assigned to Admins (same base set as the Lead view).
  const tasks = db.tasks.filter((t) => t.scope !== "personal" && !admins.has(t.assigneeId) && canViewTask(lead, t));
  const planned = new Set(todayPlans.filter((p) => p.state === "approved" || p.approvedAt).flatMap((p) => p.items.map((i) => i.taskId)));
  const deletedToday = new Set(
    (db.audit ?? []).filter((a) => a.action === "task.deleted" && a.subjectType === "task" && a.at >= start && a.at < end).map((a) => a.subjectId),
  );
  const transferredToday = (t: OpsTask) => !!t.transferredFromId && (t.transferredAt ?? 0) >= start && (t.transferredAt ?? 0) < end;
  // A task transferred today also counts in its own group for the new owner.
  const placed: { t: OpsTask; g: TeamGroup | null }[] = [];
  for (const t of tasks) {
    placed.push({ t, g: groupOf(t, now, planned, deletedToday) });
    if (transferredToday(t)) placed.push({ t, g: "transferred" });
  }
  return { tasks, planned, placed };
}

/** Transferred belongs to the person it left: it counts for who had it, not who has it now. */
const ownerOf = (t: OpsTask, g: TeamGroup | null) => (g === "transferred" ? t.transferredFromId : t.assigneeId);

/** Each person's counts by group, for the Team plans cards (OPS-02); the same numbers as the board filtered to them. */
export function teamCounts(db: OpsDatabase, lead: OpsMember, todayPlans: OpsDayPlan[], now: number): Map<string, Record<TeamGroup, number>> {
  const out = new Map<string, Record<TeamGroup, number>>();
  for (const { t, g } of placeTasks(db, lead, todayPlans, now).placed) {
    const who = ownerOf(t, g);
    if (!g || !who) continue;
    const row = out.get(who) ?? (Object.fromEntries(TEAM_GROUPS.map((x) => [x.key, 0])) as Record<TeamGroup, number>);
    row[g] += 1;
    out.set(who, row);
  }
  return out;
}

export function teamBoard(
  db: OpsDatabase,
  lead: OpsMember,
  todayPlans: OpsDayPlan[],
  now: number,
  pick: { member?: string | null; status?: string | null; q?: string | null },
): TeamBoard {
  const team = db.members.filter((m) => m.active && (m.role === "ops_owner" || m.role === "ops_lead"));
  const member = pick.member && team.some((m) => m.id === pick.member) ? pick.member : null;
  const status = (TEAM_GROUPS.find((g) => g.key === pick.status)?.key ?? null) as TeamGroup | null;
  const q = (pick.q ?? "").trim();
  const needle = q.toLowerCase();
  const { tasks, planned, placed } = placeTasks(db, lead, todayPlans, now);
  const nameOf = (id: string | null | undefined) => (id ? (db.members.find((m) => m.id === id)?.name ?? null) : null);

  const ctx = new Map(tasks.map((t) => [t.id, contextOf(db, t)]));
  const matches = (t: OpsTask) => {
    if (!needle) return true;
    const c = ctx.get(t.id);
    return [t.title, c?.client, c?.role].some((s) => s && s.toLowerCase().includes(needle));
  };
  const ownedBy = (t: OpsTask, g: TeamGroup | null) => !member || ownerOf(t, g) === member;

  const card = (t: OpsTask, chip: StatusChip): TeamCard => {
    const c = ctx.get(t.id);
    const where = [c?.role, c?.client].filter(Boolean).join(" · ");
    const ownerMember = db.members.find((m) => m.id === t.assigneeId);
    const owner = ownerMember?.name ?? "Unknown";
    const ownerColor = ownerMember?.color ?? null;
    const due = t.state === "done" ? "Done " + dayShort(t.doneAt ?? now) : (t.state === "open" && t.dueAt < now ? "Overdue · " : "") + "Due " + dueLabel(t.dueAt);
    return {
      key: t.id,
      tone: chip === "Overdue" ? "danger" : "ink",
      tag: chip,
      activity: activityOfTask(t),
      title: t.title,
      line: t.body,
      button: null,
      taskId: t.id,
      at: t.dueAt,
      status: t.state === "open" ? statusOf(t) : undefined,
      due,
      sub: where || "Free task",
      system: isSystemTask(t),
      team: { priority: priorityChip(t.priority), owner: initialsOf(owner), ownerName: owner, ownerColor, chip, assignedBy: nameOf(t.createdBy), where },
    };
  };

  const seen = placed.filter(({ t, g }) => matches(t) && ownedBy(t, g));

  const groups = TEAM_GROUPS.map((g) => ({ key: g.key, label: g.label, count: seen.filter((p) => p.g === g.key).length }));

  const board: TeamBoard["board"] = { late: [], today: [], waits: [], later: [], done: [] };
  const list: TeamCard[] = [];
  for (const { t, g } of seen) {
    if (status ? g !== status : g === "transferred" || g === "cancelled") continue;
    if (g === "transferred") list.push(card(t, "Transferred"));
    else if (g === "cancelled") list.push(card(t, "Cancelled"));
    else if (t.state === "done") {
      // With no status picked, Completed shows today's, like the group.
      if (g === "completed") board.done.push(card(t, "Completed"));
    } else if (t.state === "open") board[boardColumn(t, now, planned.has(t.id))].push(card(t, statusChip(t, now)));
  }
  for (const col of Object.values(board)) col.sort((a, b) => a.at - b.at);

  const open = (id: string) => tasks.filter((t) => t.state === "open" && t.assigneeId === id).length;
  return {
    members: team.map((m) => ({ id: m.id, name: m.name, color: m.color ?? null, initials: initialsOf(m.name), open: open(m.id) })),
    allOpen: tasks.filter((t) => t.state === "open").length,
    groups,
    board,
    list,
    member,
    status,
    q,
  };
}

/** The address of a Team tasks view, so a link can be sent (OPS-01 item 7). */
export function teamHref(pick: { member?: string | null; status?: string | null; q?: string | null }): string {
  const sp = new URLSearchParams({ view: "team" });
  if (pick.member) sp.set("member", pick.member);
  if (pick.status) sp.set("status", pick.status);
  if (pick.q) sp.set("q", pick.q);
  return "/?" + sp.toString();
}
