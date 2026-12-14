"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { desk } from "@/data/desk";
import { createApprovalRequest, decideApprovalRequest, listPendingApprovals } from "@/data/domains/approvals";
import { getDayPlan, saveDayPlan } from "@/data/domains/dailyPlans";
import { notifyMember } from "@/data/domains/notifications";
import { updateManagedTask } from "@/data/domains/tasks";
import {
  buildCarryForwardItems,
  computeEodSummary,
  mergePlanItems,
  nextPlanDateKey,
  planDateKey,
  problemWithPlanReview,
  problemWithPlanSubmit,
} from "@/lib/dailyPlans";
import { can, isLeadRole, refusal } from "@/lib/roles";
import { currentMember } from "@/lib/session";

function withMsg(href: string, msg: string): string {
  const safe = href.startsWith("/") && !href.startsWith("//") ? href : "/";
  const sep = safe.includes("?") ? "&" : "?";
  return safe + sep + "msg=" + encodeURIComponent(msg);
}

/** Save or update the signed-in member's Daily Plan draft (or add mid-day tasks after approval). */
export async function saveDayPlanAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const back = String(formData.get("back") ?? "/?view=plan");
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));

  const date = String(formData.get("date") ?? "").trim() || planDateKey();
  const taskIds = formData.getAll("taskIds").map((v) => String(v).trim()).filter(Boolean);
  const existing = await getDayPlan(member.id, date);

  const meta: Record<string, { estimatedMinutes?: number | null; remarks?: string }> = {};
  for (const id of taskIds) {
    const estRaw = Number(formData.get("est_" + id) ?? "");
    const remarks = String(formData.get("rem_" + id) ?? "").trim();
    meta[id] = {
      estimatedMinutes: Number.isFinite(estRaw) && estRaw > 0 ? Math.min(480, Math.round(estRaw)) : null,
      remarks,
    };
  }

  const items = mergePlanItems(existing, taskIds, meta);
  await saveDayPlan(member.id, date, { items }, member.id, "dayPlan.saved", null);

  revalidatePath("/");
  redirect(withMsg(back, "Plan saved."));
}

/** Submit (or resubmit after revision) the member's Daily Plan to the Ops Lead for approval. */
export async function submitDayPlanAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const back = String(formData.get("back") ?? "/?view=plan");
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));

  const date = String(formData.get("date") ?? "").trim() || planDateKey();
  const taskIds = formData.getAll("taskIds").map((v) => String(v).trim()).filter(Boolean);
  const db = await desk();
  const existing = await getDayPlan(member.id, date);

  const meta: Record<string, { estimatedMinutes?: number | null; remarks?: string }> = {};
  for (const id of taskIds) {
    const estRaw = Number(formData.get("est_" + id) ?? "");
    const remarks = String(formData.get("rem_" + id) ?? "").trim();
    meta[id] = {
      estimatedMinutes: Number.isFinite(estRaw) && estRaw > 0 ? Math.min(480, Math.round(estRaw)) : null,
      remarks,
    };
  }

  const items = taskIds.length > 0 ? mergePlanItems(existing, taskIds, meta) : (existing?.items ?? []);
  const problem = problemWithPlanSubmit(member.id, items, db.tasks);
  if (problem) redirect(withMsg(back, problem));

  const nextRevision = existing && existing.submittedAt ? existing.revision + 1 : (existing?.revision ?? 1);
  const saved = await saveDayPlan(
    member.id,
    date,
    {
      items,
      state: "submitted",
      revision: nextRevision,
      submittedAt: Date.now(),
      reviewComment: null,
    },
    member.id,
    "dayPlan.submitted",
    `Revision ${nextRevision}`,
  );

  await createApprovalRequest(
    {
      kind: "day_plan",
      subjectType: "dayPlan",
      subjectId: saved.id,
      version: nextRevision,
      requesterId: member.id,
      reviewerId: null,
      state: "pending",
      reason: null,
      note: null,
      decidedAt: null,
    },
    member.id,
  );

  const leads = db.members.filter((m) => m.active && isLeadRole(m) && m.id !== member.id);
  for (const lead of leads) {
    await notifyMember({
      recipientId: lead.id,
      type: "dayPlan.submitted",
      title: `Daily plan submitted by ${member.name}`,
      body: `${items.length} ${items.length === 1 ? "task" : "tasks"} planned for ${date} (rev ${nextRevision}).`,
      subjectType: "dayPlan",
      subjectId: saved.id,
      link: `/?view=plans&panel=review-plan&on=${member.id}`,
      priority: "high",
    });
  }

  revalidatePath("/");
  revalidatePath("/notifications");
  redirect(withMsg(back, "Daily plan submitted to Ops Lead for approval."));
}

/** Ops Lead approves or requests revision on a team member's Daily Plan. */
export async function reviewDayPlanAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const back = String(formData.get("back") ?? "/?view=plans");
  if (!can(member, "plan.review")) redirect(withMsg(back, refusal("plan.review")));

  const targetMemberId = String(formData.get("memberId") ?? "").trim();
  const date = String(formData.get("date") ?? "").trim() || planDateKey();
  const decision = String(formData.get("decision") ?? "").trim();
  const comment = String(formData.get("comment") ?? "").trim();

  const problem = problemWithPlanReview(decision, comment);
  if (problem) redirect(withMsg(back, problem));

  const existing = await getDayPlan(targetMemberId, date);
  if (!existing) redirect(withMsg(back, "That member has not created a plan for " + date + " yet."));

  const state = decision as "approved" | "revision_required";
  await saveDayPlan(
    targetMemberId,
    date,
    {
      state,
      reviewedBy: member.id,
      reviewedAt: Date.now(),
      reviewComment: comment || null,
    },
    member.id,
    "dayPlan." + state,
    comment || null,
  );

  const pending = await listPendingApprovals(null);
  for (const apr of pending.filter((a) => a.kind === "day_plan" && a.subjectId === existing.id)) {
    await decideApprovalRequest(apr.id, state, member.id, comment || null);
  }

  await notifyMember({
    recipientId: targetMemberId,
    type: "dayPlan." + state,
    title: state === "approved" ? `Daily plan approved (${date})` : `Daily plan revision requested (${date})`,
    body: state === "approved" ? `${member.name} approved your daily plan.` : `${member.name}: ${comment}`,
    subjectType: "dayPlan",
    subjectId: existing.id,
    link: "/?view=plan",
    priority: state === "approved" ? "normal" : "high",
  });

  revalidatePath("/");
  revalidatePath("/notifications");
  redirect(withMsg(back, state === "approved" ? "Daily plan approved." : "Revision requested."));
}

/**
 * Member submits End-of-Day summary:
 * - Saves EOD snapshot on today's plan.
 * - Automatically carries unfinished tasks forward into the next Colombo working day's draft plan
 *   while preserving their original task IDs and deadlines.
 */
export async function submitEodSummaryAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const back = String(formData.get("back") ?? "/?view=plan");
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));

  const date = String(formData.get("date") ?? "").trim() || planDateKey();
  const blockers = String(formData.get("blockers") ?? "").trim();
  const remarks = String(formData.get("remarks") ?? "").trim();

  const db = await desk();
  const existing = await getDayPlan(member.id, date);
  const eod = computeEodSummary(member.id, existing, db.tasks, db.calls, date, blockers, remarks);

  await saveDayPlan(member.id, date, { eod }, member.id, "dayPlan.eod_submitted", remarks || blockers || null);

  // Auto-seed unfinished tasks into the next Colombo working day's draft plan (confirmed decision).
  if (eod.carriedForwardIds.length > 0) {
    const holidays = db.holidays.map((h) => h.date);
    const nextDate = nextPlanDateKey(date, holidays);
    const nextPlan = await getDayPlan(member.id, nextDate);
    const carriedItems = buildCarryForwardItems(nextPlan, eod.carriedForwardIds);
    await saveDayPlan(
      member.id,
      nextDate,
      { items: carriedItems, state: nextPlan?.state ?? "draft" },
      member.id,
      "dayPlan.carry_forward",
      `Carried forward ${eod.carriedForwardIds.length} task(s) from ${date}`,
    );
    for (const tid of eod.carriedForwardIds) {
      await updateManagedTask(tid, { carriedFromDate: date }, member.id, "task.carried_forward", `From ${date} to ${nextDate}`);
    }
  }

  const leads = db.members.filter((m) => m.active && isLeadRole(m) && m.id !== member.id);
  for (const lead of leads) {
    await notifyMember({
      recipientId: lead.id,
      type: "dayPlan.eod",
      title: `End-of-day summary: ${member.name}`,
      body: `${eod.completedIds.length} completed, ${eod.carriedForwardIds.length} carried forward${blockers ? " · Blocker: " + blockers : ""}.`,
      subjectType: "dayPlan",
      subjectId: existing?.id ?? date,
      link: `/?view=plans&panel=review-plan&on=${member.id}`,
      priority: blockers ? "high" : "normal",
    });
  }

  revalidatePath("/");
  revalidatePath("/notifications");
  redirect(
    withMsg(
      back,
      eod.carriedForwardIds.length > 0
        ? `End-of-day shared with Ops Lead. ${eod.carriedForwardIds.length} unfinished task(s) carried into next working day's draft plan.`
        : "End-of-day summary shared with Ops Lead.",
    ),
  );
}
