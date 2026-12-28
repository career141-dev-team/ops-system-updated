import { COLOMBO_OFFSET_MS } from "@/lib/calendar";
import { csvRows } from "@/lib/exports";
import type { Applicant, HiringView } from "@/lib/hiring";

export type HiringReportPeriod = "3m" | "6m" | "12m";

export const HIRING_REPORT_PERIODS: { value: HiringReportPeriod; label: string; months: number }[] = [
  { value: "3m", label: "Last 3 Months", months: 3 },
  { value: "6m", label: "Last 6 Months", months: 6 },
  { value: "12m", label: "Last 12 Months", months: 12 },
];

export interface HiringReport {
  period: HiringReportPeriod;
  periodLabel: string;
  metrics: {
    candidates: number;
    interviews: number;
    shortlisted: number;
    offers: number;
    hires: number;
    conversion: number;
  };
  vacancies: { id: string; title: string; candidates: number; advanced: number; percentage: number }[];
  sources: { label: string; count: number; percentage: number }[];
  trend: { key: string; label: string; hires: number }[];
}

type Candidate = { applicant: Applicant; vacancyId: string; vacancyTitle: string };

function monthStart(at: number): number {
  const date = new Date(at + COLOMBO_OFFSET_MS);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) - COLOMBO_OFFSET_MS;
}

function moveMonth(at: number, amount: number): number {
  const date = new Date(at + COLOMBO_OFFSET_MS);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + amount, 1) - COLOMBO_OFFSET_MS;
}

function monthKey(at: number): string {
  const date = new Date(at + COLOMBO_OFFSET_MS);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function reachedInterview(applicant: Applicant): boolean {
  if (applicant.interviewStatus === "withdrawn") return false;
  return (
    applicant.interviewStatus === "scheduled" ||
    applicant.interviewStatus === "completed" ||
    applicant.interviewStatus === "not_attended" ||
    ["interview", "shortlisted", "decision", "offered", "hired"].includes(applicant.stage) ||
    ["interview", "shortlisted", "offered"].includes(applicant.rejectedAtStage ?? "")
  );
}

function reachedShortlist(applicant: Applicant): boolean {
  return (
    ["shortlisted", "decision", "offered", "hired"].includes(applicant.stage) ||
    ["shortlisted", "offered"].includes(applicant.rejectedAtStage ?? "")
  );
}

function receivedOffer(applicant: Applicant): boolean {
  return applicant.stage === "offered" || applicant.stage === "hired" || applicant.rejectedAtStage === "offered";
}

function sourceGroup(source: string): string {
  const value = source.trim().toLowerCase();
  if (value.includes("linkedin")) return "LinkedIn";
  if (value.includes("referral")) return "Referral";
  if (value.includes("job") || value.includes("topjobs")) return "Jobs site";
  return "Others";
}

function percent(part: number, total: number): number {
  return total === 0 ? 0 : Math.round((part / total) * 100);
}

export function resolveHiringReportPeriod(raw: string | null | undefined): HiringReportPeriod {
  return HIRING_REPORT_PERIODS.some((period) => period.value === raw)
    ? raw as HiringReportPeriod
    : "3m";
}

export function buildHiringReport(view: HiringView, now: number, period: HiringReportPeriod): HiringReport {
  const periodInfo = HIRING_REPORT_PERIODS.find((item) => item.value === period) ?? HIRING_REPORT_PERIODS[0];
  const starts = monthStart(now);
  const start = moveMonth(starts, -(periodInfo.months - 1));
  const candidates: Candidate[] = view.vacancies.flatMap((vacancy) =>
    vacancy.applicants.map((applicant) => ({ applicant, vacancyId: vacancy.id, vacancyTitle: vacancy.title })),
  ).filter(({ applicant }) => {
    const createdAt = applicant.createdAt ?? applicant.since;
    return createdAt >= start && createdAt <= now;
  });

  const interviews = candidates.filter(({ applicant }) => reachedInterview(applicant)).length;
  const shortlisted = candidates.filter(({ applicant }) => reachedShortlist(applicant)).length;
  const offers = candidates.filter(({ applicant }) => receivedOffer(applicant)).length;
  const hires = candidates.filter(({ applicant }) => applicant.stage === "hired").length;
  const monthStarts = Array.from({ length: periodInfo.months }, (_, index) =>
    moveMonth(starts, index - (periodInfo.months - 1)),
  );
  const trend = monthStarts.map((at) => {
    const date = new Date(at + COLOMBO_OFFSET_MS);
    const key = monthKey(at);
    const label = periodInfo.months === 3
      ? date.toLocaleString("en", { month: "short", timeZone: "UTC" })
      : `${date.toLocaleString("en", { month: "short", timeZone: "UTC" })} ${String(date.getUTCFullYear()).slice(-2)}`;
    return {
      key,
      label,
      hires: candidates.filter(({ applicant }) =>
        applicant.stage === "hired" && monthKey(applicant.since) === key && applicant.since <= now,
      ).length,
    };
  });

  const sourceLabels = ["LinkedIn", "Referral", "Jobs site", "Others"];
  const sources = sourceLabels.map((label) => {
    const count = candidates.filter(({ applicant }) => sourceGroup(applicant.source) === label).length;
    return { label, count, percentage: percent(count, candidates.length) };
  });

  return {
    period,
    periodLabel: periodInfo.label,
    metrics: {
      candidates: candidates.length,
      interviews,
      shortlisted,
      offers,
      hires,
      conversion: percent(hires, interviews),
    },
    vacancies: view.vacancies.map((vacancy) => {
      const rows = candidates.filter((row) => row.vacancyId === vacancy.id);
      const advanced = rows.filter(({ applicant }) => reachedShortlist(applicant)).length;
      return {
        id: vacancy.id,
        title: vacancy.title,
        candidates: rows.length,
        advanced,
        percentage: percent(advanced, rows.length),
      };
    }),
    sources,
    trend,
  };
}

export function hiringReportCsv(report: HiringReport): string {
  return csvRows(
    ["Section", "Name", "Count", "Percentage"],
    [
      ["Summary", "Total Candidates", report.metrics.candidates, null],
      ["Summary", "Interviews", report.metrics.interviews, null],
      ["Summary", "Shortlisted", report.metrics.shortlisted, null],
      ["Summary", "Offers", report.metrics.offers, null],
      ["Summary", "Hires", report.metrics.hires, null],
      ["Summary", "Interview to hire conversion", report.metrics.conversion, report.metrics.conversion],
      ...report.vacancies.map((row) => ["Vacancy Pipeline", row.title, row.candidates, row.percentage] as [string, string, number, number]),
      ...report.sources.map((row) => ["Candidate Sources", row.label, row.count, row.percentage] as [string, string, number, number]),
      ...report.trend.map((row) => ["Hiring Trend", row.label, row.hires, null] as [string, string, number, null]),
    ],
  );
}
