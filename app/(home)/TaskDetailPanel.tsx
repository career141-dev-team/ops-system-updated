import Link from "next/link";

import { snoozeTaskAction } from "@/app/actions";
import { toggleTaskStepAction } from "@/app/actions/setWorkflow";
import { addTaskRemarkAction, reassignTaskAction } from "@/app/actions/tasks";
import Icon from "@/app/Icon";
import { panelInput, pillGhost, pillPrimary, pillSecondary } from "@/app/ui/figma";
import Panel, { PanelSection } from "@/app/ui/Panel";
import type { OpsAuditEntry, OpsDatabase, OpsMember, OpsTask } from "@/data/types";
import { contextOf, dayShort, dueLabel } from "@/lib/myWorkView";
import { canEditTask } from "@/lib/taskAccess";
import { stepProgress } from "@/lib/taskSteps";

// A required field left empty turns red once the person tries to send the form (:user-invalid), not before.
const missing = "has-[:user-invalid]:text-danger";
const missingBox = "peer user-invalid:border-danger! user-invalid:ring-2 user-invalid:ring-danger/25";

/**
 * 680px My Work task detail drawer (?panel=task-detail&on=<taskId>) (16 Dec Ops meeting).
 * Clicking any task in My Work opens this drawer showing all subtasks, what still needs to be completed,
 * candidate names, phone numbers, CV links, and instructions.
 */
export default function TaskDetailPanel({
  db,
  task,
  member,
  closeHref,
  backHref,
  teamBack = null,
  remarks = [],
}: {
  db: OpsDatabase;
  task: OpsTask;
  member: OpsMember;
  closeHref: string;
  backHref: string;
  /** On Team tasks (OPS-01): where the Lead's actions come back to, with the filter kept. */
  teamBack?: string | null;
  remarks?: OpsAuditEntry[];
}) {
  const about = contextOf(db, task);
  const sub = [about.client, about.role].filter(Boolean).join(" · ") || "Task";
  const assignee = db.members.find((m) => m.id === task.assigneeId);
  const editable = canEditTask(member, task);
  const steps = task.steps ?? [];
  const prog = stepProgress(steps);
  const remaining = steps.filter((s) => !s.done);
  const completed = steps.filter((s) => s.done);
  const team = db.members.filter((m) => m.active && (m.role === "ops_owner" || m.role === "ops_lead"));

  return (
    <Panel kicker="Task details" title={task.title} sub={sub} closeHref={closeHref}>
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
        <span>
          Due: <strong className="text-ink">{dueLabel(task.dueAt)}</strong>
        </span>
        {task.eventDate && (
          <span className="rounded-full bg-bg-brand px-2.5 py-0.5 font-medium text-brand">
            Interview / event: {task.eventDate}
          </span>
        )}
        <span>
          Owner: <strong className="text-ink">{assignee?.name ?? "Unassigned"}</strong>
        </span>
        <span>
          Priority: <strong className="text-ink">{task.priority ?? "P3"}</strong>
        </span>
        {prog.total > 0 && (
          <span className="rounded-full bg-sunk px-2.5 py-0.5 font-medium text-ink">
            {prog.done}/{prog.total} completed ({prog.left} left)
          </span>
        )}
      </div>

      <PanelSection title={prog.total > 0 ? `What needs to be completed (${prog.left} left)` : "What to do"}>
        {steps.length === 0 ? (
          <p className="t-body whitespace-pre-wrap text-ink-2">{task.body || "No additional details recorded."}</p>
        ) : (
          <div className="flex flex-col gap-2">
            {[...remaining, ...completed].map((step) => (
              <div
                key={step.id}
                className={
                  "flex items-start gap-3 rounded-[14px] border px-3.5 py-2.5 " +
                  (step.done ? "border-rule/60 bg-sunk/60 opacity-75" : "border-rule bg-surface")
                }
              >
                {editable ? (
                  <form action={toggleTaskStepAction} className="pt-0.5">
                    <input type="hidden" name="taskId" value={task.id} />
                    <input type="hidden" name="stepId" value={step.id} />
                    <input type="hidden" name="done" value={step.done ? "false" : "true"} />
                    <input type="hidden" name="back" value={backHref} />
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
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className={"t-body " + (step.done ? "line-through text-ink-3" : "text-ink")}>
                    {step.label}
                  </span>
                  <div className="flex flex-wrap items-center gap-3 text-[12px] text-ink-3">
                    {step.candidateName && (
                      <span className="font-medium text-ink-2">{step.candidateName}</span>
                    )}
                    {step.phone && (
                      <a href={`tel:${step.phone}`} className="inline-flex items-center gap-1 text-brand hover:underline">
                        <Icon name="phone" size={12} /> {step.phone}
                      </a>
                    )}
                    {step.cvFileId && (
                      <a
                        href={`/api/files/${step.cvFileId}/view`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-brand hover:underline"
                      >
                        <Icon name="eye" size={12} /> View CV
                      </a>
                    )}
                    {step.done && step.doneAt && (
                      <span>Done · {dayShort(step.doneAt)}</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </PanelSection>

      {(task.instructions || (steps.length > 0 && task.body)) && (
        <PanelSection title="Details & context">
          {task.instructions && (
            <p className="t-small rounded-[12px] bg-sunk px-3.5 py-2.5 text-ink-2">{task.instructions}</p>
          )}
          {steps.length > 0 && task.body && (
            <p className="t-small whitespace-pre-wrap text-ink-2">{task.body}</p>
          )}
        </PanelSection>
      )}

      <div className="flex flex-wrap items-center gap-2.5 border-t border-rule pt-4">
        {task.link && (
          <Link href={task.link} className={pillPrimary}>
            Open linked position / record
          </Link>
        )}
        <Link href={`/tasks/${task.id}`} className={pillSecondary}>
          Open full task page
        </Link>
      </div>

      {teamBack && task.state === "open" && (
        <PanelSection title="Lead actions">
          <div className="flex flex-col gap-4">
            <form action={reassignTaskAction} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="taskId" value={task.id} />
              <input type="hidden" name="back" value={teamBack} />
              <label className="t-small flex flex-col gap-1 text-ink-3">
                Reassign to
                <select name="assigneeId" defaultValue={task.assigneeId} className={panelInput + " !w-[220px]"}>
                  {team.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className={pillGhost}>
                Reassign
              </button>
            </form>
            <form action={snoozeTaskAction} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="taskId" value={task.id} />
              <input type="hidden" name="back" value={teamBack} />
              <input type="hidden" name="to" value="tomorrow" />
              <label className={"t-small flex flex-col gap-1 text-ink-3 " + missing}>
                New deadline
                <input type="date" name="date" required className={panelInput + " !w-[170px] " + missingBox} />
                <span className="hidden text-danger peer-user-invalid:block">Pick the new date.</span>
              </label>
              <label className={"t-small flex min-w-[200px] flex-1 flex-col gap-1 text-ink-3 " + missing}>
                Reason
                <input name="reason" required minLength={3} placeholder="Why the deadline moves" className={panelInput + " " + missingBox} />
                <span className="hidden text-danger peer-user-invalid:block">Write why the deadline moves.</span>
              </label>
              <button type="submit" className={pillGhost}>
                Update deadline
              </button>
            </form>
            {/* Nothing closes without a line about what happened: Mark done opens the task to write it. */}
            <div>
              <Link href={`/tasks/${task.id}`} className={pillGhost}>
                Mark done
              </Link>
            </div>
            <form action={addTaskRemarkAction} className="flex flex-col gap-2">
              <input type="hidden" name="taskId" value={task.id} />
              <input type="hidden" name="back" value={teamBack} />
              <label className="t-small flex flex-col gap-1 text-ink-3">
                Add remarks
                <textarea name="remark" rows={2} required className={panelInput} />
              </label>
              <div>
                <button type="submit" className={pillGhost}>
                  Add remarks
                </button>
              </div>
            </form>
            {remarks.length > 0 && (
              <ul className="flex flex-col gap-2">
                {remarks.map((r) => (
                  <li key={r.id} className="t-small rounded-[12px] bg-sunk px-3.5 py-2.5 text-ink-2">
                    {r.reason}
                    <span className="block text-ink-3">
                      {db.members.find((m) => m.id === r.actorId)?.name ?? "Someone"} · {dayShort(r.at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </PanelSection>
      )}
    </Panel>
  );
}
