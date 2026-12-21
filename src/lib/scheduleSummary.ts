/**
 * The Lead View's "Calendar & Upcoming Schedule" card (18 Dec, the Ops lead's Lead View design).
 *
 * Counts only: every row is worked out from interviews, meetings and tasks the desk already holds, so the card adds
 * no new record. "Schedule conflicts" is the one check that is new: the same candidate booked twice at overlapping
 * times. A clash with a person's own Outlook is already warned about at booking (lib/outlook clashWith), so it is
 * not counted again here.
 */
import { dayBounds } from "@/lib/myWorkView";

const DAY = 86_400_000;
/** How far ahead "upcoming" and the meeting counts look. */
export const SCHEDULE_AHEAD_DAYS = 14;
/** How far ahead a shared task's deadline counts as "important". */
export const DEADLINE_AHEAD_DAYS = 7;
const LIVE_INTERVIEW = new Set(["booked", "agreed", "reconfirmed"]);

type Interview = { id?: string; positionId?: string | null; candidateName: string; state: string; at: number | null; calendarLengthMin?: number | null };
type Meeting = { id?: string; kind: string; state: string; at: number };
type Task = { id?: string; title?: string; state: string; dueAt: number; scope?: string };

export interface ScheduleSummary {
  todayInterviews: number;
  upcomingInterviews: number;
  clientMeetings: number;
  internalMeetings: number;
  deadlines: number;
  conflicts: number;
  pendingConfirmations: number;
  /** When the next one is, for the row's second line; null when there is none. */
  next: { today: number | null; upcoming: number | null; client: number | null; internal: number | null; deadline: number | null };
  /** The same rows as lists, soonest first, so the Lead Overview opens a count in place (21 Dec, A25). */
  lists: Record<"today" | "upcoming" | "client" | "internal" | "deadlines" | "confirmations", ScheduleItem[]>;
}

export interface ScheduleItem {
  at: number;
  label: string;
  href: string;
}

export function scheduleSummary(db: { interviews: Interview[]; meetings: Meeting[]; tasks: Task[] }, now: number): ScheduleSummary {
  const { start, end } = dayBounds(now);
  const ahead = end + SCHEDULE_AHEAD_DAYS * DAY;
  const live = db.interviews.filter((i): i is Interview & { at: number } => i.at !== null && LIVE_INTERVIEW.has(i.state) && i.at >= start);
  const today = live.filter((i) => i.at < end);
  const upcoming = live.filter((i) => i.at >= end && i.at < ahead);
  const meetings = db.meetings.filter((m) => m.state === "booked" && m.at >= start && m.at < ahead);

  // Same candidate, two live interviews whose times overlap (an hour when no length is known).
  const len = (i: Interview) => (i.calendarLengthMin ?? 60) * 60_000;
  let conflicts = 0;
  const byName = new Map<string, (Interview & { at: number })[]>();
  for (const i of live) {
    const k = i.candidateName.trim().toLowerCase();
    if (k) byName.set(k, [...(byName.get(k) ?? []), i]);
  }
  for (const list of byName.values()) {
    const sorted = [...list].sort((a, b) => a.at - b.at);
    for (let n = 1; n < sorted.length; n++) if (sorted[n].at < sorted[n - 1].at + len(sorted[n - 1])) conflicts++;
  }

  const first = (xs: number[]) => (xs.length ? Math.min(...xs) : null);
  const soonest = (a: ScheduleItem, b: ScheduleItem) => a.at - b.at;
  const ivItem = (i: Interview & { at: number }): ScheduleItem => ({
    at: i.at,
    label: i.candidateName,
    href: i.positionId ? "/positions/" + i.positionId + "?view=interviews" : "/calendar",
  });
  const clientM = meetings.filter((m) => m.kind !== "internal");
  const internalM = meetings.filter((m) => m.kind === "internal");
  const due = db.tasks.filter((t) => t.state === "open" && t.scope !== "personal" && t.dueAt >= start && t.dueAt < end + DEADLINE_AHEAD_DAYS * DAY);

  return {
    todayInterviews: today.length,
    upcomingInterviews: upcoming.length,
    clientMeetings: clientM.length,
    internalMeetings: internalM.length,
    deadlines: due.length,
    conflicts,
    pendingConfirmations: [...today, ...upcoming].filter((i) => i.state !== "reconfirmed").length,
    lists: {
      today: today.map(ivItem).sort(soonest),
      upcoming: upcoming.map(ivItem).sort(soonest),
      client: clientM.map((m) => ({ at: m.at, label: "Client meeting", href: "/calendar" })).sort(soonest),
      internal: internalM.map((m) => ({ at: m.at, label: "Internal meeting", href: "/calendar" })).sort(soonest),
      deadlines: due.map((t) => ({ at: t.dueAt, label: t.title ?? "Task", href: t.id ? "/tasks/" + t.id : "/?view=team" })).sort(soonest),
      confirmations: [...today, ...upcoming].filter((i) => i.state !== "reconfirmed").map(ivItem).sort(soonest),
    },
    next: {
      today: first(today.map((i) => i.at)),
      upcoming: first(upcoming.map((i) => i.at)),
      client: first(clientM.map((m) => m.at)),
      internal: first(internalM.map((m) => m.at)),
      deadline: first(due.map((t) => t.dueAt)),
    },
  };
}

/**
 * Interviews somebody else moved on a position you run (18 Dec, the Ops lead's document: "Rescheduled interview -
 * reminder" with Acknowledge). A move is recorded by a person (Reschedule on the interview); if you made it you
 * already know, so only a move by someone else - a backup, the Lead - waits here until you acknowledge it.
 */
export interface MovedByOther {
  interviewId: string;
  candidateName: string;
  round: number;
  from: number;
  to: number;
  by: string;
  reason: string;
}

export function movedByOthers(
  db: {
    interviews: { id: string; candidateName: string; round: number; positionId: string | null; state: string; reschedules?: { from: number; to: number; by: string; reason: string; seenAt?: number }[] }[];
    positions: { id: string; ownerId: string | null }[];
  },
  memberId: string,
): MovedByOther[] {
  const mine = new Set(db.positions.filter((p) => p.ownerId === memberId).map((p) => p.id));
  const out: MovedByOther[] = [];
  for (const i of db.interviews) {
    const last = i.reschedules?.at(-1);
    if (!last || last.seenAt || last.by === memberId || !i.positionId || !mine.has(i.positionId) || !LIVE_INTERVIEW.has(i.state)) continue;
    out.push({ interviewId: i.id, candidateName: i.candidateName, round: i.round, from: last.from, to: last.to, by: last.by, reason: last.reason });
  }
  return out.sort((a, b) => a.to - b.to);
}

/**
 * Thank-you (M4) emails still to send (18 Dec, the Ops lead's document: "Post-interview feedback: send after each
 * interview"). An interview on your position the candidate attended in the last week, with no thank-you drafted or
 * sent yet. A draft already waiting is in Drafts, so it is not counted twice; a failed or blocked one is.
 */
export const THANKS_WINDOW_DAYS = 7;

export interface ThanksToSend {
  interviewId: string;
  positionId: string;
  candidateName: string;
  round: number;
  attendedAt: number;
}

export function thanksToSend(
  db: {
    interviews: { id: string; candidateName: string; round: number; positionId: string | null; state: string; at: number | null; attendedAt: number | null }[];
    positions: { id: string; ownerId: string | null }[];
    messages: { templateKey?: string | null; subjectType?: string | null; subjectId?: string | null; state: string }[];
  },
  memberId: string,
  now: number,
): ThanksToSend[] {
  const mine = new Set(db.positions.filter((p) => p.ownerId === memberId).map((p) => p.id));
  const thanked = new Set(
    db.messages
      .filter((m) => m.templateKey === "candidate.thank_you" && m.subjectType === "interview" && m.state !== "failed" && m.state !== "blocked")
      .map((m) => m.subjectId),
  );
  const out: ThanksToSend[] = [];
  for (const i of db.interviews) {
    const when = i.attendedAt ?? i.at;
    if (i.state !== "attended" || !i.positionId || !mine.has(i.positionId) || thanked.has(i.id) || when === null) continue;
    if (when < now - THANKS_WINDOW_DAYS * DAY || when > now) continue;
    out.push({ interviewId: i.id, positionId: i.positionId, candidateName: i.candidateName, round: i.round, attendedAt: when });
  }
  return out.sort((a, b) => a.attendedAt - b.attendedAt);
}
