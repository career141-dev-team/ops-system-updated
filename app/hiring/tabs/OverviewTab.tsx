import Link from "next/link";

import Icon from "@/app/Icon";
import { Card } from "@/app/ui/figma";
import type { HiringView } from "@/lib/hiring";
import { activeVacancyRows, overviewFunnel, overviewKpis, todaysFocus } from "@/lib/hiringOverview";

/**
 * Overview tab (Landing / Summary) — redesigned 28 Dec.
 * Shows the 6 KPI cards, 6-step Hiring Pipeline funnel, Active Vacancies table, and Today's Focus checklist.
 */
export default function OverviewTab({
  view,
  members,
  now,
}: {
  view: HiringView;
  members: { id: string; name: string }[];
  now: number;
}) {
  const kpis = overviewKpis(view, now);
  const funnel = overviewFunnel(view);
  const activeRows = activeVacancyRows(view, members);
  const focus = todaysFocus(view, now);

  const kpiCards: { label: string; value: number; icon: Parameters<typeof Icon>[0]["name"]; box: string; tone: string }[] = [
    { label: "Open Vacancies", value: kpis.openVacancies, icon: "briefcase", box: "bg-brand-tint border-brand-soft", tone: "text-brand" },
    { label: "Total Candidates", value: kpis.totalCandidates, icon: "user", box: "bg-sunk border-rule", tone: "text-ink" },
    { label: "Follow-ups Due", value: kpis.followUpsDue, icon: "calendar", box: "bg-warn-soft border-warn-soft", tone: "text-warn" },
    { label: "Reach-outs Scheduled", value: kpis.reachOutsScheduled, icon: "phone", box: "bg-info-soft border-info-soft", tone: "text-info" },
    { label: "Overdue", value: kpis.overdue, icon: "alert", box: "bg-danger-soft border-danger-soft", tone: "text-danger" },
    { label: "Hires (This Year)", value: kpis.hiresThisYear, icon: "check", box: "bg-brand-soft border-brand-soft", tone: "text-brand" },
  ];

  const funnelTone = (tone: (typeof funnel)[number]["tone"]) => {
    if (tone === "accent") return "bg-brand-soft text-brand border-brand/20";
    if (tone === "brand") return "bg-brand-tint text-brand border-rule";
    if (tone === "info") return "bg-info-soft text-info border-info/15";
    return "bg-sunk text-ink border-rule";
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 6 KPI summary strip */}
      <section className="grid grid-cols-2 gap-3 pg-lg:grid-cols-3 pg-xl:grid-cols-6">
        {kpiCards.map((k) => (
          <div key={k.label} className={"flex items-center gap-3 rounded-[18px] border px-4 py-3.5 " + k.box}>
            <span className={"flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-surface/80 " + k.tone}>
              <Icon name={k.icon} size={18} />
            </span>
            <div className="min-w-0">
              <p className={"text-[22px] font-semibold leading-7 tabular-nums " + k.tone}>{String(k.value).padStart(2, "0")}</p>
              <p className="t-micro truncate text-ink-2">{k.label}</p>
            </div>
          </div>
        ))}
      </section>

      {/* Hiring Pipeline funnel */}
      <Card className="gap-4 !p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon name="positions" size={16} />
            <h2 className="t-body-m font-semibold">Hiring Pipeline (All Vacancies)</h2>
          </div>
          <Link href="/hiring?tab=pipeline" className="t-small text-brand hover:underline">
            Open pipeline →
          </Link>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {funnel.map((step, i) => (
            <div key={step.key} className="flex shrink-0 items-center gap-2 pg-lg:min-w-0 pg-lg:flex-1">
              <div className={"flex min-w-[116px] flex-1 flex-col items-center justify-center rounded-[14px] border px-3 py-3 text-center " + funnelTone(step.tone)}>
                <span className="text-[20px] font-semibold leading-6 tabular-nums">{step.count}</span>
                <span className="t-micro mt-0.5 text-ink-2">{step.label}</span>
              </div>
              {i < funnel.length - 1 && (
                <span aria-hidden="true" className="text-ink-3">
                  →
                </span>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Bottom 2-column grid: Active Vacancies + Today's Focus */}
      <div className="grid grid-cols-1 items-start gap-5 pg-xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="gap-4 !p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Icon name="briefcase" size={16} />
              <h2 className="t-body-m font-semibold">Active Vacancies</h2>
            </div>
            <Link href="/hiring?tab=vacancies" className="t-small text-brand hover:underline">
              View all →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left">
              <thead>
                <tr className="border-b border-rule">
                  <th className="t-micro pb-2.5 pr-4 font-medium text-ink-3">Vacancy</th>
                  <th className="t-micro pb-2.5 pr-4 font-medium text-ink-3">Progress</th>
                  <th className="t-micro pb-2.5 pr-4 font-medium text-ink-3">Next Action</th>
                  <th className="t-micro pb-2.5 font-medium text-ink-3">Owner</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {activeRows.map((row) => (
                  <tr key={row.id} className="hover:bg-sunk/60">
                    <td className="py-3 pr-4">
                      <Link href={`/hiring/${row.id}`} className="t-body-m hover:text-brand hover:underline">
                        {row.title}
                      </Link>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3">
                        <span className="t-small w-7 tabular-nums text-ink-2">{row.applicantCount}</span>
                        <div className="h-2.5 w-28 overflow-hidden rounded-full bg-sunk">
                          <div className="h-full rounded-full bg-brand" style={{ width: `${row.progressPct}%` }} />
                        </div>
                      </div>
                    </td>
                    <td className="t-small py-3 pr-4 text-ink-2">{row.nextAction}</td>
                    <td className="t-small py-3 text-ink-2">{row.ownerName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="gap-3.5 !p-5">
          <div className="flex items-center gap-2">
            <Icon name="check" size={16} />
            <h2 className="t-body-m font-semibold">Today&apos;s Focus</h2>
          </div>
          {focus.length === 0 ? (
            <p className="t-small text-ink-3">All caught up — no follow-ups or interviews waiting right now.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {focus.map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    className="flex items-center gap-2.5 rounded-[12px] border border-rule bg-surface px-3 py-2.5 hover:bg-sunk"
                  >
                    <span className={"size-2 shrink-0 rounded-full " + (item.tone === "warn" ? "bg-warn" : item.tone === "info" ? "bg-info" : "bg-brand")} />
                    <span className="t-small flex-1 text-ink">{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
