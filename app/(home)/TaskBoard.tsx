import Link from "next/link";

import { snoozeTaskAction } from "@/app/actions";
import { DeleteTaskFields, DeleteTaskForm } from "@/app/(home)/DeleteTask";
import { ByLeadBadge } from "@/app/(home)/parts";
import { StatusSelect } from "@/app/(home)/StatusSelect";
import TaskDrag from "@/app/(home)/TaskDrag";
import { Card } from "@/app/ui/figma";
import type { OpsMember, OpsTask } from "@/data/types";
import { ACTIVITY } from "@/lib/activityKinds";
import type { BoardCard } from "@/lib/myWorkView";
import { problemDeletingTask } from "@/lib/taskAccess";
import { stepProgress } from "@/lib/taskSteps";
import type { TeamCard } from "@/lib/teamTasks";

const ghost = "rounded-full px-3.5 py-2 text-[12px] font-medium leading-4 border border-rule bg-surface text-ink hover:bg-sunk";

export const BOARD_COLUMNS = [
  { key: "late", label: "Follow Up", dot: "bg-danger" },
  { key: "today", label: "Today", dot: "bg-ink-3" },
  { key: "waits", label: "Waiting for", dot: "bg-warn" },
  { key: "later", label: "Later", dot: "bg-ink-3" },
  { key: "done", label: "Completed", dot: "bg-brand" },
] as const;

type Card = BoardCard & { team?: TeamCard["team"] };

const PRIORITY_CHIP = { High: "bg-danger/12 text-danger", Medium: "bg-warn/15 text-warn", Low: "bg-sunk text-ink-2" } as const;
// The Ops lead's colours (18 Dec): In Progress blue, Not Started grey, Pending amber, Overdue red, Completed green.
const STATUS_CHIP: Record<string, string> = {
  "In Progress": "bg-info/15 text-info",
  "Not Started": "bg-sunk text-ink-2",
  Pending: "bg-warn/15 text-warn",
  Overdue: "bg-danger/12 text-danger",
  Completed: "bg-brand/15 text-brand",
  Transferred: "bg-sunk text-ink-2",
  Cancelled: "bg-sunk text-ink-3",
};

/** Priority, status, owner and who assigned it: what the Ops lead reads on a Team tasks card (OPS-01). */
export function TeamChips({ team }: { team: TeamCard["team"] }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={"t-small rounded-full px-2 py-0.5 font-medium " + PRIORITY_CHIP[team.priority]}>{team.priority}</span>
        <span className={"t-small rounded-full px-2 py-0.5 font-medium " + STATUS_CHIP[team.chip]}>{team.chip}</span>
        <span title={team.ownerName} className="t-small ml-auto grid size-6 place-items-center rounded-full bg-ink text-[10px] font-medium text-ink-inverse">
          {team.owner}
        </span>
      </div>
      {team.assignedBy && <p className="t-small text-ink-3">Assigned by {team.assignedBy}</p>}
    </>
  );
}

/**
 * The task board (owner, 15-16 Dec): the Ops person's Tasks tab, the Lead's My own work, and Team tasks (OPS-01).
 * Drag a card to another column to move it.
 */
export function TaskBoard({
  board,
  tasks,
  member,
  back,
  panel,
  sub,
  finishOf,
}: {
  board: Record<(typeof BOARD_COLUMNS)[number]["key"], Card[]>;
  tasks: OpsTask[];
  member: OpsMember;
  back: string;
  panel: (name: string, id?: string) => string;
  sub: string;
  finishOf?: (taskId: string) => React.ReactNode;
}) {
  return (
    <Card title="Board" sub={sub}>
      <TaskDrag className="flex gap-4 overflow-x-auto pb-2">
        {BOARD_COLUMNS.map((col) => (
          <div key={col.key} id={"col-" + col.key} data-column={col.key} className="flex min-w-[260px] flex-1 flex-col gap-3 rounded-[18px] bg-sunk p-3">
            <p className="t-body-m flex items-center gap-2 px-1">
              <span aria-hidden="true" className={"size-2 rounded-full " + col.dot} />
              <span className="flex-1">{col.label}</span>
              <span className="t-small text-ink-3">{board[col.key].length}</span>
            </p>
            {/* Each column scrolls under its own heading (owner, 15 Dec). */}
            <div className="flex max-h-[62vh] min-h-[80px] flex-col gap-3 overflow-y-auto">
              {col.key === "done" &&
                board.done.map((t) => {
                  const full = tasks.find((x) => x.id === t.key);
                  const prog = stepProgress(full?.steps);
                  return (
                    <article key={t.key} className="flex flex-col gap-1 rounded-[14px] bg-surface p-3.5">
                      <span className={"t-label w-fit rounded-full px-2.5 py-1 " + ACTIVITY[t.activity].chip}>{ACTIVITY[t.activity].label}</span>
                      <Link scroll={false} href={panel("task-detail", t.key)} className="t-body-m text-left hover:text-brand hover:underline">
                        {t.title}
                      </Link>
                      <p className="t-small text-ink-2">{t.sub}</p>
                      <p className="t-small text-ink-3">{t.due}</p>
                      {t.team && <TeamChips team={t.team} />}
                      {prog.total > 0 && (
                        <span className="t-small w-fit rounded-full bg-sunk px-2.5 py-0.5 text-ink-2">
                          {prog.done}/{prog.total} steps done
                        </span>
                      )}
                      <div className="pt-2">
                        <Link href={"/tasks/" + t.key} className={ghost}>
                          Open and update
                        </Link>
                      </div>
                    </article>
                  );
                })}
              {col.key !== "done" &&
                board[col.key].map((t) => {
                  const full = tasks.find((x) => x.id === t.key);
                  const prog = stepProgress(full?.steps);
                  return (
                    <article key={t.key} data-card={t.key} draggable className="flex cursor-grab flex-col gap-1 rounded-[14px] bg-surface p-3.5 active:cursor-grabbing">
                      <span className={"t-label w-fit rounded-full px-2.5 py-1 " + ACTIVITY[t.activity].chip}>{ACTIVITY[t.activity].label}</span>
                      <Link scroll={false} href={panel("task-detail", t.key)} className="t-body-m text-left hover:text-brand hover:underline">
                        {t.title}
                      </Link>
                      <p className="t-small text-ink-3">{t.sub}</p>
                      {t.byLead && <ByLeadBadge />}
                      {t.team ? <TeamChips team={t.team} /> : t.status && <StatusSelect taskId={t.key} status={t.status} />}
                      <p className={"t-small " + (col.key === "late" ? "text-danger" : col.key === "waits" ? "text-warn" : "text-ink-3")}>{t.due}</p>
                      {finishOf?.(t.key)}
                      {prog.total > 0 && (
                        <Link
                          scroll={false}
                          href={panel("task-detail", t.key)}
                          className="t-small mt-0.5 w-fit rounded-full bg-bg-brand px-2.5 py-0.5 font-medium text-brand hover:underline"
                        >
                          {prog.done}/{prog.total} steps · {prog.left} left
                        </Link>
                      )}
                      <div className="flex flex-wrap items-start gap-2 pt-2">
                        <Link scroll={false} href={panel("task-detail", t.key)} className={ghost}>
                          Details
                        </Link>
                        {/* Done opens the task: nothing closes without a line about what happened. */}
                        {col.key !== "waits" && (
                          <Link href={"/tasks/" + t.key} className={ghost}>
                            Done
                          </Link>
                        )}
                        <details className="w-full">
                          <summary className={ghost + " inline-flex cursor-pointer"}>Move to</summary>
                          <form action={snoozeTaskAction} className="mt-2 flex flex-col gap-2">
                            <input type="hidden" name="taskId" value={t.key} />
                            <input type="hidden" name="back" value={back} />
                            <label className="t-small flex flex-col gap-1 text-ink-3">
                              Move to
                              <select name="to" defaultValue="today" className="t-small rounded-[10px] bg-sunk px-2 py-1.5 text-ink">
                                <option value="today">Today</option>
                                <option value="tomorrow">Tomorrow</option>
                              </select>
                            </label>
                            <label className="t-small flex flex-col gap-1 text-ink-3">
                              Or a date (this wins)
                              <input type="date" name="date" className="t-small rounded-[10px] bg-sunk px-2 py-1.5 text-ink" />
                            </label>
                            {t.system && (
                              <label className="t-small flex flex-col gap-1 text-ink-3">
                                Reason
                                <input name="reason" placeholder="Why it is moving later than its deadline" className="t-small rounded-[10px] bg-sunk px-2 py-1.5 text-ink" />
                              </label>
                            )}
                            <button type="submit" className={ghost}>
                              Move
                            </button>
                          </form>
                        </details>
                        {full && !problemDeletingTask(member, full) && (
                          <>
                            <DeleteTaskForm taskId={t.key} back={back} />
                            <DeleteTaskFields taskId={t.key} />
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}
            </div>
            {board[col.key].length === 0 && <p className="t-small px-1 text-ink-3">Nothing here.</p>}
          </div>
        ))}
      </TaskDrag>
    </Card>
  );
}
