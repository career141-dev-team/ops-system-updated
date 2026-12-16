import { toggleTaskStepAction } from "@/app/actions/setWorkflow";
import { attachTaskFilesAction, reviewTaskAction, updateTaskOutcomeAction } from "@/app/actions/tasks";
import Icon from "@/app/Icon";
import { TaskFiles } from "@/app/(home)/TaskFiles";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { finishTask } from "@/app/actions";
import {
  decideDeadlineExtensionAction,
  decideTaskApprovalAction,
  reassignTaskAction,
  reportTaskBlockerAction,
  requestDeadlineExtensionAction,
  requestTaskApprovalAction,
  updateTaskProgressAction,
} from "@/app/actions/tasks";
import { Card, PageTitle, PanelField, panelInput, pillGhost, pillPrimary } from "@/app/ui/figma";
import { desk } from "@/data/desk";
import { contextOf, dayShort, dueLabel, firstLines } from "@/lib/myWorkView";
import { STATUS_LABEL, statusOf } from "@/lib/taskPlacement";
import { can, isLeadRole } from "@/lib/roles";
import { currentMember } from "@/lib/session";
import { canEditTask, canViewTask, problemCompletingTask } from "@/lib/taskAccess";
import { stepProgress } from "@/lib/taskSteps";
import { timeLeft } from "@/lib/timers";

/** One task, on its own page: role-scoped privacy, progress, approvals, extensions, blockers & completion. */
export default async function TaskPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ msg?: string }>;
}) {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const { id } = await params;
  const { msg } = await searchParams;
  const db = await desk();
  const task = db.tasks.find((t) => t.id === id);
  if (!task || !canViewTask(member, task)) notFound();

  const left = timeLeft(task.dueAt, Date.now());
  const about = contextOf(db, task);
  const assignee = db.members.find((m) => m.id === task.assigneeId);
  const creator = task.createdBy ? db.members.find((m) => m.id === task.createdBy) : null;
  const opsMembers = db.members.filter((m) => m.active && (m.role === "ops_owner" || m.role === "ops_lead"));
  const sub = [about.client, about.role].filter(Boolean).join(" · ");
  const isLead = isLeadRole(member);
  const isAssignee = task.assigneeId === member.id;
  const closeBlocked = problemCompletingTask(member, task);

  return (
    <div className="flex flex-col gap-[22px]">
      <PageTitle
        title={task.title}
        sub={
          <>
            {sub ? sub + " · " : ""}
            <span className={left.tone === "late" ? "text-danger" : ""}>{left.text}</span> · {task.priority ?? "P3"} ·{" "}
            {task.state === "open" || task.state === "done" ? STATUS_LABEL[statusOf(task)] : "Deleted"}
            {task.scope === "personal" ? " · Private note" : ""}
          </>
        }
        right={
          <Link href="/?view=tasks" className="t-body-m rounded-full border border-rule bg-surface px-4 py-2.5 hover:bg-sunk">
            All tasks
          </Link>
        }
      />
      {msg && <p className="rounded-[16px] bg-sunk px-4 py-3 text-[14px] text-ink">{msg}</p>}

      <div className="grid items-start gap-[22px] pg-lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-5">
          <Card title="What to do" sub={firstLines(task.body) || undefined}>
            <div className="flex flex-wrap gap-3 text-[12px] text-ink-3">
              <span>
                Assignee: <strong className="text-ink">{assignee?.name ?? "Unassigned"}</strong>
              </span>
              {creator && (
                <span>
                  Assigned by: <strong className="text-ink">{creator.name}</strong>
                </span>
              )}
              <span>
                Due: <strong className="text-ink">{dueLabel(task.dueAt)}</strong>
              </span>
              {task.estimatedMinutes && (
                <span>
                  Estimate: <strong className="text-ink">{task.estimatedMinutes} min</strong>
                </span>
              )}
              {task.carriedFromDate && (
                <span className="rounded-full bg-warn/15 px-2.5 py-0.5 font-medium text-warn">
                  Carried from {task.carriedFromDate}
                </span>
              )}
            </div>

            {task.instructions && (
              <div className="rounded-[14px] bg-sunk px-4 py-3">
                <p className="t-small font-medium text-ink-3">Instructions</p>
                <p className="t-body mt-0.5 whitespace-pre-wrap text-ink">{task.instructions}</p>
              </div>
            )}
            {(task.steps?.length ?? 0) > 0 && (() => {
              const prog = stepProgress(task.steps);
              const editable = canEditTask(member, task);
              return (
                <div className="flex flex-col gap-2.5 rounded-[16px] border border-rule p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="t-body-m text-ink">Subtasks — what needs to be completed</p>
                    <span className="t-small rounded-full bg-sunk px-2.5 py-0.5 font-medium text-ink-2">
                      {prog.done}/{prog.total} done · {prog.left} left
                    </span>
                  </div>
                  <div className="flex flex-col gap-2">
                    {task.steps!.map((step) => (
                      <div
                        key={step.id}
                        className={
                          "flex items-start gap-3 rounded-[12px] px-3 py-2 " +
                          (step.done ? "bg-sunk/60 opacity-75" : "bg-sunk/30")
                        }
                      >
                        {editable ? (
                          <form action={toggleTaskStepAction} className="pt-0.5">
                            <input type="hidden" name="taskId" value={task.id} />
                            <input type="hidden" name="stepId" value={step.id} />
                            <input type="hidden" name="done" value={step.done ? "false" : "true"} />
                            <input type="hidden" name="back" value={"/tasks/" + task.id} />
                            <button
                              type="submit"
                              aria-label={(step.done ? "Reopen: " : "Complete: ") + step.label}
                              className={
                                "flex size-5 items-center justify-center rounded-md border text-[11px] font-bold " +
                                (step.done
                                  ? "border-brand bg-brand text-ink-inverse"
                                  : "border-ink-3 bg-surface text-transparent hover:border-ink")
                              }
                            >
                              ✓
                            </button>
                          </form>
                        ) : (
                          <span className="pt-0.5 text-[12px] text-ink-3">{step.done ? "✓" : "○"}</span>
                        )}
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className={"t-body " + (step.done ? "line-through text-ink-3" : "text-ink")}>
                            {step.label}
                          </span>
                          <div className="flex flex-wrap items-center gap-3 text-[12px] text-ink-3">
                            {step.candidateName && <span className="font-medium text-ink-2">{step.candidateName}</span>}
                            {step.phone && (
                              <a href={`tel:${step.phone}`} className="inline-flex items-center gap-1 text-brand hover:underline">
                                <Icon name="phone" size={12} /> {step.phone}
                              </a>
                            )}
                            {step.cvFileId && (
                              <a href={`/api/files/${step.cvFileId}/view`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
                                <Icon name="eye" size={12} /> View CV
                              </a>
                            )}
                            {step.done && step.doneAt && <span>Done · {dayShort(step.doneAt)}</span>}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
            {task.body && task.body !== task.instructions && (
              <p className="t-body whitespace-pre-wrap text-ink-2">{task.body}</p>
            )}
            <div className="flex flex-col gap-2">
              <p className="t-small font-medium text-ink-3">Attachments</p>
              <TaskFiles taskId={task.id} />
              {task.state === "open" && canEditTask(member, task) && (
                <form action={attachTaskFilesAction} className="flex flex-wrap items-center gap-3">
                  <input type="hidden" name="taskId" value={task.id} />
                  <input type="hidden" name="back" value={"/tasks/" + task.id} />
                  <input type="file" name="files" multiple required aria-label="Files to attach" accept=".pdf,.doc,.docx,.xlsx,.csv,.png,.jpg,.jpeg,.webp,.eml,.msg" className="t-small" />
                  <button type="submit" className="t-small rounded-full border border-rule bg-surface px-3.5 py-2 hover:bg-sunk">Attach</button>
                </form>
              )}
            </div>
            {task.waitingOn && (
              <p className="rounded-[12px] bg-warn/10 px-3.5 py-2.5 text-[13px] text-warn">
                Waiting on: <strong>{task.waitingOn}</strong>
                {task.nextCheckAt ? ` · Next check ${dayShort(task.nextCheckAt)}` : ""}
              </p>
            )}
            {task.blockerNote && (
              <p className="rounded-[12px] bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger">
                Blocker reported: <strong>{task.blockerNote}</strong>
              </p>
            )}
            {task.requiresApproval && (
              <div className="rounded-[12px] border border-rule px-3.5 py-2.5 text-[13px]">
                <span className="font-medium text-ink">Lead approval: </span>
                <span className="text-ink-2">{task.approvalState ?? "required before completion"}</span>
                {task.approvalNote && <p className="mt-1 text-ink-3">Note: {task.approvalNote}</p>}
              </div>
            )}
            {task.link && (
              <Link href={task.link} className="t-body-m self-start underline">
                Open the linked record
              </Link>
            )}

            {/* Lead approval decision box */}
            {task.state === "open" && isLead && task.approvalState === "pending" && (
              <form action={decideTaskApprovalAction} className="flex flex-col gap-3 border-t border-rule pt-4">
                <input type="hidden" name="taskId" value={task.id} />
                <input type="hidden" name="back" value={"/tasks/" + task.id} />
                <PanelField label="Lead review decision" hint="Approve so the assignee can close this task, or return with changes.">
                  <input name="note" placeholder="Review comment (required when requesting changes)" className={panelInput} />
                </PanelField>
                <div className="flex gap-2">
                  <button type="submit" name="decision" value="approved" className={pillPrimary}>
                    Approve task
                  </button>
                  <button type="submit" name="decision" value="revision_required" className={pillGhost}>
                    Request changes
                  </button>
                </div>
              </form>
            )}

            {/* Complete task form */}
            {task.state === "open" ? (
              closeBlocked ? (
                <div className="flex flex-col gap-3 border-t border-rule pt-4">
                  <p className="t-small text-warn">{closeBlocked}</p>
                  {isAssignee && task.approvalState !== "pending" && task.scope !== "personal" && (
                    <form action={requestTaskApprovalAction} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="taskId" value={task.id} />
                      <input type="hidden" name="back" value={"/tasks/" + task.id} />
                      <input name="note" placeholder="Short note for Ops Lead (optional)" className={panelInput + " !w-[260px]"} />
                      <button type="submit" className={pillPrimary}>
                        Request Ops Lead approval
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                <form action={finishTask} className="flex flex-col gap-3 border-t border-rule pt-4">
                  <input type="hidden" name="taskId" value={task.id} />
                  <input type="hidden" name="back" value="/?view=tasks" />
                  <PanelField label="What happened?" hint="Nothing closes without a line about what happened.">
                    <input name="outcome" placeholder="Will send slots on Friday" className={panelInput} />
                  </PanelField>
                  <button className={pillPrimary + " self-start"}>Done</button>
                </form>
              )
            ) : (
              <div className="flex flex-col gap-4 border-t border-rule pt-4">
                <p className="rounded-[18px] bg-sunk px-5 py-4 text-[14px] text-ink-2">{task.outcome ?? "Closed."}</p>
                {task.reviewedAt && (
                  <p role="status" className="t-small rounded-[14px] bg-brand-soft px-4 py-3 text-brand">
                    Reviewed by {db.members.find((m) => m.id === task.reviewedBy)?.name ?? "the Ops Lead"} · {dayShort(task.reviewedAt)}
                    {task.reviewNote ? " · " + task.reviewNote : ""}
                  </p>
                )}
                {isAssignee && (
                  <form action={updateTaskOutcomeAction} className="flex flex-col gap-2.5">
                    <input type="hidden" name="taskId" value={task.id} />
                    <PanelField label="What was done" hint="Add detail or correct it. The Ops Lead can see this.">
                      <textarea name="outcome" required rows={3} defaultValue={task.outcome ?? ""} className={panelInput} />
                    </PanelField>
                    <button type="submit" className={pillGhost + " self-start"}>Save what was done</button>
                  </form>
                )}
                {isLead && !isAssignee && (
                  <form action={reviewTaskAction} className="flex flex-col gap-2.5">
                    <input type="hidden" name="taskId" value={task.id} />
                    <PanelField label={task.reviewedAt ? "Review again" : "Review this task"} hint="A note back to the person who did it (optional).">
                      <input name="note" defaultValue={task.reviewNote ?? ""} className={panelInput} />
                    </PanelField>
                    <button type="submit" className={pillPrimary + " self-start"}>Mark reviewed</button>
                  </form>
                )}
              </div>
            )}
          </Card>
        </div>

        {/* Right rail: Progress, Blocker, Extension, Reassign */}
        {task.state === "open" && (
          <div className="flex flex-col gap-5">
            <Card title="Progress & waiting state">
              <form action={updateTaskProgressAction} className="flex flex-col gap-3">
                <input type="hidden" name="taskId" value={task.id} />
                <input type="hidden" name="back" value={"/tasks/" + task.id} />
                <label className="flex flex-col gap-1">
                  <span className="t-small text-ink-3">Status</span>
                  <select name="workState" defaultValue={task.followUp && task.workState !== "waiting" ? "followup" : (task.workState ?? "open")} className={panelInput}>
                    <option value="open">Open</option>
                    <option value="in_progress">In progress</option>
                    <option value="followup">Follow Up</option>
                    <option value="waiting">Waiting on someone</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="t-small text-ink-3">Waiting on (when Waiting)</span>
                  <input name="waitingOn" defaultValue={task.waitingOn ?? ""} placeholder="Client feedback / TA / Lead" className={panelInput} />
                </label>
                <button type="submit" className={pillGhost + " self-start"}>
                  Update progress
                </button>
              </form>
            </Card>

            {isAssignee && task.scope !== "personal" && (
              <Card title="Report blocker or request extension">
                <form action={reportTaskBlockerAction} className="flex flex-col gap-2.5">
                  <input type="hidden" name="taskId" value={task.id} />
                  <input type="hidden" name="back" value={"/tasks/" + task.id} />
                  <input name="blockerNote" placeholder="Describe blocker for Ops Lead..." className={panelInput} />
                  <button type="submit" className={pillGhost + " self-start"}>
                    Report blocker
                  </button>
                </form>

                <form action={requestDeadlineExtensionAction} className="flex flex-col gap-2.5 border-t border-rule pt-3">
                  <input type="hidden" name="taskId" value={task.id} />
                  <input type="hidden" name="back" value={"/tasks/" + task.id} />
                  <input type="datetime-local" name="newDueAt" required className={panelInput} />
                  <input name="reason" required placeholder="Reason for deadline extension" className={panelInput} />
                  <button type="submit" className={pillGhost + " self-start"}>
                    Request extension
                  </button>
                </form>
              </Card>
            )}

            {isLead && task.extensionRequestedDueAt && (
              <Card title="Pending deadline extension">
                <p className="t-small text-ink-2">
                  Requested: {dayShort(task.extensionRequestedDueAt)} · {task.extensionReason}
                </p>
                <div className="flex gap-2">
                  <form action={decideDeadlineExtensionAction}>
                    <input type="hidden" name="taskId" value={task.id} />
                    <input type="hidden" name="decision" value="approved" />
                    <input type="hidden" name="back" value={"/tasks/" + task.id} />
                    <button type="submit" className={pillPrimary}>Approve</button>
                  </form>
                  <form action={decideDeadlineExtensionAction}>
                    <input type="hidden" name="taskId" value={task.id} />
                    <input type="hidden" name="decision" value="rejected" />
                    <input type="hidden" name="back" value={"/tasks/" + task.id} />
                    <button type="submit" className={pillGhost}>Decline</button>
                  </form>
                </div>
              </Card>
            )}

            {can(member, "task.reassign") && task.scope !== "personal" && (
              <Card title="Reassign task">
                <form action={reassignTaskAction} className="flex flex-col gap-2.5">
                  <input type="hidden" name="taskId" value={task.id} />
                  <input type="hidden" name="back" value={"/tasks/" + task.id} />
                  <select name="assigneeId" defaultValue={task.assigneeId} className={panelInput}>
                    {opsMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className={pillGhost + " self-start"}>
                    Reassign
                  </button>
                </form>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
