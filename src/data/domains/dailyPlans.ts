import "server-only";

import { convexMutation, convexQuery, usingConvex } from "@/data/convexClient";
import { repo } from "@/data/store";
import type { Id, OpsDayPlan } from "@/data/types";

function missingFn(err: unknown): boolean {
  return err instanceof Error && /Could not find (public )?function/i.test(err.message);
}

export async function getDayPlan(memberId: Id, date: string): Promise<OpsDayPlan | null> {
  if (usingConvex()) {
    try {
      return await convexQuery<OpsDayPlan | null>("ops/data:dayPlanByMemberDate", { memberId, date });
    } catch (err) {
      if (missingFn(err)) return repo.dayPlanByMemberDate(memberId, date);
      throw err;
    }
  }
  return repo.dayPlanByMemberDate(memberId, date);
}

export async function listDayPlansForDate(date: string): Promise<OpsDayPlan[]> {
  if (usingConvex()) {
    try {
      return await convexQuery<OpsDayPlan[]>("ops/data:dayPlansByDate", { date });
    } catch (err) {
      if (missingFn(err)) return repo.dayPlansByDate(date);
      throw err;
    }
  }
  return repo.dayPlansByDate(date);
}

export async function saveDayPlan(
  memberId: Id,
  date: string,
  patch: Partial<OpsDayPlan>,
  by: Id,
  action: string,
  reason: string | null = null,
): Promise<OpsDayPlan> {
  if (usingConvex()) {
    return convexMutation<OpsDayPlan>("ops/data:upsertDayPlan", { memberId, date, patch, by, action, reason });
  }
  return repo.upsertDayPlan(memberId, date, patch, by, action, reason);
}
