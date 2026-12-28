import Link from "next/link";

import Icon from "@/app/Icon";
import { Card, EmptyState } from "@/app/ui/figma";
import type { HiringSourcingRow } from "@/lib/hiringSourcing";
import { panelHref } from "@/lib/panel";

const field =
  "h-9 rounded-full border border-rule bg-surface px-3 text-[13px] text-ink outline-none focus:border-brand";

export default function SourcingTab({
  rows,
  filters,
  sp,
  dueToday,
}: {
  rows: HiringSourcingRow[];
  filters: { q: string; status: string; reachOut: string };
  sp: Record<string, string | string[] | undefined>;
  dueToday: number;
}) {
  const hasFilters =
    Boolean(filters.q) || filters.status !== "potential" || filters.reachOut !== "all";

  return (
    <Card className="!gap-0 !p-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-5 py-3">
        <h2 className="text-[18px] font-semibold leading-6 tracking-[-0.02em] text-ink">
          Sourcing (Potential Pipeline)
        </h2>
        <Link
          href={panelHref("/hiring", sp, "followups")}
          scroll={false}
          className="inline-flex items-center gap-2 rounded-full bg-bg-danger/70 px-3.5 py-2 text-[12px] font-medium text-danger transition-colors hover:bg-bg-danger"
        >
          <Icon name="bell" size={15} />
          <span>Follow-up Reminders</span>
          <span className="font-semibold">{dueToday} Due Today</span>
        </Link>
      </div>

      <form
        method="get"
        action="/hiring"
        className="flex flex-wrap items-end justify-end gap-2.5 border-b border-rule px-5 py-3"
      >
        <input type="hidden" name="view" value="sourcing" />
        <label className="relative">
          <span className="sr-only">Search candidate</span>
          <Icon name="search" size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            name="candidate"
            defaultValue={filters.q}
            placeholder="Search candidate..."
            className={field + " w-[190px] pl-9"}
          />
        </label>
        <label className="flex items-center gap-2">
          <span className="t-small text-ink-3">Status:</span>
          <select name="sourcingStatus" defaultValue={filters.status} className={field}>
            <option value="potential">Potential</option>
            <option value="all">All</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className="t-small text-ink-3">Reach-out:</span>
          <select name="reachOut" defaultValue={filters.reachOut} className={field}>
            <option value="all">All</option>
            <option value="active">Reminder active</option>
            <option value="overdue">Overdue</option>
            <option value="none">No reminder</option>
          </select>
        </label>
        <button
          type="submit"
          className="h-9 rounded-full border border-rule bg-surface px-4 text-[13px] font-medium text-ink transition-colors hover:bg-sunk"
        >
          Filter
        </button>
      </form>

      {rows.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon="user"
            title={hasFilters ? "No candidates match these filters" : "No potential candidates yet"}
          >
            {hasFilters
              ? "Change the search or filters and try again."
              : "Candidates in the Internal Hiring pipeline will appear here."}
          </EmptyState>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule bg-sunk/60 text-[12px] font-medium text-ink-2">
                <th scope="col" className="w-14 py-3 pl-5 pr-3">No.</th>
                <th scope="col" className="px-3 py-3">Name</th>
                <th scope="col" className="px-3 py-3">Skill / Area</th>
                <th scope="col" className="px-3 py-3">Potential For</th>
                <th scope="col" className="px-3 py-3">Reach Out On</th>
                <th scope="col" className="px-3 py-3">Reminder</th>
                <th scope="col" className="px-3 py-3">Owner</th>
                <th scope="col" className="py-3 pl-3 pr-5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule text-[13px]">
              {rows.map((row, index) => (
                <tr key={row.id} className="transition-colors hover:bg-sunk/40">
                  <td className="py-3.5 pl-5 pr-3 text-ink-2">{String(index + 1).padStart(2, "0")}</td>
                  <td className="px-3 py-3.5 whitespace-nowrap font-medium text-ink">{row.name}</td>
                  <td className="px-3 py-3.5 whitespace-nowrap text-ink-2">{row.skillArea || "—"}</td>
                  <td className="px-3 py-3.5 whitespace-nowrap text-ink-2">{row.potentialFor}</td>
                  <td className="px-3 py-3.5 whitespace-nowrap text-ink-2">
                    {row.reachOutOn ? new Date(row.reachOutOn).toLocaleDateString() : "Not set"}
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap">
                    {row.reminder === "none" ? (
                      <span className="text-ink-3">Not set</span>
                    ) : (
                      <span
                        className={
                          "inline-flex items-center rounded-full px-3 py-1 text-[12px] font-medium " +
                          (row.reminder === "overdue" ? "bg-bg-danger text-danger" : "bg-bg-ok text-success")
                        }
                      >
                        {row.reminder === "overdue" ? "Overdue" : "Active"}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap text-ink-2">{row.owner || "Unassigned"}</td>
                  <td className="py-3.5 pl-3 pr-5 whitespace-nowrap text-ink-2">{row.notes || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
