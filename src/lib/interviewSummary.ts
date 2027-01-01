/**
 * The interview summary (23 Nov, the ops team's feedback): the table that replaces the Excel tracker,
 * beside the Calendar. One row per interview, client or internal, with the words the team uses for
 * mode and status. Pure: it reads the desk's rows and draws nothing.
 *
 * Status in the team's four words, plus the three ways an interview can end that are not one of them:
 *   Scheduled (booked or reconfirmed: its invite went), Pending (still agreeing a time, or no invite written), Attended,
 *   Invite not sent (the invite is written and nobody outside has been told, 2 Jan 2027),
 *   Withdrew (the candidate pulled out). The client cancelling and nobody coming keep their own words,
 *   so the table never calls a client's decision a candidate's.
 */
import { colomboDate } from "@/lib/calendar";
import { clockOf, dayWord } from "@/lib/calendarBoard";
import { inviteWaiting } from "@/lib/interviews";
import type { OpsDatabase } from "@/data/types";

export type SummaryStatus = "Scheduled" | "Rescheduled" | "Invite not sent" | "Pending" | "Attended" | "Withdrew" | "No-show" | "Cancelled";
export const SUMMARY_STATUSES: SummaryStatus[] = ["Scheduled", "Rescheduled", "Invite not sent", "Pending", "Attended", "Withdrew", "No-show", "Cancelled"];

export type SummaryMode = "On-site" | "Online" | "Phone";
export const SUMMARY_MODES: SummaryMode[] = ["On-site", "Online", "Phone"];

export interface SummaryRow {
  id: string;
  kind: "client" | "internal";
  client: string;
  candidate: string;
  /** Position and round, the "details" under the name. */
  detail: string;
  mode: SummaryMode | null;
  at: number | null;
  status: SummaryStatus;
  href: string;
  /**
   * The rest of the team's Excel sheet (18 Dec, "CLIENT INTERVIEW SUMMERY SHEET"): one row per candidate per
   * round, every column read from what the booking already saved. Empty text when the desk does not hold it.
   */
  position: string;
  round: string;
  phone: string;
  email: string;
  ta: string;
  decision: string;
  nextAction: string;
  feedback: string;
  updatedAt: number | null;
  /** When the time was last set or moved, and by whom. */
  bookedAt: number | null;
  bookedBy: string | null;
}

/**
 * Who the TA is for one interview (#117, and the position's Interviews tab 21 Dec, where the column read "—" on every
 * row): the TA put on the interview, else the TA who sent the candidate in a set, else the position's primary TA.
 */
export function interviewTa(
  iv: { interviewTaId?: string | null },
  setTaName: string | null | undefined,
  primaryTaId: string | null | undefined,
  taNameOf: (taId: string) => string | null,
): string {
  return (iv.interviewTaId ? taNameOf(iv.interviewTaId) : null) || setTaName || (primaryTaId ? taNameOf(primaryTaId) : null) || "";
}

/**
 * What must not be missed in a table (21 Dec, the Ops lead: reschedules and withdrawals "must not be missed in confined
 * tables"): a withdrawal - asked for or done - is red, an interview whose time moved is amber.
 */
export type InterviewFlag = "rescheduled" | "withdrawal" | null;

export function flagOf(iv: { state: string; reschedules?: unknown[] }, withdrawalAsked = false): InterviewFlag {
  if (withdrawalAsked || iv.state === "withdrew") return "withdrawal";
  if ((iv.reschedules ?? []).length && !["cancelled", "no_show", "attended"].includes(iv.state)) return "rescheduled";
  return null;
}

export const flagOfStatus = (status: SummaryStatus): InterviewFlag => (status === "Withdrew" ? "withdrawal" : status === "Rescheduled" ? "rescheduled" : null);

/** The chip tone, the row's tint, and the same tint in the copied picture. */
export const FLAG_TONE = { rescheduled: "warn", withdrawal: "danger" } as const;
export const FLAG_ROW = { rescheduled: "bg-warn-soft", withdrawal: "bg-bg-danger" } as const;
export const FLAG_FILL = { rescheduled: "#fcf5e3", withdrawal: "#fdeceb" } as const;

/** The team's Excel sheet, column for column (18 Dec), shared by the Calendar and the position's schedule (21 Dec). */
export const SHEET_COLUMNS = ["CLIENT", "POSITION", "CANDIDATE", "CONTACT", "EMAIL", "DATE", "TIME", "MODE", "STATUS", "TA", "ROUND", "DECISION", "NEXT ACTION", "FEEDBACK", "LAST UPDATED"];

/** One row as the sheet's 15 cells; "" where the desk does not hold it. */
export function sheetCells(r: SummaryRow): string[] {
  return [r.client, r.position, r.candidate, r.phone, r.email, r.at ? dayWord(r.at) : "", r.at ? clockOf(r.at) : "", r.mode ?? "", r.status, r.ta, r.round, r.decision, r.nextAction, r.feedback, r.updatedAt ? dayWord(r.updatedAt) : ""];
}

const ROUND_WORDS = ["", "First round", "Second round", "Third round"];
export const roundWords = (n: number) => ROUND_WORDS[n] ?? "Round " + n;

/** The client's decision in the sheet's words: another round is a shortlist, a withdrawal is a drop. */
export function decisionWords(decision: string | null, state: string): string {
  if (state === "withdrew") return "Dropped";
  if (decision === "next") return "Shortlisted";
  if (decision === "selected") return "Selected";
  if (decision === "rejected") return "Rejected";
  return "";
}

/** What happens next, in a few words for the sheet (the full sentence lives on the interview's own page). */
export function nextActionOf(
  iv: { state: string; at: number | null; slots: number[]; scheduler: string; decision: string | null; inviteMessageId?: string | null },
  now: number,
): string {
  switch (iv.state) {
    case "withdrew":
    case "cancelled":
      return "None";
    case "no_show":
      return "Agree a new time";
    case "slots":
      if (iv.scheduler === "client") return "Get the date from the client";
      return iv.slots?.length ? "Get candidate confirmation" : "Get times from the client";
    case "agreed":
      return inviteWaiting(iv) ? "Send the invite" : "Write the invite and send it";
    case "attended":
      if (iv.decision === "next") return "Book the next round";
      if (iv.decision === "selected") return "Move to offer";
      if (iv.decision === "rejected") return "Send the not-selected email";
      return "Follow up with the client";
    default:
      if (iv.at !== null && iv.at < now) return "Mark attended";
      return "Confirm the day before";
  }
}

export function statusOf(iv: { state: string; at?: number | null; inviteMessageId?: string | null }): SummaryStatus {
  switch (iv.state) {
    case "attended":
      return "Attended";
    case "withdrew":
      return "Withdrew";
    case "no_show":
      return "No-show";
    case "cancelled":
      return "Cancelled";
    case "agreed":
      return inviteWaiting(iv) ? "Invite not sent" : "Pending";
    case "slots":
      return "Pending";
    default:
      return "Scheduled";
  }
}

function modeOf(format: string): SummaryMode | null {
  // The booking saves online / onsite / phone; older and sample rows say "Teams" or "In person".
  const f = (format ?? "").toLowerCase();
  if (f === "online" || f === "teams") return "Online";
  if (f === "onsite" || f === "in person") return "On-site";
  if (f === "phone") return "Phone";
  return null;
}

/** Every interview on the desk, newest time first; ones with no time yet come first, as they need somebody. */
export function summaryRows(db: OpsDatabase, now: number, taNameOf: (taId: string) => string | null = () => null): SummaryRow[] {
  const rows: SummaryRow[] = db.interviews.map((iv) => {
    const position = iv.positionId ? db.positions.find((p) => p.id === iv.positionId) : db.positions.find((p) => p.openingTaId === iv.openingTaId);
    const clientId = iv.clientId ?? position?.clientId ?? null;
    const client = clientId ? db.clients.find((c) => c.id === clientId)?.name : null;
    // Contact details: the set row TA sent (its shortlist), else the person typed in by hand.
    const inSet = (db.clientSets ?? [])
      .filter((s) => s.openingTaId === iv.openingTaId)
      .flatMap((s) => s.candidates)
      .find((c) => c.applicationTaId === iv.applicationTaId);
    const manualId = (iv.applicationTaId ?? "").startsWith("manual:") ? iv.applicationTaId.slice("manual:".length) : iv.applicationTaId;
    const manual = (position?.manualCandidates ?? []).find((m) => m.id === manualId);
    const ta = interviewTa(iv, inSet?.taName, position?.primaryTaId, taNameOf);
    // Booked before 18 Dec: no stamp, so its last move, else the day it was made with a time.
    const moved = (iv.reschedules ?? []).at(-1);
    const last = iv.bookedAt
      ? { at: iv.bookedAt, by: iv.bookedBy ?? null }
      : moved
        ? { at: moved.at, by: moved.by }
        : iv.at !== null
          ? { at: iv.createdAt, by: iv.ownerId }
          : null;
    const status = statusOf(iv);
    return {
      id: iv.id,
      kind: "client",
      client: client ?? "Client",
      candidate: iv.candidateName,
      detail: [position?.title, "round " + iv.round].filter(Boolean).join(" · "),
      mode: modeOf(iv.format),
      at: iv.at,
      status: status === "Scheduled" && (iv.reschedules ?? []).length ? "Rescheduled" : status,
      href: "/interviews/" + iv.id,
      position: position?.title ?? "",
      round: roundWords(iv.round),
      phone: inSet?.phone || manual?.phone || "",
      email: inSet?.email || manual?.email || "",
      ta,
      decision: decisionWords(iv.decision, iv.state),
      nextAction: nextActionOf(iv, now),
      feedback: iv.candidateFeedback || iv.decisionReason || iv.reason || "",
      updatedAt: iv.updatedAt ?? null,
      bookedAt: last?.at ?? null,
      bookedBy: last?.by ?? null,
    };
  });
  for (const a of db.applicants) {
    if (!a.interviewAt) continue;
    const vacancy = db.vacancies.find((v) => v.id === a.vacancyId);
    rows.push({
      id: a.id,
      kind: "internal",
      client: "Career 141 (internal)",
      candidate: a.name,
      detail: vacancy?.title ?? "Internal vacancy",
      mode: a.joinUrl ? "Online" : a.place ? "On-site" : null,
      at: a.interviewAt,
      status: a.interviewAt > now ? "Scheduled" : "Attended",
      href: "/hiring/" + a.vacancyId,
      position: vacancy?.title ?? "Internal vacancy",
      round: "",
      phone: "",
      email: "",
      ta: "",
      decision: "",
      nextAction: "",
      feedback: "",
      updatedAt: null,
      bookedAt: null,
      bookedBy: null,
    });
  }
  const key = (r: SummaryRow) => r.at ?? Number.MAX_SAFE_INTEGER;
  return rows.sort((x, y) => key(y) - key(x));
}

export interface SummaryFilter {
  client?: string;
  mode?: string;
  status?: string;
  /** Colombo dates, YYYY-MM-DD, both ends included. */
  from?: string;
  to?: string;
  /** The Colombo day the time was booked or moved, and who did it: "what I booked today" (18 Dec). */
  bookedOn?: string;
  bookedBy?: string;
}

/** The rows that match. An empty filter keeps everything; a row with no time yet is dropped by a date range, since it has no date. */
export function filterSummary(rows: SummaryRow[], f: SummaryFilter): SummaryRow[] {
  const client = (f.client ?? "").trim().toLowerCase();
  return rows.filter((r) => {
    if (client && !r.client.toLowerCase().includes(client)) return false;
    if (f.mode && r.mode !== f.mode) return false;
    if (f.status && r.status !== f.status) return false;
    if (f.bookedBy && r.bookedBy !== f.bookedBy) return false;
    if (f.bookedOn && (r.bookedAt === null || colomboDate(r.bookedAt) !== f.bookedOn)) return false;
    if (f.from || f.to) {
      if (r.at === null) return false;
      const day = colomboDate(r.at);
      if (f.from && day < f.from) return false;
      if (f.to && day > f.to) return false;
    }
    return true;
  });
}

