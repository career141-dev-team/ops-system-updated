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

const ghost =
  "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full border border-[#dce4ef] bg-surface px-2.5 py-1 text-[11.5px] font-medium leading-4 text-ink transition-colors hover:bg-sunk dark:border-rule";

export const BOARD_COLUMNS = [
  { key: "late", label: "Follow Up", dot: "bg-danger", tint: "border-danger/25 bg-danger-soft/50", cardBorder: "border-[#f3d1d9] dark:border-danger/25" },
  { key: "today", label: "Today", dot: "bg-info", tint: "border-info/25 bg-info-soft/50", cardBorder: "border-[#d3ddfb] dark:border-info/25" },
  { key: "waits", label: "Waiting for", dot: "bg-warn", tint: "border-warn/25 bg-warn-soft/55", cardBorder: "border-[#f4d7c1] dark:border-warn/25" },
  { key: "later", label: "Later", dot: "bg-ink-3", tint: "border-card-line bg-sunk/80", cardBorder: "border-[#dce4ef] dark:border-rule" },
  { key: "done", label: "Completed", dot: "bg-success", tint: "border-success/25 bg-bg-brand/50", cardBorder: "border-[#c7e6d8] dark:border-brand/25" },
] as const;

type Card = BoardCard & { team?: TeamCard["team"] };

const TEAM_STATUS_TEXT: Record<TeamCard["team"]["chip"], string> = {
  "In Progress": "text-info",
  "Not Started": "text-ink-2",
  Pending: "text-warn",
  Overdue: "text-danger",
  Completed: "text-success",
  Transferred: "text-ink-2",
  Cancelled: "text-ink-3",
};

const PRIORITY_CHIP = {
  High: "border border-danger/20 bg-danger-soft text-danger",
  Medium: "border border-warn/20 bg-warn-soft text-warn",
  Low: "border border-card-line bg-sunk text-ink-2",
} as const;

// Exact Figma 6-color semantic pills: In Progress indigo, Not Started slate, Pending amber, Overdue rose, Completed emerald.
const STATUS_CHIP: Record<string, string> = {
  "In Progress": "border border-info/20 bg-info-soft text-info",
  "Not Started": "border border-card-line bg-sunk text-ink-2",
  Pending: "border border-warn/20 bg-warn-soft text-warn",
  Overdue: "border border-danger/20 bg-danger-soft text-danger",
  Completed: "border border-success/20 bg-bg-brand text-success",
  Transferred: "border border-card-line bg-sunk text-ink-2",
  Cancelled: "border border-card-line bg-sunk text-ink-3",
};

/** Priority, status, owner and who assigned it: what the Ops lead reads on a Team tasks card (OPS-01). */
export function TeamChips({ team }: { team: TeamCard["team"] }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={"rounded-full px-2.5 py-0.5 text-[11px] font-medium " + PRIORITY_CHIP[team.priority]}>{team.priority}</span>
        <span className={"rounded-full px-2.5 py-0.5 text-[11px] font-medium " + STATUS_CHIP[team.chip]}>{team.chip}</span>
        <span title={team.ownerName} className="ml-auto grid size-6 place-items-center rounded-full bg-ink text-[10px] font-medium text-ink-inverse">
          {team.owner}
        </span>
      </div>
      {team.assignedBy && <p className="text-[11.5px] text-ink-3">Assigned by {team.assignedBy}</p>}
    </>
  );
}

/**
 * The task board (owner, 15-16 Dec): the Ops person's Tasks tab, and Team tasks (OPS-01).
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
    <div className="min-w-0">
      <p className="sr-only">{sub}</p>
      <TaskDrag className="grid grid-cols-1 gap-3.5 overflow-x-auto pb-2 sm:grid-cols-2 lg:grid-cols-3 pg-lg:grid-cols-5">
        {BOARD_COLUMNS.map((col) => (
          <div key={col.key} id={"col-" + col.key} data-column={col.key} className={"flex min-w-[210px] flex-1 flex-col gap-3 rounded-[18px] border p-3.5 " + col.tint}>
            <p className="t-body-m flex items-center gap-2 px-1">
              <span aria-hidden="true" className={"size-2 rounded-full " + col.dot} />
              <span className="flex-1 text-[13.5px] font-medium text-ink">{col.label}</span>
              <span className="rounded-full bg-surface px-2.5 py-0.5 text-[11px] font-medium text-ink-2 shadow-xs">{board[col.key].length}</span>
            </p>
            {/* Each column scrolls under its own heading (owner, 15 Dec). */}
            <div className="flex max-h-[65vh] min-h-[80px] flex-col gap-3 overflow-y-auto pr-0.5">
              {col.key === "done" &&
                board.done.map((t) => {
                  const full = tasks.find((x) => x.id === t.key);
                  const prog = stepProgress(full?.steps);
                  return (
                    <article key={t.key} className={"flex flex-col gap-1.5 rounded-[14px] border bg-white p-4 shadow-[0_2px_8px_rgb(15_23_42/0.05)] dark:bg-surface " + col.cardBorder}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={"w-fit rounded-full px-2.5 py-0.5 text-[11px] font-medium " + ACTIVITY[t.activity].chip}>
                          {ACTIVITY[t.activity].label}{t.team ? " · " + (full?.priority ?? "P3") : ""}
                        </span>
                        {t.team && (
                          <span title={t.team.ownerName} className="grid size-6 shrink-0 place-items-center rounded-full bg-info-soft text-[10px] font-medium text-info">
                            {t.team.owner}
                          </span>
                        )}
                      </div>
                      <Link scroll={false} href={panel("task-detail", t.key)} className="text-[13.5px] font-medium leading-[19px] text-ink hover:text-brand hover:underline">
                        {t.title}
                      </Link>
                      <p className="text-[12px] text-ink-2">{t.sub}</p>
                      {t.team ? (
                        <div className="flex items-center justify-between gap-2 border-t border-rule pt-2">
                          <span className={"text-[11.5px] font-medium " + TEAM_STATUS_TEXT[t.team.chip]}>{t.team.chip}</span>
                          <span className="text-[11.5px] text-ink-3">{t.due.replace(/^Done /, "")}</span>
                        </div>
                      ) : (
                        <p className="text-[11.5px] text-ink-3">{t.due}</p>
                      )}
                      {t.team?.assignedBy && <p className="text-[11px] text-ink-3">Assigned by {t.team.assignedBy}</p>}
                      {prog.total > 0 && (
                        <span className="w-fit rounded-full bg-bg-brand px-2.5 py-0.5 text-[11px] font-medium text-success">
                          {prog.done}/{prog.total} steps done
                        </span>
                      )}
                      <div className="flex items-center gap-1.5 pt-1.5">
                        <Link href={"/tasks/" + t.key} className={ghost}>
                          Open &amp; update
                        </Link>
                      </div>
                    </article>
                  );
                })}
              {col.key !== "done" &&
                board[col.key].map((t) => {
                  const full = tasks.find((x) => x.id === t.key);
                  const prog = stepProgress(full?.steps);
                  const teamDue = t.team
                    ? t.team.chip === "Completed"
                      ? t.due.replace(/^Done /, "")
                      : t.due.replace(/^(?:Overdue · )?Due /, "")
                    : "";
                  return (
                    <article
                      key={t.key}
                      data-card={t.key}
                      draggable
                      className={"flex cursor-grab flex-col gap-1.5 rounded-[14px] border bg-white p-4 shadow-[0_2px_8px_rgb(15_23_42/0.05)] transition-shadow hover:shadow-[0_4px_12px_rgb(15_23_42/0.08)] active:cursor-grabbing dark:bg-surface " + col.cardBorder}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={"w-fit rounded-full px-2.5 py-0.5 text-[11px] font-medium " + ACTIVITY[t.activity].chip}>
                            {ACTIVITY[t.activity].label}{t.team ? " · " + (full?.priority ?? "P3") : ""}
                          </span>
                          {!t.team && t.byLead && <ByLeadBadge />}
                        </div>
                        {t.team && (
                          <span title={t.team.ownerName} className="grid size-6 shrink-0 place-items-center rounded-full bg-info-soft text-[10px] font-medium text-info">
                            {t.team.owner}
                          </span>
                        )}
                      </div>
                      <Link scroll={false} href={panel("task-detail", t.key)} className="text-[13.5px] font-medium leading-[19px] text-ink hover:text-brand hover:underline">
                        {t.title}
                      </Link>
                      <p className="text-[12px] text-ink-2">{t.sub}</p>
                      {t.team ? (
                        <div className="flex items-center justify-between gap-2 border-t border-rule pt-2">
                          <span className={"text-[11.5px] font-medium " + TEAM_STATUS_TEXT[t.team.chip]}>{t.team.chip}</span>
                          <span className="text-[11.5px] text-ink-3">{teamDue}</span>
                        </div>
                      ) : (
                        <>
                          {t.status && <StatusSelect taskId={t.key} status={t.status} />}
                          <p className={"text-[11.5px] font-medium " + (col.key === "late" ? "text-danger" : col.key === "waits" ? "text-warn" : "text-ink-3")}>{t.due}</p>
                        </>
                      )}
                      {t.team?.assignedBy && <p className="text-[11px] text-ink-3">Assigned by {t.team.assignedBy}</p>}
                      {finishOf?.(t.key)}
                      {prog.total > 0 && (
                        <Link
                          scroll={false}
                          href={panel("task-detail", t.key)}
                          className="mt-0.5 w-fit rounded-full bg-bg-brand px-2.5 py-0.5 text-[11px] font-medium text-success hover:underline"
                        >
                          {prog.done}/{prog.total} steps · {prog.left} left
                        </Link>
                      )}
                      <div className="flex items-center gap-1.5 pt-2 whitespace-nowrap">
                        <Link scroll={false} href={panel("task-detail", t.key)} className={ghost}>
                          Details
                        </Link>
                        {/* Done opens the task: nothing closes without a line about what happened. */}
                        {col.key !== "waits" && (
                          <Link
                            href={"/tasks/" + t.key}
                            className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full border border-success/25 bg-bg-brand px-2.5 py-1 text-[11.5px] font-medium leading-4 text-success transition-colors hover:brightness-95"
                          >
                            Done
                          </Link>
                        )}
                        <details className="relative shrink-0">
                          <summary className={ghost + " cursor-pointer list-none [&::-webkit-details-marker]:hidden"}>Move to</summary>
                          <form action={snoozeTaskAction} className="absolute right-0 top-full z-20 mt-1.5 flex w-[220px] flex-col gap-2 rounded-[14px] border border-card-line bg-surface p-3 shadow-float whitespace-normal">
                            <input type="hidden" name="taskId" value={t.key} />
                            <input type="hidden" name="back" value={back} />
                            <label className="flex flex-col gap-1 text-[11.5px] text-ink-3">
                              Move to
                              <select name="to" defaultValue="today" className="rounded-[10px] border border-rule bg-sunk px-2.5 py-1.5 text-[12px] text-ink">
                                <option value="today">Today</option>
                                <option value="tomorrow">Tomorrow</option>
                              </select>
                            </label>
                            <label className="flex flex-col gap-1 text-[11.5px] text-ink-3">
                              Or a date (this wins)
                              <input type="date" name="date" className="rounded-[10px] border border-rule bg-sunk px-2.5 py-1.5 text-[12px] text-ink" />
                            </label>
                            {t.system && (
                              <label className="flex flex-col gap-1 text-[11.5px] text-ink-3">
                                Reason
                                <input name="reason" placeholder="Why moving later?" className="rounded-[10px] border border-rule bg-sunk px-2.5 py-1.5 text-[12px] text-ink" />
                              </label>
                            )}
                            <button type="submit" className="rounded-full bg-brand px-3 py-1.5 text-[12px] font-medium text-white hover:bg-brand-strong">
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
    </div>
  );
}
