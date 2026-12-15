import Link from "next/link";

import { createTaskAction } from "@/app/actions/tasks";
import { TaskFiles } from "@/app/(home)/TaskFiles";
import TaskPlacementFields from "@/app/ui/TaskPlacementFields";
import { saveDayPlanAction, submitDayPlanAction, submitEodSummaryAction } from "@/app/actions/dailyPlans";
import { finishTask } from "@/app/actions";
import { Card, EmptyState, panelInput, pillGhost, pillPrimary } from "@/app/ui/figma";
import type { OpsDayPlan, OpsTask } from "@/data/types";
import { computePlanPerformance, PLAN_STATE_LABEL } from "@/lib/dailyPlans";
import { dayShort } from "@/lib/myWorkView";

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
  tab = "plan",
  ownDay = false,
}: {
  date: string;
  plan: OpsDayPlan | null;
  availableTasks: OpsTask[];
  nextDate: string;
  nextPlan: OpsDayPlan | null;
  backHref?: string;
  /** Two tabs (owner, 15 Dec): plan the day, then work through it. */
  tab?: "plan" | "progress";
  /** A Lead planning their own day: no approval and no review (owner, 15 Dec). */
  ownDay?: boolean;
}) {
  const planByTask = new Map((plan?.items ?? []).map((i) => [i.taskId, i]));
  const perf = computePlanPerformance(plan, availableTasks);
  const state = plan?.state ?? "draft";
  const openTasks = availableTasks.filter((t) => t.state === "open" && t.scope !== "personal");
  const byId = new Map(availableTasks.map((t) => [t.id, t]));
  const planned = [...(plan?.items ?? [])]
    .sort((a, b) => a.order - b.order)
    .flatMap((item) => {
      const task = byId.get(item.taskId);
      return task ? [{ item, task }] : [];
    });
  const progressHref = "/?view=plan&tab=progress";
  const eod = plan?.eod;

  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="Day plan" className="flex flex-wrap gap-2">
        {(
          [
            ["plan", "Plan the day", "/?view=plan"],
            ["progress", "Track my day" + (planned.length ? " · " + planned.filter((p) => p.task.state === "done").length + "/" + planned.length : ""), progressHref],
          ] as const
        ).map(([key, label, href]) => (
          <Link key={key} href={href} aria-current={tab === key ? "page" : undefined} className={"t-label rounded-full px-3.5 py-[7px] " + (tab === key ? "bg-ink text-ink-inverse" : "bg-sunk text-ink-2 hover:bg-shell")}>
            {label}
          </Link>
        ))}
      </nav>
      {tab === "plan" && (
      <Card
        title={`Plan the Day · ${date}`}
        sub={ownDay ? "Select and order your tasks for today, then start." : "Select and order your tasks for today, add estimates and remarks, and submit to your Ops Lead for approval."}
        right={
          <span className={"rounded-full px-3 py-1 text-[12px] font-medium " + STATE_TONE[state]}>
            {ownDay ? (state === "approved" ? "Started" : "Not started") : PLAN_STATE_LABEL[state]}
            {plan && !ownDay ? ` · Rev ${plan.revision}` : ""}
          </span>
        }
      >
        {state === "approved" && (
          <div role="status" className="rounded-[14px] border border-success bg-success/10 px-4 py-3 text-success">
            <p className="t-body-m">{ownDay ? "Your day is started. Work through it now." : "Your plan is approved. Work through it now."}</p>
            <p className="t-small">Open a task to do it and mark it done. Anything you add from here is marked &ldquo;Added mid-day&rdquo;.</p>
          </div>
        )}
        {state === "submitted" && !ownDay && (
          <p role="status" className="t-small rounded-[14px] bg-warn/10 px-4 py-3 text-warn">Sent to your Ops Lead. Waiting for approval.</p>
        )}

        <details className="rounded-[16px] border border-rule p-3.5" open={openTasks.length === 0}>
          <summary className="t-body-m cursor-pointer text-ink">+ Add a task to this plan</summary>
          <form action={createTaskAction} className="mt-3 flex flex-col gap-3">
            <input type="hidden" name="planDate" value={date} />
            <input type="hidden" name="back" value={backHref} />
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
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="t-small text-ink-3">Screenshots, saved emails (.eml, .msg) or documents. 25 MB at most.</span>
                <input type="file" name="files" multiple accept=".pdf,.doc,.docx,.xlsx,.csv,.png,.jpg,.jpeg,.webp,.eml,.msg" className="t-small" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="t-small text-ink-3">Minutes</span>
                <input type="number" name="estimatedMinutes" min={5} max={480} className={panelInput + " !w-[86px]"} />
              </label>
              <button type="submit" className={pillPrimary}>Add task</button>
            </div>
          </form>
        </details>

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

        {plan && plan.items.length > 0 && (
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

        {openTasks.length === 0 ? (
          <EmptyState icon="check" title="No open team tasks to plan.">
            Add your first task above, or wait for one from your Ops Lead.
          </EmptyState>
        ) : (
          <form action={submitDayPlanAction} className="flex flex-col gap-3">
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="back" value={progressHref} />

            <div className="flex flex-col divide-y divide-rule rounded-[16px] border border-rule">
              {openTasks.map((t) => {
                const item = planByTask.get(t.id);
                const checked = Boolean(item);
                return (
                  <div key={t.id} className="flex flex-col gap-2 p-3.5 md:flex-row md:flex-wrap md:items-center md:gap-4">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        name="taskIds"
                        value={t.id}
                        defaultChecked={checked}
                        className="mt-1 size-4 accent-ink"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <Link href={"/tasks/" + t.id} className="t-body-m text-ink hover:underline">
                            {t.title}
                          </Link>
                          <span className="rounded-full bg-sunk px-2 py-0.5 text-[11px] font-medium text-ink-2">
                            {t.priority ?? "P3"}
                          </span>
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
                          Due {dayShort(t.dueAt)}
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
                    <div className="w-full pl-7">
                      {t.instructions && <p className="t-small whitespace-pre-wrap text-ink-2">{t.instructions}</p>}
                      <TaskFiles taskId={t.id} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button type="submit" className={pillPrimary}>
                {ownDay ? (state === "approved" ? "Update my day" : "Start my day") : state === "approved" ? "Send changes for approval again" : state === "revision_required" ? "Resubmit plan to Ops Lead" : "Submit plan to Ops Lead"}
              </button>
              <button type="submit" formAction={saveDayPlanAction} className={pillGhost}>
                Save draft
              </button>
            </div>
          </form>
        )}

      </Card>
      )}

      {tab === "progress" && (
        <>
          <Card
            title={`My plan · ${date}`}
            sub="Work down the list. Mark each one done with a line about what happened."
            right={
              <span className={"rounded-full px-3 py-1 text-[12px] font-medium " + STATE_TONE[state]}>
                {ownDay ? (state === "approved" ? "Started" : "Not started") : PLAN_STATE_LABEL[state]}
                {plan && !ownDay ? ` · Rev ${plan.revision}` : ""}
              </span>
            }
          >
            <p role="status" className={"t-small rounded-[14px] px-4 py-3 " + STATE_TONE[state]}>
              {ownDay
                ? state === "approved"
                  ? "You are working this plan."
                  : "Not started yet. Pick your tasks on Plan the day."
                : state === "approved"
                ? "Your Ops Lead approved this plan."
                : state === "submitted"
                  ? "Sent to your Ops Lead. Waiting for approval."
                  : state === "revision_required"
                    ? "Your Ops Lead asked for changes. Update it on Plan the day."
                    : "Not sent for approval yet."}
              {plan?.reviewComment ? " Comment: " + plan.reviewComment : ""}
            </p>
            {planned.length === 0 ? (
              <EmptyState icon="check" title="Nothing in today's plan yet.">
                Pick your tasks on Plan the day.
              </EmptyState>
            ) : (
              <ol className="flex flex-col divide-y divide-rule rounded-[16px] border border-rule">
                {planned.map(({ item, task }) => (
                  <li key={task.id} className="flex flex-col gap-2 p-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={"/tasks/" + task.id} className={"t-body-m min-w-0 flex-1 hover:underline " + (task.state === "done" ? "text-ink-3 line-through" : "text-ink")}>
                        {task.title}
                      </Link>
                      {!item.planned && <span className="rounded-full bg-info/15 px-2 py-0.5 text-[11px] font-medium text-info">Added mid-day</span>}
                      <span className={"rounded-full px-2.5 py-0.5 text-[11px] font-medium " + (task.state === "done" ? "bg-brand/15 text-brand" : task.workState === "waiting" ? "bg-warn/15 text-warn" : "bg-sunk text-ink-2")}>
                        {task.state === "done" ? "Done" : task.workState === "waiting" ? "Waiting" : "To do"}
                      </span>
                    </div>
                    {task.state === "done" ? (
                      <p className="t-small text-ink-3">{task.outcome}</p>
                    ) : (
                      <form action={finishTask} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="taskId" value={task.id} />
                        <input type="hidden" name="back" value={progressHref} />
                        <input name="outcome" required aria-label={"What happened: " + task.title} placeholder="What happened?" className={panelInput + " min-w-0 flex-1"} />
                        <button type="submit" className={pillGhost}>Mark done</button>
                      </form>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Card>

      {/* End of Day Handover & Auto-Carry-Forward */}
      <Card
        title={ownDay ? "Finish my day" : "Send my day to the Ops Lead"}
        sub={`${ownDay ? "Note any blockers and remarks." : "Share your completed work, blockers and remarks with your Ops Lead."} Unfinished tasks automatically carry into ${nextDate}'s draft plan with their original deadlines.`}
        right={
          plan?.eod ? (
            <span className="rounded-full bg-brand/15 px-3 py-1 text-[12px] font-medium text-brand">EOD submitted</span>
          ) : null
        }
      >
        <form action={submitEodSummaryAction} className="flex flex-col gap-3">
          <input type="hidden" name="date" value={date} />
          <input type="hidden" name="back" value={progressHref} />
          <div className="grid gap-3 md:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="t-small text-ink-3">Blockers (optional)</span>
              <input
                name="blockers"
                defaultValue={plan?.eod?.blockers ?? ""}
                placeholder="Waiting on client sign-off or missing JD..."
                className={panelInput}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="t-small text-ink-3">End-of-day remarks</span>
              <input
                name="remarks"
                defaultValue={plan?.eod?.remarks ?? ""}
                placeholder="Key progress and handover notes"
                className={panelInput}
              />
            </label>
          </div>
          {!ownDay && (
            <>
          <label className="flex cursor-pointer items-center gap-2.5">
            <input type="checkbox" name="reviewRequested" defaultChecked={eod?.reviewRequested ?? false} className="size-4 accent-ink" />
            <span className="t-body text-ink">Ask my Ops Lead to review these tasks</span>
          </label>
          {eod?.reviewRequested && (
            <p role="status" className="t-small text-ink-2">
              {eod.dayReviewedAt ? "Reviewed by your Ops Lead." + (eod.dayReviewNote ? " " + eod.dayReviewNote : "") : "Review asked for. Waiting for your Ops Lead."}
            </p>
          )}
            </>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="submit" className={pillPrimary}>
              {ownDay ? "Finish day & carry forward" : plan?.eod ? "Send again" : "Send end of day & carry forward"}
            </button>
            {nextPlan && nextPlan.items.length > 0 && (
              <span className="t-small text-ink-3">
                Next working day ({nextDate}) draft already has {nextPlan.items.length} carried-forward task(s).
              </span>
            )}
          </div>
        </form>
      </Card>
        </>
      )}
    </div>
  );
}
