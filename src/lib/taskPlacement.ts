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
  // A time earlier today means "today", not "already late".
  let dueAt = input.dueAt !== null && input.dueAt >= start && input.dueAt < now ? endOfToday : input.dueAt;
  // Later with no date is tomorrow at 9 am; everything else with no date is today.
  if (dueAt === null) dueAt = input.placement === "later" ? start + DAY + 9 * 3_600_000 : endOfToday;
  return {
    dueAt,
    followUp: input.placement === "followup",
    workState: input.placement === "waiting" ? "waiting" : "open",
    waitingOn: input.placement === "waiting" ? waitingOn : null,
  };
}
