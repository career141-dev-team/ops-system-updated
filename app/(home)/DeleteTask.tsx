import { deleteTaskAction } from "@/app/actions/tasks";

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
      <span className="absolute right-0 top-full z-20 mt-1.5 flex w-[230px] flex-col gap-2 rounded-[14px] border border-card-line bg-surface p-3 shadow-float whitespace-normal">
        <input form={"del_" + taskId} name="reason" required minLength={3} placeholder="Why delete it?" aria-label="Reason for deleting" className="rounded-[10px] border border-rule bg-sunk px-2.5 py-1.5 text-[12px] text-ink" />
        <button form={"del_" + taskId} type="submit" className="rounded-full bg-danger px-3 py-1.5 text-[12px] font-medium text-white hover:brightness-95">
          Delete task
        </button>
      </span>
    </details>
  );
}
