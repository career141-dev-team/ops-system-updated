import Link from "next/link";

import { claimApplicant } from "@/app/actions";
import DragBoard from "@/app/ui/DragBoard";
import { Avatar, Card, EmptyState, pillSecondary } from "@/app/ui/figma";
import {
  STAGE_ACTION,
  hiringDragMoves,
  needsBooking,
  pipelineColumns,
  roundOf,
  sectionOfStage,
  type Applicant,
  type Vacancy,
} from "@/lib/hiring";
import { STAGE_LABEL } from "@/lib/hiringTable";
import { panelHref } from "@/lib/panel";

/**
 * Per-vacancy Pipeline tab (28 Dec).
 * Full-width draggable board with the 6 workflow stages (Call, Interview 1/2/3, Shortlisted, Offered)
 * and enriched candidate cards showing Rank 1–5, salary, notice, work mode, and stage actions.
 */
export default function VacancyPipelineTab({
  vacancy,
  path,
  sp,
  meId,
  mayManage,
  canCall,
  mineOnly,
  memberName,
}: {
  vacancy: Vacancy;
  path: string;
  sp: Record<string, string | string[] | undefined>;
  meId: string;
  mayManage: boolean;
  canCall: boolean;
  mineOnly: boolean;
  memberName: Map<string, string>;
}) {
  const shown = mineOnly
    ? vacancy.applicants.filter((a) => sectionOfStage(a.stage) !== "calling" || a.callerId === meId)
    : vacancy.applicants;
  const columns = pipelineColumns(shown);

  const renderCard = (a: Applicant) => {
    const act = needsBooking(a) ? { label: "Book interview " + roundOf(a), panel: "book-interview" as const } : STAGE_ACTION[a.stage];
    const caller = a.callerId ? (memberName.get(a.callerId) ?? "Ops") : null;
    const salaryText = a.expectedSalary || a.packageSaid;
    return (
      <div className="flex flex-col gap-2.5 rounded-[16px] border border-rule bg-surface p-3.5 shadow-bar">
        <div className="flex items-start gap-2.5">
          <Avatar name={a.name} size="32" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1.5">
              <Link href={panelHref(path, sp, "details", a.id)} scroll={false} className="t-body-m truncate hover:text-brand hover:underline">
                {a.name}
              </Link>
              {a.rank != null && (
                <span className="t-micro shrink-0 rounded-full bg-brand-soft px-1.5 py-0.5 tabular-nums text-brand">
                  {a.rank}/5
                </span>
              )}
            </div>
            <p className="t-small text-ink-3">
              {a.source} · {STAGE_LABEL[a.stage] ?? a.stage}
            </p>
          </div>
          {mayManage && (
            <details className="relative shrink-0">
              <summary
                aria-label={"More for " + a.name}
                className="flex size-7 cursor-pointer list-none items-center justify-center rounded-full text-ink-3 hover:bg-sunk [&::-webkit-details-marker]:hidden"
              >
                <span aria-hidden="true" className="text-[16px] leading-none">
                  &#8942;
                </span>
              </summary>
              <div className="absolute right-0 z-20 mt-1 flex w-40 flex-col rounded-[14px] border border-rule bg-surface p-1 shadow-float">
                <Link href={panelHref(path, sp, "details", a.id)} scroll={false} className="t-small rounded-[10px] px-3 py-2 hover:bg-sunk">
                  Details
                </Link>
                <Link href={panelHref(path, sp, "cv", a.id)} scroll={false} className="t-small rounded-[10px] px-3 py-2 hover:bg-sunk">
                  {a.cvFileId ? "Replace CV" : "Add CV"}
                </Link>
                <Link href={panelHref(path, sp, "reject", a.id)} scroll={false} className="t-small rounded-[10px] px-3 py-2 text-danger hover:bg-sunk">
                  Reject
                </Link>
              </div>
            </details>
          )}
        </div>

        {(a.workMode || a.english || a.phone) && (
          <div className="flex flex-wrap gap-1.5 text-[11px] text-ink-2">
            {a.workMode && <span className="rounded-full bg-sunk px-2 py-0.5">{a.workMode}</span>}
            {a.english && <span className="rounded-full bg-sunk px-2 py-0.5">Eng {a.english}</span>}
            {a.phone && <span className="truncate px-1 py-0.5 text-ink-3">{a.phone}</span>}
          </div>
        )}

        {(a.currentSalary || salaryText || a.availability) && (
          <p className="t-small text-ink-3">
            {[a.currentSalary ? `Curr: ${a.currentSalary}` : "", salaryText ? `Exp: ${salaryText}` : "", a.availability ? `Notice: ${a.availability}` : ""]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}

        <p className="t-small text-ink-3">{a.detail}</p>

        <div className="flex flex-wrap items-center gap-2">
          {sectionOfStage(a.stage) === "calling" && canCall && a.callerId !== meId && (
            <form action={claimApplicant}>
              <input type="hidden" name="applicantId" value={a.id} />
              <input type="hidden" name="vacancyId" value={vacancy.id} />
              <input type="hidden" name="back" value={`${path}?view=pipeline${mineOnly ? "&mine=1" : ""}`} />
              <button type="submit" className={pillSecondary + " !px-3 !py-[6px] !text-[12px]"}>
                {caller ? `Claim (${caller})` : "Claim"}
              </button>
            </form>
          )}
          {caller && a.callerId === meId && <span className="t-small text-brand">Claimed by you</span>}
          {act && (
            <Link href={panelHref(path, sp, act.panel, a.id)} scroll={false} className="t-label inline-flex w-fit rounded-full bg-ink px-3 py-[6px] text-ink-inverse">
              {act.label}
            </Link>
          )}
        </div>
      </div>
    );
  };

  if (vacancy.applicants.length === 0) {
    return (
      <Card title="Pipeline" sub="Call, Interview 1, 2 and 3, Shortlisted, and Offered.">
        <EmptyState icon="user" title="No applicants here">
          {vacancy.status === "on_hold" ? "This vacancy is on hold, so nothing moves." : "Nobody has applied yet."}
        </EmptyState>
      </Card>
    );
  }

  return (
    <Card title="Pipeline" sub="Drag cards forward to open the next step's form. Scroll sideways for all stages.">
      <DragBoard className="flex gap-3 overflow-x-auto pb-2" refusal="That card cannot move there. It moves forward only, and a later round is booked before its result.">
        {columns.map((col) => (
          <div key={col.key} data-column={col.key} className="flex w-[272px] shrink-0 flex-col gap-2.5 self-start rounded-[18px] bg-sunk p-2.5">
            <div className="flex items-center justify-between gap-2 px-1.5 pt-1">
              <span className="t-micro font-medium text-ink-2">{col.label.toUpperCase()}</span>
              <span className="t-label tabular-nums text-ink-3">{col.items.length}</span>
            </div>
            {col.items.length === 0 ? (
              <p className="t-small px-1.5 py-2 text-ink-3">Nobody here.</p>
            ) : (
              col.items.map((a) => {
                const moves = mayManage
                  ? Object.fromEntries(Object.entries(hiringDragMoves(a)).map(([to, panel]) => [to, panelHref(path, sp, panel, a.id)]))
                  : {};
                return (
                  <div key={a.id} draggable={mayManage} data-moves={JSON.stringify(moves)} className={mayManage ? "cursor-grab active:cursor-grabbing" : undefined}>
                    {renderCard(a)}
                  </div>
                );
              })
            )}
          </div>
        ))}
      </DragBoard>
    </Card>
  );
}
