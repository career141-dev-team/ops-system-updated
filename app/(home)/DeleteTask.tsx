import { deleteTaskAction } from "@/app/actions/tasks";
import Icon from "@/app/Icon";
import CloseOnOutside from "@/app/ui/CloseOnOutside";

/** The form a delete posts to. It sits apart so the fields can live inside another form (Plan the Day). */
export function DeleteTaskForm({ taskId, back }: { taskId: string; back: string }) {
  return (
    <form id={"del_" + taskId} action={deleteTaskAction}>
      <input type="hidden" name="taskId" value={taskId} />
      <input type="hidden" name="back" value={back} />
    </form>
  );
}

export function DeleteTaskFields({ taskId }: { taskId: string }) {
  return (
    <details className="relative shrink-0">
      <summary className="inline-flex shrink-0 cursor-pointer list-none items-center justify-center whitespace-nowrap rounded-full border border-danger/25 bg-danger-soft/60 px-2.5 py-1 text-[11.5px] font-medium leading-4 text-danger transition-colors hover:bg-danger-soft [&::-webkit-details-marker]:hidden">
        Delete
      </summary>
      <CloseOnOutside />
      <span className="absolute right-0 top-full z-20 mt-1.5 flex w-[230px] flex-col gap-2 rounded-[14px] border border-card-line bg-surface p-3 shadow-float whitespace-normal">
        <input form={"del_" + taskId} name="reason" required minLength={3} placeholder="Why delete it?" aria-label="Reason for deleting" className="rounded-[10px] border border-rule bg-sunk px-2.5 py-1.5 text-[12px] text-ink" />
        <button form={"del_" + taskId} type="submit" className="rounded-full bg-danger px-3 py-1.5 text-[12px] font-medium text-white hover:brightness-95">
          Delete this task
        </button>
      </span>
    </details>
  );
}

/** Three-dots menu on each task card (Lead Team Tasks & Ops Person My Tasks) with "Delete this task". */
export function TaskMoreMenu({ taskId, back }: { taskId: string; back: string }) {
  return (
    <details className="relative ml-auto shrink-0 open:z-30">
      <summary
        aria-label="Task actions"
        className="flex size-7 cursor-pointer list-none items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-sunk hover:text-ink [&::-webkit-details-marker]:hidden"
      >
        <Icon name="more" size={14} />
      </summary>
      <CloseOnOutside />
      <form
        action={deleteTaskAction}
        className="absolute right-0 top-full z-30 mt-1.5 flex w-[230px] flex-col gap-2 rounded-[14px] border border-card-line bg-surface p-3 shadow-float whitespace-normal"
      >
        <input type="hidden" name="taskId" value={taskId} />
        <input type="hidden" name="back" value={back} />
        <span className="flex items-center gap-1.5 text-[12px] font-medium text-danger">
          <Icon name="trash" size={13} />
          Delete this task
        </span>
        <input
          name="reason"
          required
          minLength={3}
          placeholder="Short reason (e.g. duplicate)"
          aria-label="Reason for deleting this task"
          className="rounded-[10px] border border-rule bg-sunk px-2.5 py-1.5 text-[12px] text-ink outline-none focus:border-ink"
        />
        <button
          type="submit"
          className="cursor-pointer rounded-full bg-danger px-3 py-1.5 text-[12px] font-medium text-white transition hover:brightness-95"
        >
          Delete this task
        </button>
      </form>
    </details>
  );
}
