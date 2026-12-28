/**
 * Internal Hiring: 8-subtab navigation, Interviews subtab rows/filters, and follow-up counts.
 * Pure: reads `HiringView`, writes nothing.
 */
import { COLOMBO_OFFSET_MS, DAY } from "@/lib/calendar";
import { daysSince, roundOf, type Applicant, type ApplicantStage, type HiringView } from "@/lib/hiring";

export type HiringTabKey =
  | "overview"
  | "vacancies"
  | "candidates"
  | "pipeline"
  | "interviews"
  | "offers"
  | "sourcing"
  | "reports";

export const HIRING_TABS: { key: HiringTabKey; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "vacancies", label: "Vacancies" },
  { key: "candidates", label: "Candidates" },
  { key: "pipeline", label: "Pipeline" },
  { key: "interviews", label: "Interviews" },
  { key: "offers", label: "Offers & Hires" },
  { key: "sourcing", label: "Sourcing" },
  { key: "reports", label: "Reports" },
];

/** Maps `?view=` query param to one of the 8 subtabs, keeping legacy `table` and `scoops` links working. */
export function resolveHiringTab(viewParam: string | undefined): HiringTabKey {
  if (viewParam === "table") return "candidates";
  if (viewParam === "scoops") return "sourcing";
  const match = HIRING_TABS.find((t) => t.key === viewParam);
  return match ? match.key : "vacancies";
}

export type HiringInterviewStatus = "scheduled" | "completed" | "not_attended" | "withdrawn";

export const INTERVIEW_STATUS_LABEL: Record<HiringInterviewStatus, string> = {
  scheduled: "Scheduled",
  completed: "Completed",
  not_attended: "Not Attended",
  withdrawn: "Withdrawn",
};

export interface HiringInterviewRow {
  id: string;
  vacancyId: string;
  vacancyTitle: string;
  name: string;
  phone: string | null;
  email: string | null;
  interviewAt: number | null;
  interviewer: string | null;
  place: string | null;
  round: number;
  status: HiringInterviewStatus;
  attended: "attended" | "not_attended" | null;
  stage: ApplicantStage;
  since: number;
  notes: string | null;
  score: number | null;
  joinUrl: string | null;
  graphEventId: string | null;
  detail: string;
}

/** Derives the interview status from explicit `interviewStatus` or existing applicant stage/reason. */
export function deriveInterviewStatus(a: Applicant): HiringInterviewStatus | null {
  if (a.interviewStatus === "rescheduled") return "scheduled";
  if (a.interviewStatus === "cancelled") return "withdrawn";
  if (a.interviewStatus) return a.interviewStatus;
  if (a.stage === "interview") return "scheduled";
  if (["shortlisted", "offered", "decision", "hired"].includes(a.stage) && a.draft?.interviewAt) {
    return "completed";
  }
  if (
    (a.stage === "rejected" || a.stage === "declined" || a.stage === "not_interested") &&
    a.rejectedAtStage === "interview"
  ) {
    const reason = (a.rejectReason ?? "").toLowerCase();
    if (reason.includes("withdraw") || reason.includes("withdrew")) return "withdrawn";
    if (reason.includes("not attended") || reason.includes("no show") || reason.includes("absent")) return "not_attended";
    return "completed";
  }
  return null;
}

export function attendanceForStatus(status: HiringInterviewStatus): "attended" | "not_attended" | null {
  if (status === "completed") return "attended";
  if (status === "not_attended") return "not_attended";
  return null;
}

/** All applicants in the interview funnel, sorted by scheduled time ascending (unscheduled/withdrawn last). */
export function hiringInterviewRows(view: HiringView): HiringInterviewRow[] {
  const rows: HiringInterviewRow[] = [];
  for (const v of view.vacancies) {
    for (const a of v.applicants) {
      const status = deriveInterviewStatus(a);
      if (!status) continue;
      rows.push({
        id: a.id,
        vacancyId: v.id,
        vacancyTitle: v.title,
        name: a.name,
        phone: a.phone ?? null,
        email: a.email ?? null,
        interviewAt: status === "withdrawn" ? null : (a.draft?.interviewAt ?? null),
        interviewer: a.draft?.interviewer ?? null,
        place: a.draft?.place ?? null,
        round: roundOf(a),
        status,
        attended: attendanceForStatus(status),
        stage: a.stage,
        since: a.since,
        notes: a.notes ?? null,
        score: a.score ?? null,
        joinUrl: a.joinUrl ?? null,
        graphEventId: a.graphEventId ?? null,
        detail: a.detail,
      });
    }
  }
  return rows.sort((a, b) => {
    if (a.interviewAt !== null && b.interviewAt !== null) return a.interviewAt - b.interviewAt;
    if (a.interviewAt !== null) return -1;
    if (b.interviewAt !== null) return 1;
    return b.since - a.since;
  });
}

export type InterviewDateFilter = "this_week" | "today" | "upcoming" | "past" | "all";

export interface HiringInterviewFilter {
  q?: string;
  date?: string;
  vacancyId?: string;
  status?: string;
}

function colomboDayBounds(now: number): { todayStart: number; weekStart: number } {
  const d = new Date(now + COLOMBO_OFFSET_MS);
  const todayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - COLOMBO_OFFSET_MS;
  const weekStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)) - COLOMBO_OFFSET_MS;
  return { todayStart, weekStart };
}

/** Filters interview rows by search words, date window (Colombo time), vacancy, and status. */
export function filterHiringInterviews(
  rows: HiringInterviewRow[],
  filter: HiringInterviewFilter,
  now: number,
): HiringInterviewRow[] {
  const words = (filter.q ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const dateMode = (filter.date || "this_week") as InterviewDateFilter;
  const { todayStart, weekStart } = colomboDayBounds(now);

  return rows.filter((r) => {
    if (filter.vacancyId && r.vacancyId !== filter.vacancyId) return false;
    if (filter.status && filter.status !== "all" && r.status !== filter.status) return false;

    if (dateMode !== "all") {
      // Withdrawn rows without a scheduled timestamp use `since` so they still appear in their week.
      const refAt = r.interviewAt ?? r.since;
      if (dateMode === "today" && (refAt < todayStart || refAt >= todayStart + DAY)) return false;
      if (dateMode === "this_week" && (refAt < weekStart || refAt >= weekStart + 7 * DAY)) return false;
      if (dateMode === "upcoming" && refAt < todayStart) return false;
      if (dateMode === "past" && refAt >= todayStart) return false;
    }

    if (words.length > 0) {
      const haystack = [r.name, r.vacancyTitle, r.phone ?? "", r.email ?? "", r.interviewer ?? ""]
        .join(" ")
        .toLowerCase();
      if (!words.every((w) => haystack.includes(w))) return false;
    }
    return true;
  });
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Formats a timestamp in Colombo time as `29 Dec 2026, 10:00 AM`, or `—` when absent. */
export function formatInterviewDateTime(at: number | null | undefined): string {
  if (!at) return "—";
  const d = new Date(at + COLOMBO_OFFSET_MS);
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = MONTHS[d.getUTCMonth()];
  const year = d.getUTCFullYear();
  const hours24 = d.getUTCHours();
  const ampm = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 || 12;
  const mins = String(d.getUTCMinutes()).padStart(2, "0");
  return `${day} ${month} ${year}, ${String(hours12).padStart(2, "0")}:${mins} ${ampm}`;
}

export interface HiringFollowUpItem {
  id: string;
  vacancyId: string;
  vacancyTitle: string;
  name: string;
  reason: string;
  overdue: boolean;
}

/** Counts due and overdue follow-ups across open internal vacancies for the header reminder card. */
export function hiringFollowUps(
  view: HiringView,
  now: number,
): { due: number; overdue: number; items: HiringFollowUpItem[] } {
  const items: HiringFollowUpItem[] = [];
  for (const v of view.vacancies) {
    if (v.status !== "open") continue;
    for (const a of v.applicants) {
      const age = daysSince(a.since, now);
      if (a.stage === "new" || a.stage === "call") {
        items.push({
          id: a.id,
          vacancyId: v.id,
          vacancyTitle: v.title,
          name: a.name,
          reason: a.stage === "new" ? "Needs first call" : `Follow-up call (${age}d waiting)`,
          overdue: age >= 2,
        });
      } else if (a.stage === "fits") {
        items.push({
          id: a.id,
          vacancyId: v.id,
          vacancyTitle: v.title,
          name: a.name,
          reason: "Ready to schedule interview",
          overdue: age >= 1,
        });
      } else if (a.stage === "interview" && a.draft?.interviewAt && a.draft.interviewAt < now && deriveInterviewStatus(a) === "scheduled") {
        items.push({
          id: a.id,
          vacancyId: v.id,
          vacancyTitle: v.title,
          name: a.name,
          reason: "Interview passed — record attendance/result",
          overdue: now - a.draft.interviewAt >= DAY,
        });
      } else if (a.stage === "shortlisted" || a.stage === "decision") {
        items.push({
          id: a.id,
          vacancyId: v.id,
          vacancyTitle: v.title,
          name: a.name,
          reason: "Awaiting offer / decision",
          overdue: age >= 2,
        });
      }
    }
  }
  const overdue = items.filter((i) => i.overdue).length;
  return { due: items.length, overdue, items };
}

export function problemWithInterviewStatusUpdate(status: string): string | null {
  if (!["scheduled", "completed", "not_attended", "withdrawn"].includes(status)) {
    return "Pick a valid interview status.";
  }
  return null;
}
