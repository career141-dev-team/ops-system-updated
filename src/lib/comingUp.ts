/**
 * "Coming up" on a position (30 Nov, owner): every dated thing on this one role, however far ahead, and
 * whatever has passed and is still open. It replaced the week view. Pure: no database, nothing sent.
 */
import type { OpsDatabase, OpsPosition } from "@/data/types";
import { COLOMBO_OFFSET_MS, DAY } from "@/lib/calendar";
import { onPosition } from "@/lib/positionCounts";
import { subjectsOfPosition } from "@/lib/timeline";
import { clockInWords } from "@/lib/timers";

export interface ComingItem {
  key: string;
  kind: "Interview" | "Meeting" | "Joining" | "Reminder" | "Task";
  /** null when no time has been set yet. */
  at: number | null;
  title: string;
  detail: string;
  late: boolean;
  href: string | null;
}

const HOW: Record<string, string> = { online: "Online", onsite: "At the client's office", phone: "On the phone" };
const dayNumber = (at: number) => Math.floor((at + COLOMBO_OFFSET_MS) / DAY);
const join = (parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(" · ");

/** "today", "in 31 days", "3 days ago": counted in Colombo days. */
export function howFar(at: number, now: number): string {
  const days = dayNumber(at) - dayNumber(now);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

export function comingUp(
  db: OpsDatabase,
  position: OpsPosition,
  now: number,
  taName: (id: string) => string | null = () => null,
): ComingItem[] {
  const path = `/positions/${position.id}`;
  const items: ComingItem[] = [];
  /* Reminders about these are the row itself, so they are not listed twice. */
  const listed = new Set<string>();

  for (const iv of db.interviews.filter((x) => onPosition(position, x))) {
    const booked = iv.state === "booked" || iv.state === "reconfirmed";
    const unbooked = iv.state === "slots" || iv.state === "agreed";
    const undecided = iv.state === "attended" && !iv.decision;
    if (!booked && !unbooked && !undecided) continue;
    listed.add(iv.id);
    const passed = iv.at !== null && iv.at < now;
    const state = undecided
      ? "the client has not decided"
      : booked
        ? passed
          ? "add the result"
          : null
        : iv.at === null
          ? "needs a time"
          : passed
            ? "the time passed and it was not booked"
            : "agreed, not booked yet";
    const panel = undecided || (booked && passed) ? "add-result" : booked ? "reconfirm" : iv.scheduler === "client" ? "client-books-directly" : "find-a-time";
    items.push({
      key: "iv" + iv.id,
      kind: "Interview",
      at: iv.at,
      title: join([`${iv.candidateName}, round ${iv.round}`, state]),
      detail: join([booked && HOW[iv.format], booked && iv.whereOrLink, iv.interviewers.length > 0 && "with " + iv.interviewers.join(", ")]),
      late: undecided || passed,
      href: `${path}?view=interviews&panel=${panel}&on=${iv.id}`,
    });
  }

  const requirement = db.requirements.find((r) => r.id === position.requirementId);
  for (const m of db.meetings.filter((x) => x.state === "booked" && (x.positionId === position.id || x.id === requirement?.meetingId))) {
    listed.add(m.id);
    const people = (m.attendees ?? []).map((a) => a.name || a.email).join(", ");
    const lead = taName(m.taLeadId);
    items.push({
      key: "m" + m.id,
      kind: "Meeting",
      at: m.at,
      title: join([m.kind === "intro" ? "Intro call" : "Requirement call", m.at < now && "mark it held or rebook"]),
      detail: join([people && "with " + people, lead && "TA lead " + lead, m.lengthMin ? `${m.lengthMin} minutes` : null, m.joinUrl && "Teams"]),
      late: m.at < now,
      href: `/leads/${m.leadId}?step=${m.kind === "intro" ? "intro" : "requirement"}`,
    });
  }

  for (const p of db.placements.filter((x) => onPosition(position, x) && x.state === "placed" && !x.joinedAt && x.joinDate)) {
    const at = p.joinDate as number;
    const passed = dayNumber(at) < dayNumber(now);
    items.push({ key: "p" + p.id, kind: "Joining", at, title: passed ? `${p.candidateName} was due to join: confirm it` : `${p.candidateName} joins`, detail: "", late: passed, href: `${path}?view=offer` });
  }

  const about = subjectsOfPosition(db, position);
  for (const m of db.meetings) if (listed.has(m.id)) about.add(m.id);
  for (const t of db.timers) {
    if ((t.state !== "running" && t.state !== "warned") || !about.has(t.subjectId) || listed.has(t.subjectId)) continue;
    const words = clockInWords(t.kind);
    items.push({ key: "t" + t.id, kind: "Reminder", at: t.dueAt, title: words.charAt(0).toUpperCase() + words.slice(1), detail: t.payload.label ?? "", late: t.dueAt < now, href: null });
  }
  for (const t of db.tasks) {
    if (t.state !== "open" || t.scope === "personal" || !t.subjectId || !about.has(t.subjectId)) continue;
    items.push({ key: "k" + t.id, kind: "Task", at: t.dueAt, title: t.title, detail: "", late: t.dueAt < now, href: t.link });
  }

  // What is late first (longest waiting at the top), then what is next, then what has no time yet.
  const rank = (i: ComingItem) => (i.late ? 0 : i.at === null ? 2 : 1);
  return items.sort((a, b) => rank(a) - rank(b) || (a.at ?? 0) - (b.at ?? 0));
}
