"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { desk } from "@/data/desk";
import { createApprovalRequest, decideApprovalRequest, listPendingApprovals } from "@/data/domains/approvals";
import { getDayPlan, saveDayPlan } from "@/data/domains/dailyPlans";
import { notifyMember } from "@/data/domains/notifications";
import { createManagedTask, updateManagedTask } from "@/data/domains/tasks";
import { COLOMBO_OFFSET_MS } from "@/lib/calendar";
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

function parseColomboTimeOnDate(date: string, hhmm: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  if (!m || !d) return null;
  return Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(m[1]), Number(m[2])) - COLOMBO_OFFSET_MS;
}

function readPlanSelection(formData: FormData, date: string) {
  const rawIds = formData.getAll("taskIds").map((v) => String(v).trim()).filter(Boolean);
  const withOrder = rawIds.map((id, idx) => {
    const ord = Number(formData.get("ord_" + id) ?? "");
    return { id, ord: Number.isFinite(ord) && ord > 0 ? ord : idx + 1, idx };
  });
  withOrder.sort((a, b) => a.ord - b.ord || a.idx - b.idx);
  const taskIds = withOrder.map((x) => x.id);
  const meta: Record<string, { estimatedMinutes?: number | null; expectedFinishAt?: number | null; remarks?: string }> = {};
  for (const id of taskIds) {
    const estRaw = Number(formData.get("est_" + id) ?? "");
    const finRaw = String(formData.get("fin_" + id) ?? "").trim();
    const remarks = String(formData.get("rem_" + id) ?? "").trim();
    meta[id] = {
      estimatedMinutes: Number.isFinite(estRaw) && estRaw > 0 ? Math.min(480, Math.round(estRaw)) : null,
      expectedFinishAt: finRaw ? parseColomboTimeOnDate(date, finRaw) : null,
      remarks,
    };
  }
  return { taskIds, meta };
}

/** Save or update the signed-in member's Daily Plan draft (or add mid-day tasks after approval). */
export async function saveDayPlanAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const back = String(formData.get("back") ?? "/?view=plan");
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));

  const date = String(formData.get("date") ?? "").trim() || planDateKey();
  const { taskIds, meta } = readPlanSelection(formData, date);
  const existing = await getDayPlan(member.id, date);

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
  const { taskIds, meta } = readPlanSelection(formData, date);
  const db = await desk();
  const existing = await getDayPlan(member.id, date);

  const items = taskIds.length > 0 ? mergePlanItems(existing, taskIds, meta) : (existing?.items ?? []);
  const problem = problemWithPlanSubmit(member.id, items, db.tasks);
  if (problem) redirect(withMsg(back, problem));

  // A Lead answers to nobody for their own day: the plan starts at once (owner, 15 Dec).
  if (isLeadRole(member)) {
    const started = await saveDayPlan(member.id, date, { items, state: "approved", reviewedBy: member.id, reviewedAt: Date.now(), reviewComment: null }, member.id, "dayPlan.started", null);
    // A request sent before this rule would otherwise wait for ever.
    for (const apr of (await listPendingApprovals(null)).filter((x) => x.kind === "day_plan" && x.subjectId === started.id)) await decideApprovalRequest(apr.id, "approved", member.id, null);
    revalidatePath("/");
    redirect(withMsg(back, "Your day is planned. Start working."));
  }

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
    link: "/?view=plan&tab=progress",
    priority: state === "approved" ? "normal" : "high",
  });

  revalidatePath("/");
  revalidatePath("/notifications");
  redirect(withMsg(back, state === "approved" ? "Daily plan approved." : "Revision requested."));
}

/** Ops Lead adds a task directly into a team member's Daily Plan with audit & notification. */
export async function leadAddTaskToPlanAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const back = String(formData.get("back") ?? "/?view=plans");
  if (!can(member, "plan.review") || !can(member, "task.assign")) {
    redirect(withMsg(back, refusal("plan.review")));
  }

  const targetMemberId = String(formData.get("memberId") ?? "").trim();
  const date = String(formData.get("date") ?? "").trim() || planDateKey();
  const title = String(formData.get("title") ?? "").trim();
  const instructions = String(formData.get("instructions") ?? "").trim() || null;
  if (!targetMemberId || title.length < 2) redirect(withMsg(back, "Write a task title to add to the plan."));

  const created = await createManagedTask(
    {
      kind: "remind",
      title,
      body: instructions || title,
      assigneeId: targetMemberId,
      // Added to a day's plan, so it is due that day.
      dueAt: parseColomboTimeOnDate(date, "23:59") ?? Date.now(),
      state: "open",
      subjectType: null,
      subjectId: null,
      link: null,
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: member.id,
      scope: "team",
      priority: "P2",
      estimatedMinutes: 30,
      expectedFinishAt: null,
      workState: "open",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: false,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions,
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    member.id,
  );

  const existing = await getDayPlan(targetMemberId, date);
  const currentIds = (existing?.items ?? []).map((i) => i.taskId);
  const nextItems = mergePlanItems(existing, [...currentIds, created.id], {
    [created.id]: { estimatedMinutes: 30, remarks: instructions ? "Lead instruction: " + instructions : "Added by Ops Lead" },
  });
  await saveDayPlan(
    targetMemberId,
    date,
    { items: nextItems },
    member.id,
    "dayPlan.lead_added_task",
    `Lead added "${title}"`,
  );

  await notifyMember({
    recipientId: targetMemberId,
    type: "dayPlan.lead_added_task",
    title: `Ops Lead added a task to your ${date} plan`,
    body: `${member.name} added "${title}"${instructions ? " — " + instructions : "."}`,
    subjectType: "task",
    subjectId: created.id,
    link: "/tasks/" + created.id,
    priority: "high",
  });

  revalidatePath("/");
  revalidatePath("/notifications");
  redirect(withMsg(back, "Task added to member's plan."));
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
  const reviewRequested = String(formData.get("reviewRequested") ?? "") === "on";
  const eod = { ...computeEodSummary(member.id, existing, db.tasks, db.calls, date, blockers, remarks), reviewRequested };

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

  // Only an Ops person reports the day to a Lead.
  const leads = isLeadRole(member) ? [] : db.members.filter((m) => m.active && isLeadRole(m));
  for (const lead of leads) {
    await notifyMember({
      recipientId: lead.id,
      type: "dayPlan.eod",
      title: reviewRequested ? `${member.name} asks you to review their day` : `End-of-day summary: ${member.name}`,
      body: `${eod.completedIds.length} completed, ${eod.carriedForwardIds.length} carried forward${blockers ? " · Blocker: " + blockers : ""}.`,
      subjectType: "dayPlan",
      subjectId: existing?.id ?? date,
      link: `/?view=plans&panel=review-plan&on=${member.id}`,
      priority: blockers || reviewRequested ? "high" : "normal",
    });
  }

  revalidatePath("/");
  revalidatePath("/notifications");
  redirect(
    withMsg(
      back,
      (isLeadRole(member) ? "Day finished." : "End-of-day shared with Ops Lead.") +
        (eod.carriedForwardIds.length > 0 ? ` ${eod.carriedForwardIds.length} unfinished task(s) carried into next working day's draft plan.` : ""),
    ),
  );
}

/** The Ops Lead answers a member's request to look over their day. */
export async function reviewDayAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const back = String(formData.get("back") ?? "/?view=plans");
  if (!can(member, "plan.review")) redirect(withMsg(back, refusal("plan.review")));
  const targetMemberId = String(formData.get("memberId") ?? "");
  const date = String(formData.get("date") ?? "").trim() || planDateKey();
  const note = String(formData.get("note") ?? "").trim();
  const existing = await getDayPlan(targetMemberId, date);
  if (!existing?.eod) redirect(withMsg(back, "There is no end-of-day report to review."));
  await saveDayPlan(targetMemberId, date, { eod: { ...existing!.eod!, dayReviewedBy: member.id, dayReviewedAt: Date.now(), dayReviewNote: note } }, member.id, "dayPlan.eod_reviewed", note || null);
  await notifyMember({
    recipientId: targetMemberId,
    type: "dayPlan.eod_reviewed",
    title: `Your day was reviewed (${date})`,
    body: note || `${member.name} looked over your tasks.`,
    subjectType: "dayPlan",
    subjectId: existing!.id,
    link: "/?view=plan&tab=progress",
    priority: "normal",
  });
  revalidatePath("/");
  redirect(withMsg(back, "Marked as reviewed."));
}
