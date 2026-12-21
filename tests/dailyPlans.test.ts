/**
 * Daily Plan lifecycle, revision, performance & EOD carry-forward rules (14 Dec, P1C/P3).
 */
import assert from "node:assert/strict";
import test from "node:test";

import type { OpsDayPlan, OpsTask } from "@/data/types";
import {
  buildCarryForwardItems,
  computeEodSummary,
  computePlanPerformance,
  editPlanItems,
  mergePlanItems,
  nextPlanDateKey,
  problemWithPlanReview,
  problemWithPlanSubmit,
} from "@/lib/dailyPlans";

const mkTask = (overrides: Partial<OpsTask>): OpsTask => ({
  id: "t1",
  kind: "remind",
  title: "Follow up",
  body: "Follow up with client",
  assigneeId: "m_a",
  dueAt: Date.UTC(2026, 11, 14, 10, 0),
  state: "open",
  subjectType: null,
  subjectId: null,
  link: null,
  outcome: null,
  doneBy: null,
  doneAt: null,
  createdAt: Date.UTC(2026, 11, 14, 3, 0),
  scope: "team",
  ...overrides,
});

test("nextPlanDateKey skips weekends and configured Sri Lanka holidays", () => {
  // 2026-12-18 is Friday -> next working day is Monday 2026-12-21
  assert.equal(nextPlanDateKey("2026-12-18", []), "2026-12-21");
  // If Monday 2026-12-21 is a holiday -> Tuesday 2026-12-22
  assert.equal(nextPlanDateKey("2026-12-18", ["2026-12-21"]), "2026-12-22");
});

test("problemWithPlanSubmit blocks empty plans, foreign tasks, and private personal notes", () => {
  const tOwn = mkTask({ id: "t_own", assigneeId: "m_a", scope: "team" });
  const tOther = mkTask({ id: "t_other", assigneeId: "m_b", scope: "team" });
  const tPrivate = mkTask({ id: "t_priv", assigneeId: "m_a", scope: "personal" });

  assert.notEqual(problemWithPlanSubmit("m_a", [], [tOwn]), null);
  assert.notEqual(
    problemWithPlanSubmit("m_a", [{ taskId: "t_other", planned: true, order: 1, estimatedMinutes: null, expectedFinishAt: null, remarks: "" }], [tOwn, tOther]),
    null,
  );
  assert.notEqual(
    problemWithPlanSubmit("m_a", [{ taskId: "t_priv", planned: true, order: 1, estimatedMinutes: null, expectedFinishAt: null, remarks: "" }], [tOwn, tPrivate]),
    null,
  );
  assert.equal(
    problemWithPlanSubmit("m_a", [{ taskId: "t_own", planned: true, order: 1, estimatedMinutes: 30, expectedFinishAt: null, remarks: "" }], [tOwn]),
    null,
  );
});

test("problemWithPlanReview requires a comment when requesting revision", () => {
  assert.equal(problemWithPlanReview("approved", ""), null);
  assert.notEqual(problemWithPlanReview("revision_required", ""), null);
  assert.equal(problemWithPlanReview("revision_required", "Move P1 client call to top"), null);
});

test("mergePlanItems marks tasks added after approval as planned=false and computes performance separately", () => {
  const approvedPlan: OpsDayPlan = {
    id: "p1",
    memberId: "m_a",
    date: "2026-12-14",
    revision: 1,
    state: "approved",
    items: [{ taskId: "t1", planned: true, order: 1, estimatedMinutes: 30, expectedFinishAt: null, remarks: "" }],
    submittedAt: 1,
    reviewedBy: "m_lead",
    reviewedAt: 2,
    reviewComment: null,
    eod: null,
    createdAt: 1,
    updatedAt: 2,
  };
  const merged = mergePlanItems(approvedPlan, ["t1", "t2"]);
  assert.equal(merged[0].planned, true);
  assert.equal(merged[1].planned, false);

  const perf = computePlanPerformance(
    { ...approvedPlan, items: merged },
    [mkTask({ id: "t1", state: "done" }), mkTask({ id: "t2", state: "open" })],
  );
  assert.equal(perf.plannedTotal, 1);
  assert.equal(perf.plannedCompleted, 1);
  assert.equal(perf.addedTotal, 1);
  assert.equal(perf.planCompletionPct, 100);
});

test("EOD summary and auto-carry-forward preserve task IDs without duplicating items", () => {
  const tDone = mkTask({ id: "t_done", state: "done", doneAt: Date.UTC(2026, 11, 14, 8, 0) });
  const tOpen = mkTask({ id: "t_open", state: "open" });
  const eod = computeEodSummary("m_a", null, [tDone, tOpen], [], "2026-12-14", "Waiting on JD", "Good progress");
  assert.deepEqual(eod.completedIds, ["t_done"]);
  assert.deepEqual(eod.carriedForwardIds, ["t_open"]);

  const carried = buildCarryForwardItems(null, eod.carriedForwardIds);
  assert.equal(carried.length, 1);
  assert.equal(carried[0].taskId, "t_open");
  assert.equal(carried[0].planned, true);

  // Running carry-forward a second time does not duplicate t_open.
  const carriedAgain = buildCarryForwardItems(
    { id: "p_next", memberId: "m_a", date: "2026-12-15", revision: 1, state: "draft", items: carried, submittedAt: null, reviewedBy: null, reviewedAt: null, reviewComment: null, eod: null, createdAt: 1, updatedAt: 1 },
    eod.carriedForwardIds,
  );
  assert.equal(carriedAgain.length, 1);
});

test("a Lead's plan edit removes, reorders and renumbers; minutes stay in 5-480 (OPS-02)", () => {
  const item = (taskId: string, order: number) => ({ taskId, planned: true, order, estimatedMinutes: 30, expectedFinishAt: null, remarks: "" });
  const out = editPlanItems([item("a", 1), item("b", 2), item("c", 3)], {
    a: { order: 4, estimatedMinutes: 999, remarks: "  later  " },
    b: { remove: true },
    c: { estimatedMinutes: 2 },
  });
  assert.deepEqual(out.map((i) => [i.taskId, i.order, i.estimatedMinutes, i.remarks]), [["c", 1, null, ""], ["a", 2, 480, "later"]]);
  assert.deepEqual(editPlanItems([item("a", 1), item("b", 2)], {}).map((i) => i.taskId), ["a", "b"]);
});
