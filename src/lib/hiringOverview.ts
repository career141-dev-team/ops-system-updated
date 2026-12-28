/**
 * Pure selectors for the Internal Hiring Overview tab (28 Dec).
 * No database access, no side effects — tested directly in tests/hiringoverview.test.ts.
 */
import { COLOMBO_OFFSET_MS } from "@/lib/calendar";
import { daysSince, type Applicant, type HiringView, type Vacancy } from "@/lib/hiring";

/** Unscheduled screening applicants waiting more than this many Colombo days count as overdue. */
export const OVERDUE_AFTER_DAYS = 2;

export function isFollowUpDue(a: Pick<Applicant, "stage" | "since" | "followUpAt">, now: number): boolean {
  if (["hired", "rejected", "declined"].includes(a.stage)) return false;
  if (a.followUpAt != null) {
    const todayKey = colomboDayKey(now);
    const dueKey = colomboDayKey(a.followUpAt);
    return dueKey <= todayKey;
  }
  return (a.stage === "new" || a.stage === "call") && daysSince(a.since, now) >= 1;
}

export function isOverdue(a: Pick<Applicant, "stage" | "since" | "followUpAt">, now: number): boolean {
  if (["hired", "rejected", "declined"].includes(a.stage)) return false;
  if (a.followUpAt != null) {
    return colomboDayKey(a.followUpAt) < colomboDayKey(now);
  }
  return (a.stage === "new" || a.stage === "call") && daysSince(a.since, now) > OVERDUE_AFTER_DAYS;
}

export function colomboDayKey(ts: number): string {
  return new Date(ts + COLOMBO_OFFSET_MS).toISOString().slice(0, 10);
}

export interface OverviewKpis {
  openVacancies: number;
  totalCandidates: number;
  followUpsDue: number;
  reachOutsScheduled: number;
  overdue: number;
  hiresThisYear: number;
}

export function overviewKpis(view: HiringView, now: number): OverviewKpis {
  const all = view.vacancies.flatMap((v) => v.applicants);
  const year = new Date(now + COLOMBO_OFFSET_MS).getUTCFullYear();
  const yearStart = Date.UTC(year, 0, 1) - COLOMBO_OFFSET_MS;
  const hiredFromView = view.hiredThisMonth.filter((h) => h.at >= yearStart).length;
  const hiredFromApps = all.filter((a) => a.stage === "hired" && a.since >= yearStart).length;
  return {
    openVacancies: view.vacancies.filter((v) => v.status === "open").length,
    totalCandidates: all.length,
    followUpsDue: all.filter((a) => isFollowUpDue(a, now)).length,
    reachOutsScheduled: all.filter((a) => a.stage === "fits" || a.stage === "call").length,
    overdue: all.filter((a) => isOverdue(a, now)).length,
    hiresThisYear: Math.max(hiredFromView, hiredFromApps),
  };
}

export interface FunnelStep {
  key: string;
  label: string;
  count: number;
  tone: "neutral" | "info" | "brand" | "accent";
}

export function overviewFunnel(view: HiringView): FunnelStep[] {
  const all = view.vacancies.flatMap((v) => v.applicants);
  const count = (...stages: Applicant["stage"][]) => all.filter((a) => stages.includes(a.stage)).length;
  const sourced = all.length;
  const screening = count("call", "fits", "interview", "shortlisted", "decision", "offered", "hired");
  const interview = count("interview", "shortlisted", "decision", "offered", "hired");
  const shortlisted = count("shortlisted", "decision", "offered", "hired");
  const offer = count("offered", "hired");
  const hired = count("hired");
  return [
    { key: "sourced", label: "Sourced", count: sourced, tone: "neutral" },
    { key: "screening", label: "Screening", count: screening, tone: "neutral" },
    { key: "interview", label: "Interview", count: interview, tone: "info" },
    { key: "shortlisted", label: "Shortlisted", count: shortlisted, tone: "brand" },
    { key: "offer", label: "Offer", count: offer, tone: "neutral" },
    { key: "hired", label: "Hired", count: hired, tone: "accent" },
  ];
}

export interface VacancyProgressMetrics {
  applicants: number;
  calls: number;
  interviews: number;
  shortlisted: number;
  offers: number;
  hired: number;
  progressPct: number;
  nextAction: string;
}

export function vacancyMetrics(v: Vacancy): VacancyProgressMetrics {
  const apps = v.applicants;
  const applicants = apps.length;
  const calls = apps.filter((a) => a.stage === "new" || a.stage === "call" || a.stage === "fits").length;
  const interviews = apps.filter((a) => a.stage === "interview").length;
  const shortlisted = apps.filter((a) => a.stage === "shortlisted" || a.stage === "decision").length;
  const offers = apps.filter((a) => a.stage === "offered").length;
  const hired = Math.max(v.filled, apps.filter((a) => a.stage === "hired").length);

  // Progress reflects how far the vacancy's pool has moved past initial sourcing (matches mockup %).
  const progressed = apps.filter((a) => ["fits", "interview", "shortlisted", "decision", "offered", "hired"].includes(a.stage)).length;
  const progressPct = applicants > 0 ? Math.min(100, Math.round((progressed / applicants) * 100)) : hired >= v.places ? 100 : 0;

  let nextAction = "No pending actions";
  if (v.status === "on_hold") nextAction = "On hold";
  else if (offers > 0) nextAction = `Offer outcome (${offers})`;
  else if (shortlisted > 0) nextAction = `Shortlist (${shortlisted})`;
  else if (interviews > 0) nextAction = `Interviews (${interviews})`;
  else if (calls > 0) nextAction = `Screening (${calls})`;

  return { applicants, calls, interviews, shortlisted, offers, hired, progressPct, nextAction };
}

export interface ActiveVacancyRow {
  id: string;
  title: string;
  status: Vacancy["status"];
  applicantCount: number;
  progressPct: number;
  nextAction: string;
  ownerName: string;
}

export function activeVacancyRows(view: HiringView, members: { id: string; name: string }[]): ActiveVacancyRow[] {
  const names = new Map(members.map((m) => [m.id, m.name]));
  return view.vacancies.map((v) => {
    const m = vacancyMetrics(v);
    return {
      id: v.id,
      title: v.title,
      status: v.status,
      applicantCount: m.applicants,
      progressPct: m.progressPct,
      nextAction: m.nextAction,
      ownerName: (v.ownerId ? names.get(v.ownerId) : undefined) ?? v.hold?.who ?? "—",
    };
  });
}

export interface FocusItem {
  id: string;
  label: string;
  href: string;
  tone: "warn" | "info" | "brand" | "neutral";
}

export function todaysFocus(view: HiringView, now: number): FocusItem[] {
  const items: FocusItem[] = [];
  const all = view.vacancies.flatMap((v) => v.applicants);
  const dueCount = all.filter((a) => isFollowUpDue(a, now)).length;
  if (dueCount > 0) {
    items.push({
      id: "follow-ups",
      label: `Follow up — ${dueCount} ${dueCount === 1 ? "candidate" : "candidates"}`,
      href: "/hiring?tab=candidates",
      tone: "warn",
    });
  }
  const toSchedule = all.filter((a) => a.stage === "fits").length;
  if (toSchedule > 0) {
    items.push({
      id: "schedule-interviews",
      label: `Schedule — ${toSchedule} ${toSchedule === 1 ? "interview" : "interviews"}`,
      href: "/hiring?tab=pipeline",
      tone: "info",
    });
  }
  for (const v of view.vacancies.filter((x) => x.status === "open")) {
    const shortlisted = v.applicants.filter((a) => a.stage === "shortlisted" || a.stage === "decision").length;
    if (shortlisted > 0) {
      items.push({
        id: "shortlist-" + v.id,
        label: `Shortlist — ${v.title} (${shortlisted})`,
        href: `/hiring/${v.id}`,
        tone: "brand",
      });
    }
  }
  return items.slice(0, 5);
}
