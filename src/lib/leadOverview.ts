/**
 * The Lead's Overview tab, "Decisions Awaiting Me" (21 Dec, the Ops lead's M2 mockup and the 18 Dec meeting).
 *
 * One page, six sections in her order: Pending Approvals, Task & Assignments, Follow-ups & Reminders,
 * Calendar & Upcoming Schedules, Email & WhatsApp, Team Performance. Everything here is read from records the desk
 * already holds; this file only sorts and counts, so every number on the page can be tested.
 */
import type { OpsDatabase, OpsInbound, OpsMember, OpsTask } from "@/data/types";
import { adminMemberIds } from "@/lib/roles";
import { canViewTask } from "@/lib/taskAccess";
import { dayBounds, type LeadView } from "@/lib/myWorkView";
import { threadKeyOf } from "@/lib/mailbox";
import { addWorkingHours } from "@/lib/calendar";

const HOUR = 3_600_000;
/** An email or WhatsApp message unanswered for this many office hours is a red alert (owner, 21 Dec: 4 working hours). */
export const REPLY_WITHIN_HOURS = 4;

/* ── 1 · Pending Approvals ─────────────────────────────────────────────────── */

export type ApprovalAct = "plan" | "task" | "extension" | "removal" | "rejection";
export interface ApprovalRow {
  key: string;
  act: ApprovalAct;
  /** What kind of decision, as the Ops lead named them. */
  kind: string;
  title: string;
  sub: string;
  /** Where View goes. A rejection email is long, so it only gets View (A14). */
  href: string;
  /** Ids the in-place buttons post. */
  memberId?: string;
  taskId?: string;
  approvalId?: string;
  interviewId?: string;
}

export function approvalRows(
  view: Pick<LeadView, "teamPlans" | "pendingTaskApprovals" | "pendingExtensions">,
  removals: { approvalId: string; interviewId: string; candidate: string; stage: string; where: string; reason: string; by: string }[],
  rejections: { messageId: string; candidate: string; where: string; by: string }[],
  nameOf: (id: string) => string,
  planHref: (memberId: string) => string,
): ApprovalRow[] {
  return [
    ...view.teamPlans
      .filter((r) => r.plan?.state === "submitted")
      .map((r): ApprovalRow => ({
        key: "plan_" + r.member.id,
        act: "plan",
        kind: "Daily plan",
        title: r.member.name + "'s plan for today",
        sub: `${r.plannedCount} planned${r.addedCount ? ` + ${r.addedCount} added` : ""} · revision ${r.plan?.revision ?? 1}`,
        href: planHref(r.member.id),
        memberId: r.member.id,
      })),
    ...rejections.map((r): ApprovalRow => ({
      key: "rj_" + r.messageId,
      act: "rejection",
      kind: "Rejection email",
      title: "Send the rejection email to " + r.candidate,
      sub: (r.where ? r.where + " · " : "") + "drafted by " + nameOf(r.by),
      href: "/messages/" + r.messageId,
    })),
    ...removals.map((r): ApprovalRow => ({
      key: "rm_" + r.approvalId,
      act: "removal",
      kind: "Candidate removal",
      title: "Remove " + r.candidate + " from the process",
      sub: [r.stage, r.where, r.reason, "asked by " + nameOf(r.by)].filter(Boolean).join(" · "),
      href: "/?view=approvals",
      approvalId: r.approvalId,
      interviewId: r.interviewId,
    })),
    ...view.pendingTaskApprovals.map((t): ApprovalRow => ({
      key: "task_" + t.id,
      act: "task",
      kind: "Gated task",
      title: t.title,
      sub: nameOf(t.assigneeId) + (t.approvalNote ? " · " + t.approvalNote : " · ready for review"),
      href: "/tasks/" + t.id,
      taskId: t.id,
    })),
    ...view.pendingExtensions.map((t): ApprovalRow => ({
      key: "ext_" + t.id,
      act: "extension",
      kind: "Deadline extension",
      title: t.title,
      sub: nameOf(t.assigneeId) + (t.extensionReason ? " · " + t.extensionReason : ""),
      href: "/tasks/" + t.id,
      taskId: t.id,
    })),
  ];
}

/* ── 3 · Follow-ups & Reminders ────────────────────────────────────────────── */

export type FollowKey = "candidate" | "client" | "feedback" | "offer" | "internal" | "deadlines";
export const FOLLOW_LABEL: Record<FollowKey, string> = {
  candidate: "Candidate follow-ups",
  client: "Client follow-ups",
  feedback: "Interview feedback pending",
  offer: "Offer and joining follow-ups",
  internal: "Outstanding internal tasks",
  deadlines: "Important deadlines",
};
const CLIENT_SIDE = new Set(["client", "clientSet", "esa", "lead", "position", "hold", "invoice", "ad", "meeting", "report"]);

/** One home per open task, so the five rows add up to the open team tasks; deadlines is a cut across them. */
export function followKind(t: Pick<OpsTask, "title" | "subjectType">): Exclude<FollowKey, "deadlines"> {
  const s = t.subjectType ?? "";
  if (s === "interview" && /feedback/i.test(t.title)) return "feedback";
  if (s === "placement" || s === "guarantee" || /\b(offer|joining)\b/i.test(t.title)) return "offer";
  if (s === "interview" || s === "reference" || /\bcandidate\b/i.test(t.title)) return "candidate";
  if (CLIENT_SIDE.has(s) || /\bclient\b/i.test(t.title)) return "client";
  return "internal";
}

export interface FollowRow {
  key: FollowKey;
  label: string;
  tasks: OpsTask[];
  /** Red: important deadlines and anything already late. */
  late: number;
}

export function followUpRows(openTeamTasks: OpsTask[], now: number): FollowRow[] {
  const { end } = dayBounds(now);
  const keys: FollowKey[] = ["candidate", "client", "feedback", "offer", "internal", "deadlines"];
  return keys.map((key) => {
    const tasks =
      key === "deadlines"
        ? openTeamTasks.filter((t) => t.dueAt < end) // late or due by tonight
        : openTeamTasks.filter((t) => followKind(t) === key);
    return { key, label: FOLLOW_LABEL[key], tasks, late: tasks.filter((t) => t.dueAt < now).length };
  });
}

/* ── 5 · Email & WhatsApp ──────────────────────────────────────────────────── */

export type MailTone = "red" | "amber" | "green";
export interface MailRow {
  id: string;
  source: "Outlook" | "WhatsApp";
  receivedAt: number;
  from: string;
  query: string;
  threadHref: string;
  assignedTo: string;
  action: string;
  deadline: number;
  tone: MailTone;
}

/**
 * What came in and still wants an answer, plus what was dealt with today (green). Only what the desk logged:
 * mail the reader took in and WhatsApp messages recorded in the system - chats are never read on their own (T2).
 */
export function mailRows(db: Pick<OpsDatabase, "inbound" | "members" | "clients">, now: number): MailRow[] {
  const { start } = dayBounds(now);
  const owner = (mail: OpsInbound): string => {
    const box = (mail.mailbox ?? "").toLowerCase();
    const byBox = db.members.find((m) => m.active && m.email.toLowerCase() === box);
    if (byBox) return byBox.name;
    const client = mail.clientId ? db.clients.find((c) => c.id === mail.clientId) : undefined;
    const byClient = client ? db.members.find((m) => m.id === client.ownerId) : undefined;
    return byClient?.name ?? "Unassigned";
  };
  const fromOf = (mail: OpsInbound): string => {
    const client = mail.clientId ? db.clients.find((c) => c.id === mail.clientId) : undefined;
    const name = mail.fromName || mail.from;
    if (client) return "Client – " + client.name;
    if (mail.subjectType === "interview" || mail.subjectType === "placement" || mail.subjectType === "reference") return "Candidate – " + name;
    return name;
  };
  return db.inbound
    .filter((m) => m.direction !== "out" && (m.readState !== "actioned" || m.receivedAt >= start))
    .map((m): MailRow => {
      const deadline = addWorkingHours(m.receivedAt, REPLY_WITHIN_HOURS);
      const about = m.subjectType && m.subjectId ? { type: m.subjectType, id: m.subjectId } : null;
      return {
        id: m.id,
        source: m.channel === "whatsapp" ? "WhatsApp" : "Outlook",
        receivedAt: m.receivedAt,
        from: fromOf(m),
        query: m.subject || m.body.slice(0, 80),
        threadHref:
          m.channel === "whatsapp"
            ? "/mail?view=whatsapp"
            : "/mail/" + encodeURIComponent(threadKeyOf({ about, subject: m.subject, who: m.from, id: m.id })),
        assignedTo: owner(m),
        action: m.readState === "actioned" ? "Done" : m.channel === "whatsapp" ? "Reply on WhatsApp" : m.readState === "new" ? "Read & reply" : "Reply",
        deadline,
        tone: m.readState === "actioned" ? "green" : deadline < now ? "red" : "amber",
      };
    })
    .sort((a, b) => (a.tone === b.tone ? a.receivedAt - b.receivedAt : TONE_ORDER[a.tone] - TONE_ORDER[b.tone]));
}
const TONE_ORDER: Record<MailTone, number> = { red: 0, amber: 1, green: 2 };

/* ── 6 · Team Performance ──────────────────────────────────────────────────── */

export interface Performance {
  assigned: number;
  completed: number;
  overdue: number;
  /** Null when there is no approved plan to measure against. */
  planPct: number | null;
  followUps: number;
  queries: number;
  carried: number;
}

export function performanceOf(
  view: Pick<LeadView, "teamPlans" | "teamTasks">,
  mail: MailRow[],
  now: number,
): { people: { member: OpsMember; p: Performance }[]; team: Performance } {
  const { start, end } = dayBounds(now);
  const people = view.teamPlans.map((row) => {
    const mine = view.teamTasks.filter((t) => t.assigneeId === row.member.id);
    const open = mine.filter((t) => t.state === "open");
    const doneToday = mine.filter((t) => t.state === "done" && t.doneAt !== null && t.doneAt >= start && t.doneAt < end);
    return {
      member: row.member,
      p: {
        assigned: open.length + doneToday.length,
        completed: doneToday.length,
        overdue: open.filter((t) => t.dueAt < now).length,
        planPct: row.planCompletionPct,
        followUps: open.filter((t) => followKind(t) !== "internal").length,
        queries: mail.filter((m) => m.tone !== "green" && m.assignedTo === row.member.name).length,
        carried: open.filter((t) => Boolean(t.carriedFromDate)).length,
      },
    };
  });
  const sum = (k: Exclude<keyof Performance, "planPct">) => people.reduce((n, x) => n + x.p[k], 0);
  const measured = view.teamPlans.filter((r) => r.planCompletionPct !== null);
  return {
    people,
    team: {
      assigned: sum("assigned"),
      completed: sum("completed"),
      overdue: sum("overdue"),
      planPct: measured.length ? Math.round(measured.reduce((n, r) => n + (r.planCompletionPct ?? 0), 0) / measured.length) : null,
      followUps: sum("followUps"),
      queries: sum("queries"),
      carried: sum("carried"),
    },
  };
}

/** The open team tasks a Lead may see (never anybody's private note, never assigned to Admins), the base for sections 2, 3 and 6. */
export function openTeamTasks(db: Pick<OpsDatabase, "tasks"> & { members?: OpsMember[] }, lead: OpsMember): OpsTask[] {
  const admins = adminMemberIds(db.members ?? []);
  return db.tasks
    .filter((t) => t.state === "open" && t.scope !== "personal" && !admins.has(t.assigneeId) && canViewTask(lead, t))
    .sort((a, b) => a.dueAt - b.dueAt);
}

/* ── 2b · The task list under Task Assignment (21 Dec) ─────────────────────────────────────────────── */

/** Her four buttons, plus the list a new task lands in. Each one filters the same list in the card. */
export type TaskTab = "recent" | "reassign" | "deadline" | "done" | "overdue";
export const TASK_TABS: { key: TaskTab; label: string }[] = [
  { key: "recent", label: "Just assigned" },
  { key: "reassign", label: "Reassign task" },
  { key: "deadline", label: "Update deadline" },
  { key: "done", label: "Track task completion" },
  { key: "overdue", label: "View overdue tasks" },
];
export function taskTabOf(raw: unknown): TaskTab {
  return TASK_TABS.some((t) => t.key === raw) ? (raw as TaskTab) : "recent";
}
/** Completion is tracked over the last week, so a task closed yesterday still shows who did it. */
const DONE_WINDOW = 7 * 24 * HOUR;

/** Shared team tasks only (the caller passes the lead's view, which never holds private notes). */
export function taskTabRows(tab: TaskTab, teamTasks: OpsTask[], leadId: string, now: number): OpsTask[] {
  const open = teamTasks.filter((t) => t.state === "open");
  if (tab === "recent") return open.filter((t) => t.createdBy === leadId).sort((a, b) => b.createdAt - a.createdAt);
  if (tab === "overdue") return open.filter((t) => t.dueAt < now).sort((a, b) => a.dueAt - b.dueAt);
  if (tab === "done")
    return teamTasks
      .filter((t) => t.state === "done" && t.doneAt !== null && t.doneAt >= now - DONE_WINDOW)
      .sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));
  return [...open].sort((a, b) => a.dueAt - b.dueAt);
}
export function taskTabCounts(teamTasks: OpsTask[], leadId: string, now: number): Record<TaskTab, number> {
  const n = (k: TaskTab) => taskTabRows(k, teamTasks, leadId, now).length;
  return { recent: n("recent"), reassign: n("reassign"), deadline: n("deadline"), done: n("done"), overdue: n("overdue") };
}
