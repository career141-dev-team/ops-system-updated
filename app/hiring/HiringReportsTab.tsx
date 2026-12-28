import Icon from "@/app/Icon";
import { Card, pillSecondary } from "@/app/ui/figma";
import {
  HIRING_REPORT_PERIODS,
  type HiringReport,
} from "@/lib/hiringReports";

const SOURCE_COLORS = ["#148443", "#42a765", "#8ecb9e", "#c8e5d0"];

function MetricCard({
  icon,
  value,
  label,
}: {
  icon: "user" | "calendar" | "check" | "briefcase" | "link" | "reports";
  value: string;
  label: string;
}) {
  return (
    <Card className="gap-2 !p-4">
      <div className="flex items-center gap-2 text-ink-3">
        <span className="flex size-8 items-center justify-center rounded-full bg-brand-soft text-brand">
          <Icon name={icon} size={16} />
        </span>
        <span className="t-small text-ink-2">{label}</span>
      </div>
      <p className="text-[25px] font-semibold leading-8 text-ink">{value}</p>
    </Card>
  );
}

function HiringTrend({ report }: { report: HiringReport }) {
  const width = 320;
  const left = 30;
  const right = 308;
  const top = 12;
  const bottom = 105;
  const max = Math.max(6, ...report.trend.map((point) => point.hires));
  const x = (index: number) =>
    report.trend.length < 2
      ? (left + right) / 2
      : left + (index / (report.trend.length - 1)) * (right - left);
  const y = (value: number) => bottom - (value / max) * (bottom - top);
  const points = report.trend.map((point, index) => `${x(index)},${y(point.hires)}`).join(" ");

  return (
    <Card className="gap-3 !p-5">
      <div>
        <h3 className="t-h2">Hiring Trend</h3>
        <p className="t-small text-ink-3">Hires by month</p>
      </div>
      <svg
        viewBox={`0 0 ${width} 140`}
        role="img"
        aria-label={`Monthly hires: ${report.trend.map((point) => `${point.label} ${point.hires}`).join(", ")}`}
        className="w-full"
      >
        {[0, 2, 4, 6].map((tick) => {
          const tickY = y(tick);
          return (
            <g key={tick}>
              <text x="4" y={tickY + 4} fill="#6b7280" fontSize="10">{tick}</text>
              <line x1={left} x2={right} y1={tickY} y2={tickY} stroke="#e5e7eb" strokeWidth="1" />
            </g>
          );
        })}
        {report.trend.length > 1 && (
          <polyline points={points} fill="none" stroke="#148443" strokeWidth="2.5" />
        )}
        {report.trend.map((point, index) => (
          <g key={point.key}>
            <circle cx={x(index)} cy={y(point.hires)} r="3.5" fill="#148443" />
            <text x={x(index)} y="132" textAnchor="middle" fill="#6b7280" fontSize="10">{point.label}</text>
          </g>
        ))}
      </svg>
    </Card>
  );
}

export default function HiringReportsTab({
  report,
}: {
  report: HiringReport;
}) {
  const totalSources = report.sources.reduce((sum, source) => sum + source.count, 0);
  let accumulated = 0;
  const gradient = totalSources
    ? report.sources.map((source, index) => {
        const start = accumulated;
        accumulated += (source.count / totalSources) * 100;
        return `${SOURCE_COLORS[index]} ${start}% ${accumulated}%`;
      }).join(", ")
    : "#e5e7eb 0% 100%";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-bold leading-7 tracking-[-0.02em] text-ink">
            Internal Hiring Reports
          </h2>
          <p className="t-small text-ink-3">
            Candidates added in this period; funnel shows their current stages.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form method="get" action="/hiring" className="flex items-center gap-2">
            <input type="hidden" name="view" value="reports" />
            <label className="flex items-center gap-2">
              <span className="sr-only">Report period</span>
              <select
                name="reportPeriod"
                defaultValue={report.period}
                className="h-9 rounded-full border border-rule bg-surface px-3 text-[13px] text-ink outline-none"
              >
                {HIRING_REPORT_PERIODS.map((period) => (
                  <option key={period.value} value={period.value}>{period.label}</option>
                ))}
              </select>
            </label>
            <button type="submit" className={pillSecondary}>Apply</button>
          </form>
          <a
            href={`/api/hiring/reports?period=${report.period}`}
            download
            className={pillSecondary}
          >
            <Icon name="file" size={15} />
            Export
          </a>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 pg-lg:grid-cols-3 pg-xl:grid-cols-6">
        <MetricCard icon="user" value={String(report.metrics.candidates)} label="Total Candidates" />
        <MetricCard icon="calendar" value={String(report.metrics.interviews)} label="Interviews" />
        <MetricCard icon="check" value={String(report.metrics.shortlisted)} label="Shortlisted" />
        <MetricCard icon="link" value={String(report.metrics.offers)} label="Offers" />
        <MetricCard icon="briefcase" value={String(report.metrics.hires)} label="Hires" />
        <MetricCard icon="reports" value={`${report.metrics.conversion}%`} label="Conversion (Interview → Hire)" />
      </div>

      <div className="grid gap-4 pg-lg:grid-cols-2 pg-xl:grid-cols-3">
        <Card className="gap-4 !p-5">
          <div>
            <h3 className="t-h2">Vacancy Pipeline</h3>
            <p className="t-small text-ink-3">Candidates who reached shortlist or beyond</p>
          </div>
          {report.vacancies.length ? (
            <ul className="flex flex-col gap-3">
              {report.vacancies.map((vacancy) => (
                <li key={vacancy.id} className="grid grid-cols-[minmax(0,1fr)_minmax(72px,1fr)_34px] items-center gap-3">
                  <span className="t-small truncate text-ink" title={vacancy.title}>{vacancy.title}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-sunk">
                    <span className="block h-full rounded-full bg-brand" style={{ width: `${vacancy.percentage}%` }} />
                  </span>
                  <span className="t-small text-right text-ink-2">{vacancy.percentage}%</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="t-small text-ink-3">No vacancies in this period.</p>
          )}
        </Card>

        <Card className="gap-4 !p-5">
          <div>
            <h3 className="t-h2">Candidate Sources</h3>
            <p className="t-small text-ink-3">Where candidates in this period came from</p>
          </div>
          <div className="flex items-center justify-center gap-6">
            <div
              aria-hidden="true"
              className="relative size-24 shrink-0 rounded-full"
              style={{ background: `conic-gradient(${gradient})` }}
            >
              <div className="absolute inset-[15%] rounded-full bg-surface" />
            </div>
            <ul className="flex flex-col gap-2">
              {report.sources.map((source, index) => (
                <li key={source.label} className="flex items-center gap-2">
                  <span className="size-2 rounded-full" style={{ backgroundColor: SOURCE_COLORS[index] }} />
                  <span className="t-small text-ink-2">{source.label}</span>
                  <span className="t-small ml-auto pl-2 font-medium text-ink">{source.percentage}%</span>
                </li>
              ))}
            </ul>
          </div>
        </Card>

        <HiringTrend report={report} />
      </div>
    </div>
  );
}
