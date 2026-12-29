import Link from "next/link";

import Icon from "@/app/Icon";
import { Card, EmptyState, pillSecondary } from "@/app/ui/figma";
import { CALL_STATUS_LABEL, type Vacancy } from "@/lib/hiring";
import { filterApplicants, followUpsDueCount, pipelineBoard, type ApplicantRow } from "@/lib/hiringTable";

const MAX_CARDS_PER_COL = 8;

/**
 * Pipeline tab (Recruitment Workflow) — redesigned 28 Dec.
 * 7 Kanban columns filtered by Vacancy, showing full candidate details on each card per user feedback.
 */
export default function PipelineTab({
  rows,
  vacancies,
  vacancyId,
}: {
  rows: ApplicantRow[];
  vacancies: Vacancy[];
  vacancyId: string;
}) {
  const filtered = filterApplicants(rows, { vacancyId });
  const columns = pipelineBoard(filtered);
  const dueCount = followUpsDueCount(filtered);
  const showVacancyChip = !vacancyId;
  const field = "rounded-[10px] border border-rule bg-surface px-3 py-2 text-[13px] text-ink outline-none focus:border-brand";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form method="get" action="/hiring" className="flex flex-wrap items-center gap-2.5">
          <input type="hidden" name="tab" value="pipeline" />
          <select name="vacancy" defaultValue={vacancyId} aria-label="Filter pipeline by vacancy" className={field + " min-w-[200px]"}>
            <option value="">Vacancy: All</option>
            {vacancies.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
              </option>
            ))}
          </select>
          <button type="submit" className={pillSecondary + " !py-2 !text-[13px]"}>
            Apply
          </button>
          {vacancyId && (
            <Link href="/hiring?tab=pipeline" className="t-small text-ink-3 hover:underline">
              Show all
            </Link>
          )}
        </form>

        {dueCount > 0 && (
          <span className="t-label inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-3 py-1.5 text-danger">
            <Icon name="bell" size={14} />
            Follow-up Reminders · {dueCount} Due Today
          </span>
        )}
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState icon="positions" title="No candidates in this pipeline">
            Pick another vacancy or add applicants to see them move across the 7 stages.
          </EmptyState>
        </Card>
      ) : (
        <div className="flex gap-[10px] overflow-x-auto pb-3">
          {columns.map((col) => {
            const visible = col.items.slice(0, MAX_CARDS_PER_COL);
            const extra = col.items.length - visible.length;
            return (
              <section key={col.key} className="flex min-w-[196px] flex-1 flex-col gap-2.5 self-start rounded-[18px] bg-sunk/65 p-2.5">
                <header className={"flex items-center justify-between gap-2 rounded-[12px] px-3 py-2 " + col.headerClass}>
                  <span className="t-small font-semibold">{col.label}</span>
                  <span className="t-label tabular-nums">{col.items.length}</span>
                </header>

                {visible.length === 0 ? (
                  <p className="t-small px-2 py-3 text-center text-ink-3">Nobody here.</p>
                ) : (
                  visible.map((r) => (
                    <Link
                      key={r.id}
                      href={`/hiring/${r.vacancyId}?panel=details&on=${r.id}`}
                      className="flex flex-col gap-1.5 rounded-[14px] bg-surface p-3 shadow-[0_1px_2px_rgb(15_23_42/0.04)] transition-shadow hover:shadow-card"
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <span className="t-body-m text-[13px] leading-tight text-ink">{r.name}</span>
                        {r.rank != null && (
                          <span className="t-micro shrink-0 rounded-full bg-brand-soft px-1.5 py-0.5 tabular-nums text-brand">
                            {r.rank}/5
                          </span>
                        )}
                      </div>

                      {showVacancyChip && (
                        <span className="t-micro w-fit rounded-full bg-sunk px-2 py-0.5 text-ink-2">{r.vacancy}</span>
                      )}

                      <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-ink-3">
                        <span>{CALL_STATUS_LABEL[r.callStatus]}</span>
                        {r.workMode && <span>· {r.workMode}</span>}
                        {r.english && <span>· Eng {r.english}</span>}
                      </div>

                      {(r.expectedSalary || r.availability) && (
                        <p className="text-[11px] text-ink-2">
                          {[r.expectedSalary ? `LKR ${r.expectedSalary}` : "", r.availability || ""].filter(Boolean).join(" · ")}
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-1 pt-0.5 text-[11px] text-ink-3">
                        <span className="truncate">{r.phone || r.source}</span>
                        {r.isFollowUpDue && <span className="size-1.5 shrink-0 rounded-full bg-danger" title="Follow-up due" />}
                      </div>
                    </Link>
                  ))
                )}

                {extra > 0 && (
                  <Link
                    href={`/hiring?tab=candidates${vacancyId ? "&vacancy=" + encodeURIComponent(vacancyId) : ""}`}
                    className="t-small rounded-[10px] py-1.5 text-center text-ink-2 hover:bg-surface hover:text-brand"
                  >
                    + {extra} more
                  </Link>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
