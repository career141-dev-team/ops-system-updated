/**
 * The Ops person's Overview tab (21 Dec, the Ops lead's M1 mockup, T2 §6 "Team View"). Pure: what each card
 * counts and lists for one person, from records the desk already keeps. Every list is the list its count counts.
 */
import type { OpsDayPlan, OpsInterview, OpsTask } from "@/data/types";
import { followKind } from "@/lib/leadOverview";
import { dayBounds } from "@/lib/myWorkView";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export interface OpsCounts {
  todayTasks: number;
  completed: number;
  pending: number;
  overdue: number;
  interviews: number;
  followUpsDue: number;
}

/** `mine` = every task assigned to this person, any state. */
export function opsCounts(mine: OpsTask[], interviews: OpsInterview[], now: number): OpsCounts {
  const { start, end } = dayBounds(now);
  const open = mine.filter((t) => t.state === "open");
  return {
    todayTasks: open.filter((t) => t.dueAt < end).length,
    completed: mine.filter((t) => t.state === "done" && t.doneAt !== null && t.doneAt >= start && t.doneAt < end).length,
    pending: open.length,
    overdue: open.filter((t) => t.dueAt < now).length,
    interviews: interviewLists(interviews, now).upcoming.length + interviewLists(interviews, now).today.length,
    followUpsDue: open.filter((t) => t.dueAt < end && followKind(t) !== "internal").length,
  };
}

/* ── My Assigned Tasks: what somebody else gave me ─────────────────────────────────────────────── */

export const PRIORITY_WORD: Record<string, "High" | "Medium" | "Low"> = { P1: "High", P2: "High", P3: "Medium", P4: "Low", P5: "Low" };
export type AssignedStatus = "In Progress" | "Not Started" | "Pending";
export function assignedStatus(t: Pick<OpsTask, "workState">): AssignedStatus {
  return t.workState === "in_progress" ? "In Progress" : t.workState === "waiting" ? "Pending" : "Not Started";
}
export function assignedToMe(mine: OpsTask[], me: string): OpsTask[] {
  return mine.filter((t) => t.state === "open" && t.createdBy && t.createdBy !== me).sort((a, b) => a.dueAt - b.dueAt);
}

/* ── Reminders & Follow-ups, and Pending Actions: seven rows each, every row a real list ────────── */

export interface ListRow {
  key: string;
  label: string;
  tasks: OpsTask[];
  red?: boolean;
}

/** `open` = this person's open tasks. */
export function reminderRows(open: OpsTask[], now: number): ListRow[] {
  const by = (key: string, label: string, match: (t: OpsTask) => boolean, red = false): ListRow => ({ key, label, tasks: open.filter(match), red });
  return [
    by("candidate", "Candidate follow-ups", (t) => followKind(t) === "candidate" && t.subjectType !== "interview"),
    by("client", "Client follow-ups", (t) => followKind(t) === "client" && t.subjectType !== "clientSet"),
    by("confirm", "Interview confirmations", (t) => t.subjectType === "interview" && !/feedback/i.test(t.title)),
    by("feedback", "Interview feedback", (t) => followKind(t) === "feedback"),
    by("cv", "CV submission follow-ups", (t) => t.subjectType === "clientSet"),
    by("offer", "Offer and joining follow-ups", (t) => followKind(t) === "offer"),
    by("deadline", "Tasks approaching deadlines", (t) => t.dueAt >= now && t.dueAt < now + DAY, true),
  ];
}

/** Waiting on somebody else: the task's own "waiting on" words say on whom. */
const waitsOn = (t: OpsTask, who: RegExp) => t.workState === "waiting" && who.test(t.waitingOn ?? "");

export function pendingRows(open: OpsTask[], interviews: OpsInterview[], now: number): ListRow[] {
  const by = (key: string, label: string, match: (t: OpsTask) => boolean): ListRow => ({ key, label, tasks: open.filter(match) });
  const feedbackOwed = interviews.filter((i) => !i.decision && (i.state === "attended" || (i.at !== null && i.at < now && (i.state === "booked" || i.state === "reconfirmed"))));
  return [
    {
      key: "feedback",
      label: "Interview feedback to be collected",
      // An interview that has happened with no decision yet is feedback to collect, task or not.
      tasks: feedbackOwed.map((i) => ({ id: "iv:" + i.id, title: i.candidateName + " - round " + i.round, dueAt: i.at ?? now, link: i.positionId ? "/positions/" + i.positionId + "?view=interviews" : "/interviews" }) as OpsTask),
    },
    by("cvs", "CVs to be submitted", (t) => t.subjectType === "clientSet"),
    by("client", "Client responses pending", (t) => waitsOn(t, /client/i) || (t.workState === "waiting" && (t.subjectType === "client" || t.subjectType === "position"))),
    by("candidate", "Candidate responses pending", (t) => waitsOn(t, /candidate/i)),
    by("docs", "Documentation pending", (t) => t.subjectType === "esa" || t.subjectType === "lead" || /\b(document|agreement|letter|contract)/i.test(t.title)),
    by("offer", "Offer confirmations", (t) => /\boffer\b/i.test(t.title)),
    by("joining", "Joining follow-ups", (t) => t.subjectType === "guarantee" || /\bjoin/i.test(t.title)),
  ];
}

/* ── Upcoming Interviews & Schedule ────────────────────────────────────────────────────────────── */

const LIVE = new Set(["booked", "reconfirmed"]);
export function interviewLists(interviews: OpsInterview[], now: number): { today: OpsInterview[]; upcoming: OpsInterview[] } {
  const { start, end } = dayBounds(now);
  const live = interviews.filter((i) => i.at !== null && LIVE.has(i.state)).sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  return {
    today: live.filter((i) => (i.at as number) >= start && (i.at as number) < end),
    upcoming: live.filter((i) => (i.at as number) >= end && (i.at as number) < end + 7 * DAY),
  };
}
/** Online when the place is a link or the format says so; otherwise at a venue. */
export function interviewMode(i: Pick<OpsInterview, "format" | "whereOrLink">): "Online" | "On-site" {
  return /^https?:\/\//i.test(i.whereOrLink) || /teams|zoom|meet|online|video/i.test(i.format) ? "Online" : "On-site";
}

/* ── Plan the Day ──────────────────────────────────────────────────────────────────────────────── */

export type PlanStatus = "Draft" | "Pending Approval" | "Approved" | "Revision Required";
export function planStatus(plan: Pick<OpsDayPlan, "state"> | null): PlanStatus {
  const s = plan?.state;
  return s === "submitted" ? "Pending Approval" : s === "approved" ? "Approved" : s === "revision_required" ? "Revision Required" : "Draft";
}
/** A plan can go to the Lead while it is a draft or sent back, and has something in it. */
export function canSendPlan(plan: Pick<OpsDayPlan, "state" | "items"> | null): boolean {
  return Boolean(plan && plan.items.length > 0 && (plan.state === "draft" || plan.state === "revision_required"));
}
