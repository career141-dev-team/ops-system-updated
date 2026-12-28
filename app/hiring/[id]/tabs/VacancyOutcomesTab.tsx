import Link from "next/link";

import { Card, EmptyState } from "@/app/ui/figma";
import { REJECT_KIND_LABEL, STAGE_ACTION, rejectedByKind, type Vacancy } from "@/lib/hiring";
import { STAGE_LABEL } from "@/lib/hiringTable";
import { panelHref } from "@/lib/panel";

/**
 * Per-vacancy Outcomes tab (28 Dec).
 * Groups hired, non-responsive, not interested, declined, screening rejects, and final rejects.
 */
export default function VacancyOutcomesTab({
  vacancy,
  path,
  sp,
  mayManage,
}: {
  vacancy: Vacancy;
  path: string;
  sp: Record<string, string | string[] | undefined>;
  mayManage: boolean;
}) {
  const rejected = rejectedByKind(vacancy.applicants);
  const groups = (["hired", "non_responsive", "not_interested", "declined"] as const).map((st) => ({
    st,
    list: vacancy.applicants.filter((a) => a.stage === st),
  }));
  const any = groups.some((g) => g.list.length > 0) || rejected.screening.length > 0 || rejected.final.length > 0;

  if (!any) {
    return (
      <Card>
        <EmptyState icon="check" title="No outcomes yet">
          Hired, non-responsive, not interested, declined, and rejected candidates for this vacancy will appear here.
        </EmptyState>
      </Card>
    );
  }

  return (
    <Card title="Outcomes" sub="Hired, non-responsive, not interested, declined, or rejected.">
      {groups.map(({ st, list }) =>
        list.length === 0 ? null : (
          <div key={st} className="flex flex-col gap-2">
            <p className="t-micro text-ink-3">
              {(STAGE_LABEL[st] ?? st).toUpperCase()} · {list.length}
            </p>
            <ul className="flex flex-col divide-y divide-rule">
              {list.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <Link href={panelHref(path, sp, "details", a.id)} scroll={false} className="t-body-m hover:text-brand hover:underline">
                      {a.name}
                    </Link>
                    <p className="t-small text-ink-3">{a.notInterestedReason || a.rejectReason || a.detail}</p>
                  </div>
                  {STAGE_ACTION[a.stage] && mayManage && (
                    <Link
                      href={panelHref(path, sp, STAGE_ACTION[a.stage]!.panel, a.id)}
                      scroll={false}
                      aria-label={"Call " + a.name}
                      className="t-label rounded-full bg-ink px-3 py-[6px] text-ink-inverse"
                    >
                      {STAGE_ACTION[a.stage]!.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ),
      )}

      {(["screening", "final"] as const).map((kind) =>
        rejected[kind].length === 0 ? null : (
          <div key={kind} className="flex flex-col gap-2">
            <p className="t-micro text-ink-3">
              {REJECT_KIND_LABEL[kind].toUpperCase()} · {rejected[kind].length}
            </p>
            <ul className="flex flex-col divide-y divide-rule">
              {rejected[kind].map((a) => (
                <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                  <Link href={panelHref(path, sp, "details", a.id)} scroll={false} className="t-body-m hover:text-brand hover:underline">
                    {a.name}
                  </Link>
                  <span className="t-small text-ink-3">{a.rejectReason || a.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        ),
      )}
    </Card>
  );
}
