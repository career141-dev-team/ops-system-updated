import Link from "next/link";

import Icon from "@/app/Icon";
import { Card, DataTable, EmptyState, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { dayWord } from "@/lib/calendarBoard";
import type { Vacancy } from "@/lib/hiring";
import { vacancyMetrics } from "@/lib/hiringOverview";
import { filterVacancies } from "@/lib/hiringTable";

/**
 * Vacancies tab (Vacancy Management) — redesigned 28 Dec.
 * Supports search, Status, Owner, and Department filters, plus Cards / Table view toggle.
 */
export default function VacanciesTab({
  vacancies,
  members,
  filters,
  layout,
  addVacancyHref,
}: {
  vacancies: Vacancy[];
  members: { id: string; name: string }[];
  filters: { q: string; status: string; ownerId: string; department: string };
  layout: "cards" | "table";
  addVacancyHref?: string | null;
}) {
  const memberName = new Map(members.map((m) => [m.id, m.name]));
  const departments = Array.from(new Set(vacancies.map((v) => v.department ?? "").filter(Boolean))).sort();
  const owners = Array.from(new Set(vacancies.map((v) => v.ownerId ?? "").filter(Boolean))).map((id) => ({
    id,
    name: memberName.get(id) ?? id,
  }));
  const shown = filterVacancies(vacancies, filters, members);
  const field = "rounded-[10px] border border-rule bg-surface px-3 py-2 text-[13px] text-ink outline-none focus:border-brand";
  const hasFilters = Boolean(filters.q || filters.status || filters.ownerId || filters.department);

  const toggleHref = (next: "cards" | "table") => {
    const q = new URLSearchParams({ tab: "vacancies", layout: next });
    if (filters.q) q.set("q", filters.q);
    if (filters.status) q.set("status", filters.status);
    if (filters.ownerId) q.set("owner", filters.ownerId);
    if (filters.department) q.set("dept", filters.department);
    return "/hiring?" + q.toString();
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form method="get" action="/hiring" className="flex flex-wrap items-center gap-2.5">
          <input type="hidden" name="tab" value="vacancies" />
          <input type="hidden" name="layout" value={layout} />
          <input name="q" defaultValue={filters.q} placeholder="Search vacancy..." aria-label="Search vacancy" className={field + " min-w-[200px]"} />
          <select name="status" defaultValue={filters.status} aria-label="Filter by status" className={field}>
            <option value="">Status: All</option>
            <option value="open">Open</option>
            <option value="on_hold">On Hold</option>
          </select>
          <select name="owner" defaultValue={filters.ownerId} aria-label="Filter by owner" className={field}>
            <option value="">Owner: All</option>
            {owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          {departments.length > 0 && (
            <select name="dept" defaultValue={filters.department} aria-label="Filter by department" className={field}>
              <option value="">Department: All</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          )}
          <button type="submit" className={pillSecondary + " !py-2 !text-[13px]"}>
            Filter
          </button>
          {hasFilters && (
            <Link href="/hiring?tab=vacancies" className="t-small text-ink-3 hover:underline">
              Clear
            </Link>
          )}
        </form>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 rounded-full bg-sunk p-1" role="group" aria-label="View mode">
            <Link href={toggleHref("cards")} className={"t-label rounded-full px-3 py-1.5 " + (layout === "cards" ? "bg-surface text-ink shadow-bar" : "text-ink-2 hover:text-ink")}>
              Cards
            </Link>
            <Link href={toggleHref("table")} className={"t-label rounded-full px-3 py-1.5 " + (layout === "table" ? "bg-surface text-ink shadow-bar" : "text-ink-2 hover:text-ink")}>
              Table
            </Link>
          </div>
          {addVacancyHref && (
            <Link href={addVacancyHref} scroll={false} className={pillPrimary + " !py-2 !text-[13px]"}>
              <Icon name="plus" size={14} />
              Add a vacancy
            </Link>
          )}
        </div>
      </div>

      {shown.length === 0 ? (
        <Card>
          <EmptyState icon="briefcase" title="No vacancies match">
            Adjust your search or clear the filters to see all internal vacancies.
          </EmptyState>
        </Card>
      ) : layout === "table" ? (
        <Card className="!p-5">
          <DataTable
            columns={[
              { label: "VACANCY" },
              { label: "STATUS" },
              { label: "DEPARTMENT" },
              { label: "APPLICANTS" },
              { label: "CALLS" },
              { label: "INTERVIEWS" },
              { label: "SHORTLISTED" },
              { label: "OFFER" },
              { label: "HIRED" },
              { label: "PROGRESS" },
              { label: "OWNER" },
            ]}
            rows={shown.map((v) => {
              const m = vacancyMetrics(v);
              const owner = (v.ownerId ? memberName.get(v.ownerId) : undefined) ?? v.hold?.who ?? "—";
              return {
                key: v.id,
                href: `/hiring/${v.id}`,
                cells: [
                  v.title,
                  v.status === "on_hold" ? "On Hold" : "Open",
                  v.department || "—",
                  m.applicants,
                  m.calls,
                  m.interviews,
                  m.shortlisted,
                  m.offers,
                  m.hired,
                  `${m.progressPct}%`,
                  owner,
                ],
              };
            })}
            empty={<p className="t-body text-ink-3">No vacancies match.</p>}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 pg-lg:grid-cols-2 pg-xl:grid-cols-3">
          {shown.map((v) => {
            const m = vacancyMetrics(v);
            const owner = (v.ownerId ? memberName.get(v.ownerId) : undefined) ?? v.hold?.who ?? "—";
            const metrics: [string, number][] = [
              ["Applicants", m.applicants],
              ["Calls", m.calls],
              ["Interviews", m.interviews],
              ["Shortlisted", m.shortlisted],
              ["Offer", m.offers],
              ["Hired", m.hired],
            ];
            return (
              <Link
                key={v.id}
                href={`/hiring/${v.id}`}
                className="flex flex-col gap-4 rounded-[22px] border border-rule bg-surface p-5 shadow-card-plain transition-colors hover:border-brand/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="t-h2 truncate">{v.title}</h2>
                    <p className="t-small mt-0.5 text-ink-3">
                      {[v.department || "General", `Posted ${dayWord(v.postedAt).slice(4)}`].join("  |  ")}
                    </p>
                  </div>
                  <span
                    className={
                      "t-label shrink-0 rounded-full px-2.5 py-1 " +
                      (v.status === "on_hold" ? "bg-warn-soft text-warn" : "bg-brand-soft text-brand")
                    }
                  >
                    {v.status === "on_hold" ? "On Hold" : "Open"}
                  </span>
                </div>

                <dl className="grid grid-cols-6 gap-1 border-y border-rule py-3 text-center">
                  {metrics.map(([label, count]) => (
                    <div key={label} className="flex flex-col gap-0.5">
                      <dd className="text-[17px] font-semibold leading-5 tabular-nums text-ink">{count}</dd>
                      <dt className="text-[10px] leading-3 text-ink-3">{label}</dt>
                    </div>
                  ))}
                </dl>

                <div className="flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-sunk">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${m.progressPct}%` }} />
                  </div>
                  <span className="t-small w-9 text-right tabular-nums text-ink-2">{m.progressPct}%</span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[12px] text-ink-3">
                  <span>Owner: {owner}</span>
                  <span>
                    {v.status === "on_hold" && v.hold
                      ? `Hold since: ${dayWord(v.hold.since).slice(4)}`
                      : v.dueAt
                        ? `Due: ${dayWord(v.dueAt).slice(4)}`
                        : `${v.places} ${v.places === 1 ? "place" : "places"}`}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
