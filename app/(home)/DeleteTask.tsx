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
    <details>
      <summary className="t-small w-fit cursor-pointer text-danger">Delete</summary>
      <span className="mt-2 flex flex-wrap items-center gap-2">
        <input form={"del_" + taskId} name="reason" required minLength={3} placeholder="Why delete it?" aria-label="Reason for deleting" className="t-small rounded-[10px] bg-sunk px-2 py-1.5 text-ink" />
        <button form={"del_" + taskId} type="submit" className="t-small rounded-full border border-danger px-3 py-1.5 text-danger">
          Delete task
        </button>
      </span>
    </details>
  );
}
