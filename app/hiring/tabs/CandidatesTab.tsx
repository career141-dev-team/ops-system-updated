import Link from "next/link";

import Icon from "@/app/Icon";
import { Card, EmptyState, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { dayWord } from "@/lib/calendarBoard";
import { CALL_STATUS_LABEL, type CallStatus, type Vacancy } from "@/lib/hiring";
import { FUNNEL, filterApplicants, followUpsDueCount, groupApplicantsByVacancy, type ApplicantRow } from "@/lib/hiringTable";

function callStatusPill(status: CallStatus): string {
  if (status === "reached") return "bg-brand-soft text-brand";
  if (status === "scheduled") return "bg-info-soft text-info";
  if (status === "to_call") return "bg-warn-soft text-warn";
  return "bg-sunk text-ink-2";
}

function rankBadge(rank: number | null) {
  if (rank == null) return <span className="text-ink-3">—</span>;
  const tone = rank >= 4 ? "bg-brand-soft text-brand" : rank === 3 ? "bg-warn-soft text-warn" : "bg-danger-soft text-danger";
  return (
    <span className={"t-label inline-flex min-w-[34px] items-center justify-center rounded-full px-2 py-0.5 tabular-nums " + tone}>
      {rank}/5
    </span>
  );
}

/**
 * Candidates tab (Candidate Database) — redesigned 28 Dec.
 * Categorized by Vacancy (collapsible section per job), with Rank 1–5 per user feedback,
 * Follow-up Reminders pill, Search/Vacancy/Status filters, and CSV Export.
 */
export default function CandidatesTab({
  rows,
  vacancies,
  filters,
  addScoopHref,
}: {
  rows: ApplicantRow[];
  vacancies: Vacancy[];
  filters: { vacancyId: string; stage: string; q: string; focus?: string };
  addScoopHref?: string | null;
}) {
  const focus = filters.focus ?? "";
  const focusLabel =
    focus === "followup" ? "Follow-ups due" : focus === "reachout" ? "Reach-outs scheduled" : focus === "overdue" ? "Overdue" : "";
  const matched = filterApplicants(rows, filters);
  const groups = groupApplicantsByVacancy(matched, vacancies);
  const dueCount = followUpsDueCount(matched);
  const field = "rounded-[10px] border border-rule bg-surface px-3 py-2 text-[13px] text-ink outline-none focus:border-brand";
  const hasFilters = Boolean(filters.q || filters.vacancyId || filters.stage || focus);

  const exportParams = new URLSearchParams();
  if (filters.vacancyId) exportParams.set("vacancy", filters.vacancyId);
  if (filters.stage) exportParams.set("stage", filters.stage);
  if (filters.q) exportParams.set("q", filters.q);
  if (focus) exportParams.set("focus", focus);
  const exportHref = "/api/hiring/export" + (exportParams.toString() ? "?" + exportParams.toString() : "");

  return (
    <div className="flex flex-col gap-4">
      {/* Header strip with Follow-up Reminders badge */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <p className="t-small text-ink-3">
            {matched.length} {matched.length === 1 ? "candidate" : "candidates"} across {groups.length}{" "}
            {groups.length === 1 ? "vacancy" : "vacancies"} · Rank scale: 1 (low) to 5 (high)
          </p>
          {focusLabel && (
            <Link
              href="/hiring?tab=candidates"
              className="t-label inline-flex items-center gap-1.5 rounded-full bg-info-soft px-3 py-1 text-info hover:brightness-95"
            >
              Showing: {focusLabel}
              <span aria-hidden="true">×</span>
            </Link>
          )}
        </div>
        {dueCount > 0 && (
          <span className="t-label inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-3 py-1.5 text-danger">
            <Icon name="bell" size={14} />
            Follow-up Reminders · {dueCount} Due Today
          </span>
        )}
      </div>

      {/* Filters & Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form method="get" action="/hiring" className="flex flex-wrap items-center gap-2.5">
          <input type="hidden" name="tab" value="candidates" />
          {focus && <input type="hidden" name="focus" value={focus} />}
          <input name="q" defaultValue={filters.q} placeholder="Search by name, skills, or vacancy..." aria-label="Search candidates" className={field + " min-w-[230px]"} />
          <select name="vacancy" defaultValue={filters.vacancyId} aria-label="Filter by vacancy" className={field}>
            <option value="">Vacancy: All</option>
            {vacancies.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
              </option>
            ))}
          </select>
          <select name="stage" defaultValue={filters.stage} aria-label="Filter by status" className={field}>
            <option value="">Status: All</option>
            {FUNNEL.filter((f) => f.stage !== "new").map((f) => (
              <option key={f.stage} value={f.stage}>
                {f.label}
              </option>
            ))}
          </select>
          <button type="submit" className={pillSecondary + " !py-2 !text-[13px]"}>
            Filter
          </button>
          {hasFilters && (
            <Link href="/hiring?tab=candidates" className="t-small text-ink-3 hover:underline">
              Clear
            </Link>
          )}
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <a href={exportHref} className={pillSecondary + " !py-2 !text-[13px]"}>
            Export CSV
          </a>
          {addScoopHref && (
            <Link href={addScoopHref} scroll={false} className={pillPrimary + " !py-2 !text-[13px]"}>
              <Icon name="plus" size={14} />
              Add a Scoop
            </Link>
          )}
        </div>
      </div>

      {groups.length === 0 ? (
        <Card>
          <EmptyState icon="user" title="No candidates match">
            Clear the filters or add applicants to a vacancy to see them grouped here.
          </EmptyState>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map(({ vacancy, rows: groupRows }) => (
            <details key={vacancy.id} open className="group rounded-[22px] border border-rule bg-surface shadow-card-plain">
              <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-5 py-3.5 [&::-webkit-details-marker]:hidden">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="t-body-m font-semibold text-ink">{vacancy.title}</span>
                  {vacancy.department && <span className="t-micro rounded-full bg-sunk px-2.5 py-0.5 text-ink-2">{vacancy.department}</span>}
                  <span className={"t-micro rounded-full px-2.5 py-0.5 " + (vacancy.status === "on_hold" ? "bg-warn-soft text-warn" : "bg-brand-soft text-brand")}>
                    {vacancy.status === "on_hold" ? "On Hold" : "Open"}
                  </span>
                  <span className="t-small text-ink-3">
                    {groupRows.length} {groupRows.length === 1 ? "candidate" : "candidates"}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Link href={`/hiring/${vacancy.id}`} className="t-small text-brand hover:underline">
                    Open vacancy →
                  </Link>
                  <span className="t-small text-ink-3 transition-transform group-open:rotate-180" aria-hidden="true">
                    ▾
                  </span>
                </div>
              </summary>

              <div className="overflow-x-auto border-t border-rule px-3 pb-3 pt-1">
                <table className="w-full min-w-[1160px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-rule">
                      {[
                        "No.",
                        "Name",
                        "Rank (1–5)",
                        "Call Status",
                        "Call Date",
                        "Current (LKR)",
                        "Expected (LKR)",
                        "Notice",
                        "Laptop",
                        "Work Mode",
                        "Age",
                        "English",
                        "Call Notes",
                        "Source",
                      ].map((h) => (
                        <th key={h} className="t-micro whitespace-nowrap px-2.5 py-2.5 font-medium text-ink-3">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {groupRows.map((r, i) => (
                      <tr key={r.id} className="hover:bg-sunk/60">
                        <td className="t-small whitespace-nowrap px-2.5 py-2.5 tabular-nums text-ink-3">{String(i + 1).padStart(2, "0")}</td>
                        <td className="whitespace-nowrap px-2.5 py-2.5">
                          <Link href={`/hiring/${r.vacancyId}?panel=details&on=${r.id}`} className="t-body-m text-ink hover:text-brand hover:underline">
                            {r.name}
                          </Link>
                          {r.isFollowUpDue && (
                            <span className="ml-1.5 inline-block size-1.5 rounded-full bg-danger align-middle" title="Follow-up due" />
                          )}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2.5">{rankBadge(r.rank)}</td>
                        <td className="whitespace-nowrap px-2.5 py-2.5">
                          <span className={"t-label inline-flex rounded-full px-2.5 py-0.5 " + callStatusPill(r.callStatus)}>
                            {CALL_STATUS_LABEL[r.callStatus]}
                          </span>
                        </td>
                        <td className="t-small whitespace-nowrap px-2.5 py-2.5 text-ink-2">
                          {r.callDate ? dayWord(r.callDate).slice(4) : "—"}
                        </td>
                        <td className="t-small whitespace-nowrap px-2.5 py-2.5 tabular-nums text-ink-2">{r.currentSalary || "—"}</td>
                        <td className="t-small whitespace-nowrap px-2.5 py-2.5 tabular-nums text-ink-2">{r.expectedSalary || r.packageSaid || "—"}</td>
                        <td className="t-small whitespace-nowrap px-2.5 py-2.5 text-ink-2">{r.availability || "—"}</td>
                        <td className="t-small whitespace-nowrap px-2.5 py-2.5 text-ink-2">{r.laptop || "—"}</td>
                        <td className="t-small whitespace-nowrap px-2.5 py-2.5 text-ink-2">{r.workMode || "—"}</td>
                        <td className="t-small whitespace-nowrap px-2.5 py-2.5 tabular-nums text-ink-2">{r.age ?? "—"}</td>
                        <td className="t-small whitespace-nowrap px-2.5 py-2.5 text-ink-2">{r.english || "—"}</td>
                        <td className="t-small max-w-[220px] truncate px-2.5 py-2.5 text-ink-2" title={r.callNotes || r.detail}>
                          {r.callNotes || r.detail || "—"}
                        </td>
                        <td className="t-small whitespace-nowrap px-2.5 py-2.5 text-ink-2">{r.source}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
