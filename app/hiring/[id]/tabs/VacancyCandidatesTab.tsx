import Link from "next/link";

import { Card, EmptyState, pillSecondary } from "@/app/ui/figma";
import { dayWord } from "@/lib/calendarBoard";
import { CALL_STATUS_LABEL, STAGE_ACTION, type CallStatus, type Vacancy } from "@/lib/hiring";
import { FUNNEL, filterApplicants, type ApplicantRow } from "@/lib/hiringTable";
import { panelHref } from "@/lib/panel";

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
 * Per-vacancy Candidates tab (28 Dec).
 * Mirrors the global Candidates tab, scoped to this vacancy with inline Call / Details / CV / Reject actions.
 */
export default function VacancyCandidatesTab({
  vacancy,
  rows,
  path,
  sp,
  filters,
  mayManage,
}: {
  vacancy: Vacancy;
  rows: ApplicantRow[];
  path: string;
  sp: Record<string, string | string[] | undefined>;
  filters: { q: string; stage: string };
  mayManage: boolean;
}) {
  const matched = filterApplicants(rows, { q: filters.q, stage: filters.stage });
  const field = "rounded-[10px] border border-rule bg-surface px-3 py-2 text-[13px] text-ink outline-none focus:border-brand";
  const hasFilters = Boolean(filters.q || filters.stage);
  const exportHref = `/api/hiring/export?vacancy=${encodeURIComponent(vacancy.id)}` +
    (filters.stage ? `&stage=${encodeURIComponent(filters.stage)}` : "") +
    (filters.q ? `&q=${encodeURIComponent(filters.q)}` : "");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form method="get" action={path} className="flex flex-wrap items-center gap-2.5">
          <input type="hidden" name="view" value="candidates" />
          <input name="q" defaultValue={filters.q} placeholder="Search candidate..." aria-label="Search candidates" className={field + " min-w-[220px]"} />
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
            <Link href={`${path}?view=candidates`} className="t-small text-ink-3 hover:underline">
              Clear
            </Link>
          )}
        </form>
        <div className="flex items-center gap-2.5">
          <span className="t-small text-ink-3">Rank scale: 1 (low) – 5 (high)</span>
          <a href={exportHref} className={pillSecondary + " !py-2 !text-[13px]"}>
            Export CSV
          </a>
        </div>
      </div>

      {matched.length === 0 ? (
        <Card>
          <EmptyState icon="user" title="No candidates here yet">
            {hasFilters ? "Clear the filters to see everyone on this vacancy." : "Click Add applicant or Upload CVs above to add candidates."}
          </EmptyState>
        </Card>
      ) : (
        <Card className="!p-0 overflow-hidden">
          <div className="overflow-x-auto px-3 py-2">
            <table className="w-full min-w-[1220px] border-collapse text-left">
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
                    "Actions",
                  ].map((h) => (
                    <th key={h} className="t-micro whitespace-nowrap px-2.5 py-2.5 font-medium text-ink-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {matched.map((r, i) => {
                  const act = STAGE_ACTION[r.stage];
                  return (
                    <tr key={r.id} className="hover:bg-sunk/60">
                      <td className="t-small whitespace-nowrap px-2.5 py-2.5 tabular-nums text-ink-3">{String(i + 1).padStart(2, "0")}</td>
                      <td className="whitespace-nowrap px-2.5 py-2.5">
                        <Link href={panelHref(path, sp, "details", r.id)} scroll={false} className="t-body-m text-ink hover:text-brand hover:underline">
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
                      <td className="t-small whitespace-nowrap px-2.5 py-2.5 text-ink-2">{r.callDate ? dayWord(r.callDate).slice(4) : "—"}</td>
                      <td className="t-small whitespace-nowrap px-2.5 py-2.5 tabular-nums text-ink-2">{r.currentSalary || "—"}</td>
                      <td className="t-small whitespace-nowrap px-2.5 py-2.5 tabular-nums text-ink-2">{r.expectedSalary || r.packageSaid || "—"}</td>
                      <td className="t-small whitespace-nowrap px-2.5 py-2.5 text-ink-2">{r.availability || "—"}</td>
                      <td className="t-small whitespace-nowrap px-2.5 py-2.5 text-ink-2">{r.laptop || "—"}</td>
                      <td className="t-small whitespace-nowrap px-2.5 py-2.5 text-ink-2">{r.workMode || "—"}</td>
                      <td className="t-small whitespace-nowrap px-2.5 py-2.5 tabular-nums text-ink-2">{r.age ?? "—"}</td>
                      <td className="t-small whitespace-nowrap px-2.5 py-2.5 text-ink-2">{r.english || "—"}</td>
                      <td className="t-small max-w-[200px] truncate px-2.5 py-2.5 text-ink-2" title={r.callNotes || r.detail}>
                        {r.callNotes || r.detail || "—"}
                      </td>
                      <td className="t-small whitespace-nowrap px-2.5 py-2.5 text-ink-2">{r.source}</td>
                      <td className="whitespace-nowrap px-2.5 py-2.5">
                        <div className="flex items-center gap-1.5">
                          {act && (
                            <Link
                              href={panelHref(path, sp, act.panel, r.id)}
                              scroll={false}
                              className="t-micro rounded-full bg-ink px-2.5 py-1 text-ink-inverse hover:opacity-90"
                            >
                              {act.label}
                            </Link>
                          )}
                          {mayManage && (
                            <Link
                              href={panelHref(path, sp, "details", r.id)}
                              scroll={false}
                              className="t-micro rounded-full border border-rule bg-surface px-2.5 py-1 text-ink hover:bg-sunk"
                            >
                              Details
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
