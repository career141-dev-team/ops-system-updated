/**
 * Where a new task goes (owner, 15 Dec): the person picks Today, Follow Up, Waiting for or Later, and a date if
 * they have one. Before this, a task with no date was due tomorrow morning and landed in Later.
 */
const COLOMBO = 5.5 * 3_600_000;
const DAY = 86_400_000;

export const PLACEMENTS = [
  { key: "today", label: "Today" },
  { key: "followup", label: "Follow Up" },
  { key: "waiting", label: "Waiting for" },
  { key: "later", label: "Later" },
] as const;

export interface Placed {
  dueAt: number;
  followUp: boolean;
  workState: "open" | "waiting";
  waitingOn: string | null;
}

export function placeNewTask(input: { placement: string; dueAt: number | null; waitingOn: string }, now: number): Placed | { problem: string } {
  const start = Math.floor((now + COLOMBO) / DAY) * DAY - COLOMBO;
  const endOfToday = start + DAY - 60_000;
  const waitingOn = input.waitingOn.trim();
  if (input.placement === "waiting" && !waitingOn) return { problem: "Write who or what you are waiting for." };
  // Never swap the chosen time for another one without saying so (16 Dec test).
  if (input.dueAt !== null && input.dueAt >= start && input.dueAt < now) return { problem: "That time has already passed. Pick a later one." };
  let dueAt = input.dueAt;
  // Later with no date is tomorrow at 9 am; everything else with no date is today.
  if (dueAt === null) dueAt = input.placement === "later" ? start + DAY + 9 * 3_600_000 : endOfToday;
  return {
    dueAt,
    followUp: input.placement === "followup",
    workState: input.placement === "waiting" ? "waiting" : "open",
    waitingOn: input.placement === "waiting" ? waitingOn : null,
  };
}

/**
 * Dragging a card to another column (owner, 15 Dec): what changes on the task, or why it cannot move.
 * A task the system made keeps its deadline, so only Follow Up and Waiting for are open to it; the Move to
 * button asks for a reason when its date has to move.
 */
export function moveToColumn(
  task: { dueAt: number; subjectType: string | null; approvalState?: string; waitingOn?: string | null; workState?: string },
  column: string,
  now: number,
): { patch: { dueAt: number; followUp: boolean; workState: "open" | "in_progress" | "waiting"; waitingOn: string | null; leftTodayAt: number | null } } | { problem: string } {
  const start = Math.floor((now + COLOMBO) / DAY) * DAY - COLOMBO;
  const endOfToday = start + DAY - 60_000;
  if (task.approvalState === "pending") return { problem: "It waits for your Ops Lead's decision, and moves when they decide." };
  if (column === "done") return { problem: "Open the task and write one line about what happened to close it." };
  if (!["late", "today", "waits", "later"].includes(column)) return { problem: "That is not a column." };
  if (task.subjectType !== null && (column === "today" || column === "later")) return { problem: "The system gave this task a deadline. Use Move to, and say why it moves." };
  const keep = { dueAt: task.dueAt };
  // Moving a card keeps what the person said they are doing.
  const workState = task.workState === "in_progress" ? ("in_progress" as const) : ("open" as const);
  if (column === "late") return { patch: { ...keep, followUp: true, workState, waitingOn: null, leftTodayAt: now } };
  if (column === "waits") return { patch: { ...keep, followUp: false, workState: "waiting", waitingOn: task.waitingOn || "Waiting for a reply", leftTodayAt: null } };
  if (column === "today") return { patch: { dueAt: task.dueAt >= start && task.dueAt < start + DAY ? task.dueAt : endOfToday, followUp: false, workState, waitingOn: null, leftTodayAt: null } };
  return { patch: { dueAt: task.dueAt >= start + DAY ? task.dueAt : start + DAY + 9 * 3_600_000, followUp: false, workState, waitingOn: null, leftTodayAt: now } };
}

/** The status a person sees and sets on a task (16 Dec test: shown on Today, Plan the Day and Tasks). */
export const STATUS_LABEL = { open: "Open", in_progress: "In progress", followup: "Follow Up", waiting: "Waiting for", done: "Done" } as const;
export type TaskStatus = keyof typeof STATUS_LABEL;

export function statusOf(t: { state: string; workState?: string; followUp?: boolean }): TaskStatus {
  if (t.state === "done") return "done";
  if (t.workState === "waiting") return "waiting";
  if (t.followUp) return "followup";
  return t.workState === "in_progress" ? "in_progress" : "open";
}

export function setStatus(
  task: { approvalState?: string; followUp?: boolean; waitingOn?: string | null },
  status: string,
  waitingOn: string,
  now: number,
): { patch: { workState: "open" | "in_progress" | "waiting"; followUp: boolean; waitingOn: string | null; leftTodayAt?: number | null } } | { problem: string } {
  if (task.approvalState === "pending") return { problem: "It waits for your Ops Lead's decision, and changes when they decide." };
  if (status !== "open" && status !== "in_progress" && status !== "followup" && status !== "waiting") return { problem: "That is not a status." };
  const waiting = status === "waiting";
  return {
    patch: {
      workState: status === "followup" ? "open" : status,
      followUp: status === "followup",
      waitingOn: waiting ? waitingOn.trim() || task.waitingOn || "Waiting for a reply" : null,
      // Follow Up leaves today's approved plan; leaving Follow Up comes back to it.
      ...(status === "followup" ? { leftTodayAt: now } : task.followUp ? { leftTodayAt: null } : {}),
    },
  };
}
