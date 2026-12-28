/**
 * Pure business rules for Ops Daily Plans & End-of-Day carry-forward (14 Dec, P1C/P3).
 *
 * No database calls, no side effects — every transition and calculation is unit-tested.
 */
import type { Id, OpsCallLog, OpsDayPlan, OpsDayPlanEod, OpsDayPlanItem, OpsTask } from "@/data/types";
import { addWorkingDays, colomboDate, COLOMBO_OFFSET_MS, DAY } from "./calendar";

export const PLAN_STATE_LABEL: Record<OpsDayPlan["state"], string> = {
  draft: "Draft",
  submitted: "Pending approval",
  approved: "Approved",
  revision_required: "Revision required",
};

/** Colombo YYYY-MM-DD date string for an instant. */
export function planDateKey(now = Date.now()): string {
  return colomboDate(now);
}

/** Next Colombo working day as YYYY-MM-DD, skipping weekends and configured holidays. */
export function nextPlanDateKey(fromDate: string, holidays: string[] = []): string {
  const [y, m, d] = fromDate.split("-").map(Number);
  // Noon Colombo on fromDate so DST/boundary shifts can never skew the date.
  const noonUtc = Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0) - COLOMBO_OFFSET_MS;
  return colomboDate(addWorkingDays(noonUtc, 1, holidays));
}

/**
 * Validates submitting a daily plan to the Ops Lead.
 * Ensures every referenced task belongs to the member and is not another person's task.
 */
export function problemWithPlanSubmit(
  memberId: Id,
  items: OpsDayPlanItem[],
  allTasks: OpsTask[],
): string | null {
  if (items.length === 0) return "Add at least one task to your plan before submitting for approval.";
  const byId = new Map(allTasks.map((t) => [t.id, t]));
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.taskId)) return "The same task appears twice in this plan.";
    seen.add(item.taskId);
    const task = byId.get(item.taskId);
    if (!task) return "One of the selected tasks no longer exists.";
    if (task.assigneeId !== memberId) return "You can only include your own tasks in your daily plan.";
    if (task.scope === "personal") return "Private personal notes cannot be submitted in a team daily plan.";
  }
  return null;
}

/** Validates lead review of a daily plan. */
export function problemWithPlanReview(
  decision: string,
  comment: string,
): string | null {
  if (decision !== "approved" && decision !== "revision_required") {
    return "Choose Approve or Request revision.";
  }
  if (decision === "revision_required" && comment.trim().length < 3) {
    return "Write a short comment explaining what needs to be revised.";
  }
  return null;
}

/**
 * Builds the next plan item list while preserving the `planned` vs mid-day `additional` marker:
 * once a plan is approved, any newly added task is marked `planned: false`.
 */
export function mergePlanItems(
  existing: OpsDayPlan | null,
  selectedTaskIds: Id[],
  meta: Record<Id, { estimatedMinutes?: number | null; expectedFinishAt?: number | null; remarks?: string }> = {},
): OpsDayPlanItem[] {
  const wasApproved = existing?.state === "approved";
  const prevByTask = new Map((existing?.items ?? []).map((i) => [i.taskId, i]));
  const unique = [...new Set(selectedTaskIds)];
  return unique.map((taskId, idx) => {
    const prev = prevByTask.get(taskId);
    const m = meta[taskId];
    return {
      taskId,
      planned: prev ? prev.planned : !wasApproved,
      order: idx + 1,
      estimatedMinutes: m?.estimatedMinutes !== undefined ? m.estimatedMinutes : (prev?.estimatedMinutes ?? null),
      expectedFinishAt: m?.expectedFinishAt !== undefined ? m.expectedFinishAt : (prev?.expectedFinishAt ?? null),
      remarks: m?.remarks !== undefined ? m.remarks : (prev?.remarks ?? ""),
    };
  });
}

/**
 * A Lead's edit of a member's plan (OPS-02): drop the removed tasks, set minutes (5-480, else none) and remarks,
 * reorder by the numbers given (ties keep the old order), and number them 1, 2, 3 again.
 */
export function editPlanItems(
  items: OpsDayPlanItem[],
  edits: Record<Id, { order?: number; estimatedMinutes?: number | null; remarks?: string; remove?: boolean }>,
): OpsDayPlanItem[] {
  return items
    .filter((i) => !edits[i.taskId]?.remove)
    .map((i) => {
      const e = edits[i.taskId] ?? {};
      const mins = e.estimatedMinutes === undefined ? i.estimatedMinutes : e.estimatedMinutes;
      return {
        item: {
          ...i,
          estimatedMinutes: mins !== null && Number.isFinite(mins) && mins >= 5 ? Math.min(480, Math.round(mins)) : null,
          remarks: e.remarks === undefined ? i.remarks : e.remarks.trim(),
        },
        at: Number.isFinite(e.order) ? (e.order as number) : i.order,
        was: i.order,
      };
    })
    .sort((a, b) => a.at - b.at || a.was - b.was)
    .map(({ item }, idx) => ({ ...item, order: idx + 1 }));
}

export interface PlanPerformance {
  plannedTotal: number;
  plannedCompleted: number;
  addedTotal: number;
  addedCompleted: number;
  /** Percentage of approved planned tasks completed; null when denominator is 0. */
  planCompletionPct: number | null;
}

/** Computes plan completion strictly against planned tasks, reporting mid-day additions separately. */
export function computePlanPerformance(plan: OpsDayPlan | null, tasks: OpsTask[]): PlanPerformance {
  if (!plan || plan.items.length === 0) {
    return { plannedTotal: 0, plannedCompleted: 0, addedTotal: 0, addedCompleted: 0, planCompletionPct: null };
  }
  const byId = new Map(tasks.map((t) => [t.id, t]));
  let plannedTotal = 0;
  let plannedCompleted = 0;
  let addedTotal = 0;
  let addedCompleted = 0;
  for (const item of plan.items) {
    const t = byId.get(item.taskId);
    const done = t?.state === "done";
    if (item.planned) {
      plannedTotal++;
      if (done) plannedCompleted++;
    } else {
      addedTotal++;
      if (done) addedCompleted++;
    }
  }
  const planCompletionPct = plannedTotal > 0 ? Math.round((plannedCompleted / plannedTotal) * 100) : null;
  return { plannedTotal, plannedCompleted, addedTotal, addedCompleted, planCompletionPct };
}

/** Computes the End-of-Day snapshot from the member's plan, tasks, and calls for that Colombo day. */
export function computeEodSummary(
  memberId: Id,
  plan: OpsDayPlan | null,
  tasks: OpsTask[],
  calls: OpsCallLog[],
  date: string,
  blockers: string,
  remarks: string,
  now = Date.now(),
): OpsDayPlanEod {
  const [y, m, d] = date.split("-").map(Number);
  const start = Date.UTC(y, (m || 1) - 1, d || 1, 0, 0, 0) - COLOMBO_OFFSET_MS;
  const end = start + DAY;

  const planIds = new Set((plan?.items ?? []).map((i) => i.taskId));
  const mine = tasks.filter((t) => t.assigneeId === memberId && t.scope !== "personal");

  const completedIds = mine
    .filter((t) => t.state === "done" && ((t.doneAt !== null && t.doneAt >= start && t.doneAt < end) || planIds.has(t.id)))
    .map((t) => t.id);

  const pendingTasks = mine.filter((t) => t.state === "open" && (planIds.has(t.id) || t.dueAt < end));
  const pendingIds = pendingTasks.map((t) => t.id);
  // Every unfinished planned or due-today/overdue task is carried forward with the same task ID & deadline.
  const carriedForwardIds = [...pendingIds];

  const followUpsCompleted = calls.filter((c) => c.by === memberId && c.at >= start && c.at < end).length;

  return {
    submittedAt: now,
    completedIds,
    pendingIds,
    carriedForwardIds,
    followUpsCompleted,
    blockers: blockers.trim(),
    remarks: remarks.trim(),
  };
}

/** Builds next working day's draft plan items from carried-forward task IDs without duplicating existing items. */
export function buildCarryForwardItems(
  existingNextPlan: OpsDayPlan | null,
  carriedTaskIds: Id[],
): OpsDayPlanItem[] {
  const existingItems = existingNextPlan?.items ?? [];
  const seen = new Set(existingItems.map((i) => i.taskId));
  const added: OpsDayPlanItem[] = [];
  for (const taskId of carriedTaskIds) {
    if (seen.has(taskId)) continue;
    seen.add(taskId);
    added.push({
      taskId,
      planned: true,
      order: existingItems.length + added.length + 1,
      estimatedMinutes: null,
      expectedFinishAt: null,
      remarks: "Carried forward",
    });
  }
  return [...existingItems, ...added];
}

/** The tasks an approved plan holds in Today, in plan order. One moved out after the approval is let go. */
export function pinnedToday(plan: OpsDayPlan | null, tasks: OpsTask[]): Id[] {
  // A plan approved before `approvedAt` existed still has its review time.
  const approvedAt = plan?.approvedAt ?? (plan?.state === "approved" ? plan.reviewedAt ?? 0 : null);
  if (!plan || approvedAt === null) return [];
  const left = new Map(tasks.map((t) => [t.id, t.leftTodayAt ?? 0]));
  return [...plan.items].sort((a, b) => a.order - b.order).map((i) => i.taskId).filter((id) => (left.get(id) ?? 0) <= approvedAt);
}
