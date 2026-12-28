/**
 * Internal hiring across every vacancy (23 Nov, extended 28 Dec for Candidates & Pipeline tabs):
 * a board of all the people in the screening funnel and a vacancy-grouped table of them, built for volume.
 * Pure: it reads the typed view and draws nothing.
 */
import { callStatusOf, vacancySourceLabel, type Applicant, type ApplicantStage, type CallStatus, type HiringView, type Vacancy, type WorkMode } from "@/lib/hiring";
import { isFollowUpDue, isOverdue } from "@/lib/hiringOverview";

export const FUNNEL: { stage: ApplicantStage; label: string }[] = [
  { stage: "new", label: "New CVs" },
  { stage: "call", label: "To call" },
  { stage: "fits", label: "Scheduled" },
  { stage: "interview", label: "Interview" },
  { stage: "shortlisted", label: "Shortlisted" },
  { stage: "offered", label: "Offered" },
  { stage: "decision", label: "Decision" },
  { stage: "hired", label: "Hired" },
  { stage: "non_responsive", label: "Non-responsive" },
  { stage: "not_interested", label: "Not interested" },
  { stage: "declined", label: "Declined" },
  { stage: "rejected", label: "Rejected" },
];

export const STAGE_LABEL: Record<string, string> = Object.fromEntries(FUNNEL.map((f) => [f.stage, f.label]));

export interface ApplicantRow {
  id: string;
  name: string;
  source: string;
  vacancySource: string;
  department: string;
  phone: string | null;
  email: string | null;
  vacancyId: string;
  vacancy: string;
  stage: ApplicantStage;
  tries: number;
  since: number;
  detail: string;
  hasCv: boolean;
  nic: string;
  targetPosition: string;
  packageSaid: string;
  currentSalary: string;
  expectedSalary: string;
  availability: string;
  callerId: string | null;
  laptop: string;
  /** Redesigned Candidates & Pipeline fields (28 Dec). Rank is strictly 1-5 (5 = best). */
  rank: number | null;
  callStatus: CallStatus;
  callDate: number | null;
  workMode: WorkMode | null;
  age: number | null;
  english: string;
  callNotes: string;
  followUpAt: number | null;
  isFollowUpDue: boolean;
  isOverdue: boolean;
}

/** Everyone, oldest waiting first inside a stage: the longest-waiting CV is the next call. */
export function applicantRows(view: HiringView, now = Date.now()): ApplicantRow[] {
  const rows: ApplicantRow[] = view.vacancies.flatMap((v) =>
    v.applicants.map((a: Applicant) => ({
      id: a.id,
      name: a.name,
      source: a.source,
      vacancySource: vacancySourceLabel(v),
      department: v.department ?? "",
      phone: a.phone,
      email: a.email ?? null,
      vacancyId: v.id,
      vacancy: v.title,
      stage: a.stage,
      tries: a.tries ?? 0,
      since: a.since,
      detail: a.detail,
      hasCv: !!a.cvFileId,
      nic: a.nic ?? "",
      targetPosition: a.targetPosition ?? "",
      packageSaid: a.expectedSalary || a.packageSaid || "",
      currentSalary: a.currentSalary ?? "",
      expectedSalary: a.expectedSalary ?? a.packageSaid ?? "",
      availability: a.availability ?? "",
      callerId: a.callerId ?? null,
      laptop: a.laptop ?? "",
      rank: a.rank ?? null,
      callStatus: callStatusOf(a),
      callDate: a.callDate ?? null,
      workMode: a.workMode ?? null,
      age: a.age ?? null,
      english: a.english ?? "",
      callNotes: a.callNotes ?? "",
      followUpAt: a.followUpAt ?? null,
      isFollowUpDue: isFollowUpDue(a, now),
      isOverdue: isOverdue(a, now),
    })),
  );
  return rows.sort((a, b) => a.since - b.since);
}

export interface ApplicantFilter {
  vacancyId?: string;
  stage?: string;
  q?: string;
  focus?: string;
}

/** Every word of the search must be in the name, the source, the phone, notes, or the vacancy. */
export function filterApplicants(rows: ApplicantRow[], f: ApplicantFilter): ApplicantRow[] {
  const words = (f.q ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => {
    if (f.vacancyId && r.vacancyId !== f.vacancyId) return false;
    // "To call" holds the new CVs too, as on the vacancy board.
    if (f.stage && !(f.stage === "call" ? r.stage === "call" || r.stage === "new" : r.stage === f.stage)) return false;
    if (f.focus === "followup" && !r.isFollowUpDue) return false;
    if (f.focus === "overdue" && !r.isOverdue) return false;
    if (f.focus === "reachout" && r.stage !== "fits" && r.stage !== "call") return false;
    const text = [r.name, r.source, r.phone ?? "", r.email ?? "", r.vacancy, r.nic, r.targetPosition, r.callNotes, r.workMode ?? ""].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** Groups candidate rows under their vacancy in vacancy order (28 Dec feedback). */
export function groupApplicantsByVacancy(rows: ApplicantRow[], vacancies: Vacancy[]): { vacancy: Vacancy; rows: ApplicantRow[] }[] {
  const byVac = new Map<string, ApplicantRow[]>();
  for (const r of rows) {
    const list = byVac.get(r.vacancyId) ?? [];
    list.push(r);
    byVac.set(r.vacancyId, list);
  }
  return vacancies
    .map((v) => ({ vacancy: v, rows: byVac.get(v.id) ?? [] }))
    .filter((g) => g.rows.length > 0);
}

/** Count of candidates with a follow-up due today or earlier. */
export function followUpsDueCount(rows: Pick<ApplicantRow, "isFollowUpDue">[]): number {
  return rows.filter((r) => r.isFollowUpDue).length;
}

/** The 7 columns of the Internal Hiring Pipeline tab (28 Dec mockup). */
export type PipelineColumnKey = "new" | "screening" | "to_call" | "interview" | "shortlisted" | "offer" | "hired";

export const RECRUITMENT_PIPELINE_COLUMNS: { key: PipelineColumnKey; label: string; headerClass: string }[] = [
  { key: "new", label: "New / Sourced", headerClass: "bg-sunk text-ink-2" },
  { key: "screening", label: "Screening", headerClass: "bg-info-soft text-info" },
  { key: "to_call", label: "To Call", headerClass: "bg-warn-soft text-warn" },
  { key: "interview", label: "Interview", headerClass: "bg-meet-soft text-meet" },
  { key: "shortlisted", label: "Shortlisted", headerClass: "bg-brand-soft text-brand" },
  { key: "offer", label: "Offer", headerClass: "bg-violet-soft text-violet" },
  { key: "hired", label: "Hired", headerClass: "bg-brand-soft text-brand" },
];

export function pipelineColumnOf(r: Pick<ApplicantRow, "stage" | "tries">): PipelineColumnKey | null {
  if (r.stage === "new") return "new";
  if (r.stage === "call") return r.tries > 0 ? "screening" : "to_call";
  if (r.stage === "fits") return "to_call";
  if (r.stage === "interview") return "interview";
  if (r.stage === "shortlisted" || r.stage === "decision") return "shortlisted";
  if (r.stage === "offered") return "offer";
  if (r.stage === "hired") return "hired";
  return null;
}

export function pipelineBoard(rows: ApplicantRow[]): { key: PipelineColumnKey; label: string; headerClass: string; items: ApplicantRow[] }[] {
  return RECRUITMENT_PIPELINE_COLUMNS.map((col) => ({
    ...col,
    items: rows.filter((r) => pipelineColumnOf(r) === col.key),
  }));
}

export interface VacancyFilter {
  q?: string;
  status?: string;
  ownerId?: string;
  department?: string;
}

/** Filters the Vacancies tab by search text, status, owner, and department. */
export function filterVacancies(vacancies: Vacancy[], f: VacancyFilter, members: { id: string; name: string }[]): Vacancy[] {
  const q = (f.q ?? "").trim().toLowerCase();
  const names = new Map(members.map((m) => [m.id, m.name]));
  return vacancies.filter((v) => {
    if (f.status && v.status !== f.status) return false;
    if (f.ownerId && v.ownerId !== f.ownerId) return false;
    if (f.department && (v.department ?? "") !== f.department) return false;
    if (q) {
      const ownerName = v.ownerId ? (names.get(v.ownerId) ?? "") : "";
      const hay = [v.title, v.department ?? "", ownerName, v.sourceDetail ?? ""].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function csvCell(v: string | number | null | undefined): string {
  let s = v == null ? "" : String(v);
  // Prevent spreadsheet formula injection (CWE-1236).
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function applicantsToCsv(rows: ApplicantRow[]): string {
  const header = [
    "No.",
    "Vacancy",
    "Name",
    "Rank (1-5)",
    "Call Status",
    "Stage",
    "Phone",
    "Email",
    "Current (LKR)",
    "Expected (LKR)",
    "Notice",
    "Laptop",
    "Work Mode",
    "Age",
    "English",
    "Call Notes",
    "Source",
  ];
  const lines = [header.map(csvCell).join(",")];
  rows.forEach((r, i) => {
    lines.push(
      [
        String(i + 1).padStart(2, "0"),
        r.vacancy,
        r.name,
        r.rank ?? "",
        r.callStatus,
        STAGE_LABEL[r.stage] ?? r.stage,
        r.phone ?? "",
        r.email ?? "",
        r.currentSalary,
        r.expectedSalary || r.packageSaid,
        r.availability,
        r.laptop,
        r.workMode ?? "",
        r.age ?? "",
        r.english,
        r.callNotes || r.detail,
        r.source,
      ]
        .map(csvCell)
        .join(","),
    );
  });
  return lines.join("\r\n");
}

export const PAGE_SIZE = 50;

/** One page of a long list, with the page number kept inside what exists. */
export function pageOf<T>(rows: T[], page: number, size = PAGE_SIZE): { items: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const at = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  return { items: rows.slice((at - 1) * size, at * size), page: at, pages };
}
