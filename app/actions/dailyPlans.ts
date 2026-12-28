"use server";

import { safeBack, withMsg as withMsgAhead } from "@/lib/back";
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
  editPlanItems,
  mergePlanItems,
  nextPlanDateKey,
  planDateKey,
  problemWithPlanReview,
  problemWithPlanSubmit,
} from "@/lib/dailyPlans";
import { can, isLeadRole, refusal } from "@/lib/roles";
import { currentMember } from "@/lib/session";

function withMsg(href: string, msg: string): string {
  // The message goes before any #fragment, so the Overview's cards come back to themselves (21 Dec).
  return withMsgAhead(safeBack(href, "/"), msg);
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
  // Back to the plan the person was on (21 Dec: it went to the Drafts tab, which is a different list).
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
    const started = await saveDayPlan(member.id, date, { items, state: "approved", reviewedBy: member.id, reviewedAt: Date.now(), approvedAt: Date.now(), reviewComment: null }, member.id, "dayPlan.started", null);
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

  // The Lead Overview's Team Day Plans table picks the person with a radio named "on" (21 Dec).
  const targetMemberId = String(formData.get("memberId") ?? formData.get("on") ?? "").trim();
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
      ...(state === "approved" ? { approvedAt: Date.now() } : {}),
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
  const [dueDate = "", dueTime = ""] = String(formData.get("dueAt") ?? "").split("T");
  const chosenDue = parseColomboTimeOnDate(dueDate, dueTime);
  if (chosenDue !== null && chosenDue < Date.now()) redirect(withMsg(back, "That time has already passed. Pick a later one."));
  const mins = Number(formData.get("estimatedMinutes") ?? "");
  const estimatedMinutes = Number.isFinite(mins) && mins > 0 ? Math.min(480, Math.round(mins)) : null;
  const priorityRaw = String(formData.get("priority") ?? "P2");
  const priority = (["P1", "P2", "P3", "P4", "P5"] as const).find((p) => p === priorityRaw) ?? "P2";

  const created = await createManagedTask(
    {
      kind: "remind",
      title,
      body: instructions || title,
      assigneeId: targetMemberId,
      // With no time chosen it is due on the plan's day.
      dueAt: chosenDue ?? parseColomboTimeOnDate(date, "23:59") ?? Date.now(),
      state: "open",
      subjectType: null,
      subjectId: null,
      link: null,
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: member.id,
      scope: "team",
      priority,
      estimatedMinutes,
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
    [created.id]: { estimatedMinutes, remarks: instructions ? "Added by Ops Lead: " + instructions : "Added by Ops Lead" },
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
  redirect(withMsg(back, "Task added to member's plan.") + "&saved=1");
}

/** A Lead edits a member's plan (OPS-02): remove tasks, change order, minutes and remarks. The plan's state stays. */
export async function leadEditPlanAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const back = String(formData.get("back") ?? "/?view=plans");
  if (!can(member, "plan.review") || !can(member, "task.assign")) redirect(withMsg(back, refusal("plan.review")));

  const targetMemberId = String(formData.get("memberId") ?? "").trim();
  const date = String(formData.get("date") ?? "").trim() || planDateKey();
  const existing = await getDayPlan(targetMemberId, date);
  if (!existing) redirect(withMsg(back, "There is no plan to edit yet."));

  const num = (v: FormDataEntryValue | null) => (v === null || String(v).trim() === "" ? null : Number(v));
  const edits = Object.fromEntries(
    existing.items.map((i) => [
      i.taskId,
      {
        order: num(formData.get("order_" + i.taskId)) ?? undefined,
        estimatedMinutes: num(formData.get("mins_" + i.taskId)),
        remarks: String(formData.get("remarks_" + i.taskId) ?? i.remarks),
        remove: formData.get("remove_" + i.taskId) === "on",
      },
    ]),
  );
  const items = editPlanItems(existing.items, edits);
  const removed = existing.items.length - items.length;
  await saveDayPlan(targetMemberId, date, { items }, member.id, "dayPlan.lead_edited", removed ? `Lead removed ${removed} task(s)` : "Lead edited the plan");

  await notifyMember({
    recipientId: targetMemberId,
    type: "dayPlan.lead_edited",
    title: `Ops Lead changed your ${date} plan`,
    body: `${member.name} changed your plan${removed ? ` and took ${removed} task(s) off it` : ""}.`,
    subjectType: "dayPlan",
    subjectId: existing.id,
    link: "/?view=plan",
    priority: "normal",
  });

  revalidatePath("/");
  redirect(withMsg(back, "Plan saved."));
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

  // Only an Ops person reports the day to a Lead.
  const leads = isLeadRole(member) ? [] : db.members.filter((m) => m.active && isLeadRole(m));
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
      (isLeadRole(member) ? "Day finished." : "End-of-day shared with Ops Lead.") +
        (eod.carriedForwardIds.length > 0 ? ` ${eod.carriedForwardIds.length} unfinished task(s) carried into next working day's draft plan.` : ""),
    ),
  );
}
