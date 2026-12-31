import Link from "next/link";

import Icon from "@/app/Icon";
import { createTaskAction } from "@/app/actions/tasks";
import { TaskFiles } from "@/app/(home)/TaskFiles";
import { DeleteTaskFields, DeleteTaskForm } from "@/app/(home)/DeleteTask";
import { StatusSelect } from "@/app/(home)/StatusSelect";
import { ByLeadBadge } from "@/app/(home)/parts";
import TaskPlacementFields from "@/app/ui/TaskPlacementFields";
import { saveDayPlanAction, submitDayPlanAction, submitEodSummaryAction } from "@/app/actions/dailyPlans";
import { Card, EmptyState, panelInput, pillGhost, pillPrimary } from "@/app/ui/figma";
import Panel from "@/app/ui/Panel";
import { PanelBack, PanelMsg } from "@/app/ui/PanelBack";
import type { OpsDayPlan, OpsMember, OpsTask } from "@/data/types";
import { computePlanPerformance, PLAN_STATE_LABEL } from "@/lib/dailyPlans";
import { clockOf, dueLabel } from "@/lib/myWorkView";
import { addedByLead, problemDeletingTask } from "@/lib/taskAccess";
import { statusOf } from "@/lib/taskPlacement";

const STATE_TONE: Record<OpsDayPlan["state"], string> = {
  draft: "bg-sunk text-ink-2",
  submitted: "bg-warn/15 text-warn",
  approved: "bg-brand/15 text-brand",
  revision_required: "bg-danger/12 text-danger",
};

/**
 * Ops Person's "Plan the Day" + "End of Day" workspace (14 Dec, P3).
 * Never duplicates tasks: stores ordered task references in `opsDayPlans`.
 */
export function DayPlanView({
  date,
  plan,
  availableTasks,
  nextDate,
  nextPlan,
  backHref = "/?view=plan",
  ownDay = false,
  followUpsCount,
  eodCounts,
  addHref,
  adding = false,
  member,
  members,
}: {
  date: string;
  plan: OpsDayPlan | null;
  availableTasks: OpsTask[];
  nextDate: string;
  nextPlan: OpsDayPlan | null;
  backHref?: string;
  /** A Lead planning their own day: no approval and no review (owner, 15 Dec). */
  ownDay?: boolean;
  followUpsCount: number;
  eodCounts?: { completed: number; pending: number; carried: number; followUps: number };
  /** Opens the add-a-task popup (`?panel=plan-task`). */
  addHref: string;
  adding?: boolean;
  member: OpsMember;
  members: OpsMember[];
}) {
  const planByTask = new Map((plan?.items ?? []).map((i) => [i.taskId, i]));
  const perf = computePlanPerformance(plan, availableTasks);
  const state = plan?.state ?? "draft";
  // A finished task stays in the plan it was part of, so sending changes again does not drop it.
  const listed = availableTasks.filter((t) => t.scope !== "personal" && (t.state === "open" || (t.state === "done" && planByTask.has(t.id))));
  const includedTasks = listed.filter((t) => planByTask.has(t.id));
  const plannedTasks = includedTasks.filter((t) => planByTask.get(t.id)?.planned);
  const unplannedTasks = listed.filter((t) => !planByTask.has(t.id));
  const summaryTasks = ownDay ? plannedTasks : listed;
  const doneCount = summaryTasks.filter((t) => t.state === "done").length;
  const openCount = summaryTasks.filter((t) => t.state === "open").length;
  const overdueCount = summaryTasks.filter((t) => t.state === "open" && t.dueAt < Date.now()).length;
  const carriedCount = summaryTasks.filter((t) => Boolean(t.carriedFromDate)).length;
  const plannedCount = ownDay
    ? plan?.items.filter((item) => item.planned).length ?? 0
    : plan?.items.length ?? 0;
  const availableCount = listed.filter((t) => t.state === "open" && !planByTask.has(t.id)).length;
  const estimatedMinutes = (plan?.items ?? []).reduce((total, item) => {
    const task = availableTasks.find((t) => t.id === item.taskId);
    return total + (item.estimatedMinutes ?? task?.estimatedMinutes ?? 0);
  }, 0);
  const estimatedTime = estimatedMinutes > 0
    ? `Est. ${Math.floor(estimatedMinutes / 60)}h ${String(estimatedMinutes % 60).padStart(2, "0")}m`
    : "Est. —";
  const renderDetailedTask = (t: OpsTask) => {
    const item = planByTask.get(t.id);
    return (
      <div key={t.id} className="flex flex-col gap-2 p-3.5 md:flex-row md:flex-wrap md:items-center md:gap-4">
        <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            name="taskIds"
            value={t.id}
            defaultChecked={Boolean(item)}
            disabled={t.state === "done"}
            className="mt-1 size-4 accent-ink"
          />
          {t.state === "done" && <input type="hidden" name="taskIds" value={t.id} />}
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <Link href={"/tasks/" + t.id} className={"t-body-m hover:underline " + (t.state === "done" ? "line-through text-ink-3" : "text-ink")}>
                {t.title}
              </Link>
              {t.state === "done" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-bg-brand px-2.5 py-0.5 text-[11px] font-medium text-success">
                  ✓ Completed
                </span>
              )}
              <span className="rounded-full bg-sunk px-2 py-0.5 text-[11px] font-medium text-ink-2">
                {t.priority ?? "P3"}
              </span>
              {addedByLead(members, t) && <ByLeadBadge />}
              {item && !item.planned && (
                <span className="rounded-full bg-info/15 px-2 py-0.5 text-[11px] font-medium text-info">
                  Added mid-day
                </span>
              )}
              {t.carriedFromDate && (
                <span className="rounded-full bg-warn/15 px-2 py-0.5 text-[11px] font-medium text-warn">
                  Carried from {t.carriedFromDate}
                </span>
              )}
              {t.requiresApproval && (
                <span className="rounded-full bg-warn/15 px-2 py-0.5 text-[11px] font-medium text-warn">
                  Lead approval: {!t.approvalState || t.approvalState === "none" ? "needed" : t.approvalState.replace("_", " ")}
                </span>
              )}
            </span>
            <span className="t-small block text-ink-3">
              Due {dueLabel(t.dueAt)}
              {item?.expectedFinishAt ? ` · Expected finish ${clockOf(item.expectedFinishAt)}` : ""}
              {t.waitingOn ? ` · Waiting on: ${t.waitingOn}` : ""}
            </span>
          </span>
        </label>
        <div className="flex flex-wrap items-center gap-2 pl-7 md:pl-0">
          <input
            type="number"
            name={"ord_" + t.id}
            min={1}
            max={99}
            defaultValue={item?.order ?? ""}
            placeholder="#"
            aria-label="Order"
            title="Order in plan"
            className={panelInput + " !w-[58px]"}
          />
          <input
            type="number"
            name={"est_" + t.id}
            min={5}
            max={480}
            defaultValue={item?.estimatedMinutes ?? t.estimatedMinutes ?? ""}
            placeholder="Mins"
            aria-label="Estimated minutes"
            className={panelInput + " !w-[78px]"}
          />
          <input
            type="time"
            name={"fin_" + t.id}
            defaultValue={
              item?.expectedFinishAt
                ? new Date(item.expectedFinishAt + 5.5 * 3_600_000).toISOString().slice(11, 16)
                : ""
            }
            aria-label="Expected finish time"
            title="Expected finish time (Colombo)"
            className={panelInput + " !w-[116px]"}
          />
          <input
            type="text"
            name={"rem_" + t.id}
            defaultValue={item?.remarks ?? ""}
            placeholder="Remarks"
            aria-label="Plan remarks"
            className={panelInput + " !w-[160px]"}
          />
        </div>
        <div className="flex w-full flex-col gap-2 pl-7">
          <div className="flex flex-wrap items-center gap-2">
            {t.state === "done" ? (
              <span className="t-small inline-flex items-center gap-1.5 rounded-full bg-bg-brand px-3 py-1 font-medium text-success">
                ✓ Completed{t.outcome ? ` · ${t.outcome}` : ""}
              </span>
            ) : (
              <>
                <StatusSelect taskId={t.id} status={statusOf(t)} />
                <Link
                  href={"/tasks/" + t.id}
                  className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full border border-success/25 bg-bg-brand px-2.5 py-1 text-[11.5px] font-medium leading-4 text-success transition-colors hover:brightness-95"
                >
                  Done
                </Link>
              </>
            )}
            {!problemDeletingTask(member, t) && <DeleteTaskFields taskId={t.id} />}
          </div>
          {t.instructions && <p className="t-small whitespace-pre-wrap text-ink-2">{t.instructions}</p>}
          <TaskFiles taskId={t.id} />
        </div>
      </div>
    );
  };
  const eodCompleted = eodCounts ? eodCounts.completed : doneCount;
  const eodPending = eodCounts ? eodCounts.pending : openCount;
  const eodCarried = eodCounts ? eodCounts.carried : carriedCount;
  const eodFollowUps = eodCounts ? eodCounts.followUps : followUpsCount;
  const eodMetrics = [
    { label: "Completed", count: eodCompleted, tone: "bg-bg-brand text-brand" },
    { label: "Pending", count: eodPending, tone: "bg-warn-soft text-warn" },
    { label: "Carried", count: eodCarried, tone: "bg-violet-soft text-violet" },
    { label: "Follow-ups", count: eodFollowUps, tone: "bg-info-soft text-info" },
  ];
  return (
    <div className="flex flex-col gap-5">
      {state === "submitted" && !ownDay && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-warn/25 bg-warn-soft/60 px-5 py-3.5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-surface text-warn shadow-xs">
              <Icon name="clock" size={14} />
            </span>
            <div>
              <p className="text-[13.5px] font-medium text-warn">Sent to your Ops Lead · Waiting for approval</p>
              <p className="text-[12px] text-ink-2">You can continue ordinary tasks while waiting. Any task added after approval is tagged &lsquo;Added mid-day&rsquo;.</p>
            </div>
          </div>
          {plan && plan.items.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="shrink-0 rounded-full bg-surface px-3.5 py-1 text-[12px] font-medium text-ink shadow-xs tabular-nums">
                Planned: {perf.plannedCompleted}/{perf.plannedTotal}{perf.planCompletionPct !== null ? ` (${perf.planCompletionPct}%)` : ""}
              </span>
              {perf.addedTotal > 0 && (
                <span className="shrink-0 rounded-full bg-surface px-3.5 py-1 text-[12px] font-medium text-info shadow-xs tabular-nums">
                  Added mid-day: {perf.addedCompleted}/{perf.addedTotal}
                </span>
              )}
            </div>
          )}
        </div>
      )}
      {state === "approved" && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-success/25 bg-bg-brand px-5 py-3.5 text-success">
          <div>
            <p className="t-body-m">{ownDay ? "Your day is started. Work through it now." : "Your plan is approved. Work through it now."}</p>
            <p className="t-small text-ink-2">Open a task to do it and mark it done. Anything you add from here is marked &ldquo;Added mid-day&rdquo;.</p>
          </div>
          {plan && plan.items.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="shrink-0 rounded-full bg-surface px-3.5 py-1 text-[12px] font-medium text-ink shadow-xs tabular-nums">
                Planned: {perf.plannedCompleted}/{perf.plannedTotal}{perf.planCompletionPct !== null ? ` (${perf.planCompletionPct}%)` : ""}
              </span>
              {perf.addedTotal > 0 && (
                <span className="shrink-0 rounded-full bg-surface px-3.5 py-1 text-[12px] font-medium text-info shadow-xs tabular-nums">
                  Added mid-day: {perf.addedCompleted}/{perf.addedTotal}
                </span>
              )}
            </div>
          )}
        </div>
      )}
      {/* Strictly 2 direct grid children so End-of-Day Summary ALWAYS stays side-by-side beside Plan the Day. */}
      <div className={"grid gap-5 " + (ownDay ? "items-stretch " : "items-start ") + "pg-lg:grid-cols-[minmax(0,1fr)_360px] pg-xl:grid-cols-[minmax(0,1fr)_400px]"}>
      <Card
        title={`Today's Planned Tasks · ${plannedCount} ${plannedCount === 1 ? "task" : "tasks"}`}
        sub={!ownDay && availableCount > 0 ? `${availableCount} other open tasks are available to add to your plan.` : undefined}
        right={
          <span className="shrink-0 rounded-full bg-sunk px-3 py-1 text-[12px] font-medium text-ink-2 tabular-nums">
            {estimatedTime}
          </span>
        }
      >

        {plan?.reviewComment && (
          <div
            className={
              "rounded-[14px] px-4 py-3 text-[13px] " +
              (state === "revision_required" ? "bg-danger/10 text-danger" : "bg-sunk text-ink")
            }
          >
            <p className="font-medium">
              {state === "revision_required" ? "Ops Lead requested a revision:" : "Ops Lead comment:"}
            </p>
            <p className="mt-0.5">{plan.reviewComment}</p>
            {state === "revision_required" && (
              <p className="mt-1 text-[12px] opacity-80">
                You can continue ordinary tasks while updating and resubmitting your plan.
              </p>
            )}
          </div>
        )}

        {plan && plan.items.length > 0 && state !== "submitted" && state !== "approved" && (
          <div className="flex flex-wrap gap-3 text-[12px] text-ink-3">
            <span>
              Planned: <strong className="text-ink">{perf.plannedCompleted}/{perf.plannedTotal}</strong>
              {perf.planCompletionPct !== null ? ` (${perf.planCompletionPct}%)` : ""}
            </span>
            {perf.addedTotal > 0 && (
              <span>
                Added mid-day: <strong className="text-ink">{perf.addedCompleted}/{perf.addedTotal}</strong>
              </span>
            )}
          </div>
        )}

        {ownDay ? (
          <form action={submitDayPlanAction} className="flex flex-1 flex-col gap-3">
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="back" value={backHref} />
            <div className="flex flex-1 flex-col divide-y divide-rule rounded-[16px] border border-rule">
              {includedTasks.length === 0 ? (
                <div className="p-5 text-center">
                  <p className="text-[13px] font-medium text-ink">No tasks are on your plan yet.</p>
                  <p className="t-small mt-1 text-ink-2">Choose an open task below or add a new task to get started.</p>
                </div>
              ) : includedTasks.map((t) => {
                const item = planByTask.get(t.id);
                const minutes = item?.estimatedMinutes ?? t.estimatedMinutes;
                return (
                  <div key={t.id} className="flex flex-col gap-2 px-3.5 py-3 md:flex-row md:items-center md:gap-3">
                    <span
                      aria-label={t.state === "done" ? "Completed" : "Not completed"}
                      className={"flex size-[18px] shrink-0 items-center justify-center rounded-full " + (t.state === "done" ? "bg-brand text-white" : "border border-card-line bg-surface")}
                    >
                      {t.state === "done" && <Icon name="check" size={11} />}
                    </span>
                    <div className="flex w-fit shrink-0 flex-col items-center rounded-[9px] bg-sunk px-2.5 py-1 text-center">
                      <span className="text-[11px] font-medium leading-[15px] text-ink">
                        {item?.expectedFinishAt ? clockOf(item.expectedFinishAt) : "—"}
                      </span>
                      <span className="text-[10px] leading-[13px] text-ink-3">
                        #{item?.order ?? "–"}{minutes ? ` · ${minutes}m` : ""}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={"/tasks/" + t.id} className="text-[13px] font-medium text-ink hover:underline">
                          {t.title}
                        </Link>
                        <span className={"rounded-full px-2 py-0.5 text-[10px] font-medium " + (t.priority === "P1" ? "bg-danger-soft text-danger" : t.priority === "P2" ? "bg-warn/15 text-warn" : "bg-sunk text-ink-2")}>
                          {t.priority ?? "P3"}
                        </span>
                        {addedByLead(members, t) && <ByLeadBadge />}
                        {item && !item.planned && (
                          <span className="rounded-full bg-info/15 px-2 py-0.5 text-[10px] font-medium text-info">Added mid-day</span>
                        )}
                        {t.carriedFromDate && (
                          <span className="rounded-full bg-warn/15 px-2 py-0.5 text-[10px] font-medium text-warn">
                            Carried from {t.carriedFromDate}
                          </span>
                        )}
                        {t.requiresApproval && (
                          <span className="rounded-full bg-warn/15 px-2 py-0.5 text-[10px] font-medium text-warn">Lead approval</span>
                        )}
                      </div>
                      <p className="t-small mt-0.5 text-ink-2">
                        {item?.remarks || (t.waitingOn ? `Waiting on: ${t.waitingOn}` : `Due ${dueLabel(t.dueAt)}`)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 pl-[30px] md:pl-0">
                      <StatusSelect taskId={t.id} status={statusOf(t)} withDot />
                    </div>
                    <details className="pl-[30px] md:pl-0">
                      <summary title="Edit plan details" aria-label="Edit plan details" className="flex size-7 cursor-pointer list-none items-center justify-center rounded-full text-ink-3 hover:bg-sunk [&::-webkit-details-marker]:hidden">
                        <Icon name="more" size={15} />
                      </summary>
                      <div className="mt-2 flex flex-wrap items-center gap-2 rounded-[12px] bg-sunk/60 p-3">
                        <label className="flex items-center gap-2 text-[11px] text-ink-2">
                          <input type="checkbox" name="taskIds" value={t.id} defaultChecked className="size-3.5 accent-ink" />
                          Keep in my plan
                        </label>
                        <input type="number" name={"ord_" + t.id} min={1} max={99} defaultValue={item?.order ?? ""} placeholder="#" aria-label="Order" title="Order in plan" className={panelInput + " !w-[58px]"} />
                        <input type="number" name={"est_" + t.id} min={5} max={480} defaultValue={item?.estimatedMinutes ?? t.estimatedMinutes ?? ""} placeholder="Mins" aria-label="Estimated minutes" className={panelInput + " !w-[78px]"} />
                        <input
                          type="time"
                          name={"fin_" + t.id}
                          defaultValue={item?.expectedFinishAt ? new Date(item.expectedFinishAt + 5.5 * 3_600_000).toISOString().slice(11, 16) : ""}
                          aria-label="Expected finish time"
                          title="Expected finish time (Colombo)"
                          className={panelInput + " !w-[116px]"}
                        />
                        <input type="text" name={"rem_" + t.id} defaultValue={item?.remarks ?? ""} placeholder="Remarks" aria-label="Plan remarks" className={panelInput + " !w-[160px]"} />
                        {!problemDeletingTask(member, t) && <DeleteTaskFields taskId={t.id} />}
                        {t.instructions && <p className="t-small w-full whitespace-pre-wrap text-ink-2">{t.instructions}</p>}
                        <TaskFiles taskId={t.id} />
                      </div>
                    </details>
                  </div>
                );
              })}
            </div>
            {unplannedTasks.length > 0 && (
              <details className="rounded-[14px] border border-rule bg-surface">
                <summary className="cursor-pointer px-4 py-3 text-[12px] font-medium text-ink-2">
                  Add an existing task to your plan · {unplannedTasks.length} available
                </summary>
                <div className="flex flex-col divide-y divide-rule border-t border-rule">
                  {unplannedTasks.map(renderDetailedTask)}
                </div>
              </details>
            )}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button type="submit" className="inline-flex cursor-pointer items-center justify-center rounded-full bg-brand px-5 py-2.5 text-[13px] font-medium text-white transition hover:bg-brand-strong">
                {state === "approved" ? "Update my day" : "Start my day"}
              </button>
              <button type="submit" formAction={saveDayPlanAction} className="inline-flex cursor-pointer items-center justify-center rounded-full border border-card-line bg-surface px-4 py-2.5 text-[13px] font-medium text-ink transition hover:bg-sunk">
                Save draft
              </button>
            </div>
          </form>
        ) : listed.length === 0 ? (
          <EmptyState icon="check" title="No open team tasks to plan.">
            Add your first task with the button above, or wait for one from your Ops Lead.
          </EmptyState>
        ) : (
          <form action={submitDayPlanAction} className="flex flex-col gap-3">
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="back" value={backHref} />

            <div className="flex flex-col divide-y divide-rule rounded-[16px] border border-rule">
              {listed.map(renderDetailedTask)}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button type="submit" className="inline-flex cursor-pointer items-center justify-center rounded-full bg-brand px-5 py-2.5 text-[13px] font-medium text-white transition hover:bg-brand-strong">
                {ownDay ? (state === "approved" ? "Update my day" : "Start my day") : state === "approved" ? "Send changes for approval again" : state === "revision_required" ? "Resubmit plan to Ops Lead" : "Submit plan to Ops Lead"}
              </button>
              <button type="submit" formAction={saveDayPlanAction} className="inline-flex cursor-pointer items-center justify-center rounded-full border border-card-line bg-surface px-4 py-2.5 text-[13px] font-medium text-ink transition hover:bg-sunk">
                Save draft
              </button>
            </div>
          </form>
        )}

      </Card>

      {/* End of Day Handover & Auto-Carry-Forward (Figma OPS 04 / LEAD 05 right rail) */}
      <Card
        title={ownDay ? "End of Day Summary" : "End-of-Day Summary for Lead"}
        sub={`Auto-carries unfinished tasks to ${nextDate}`}
        right={
          <span className={"rounded-full px-3 py-1 text-[12px] font-medium " + (plan?.eod ? "bg-brand/15 text-brand" : "bg-sunk text-ink-2")}>
            {plan?.eod ? "Submitted" : "Draft"}
          </span>
        }
      >
        <div className="grid grid-cols-4 gap-2">
          {eodMetrics.map((metric) => (
            <div key={metric.label} className={"flex flex-col items-center rounded-[12px] px-2 py-2.5 text-center " + metric.tone}>
              <span className="text-[18px] font-semibold leading-tight tabular-nums">{String(metric.count).padStart(2, "0")}</span>
              <span className="text-[11px] font-medium opacity-80">{metric.label}</span>
            </div>
          ))}
        </div>
        <form action={submitEodSummaryAction} className="flex flex-col gap-3">
          <input type="hidden" name="date" value={date} />
          <input type="hidden" name="back" value={backHref} />
          <label className="flex flex-col gap-1">
            <span className="t-small text-ink-3">{ownDay ? "Blockers (optional)" : "Blockers / Issues for Lead"}</span>
            <textarea
              name="blockers"
              rows={2}
              defaultValue={plan?.eod?.blockers ?? ""}
              placeholder="Waiting on client sign-off or missing JD details..."
              className={panelInput + " resize-none"}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="t-small text-ink-3">{ownDay ? "End-of-day remarks" : "End-of-Day Remarks"}</span>
            <textarea
              name="remarks"
              rows={2}
              defaultValue={plan?.eod?.remarks ?? ""}
              placeholder="Key progress, decisions made, and handover notes..."
              className={panelInput + " resize-none"}
            />
          </label>
          <div className="rounded-[12px] border border-info/20 bg-info-soft/50 px-3.5 py-2.5">
            <p className="text-[12px] font-medium text-info">Next working day · {nextDate}</p>
            <p className="t-small mt-0.5 text-ink-2">
              {nextPlan && nextPlan.items.length > 0
                ? `Draft already holds ${nextPlan.items.length} carried-forward task(s) with original deadlines preserved.`
                : "Unfinished tasks carry automatically into tomorrow's draft with original deadlines preserved."}
            </p>
          </div>
          <button type="submit" className="inline-flex w-full cursor-pointer items-center justify-center rounded-full bg-brand px-5 py-2.5 text-[13px] font-medium text-white transition hover:bg-brand-strong">
            {plan?.eod ? "Update & send again ›" : ownDay ? "Finish day & carry forward ›" : "Send End-of-Day Summary to Lead ›"}
          </button>
        </form>
      </Card>
      </div>

      {/* Hidden delete forms & modal sit outside the 2-column grid so they never push End-of-Day Summary down. */}
      {listed.filter((t) => !problemDeletingTask(member, t)).map((t) => (
        <DeleteTaskForm key={t.id} taskId={t.id} back={backHref} />
      ))}

      {adding && (
        <Panel title="Add a task to this plan" sub={date} closeHref={backHref} centred>
          <PanelMsg />
          <form action={createTaskAction} className="flex flex-col gap-3">
            <PanelBack id="plan-task" done={backHref} />
            <input type="hidden" name="planDate" value={date} />
            <input type="hidden" name="scope" value="team" />
            <label className="flex flex-col gap-1">
              <span className="t-small text-ink-3">Task</span>
              <input name="title" required minLength={2} className={panelInput} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="t-small text-ink-3">What you are going to do (paste any message here)</span>
              <textarea name="instructions" rows={3} className={panelInput} />
            </label>
            <TaskPlacementFields inputClass={panelInput} />
            <div className="grid gap-3 md:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="t-small text-ink-3">Priority</span>
                <select name="priority" defaultValue="P3" className={panelInput}>
                  <option value="P1">P1 · Urgent</option>
                  <option value="P2">P2 · High</option>
                  <option value="P3">P3 · Normal</option>
                  <option value="P4">P4 · Low</option>
                  <option value="P5">P5 · Later</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="t-small text-ink-3">Expected Mins</span>
                <input type="number" name="estimatedMinutes" min={5} max={480} className={panelInput} />
              </label>
            </div>
            <label className="flex flex-col gap-1">
              <span className="t-small text-ink-3">Screenshots, saved emails (.eml, .msg) or documents. 25 MB at most.</span>
              <input type="file" name="files" multiple accept=".pdf,.doc,.docx,.xlsx,.csv,.png,.jpg,.jpeg,.webp,.eml,.msg" className="t-small" />
            </label>
            <button type="submit" className={pillPrimary + " self-start"}>Add task</button>
          </form>
        </Panel>
      )}
    </div>
  );
}
