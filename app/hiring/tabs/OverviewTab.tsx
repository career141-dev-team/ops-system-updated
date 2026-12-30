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

  const kpiCards: { label: string; line: string; value: number; icon: Parameters<typeof Icon>[0]["name"]; tint: string; ink: string; href: string }[] = [
    { label: "Open Vacancies", line: "Roles open now", value: kpis.openVacancies, icon: "briefcase", tint: "bg-followup-soft", ink: "text-followup", href: "/hiring?tab=vacancies&status=open" },
    { label: "Total Candidates", line: "In the hiring pipeline", value: kpis.totalCandidates, icon: "user", tint: "bg-sunk", ink: "text-ink", href: "/hiring?tab=candidates" },
    { label: "Follow-ups Due", line: "Candidate follow-ups due", value: kpis.followUpsDue, icon: "calendar", tint: "bg-warn-soft", ink: "text-warn", href: "/hiring?tab=candidates&focus=followup" },
    { label: "Reach-outs Scheduled", line: "Candidate contacts planned", value: kpis.reachOutsScheduled, icon: "phone", tint: "bg-info-soft", ink: "text-info", href: "/hiring?tab=candidates&focus=reachout" },
    { label: "Overdue", line: "Past their due date", value: kpis.overdue, icon: "alert", tint: "bg-danger-soft", ink: "text-danger", href: "/hiring?tab=candidates&focus=overdue" },
    { label: "Hires (This Year)", line: "Candidates hired this year", value: kpis.hiresThisYear, icon: "check", tint: "bg-bg-brand", ink: "text-success", href: "/hiring?tab=offers&bucket=hires" },
  ];

  const funnelHref = (key: string): string => {
    if (key === "screening") return "/hiring?tab=candidates&focus=reachout";
    if (key === "interview") return "/hiring?tab=interviews";
    if (key === "shortlisted") return "/hiring?tab=candidates&stage=shortlisted";
    if (key === "offer") return "/hiring?tab=offers&bucket=offers";
    if (key === "hired") return "/hiring?tab=offers&bucket=hires";
    return "/hiring?tab=candidates";
  };

  const funnelTone = (tone: (typeof funnel)[number]["tone"]) => {
    if (tone === "accent") return "bg-brand-soft text-brand border-brand/20";
    if (tone === "brand") return "bg-brand-tint text-brand border-rule";
    if (tone === "info") return "bg-info-soft text-info border-info/15";
    return "bg-sunk text-ink border-rule";
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 6-color metric dock, matching My Work */}
      <section className="grid grid-cols-2 divide-y divide-card-line rounded-[20px] border border-card-line bg-surface shadow-card sm:grid-cols-3 sm:divide-x pg-xl:grid-cols-6 pg-xl:divide-y-0">
        {kpiCards.map((k) => (
          <Link
            key={k.label}
            href={k.href}
            className="flex flex-col gap-[6px] px-[18px] py-[18px] transition-colors first:rounded-tl-[20px] last:rounded-br-[20px] hover:bg-sunk/60"
          >
            <span className="flex items-center gap-3">
              <span className={"flex size-[34px] shrink-0 items-center justify-center rounded-[10px] " + k.tint}>
                <Icon name={k.icon} size={16} className={k.ink} />
              </span>
              <span className={"text-[30px] font-light leading-[34px] tabular-nums " + k.ink}>{String(k.value).padStart(2, "0")}</span>
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-[13px] font-medium leading-[18px] text-ink">{k.label}</span>
              <span className="text-[11px] font-normal leading-[15px] text-ink-2">{k.line}</span>
            </span>
          </Link>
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
              <Link
                href={funnelHref(step.key)}
                className={"flex min-w-[116px] flex-1 flex-col items-center justify-center rounded-[14px] border px-3 py-3 text-center transition-all hover:border-brand/40 hover:shadow-bar " + funnelTone(step.tone)}
              >
                <span className="text-[20px] font-normal leading-6 tabular-nums">{step.count}</span>
                <span className="t-micro mt-0.5 text-ink-2" style={{ fontWeight: 400 }}>{step.label}</span>
              </Link>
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
