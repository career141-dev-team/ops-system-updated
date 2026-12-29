"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { setTaskStatusAction } from "@/app/actions/tasks";
import { STATUS_LABEL, type TaskStatus } from "@/lib/taskPlacement";

const TONE: Record<TaskStatus, string> = {
  open: "border border-card-line bg-sunk text-ink-2",
  in_progress: "border border-info/20 bg-info-soft text-info",
  followup: "border border-danger/20 bg-danger-soft text-danger",
  waiting: "border border-warn/20 bg-warn-soft text-warn",
  done: "border border-success/20 bg-bg-brand text-success",
};
const PILL = "w-fit shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-medium leading-4 ";

/** A task's status, changed where it is shown. It has no `name`, so it can sit inside another form. */
export function StatusSelect({ taskId, status }: { taskId: string; status: TaskStatus }) {
  const router = useRouter();
  const [say, setSay] = useState("");
  const [busy, start] = useTransition();
  // Closing needs a line about what happened, so Done is only ever a label here.
  if (status === "done") return <span className={PILL + TONE.done}>{STATUS_LABEL.done}</span>;
  return (
    <span className="flex flex-col gap-1">
      <select
        aria-label="Status"
        value={status}
        disabled={busy}
        className={PILL + "cursor-pointer " + TONE[status]}
        onChange={(e) => {
          const next = e.target.value;
          start(async () => {
            setSay(await setTaskStatusAction(taskId, next));
            router.refresh();
          });
        }}
      >
        {(["open", "in_progress", "followup", "waiting"] as const).map((k) => (
          <option key={k} value={k}>
            {STATUS_LABEL[k]}
          </option>
        ))}
      </select>
      {say && (
        <span role="status" className="t-small text-warn">
          {say}
        </span>
      )}
    </span>
  );
}
