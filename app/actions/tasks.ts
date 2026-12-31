"use server";

import { safeBack, withMsg as withMsgAhead } from "@/lib/back";
import { clockOf, dayBounds, dayShort } from "@/lib/myWorkView";
import { moveToColumn, placeNewTask, setStatus, type Placed } from "@/lib/taskPlacement";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { addFile, desk } from "@/data/desk";
import { createApprovalRequest, decideApprovalRequest, listPendingApprovals } from "@/data/domains/approvals";
import { notifyMember } from "@/data/domains/notifications";
import { getDayPlan, saveDayPlan } from "@/data/domains/dailyPlans";
import { createManagedTask, updateManagedTask } from "@/data/domains/tasks";
import { putBytes } from "@/data/fileStore";
import type { TaskPriority, TaskScope } from "@/data/types";
import { COLOMBO_OFFSET_MS, nextNineAm } from "@/lib/calendar";
import { mergePlanItems, nextPlanDateKey, planDateKey } from "@/lib/dailyPlans";
import { noteRecipients } from "@/lib/quickAdd";
import { keyFor, mimeFor, problemWithUpload, safeName, sha256 } from "@/lib/files";
import { can, isLeadRole, isOperationalOps, refusal } from "@/lib/roles";
import { currentMember } from "@/lib/session";
import { canEditTask, canViewTask, problemDeletingTask } from "@/lib/taskAccess";

const uploadsIn = (formData: FormData) => formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);

function problemWithFiles(files: File[]): string | null {
  // The server takes 26 MB a submit (next.config), so say it in words before it fails.
  if (files.reduce((sum, f) => sum + f.size, 0) > 25 * 1024 * 1024) return "Those files are over 25 MB together. Attach fewer at a time.";
  return files.map((f) => problemWithUpload({ name: f.name, size: f.size }, [".eml", ".msg"])).find(Boolean) ?? null;
}

async function saveTaskFiles(taskId: string, files: File[], by: string): Promise<void> {
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const key = keyFor("other", "task", taskId, file.name);
    const mime = mimeFor(file.name);
    await putBytes(key, bytes, mime);
    await addFile({ kind: "other", key, name: safeName(file.name), size: bytes.length, mime, sha256: sha256(bytes), subjectType: "task", subjectId: taskId, madeFrom: null, uploadedBy: by });
  }
}

function withMsg(href: string, msg: string): string {
  // The message goes before any #fragment, so a form on the Lead Overview can come back to its own card (21 Dec).
  return withMsgAhead(safeBack(href, "/"), msg);
}

function parseDueAt(raw: string, fallback: number): number {
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  // Treat YYYY-MM-DD or YYYY-MM-DDTHH:mm as Asia/Colombo local time.
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(trimmed);
  if (m) {
    const [, y, mo, d, hh = "17", mm = "00"] = m;
    return Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(hh), Number(mm)) - COLOMBO_OFFSET_MS;
  }
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function validPriority(raw: string): TaskPriority {
  return raw === "P1" || raw === "P2" || raw === "P3" || raw === "P4" || raw === "P5" ? raw : "P3";
}

/**
 * Create a task:
 * - Ops Lead / Admin (`task.assign`) can assign a team task to any active member, with optional lead sign-off.
 * - Ops Person (`task.do`) creates their own personal task or self-reminder only.
 */
export async function createTaskAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const back = String(formData.get("back") ?? "/");
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));

  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const instructions = String(formData.get("instructions") ?? "").trim() || null;
  const requestedAssignee = String(formData.get("assigneeId") ?? "").trim();
  const scopeRaw = String(formData.get("scope") ?? "").trim();
  const requiresApproval = String(formData.get("requiresApproval") ?? "") === "on";
  const priority = validPriority(String(formData.get("priority") ?? "P3"));
  const estRaw = Number(formData.get("estimatedMinutes") ?? "");
  const estimatedMinutes = Number.isFinite(estRaw) && estRaw > 0 ? Math.min(480, Math.round(estRaw)) : null;
  // The Lead Overview's one "Related position / client" box sends both as "type:id" (21 Dec).
  const [pickedType, pickedId] = String(formData.get("subject") ?? "").split(":");
  const subjectType = String(formData.get("subjectType") ?? "").trim() || (pickedId ? pickedType : "") || null;
  const subjectId = String(formData.get("subjectId") ?? "").trim() || pickedId || null;
  const rawDue = String(formData.get("dueAt") ?? "").trim();
  const placed = placeNewTask(
    { placement: String(formData.get("placement") ?? "today"), dueAt: rawDue ? parseDueAt(rawDue, Date.now()) : null, waitingOn: String(formData.get("waitingOn") ?? "") },
    Date.now(),
  );

  if (title.length < 2) redirect(withMsg(back, "Write a short title for the task."));
  if ("problem" in placed) redirect(withMsg(back, placed.problem));
  const { dueAt, followUp, workState, waitingOn } = placed as Placed;
  const files = uploadsIn(formData);
  // Checked before the task is made, so a bad file never leaves half a task behind.
  const fileProblem = problemWithFiles(files);
  if (fileProblem) redirect(withMsg(back, fileProblem));

  const db = await desk();
  // The + Task panel ticks several people (OPS-02): one task each, so each finishes their own.
  const picked = formData.getAll("for").map(String);
  const people = picked.length
    ? noteRecipients(picked, db.members.filter(isOperationalOps).map((m) => m.id), member.id)
    : [requestedAssignee || member.id];
  const others = people.filter((id) => id !== member.id).length;
  if (others && !can(member, "task.assign")) {
    redirect(withMsg(back, refusal("task.assign")));
  }
  if (!picked.length && requestedAssignee && requestedAssignee !== member.id && !db.members.some((m) => m.id === requestedAssignee && isOperationalOps(m))) {
    redirect(withMsg(back, "Pick an active Ops team member."));
  }

  let intoPlan = false;
  for (const assigneeId of people) {
    const assigningToOther = assigneeId !== member.id;
    const scope: TaskScope = assigningToOther ? "team" : scopeRaw === "personal" ? "personal" : "team";
    const link =
      subjectType === "position" && subjectId
        ? "/positions/" + subjectId
        : subjectType === "client" && subjectId
          ? "/clients/" + subjectId
          : null;

    const created = await createManagedTask(
      {
        kind: requiresApproval ? "approve" : "remind",
        title,
        body: body || instructions || title,
        assigneeId,
        dueAt,
        state: "open",
        subjectType,
        subjectId,
        link,
        outcome: null,
        doneBy: null,
        doneAt: null,
        createdBy: member.id,
        scope,
        priority,
        estimatedMinutes,
        expectedFinishAt: null,
        workState,
        waitingOn,
        followUp,
        nextCheckAt: null,
        requiresApproval: assigningToOther ? requiresApproval : false,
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

    await saveTaskFiles(created.id, files, member.id);

    const planDate = String(formData.get("planDate") ?? "").trim();
    // A task for another day is not part of today's plan.
    const mine = /^\d{4}-\d{2}-\d{2}$/.test(planDate) && assigneeId === member.id && scope === "team" && dueAt < dayBounds(Date.now()).end;
    if (mine) {
      intoPlan = true;
      const plan = await getDayPlan(member.id, planDate);
      const ids = [...(plan?.items ?? []).map((i) => i.taskId), created.id];
      const items = mergePlanItems(plan, ids, { [created.id]: { estimatedMinutes } });
      await saveDayPlan(member.id, planDate, { items }, member.id, "dayPlan.saved", null);
    }

    if (assigningToOther) {
      await notifyMember({
        recipientId: assigneeId,
        type: "task.assigned",
        title: "New task assigned: " + title,
        body: `${member.name} assigned you a ${priority} task${requiresApproval ? " (requires lead approval)" : ""}.`,
        subjectType: "task",
        subjectId: created.id,
        link: "/tasks/" + created.id,
        priority: priority === "P1" ? "urgent" : "high",
      });
    }
  }

  revalidatePath("/");
  revalidatePath("/notifications");
  redirect(withMsg(String(formData.get("done") ?? back), others > 1 ? `Assigned to ${others} people.` : others ? "Task assigned." : intoPlan ? "Task added to your plan." : "Task added."));
}

/** Attach files (screenshots, saved emails, messages) to a task that already exists. */
export async function attachTaskFilesAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const taskId = String(formData.get("taskId") ?? "");
  const back = String(formData.get("back") ?? "/tasks/" + taskId);
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));
  const db = await desk();
  const task = db.tasks.find((t) => t.id === taskId);
  if (!task || !canEditTask(member, task)) redirect(withMsg(back, "You cannot add files to that task."));
  const files = uploadsIn(formData);
  const problem = files.length ? problemWithFiles(files) : "No file was chosen.";
  if (problem) redirect(withMsg(back, problem));
  await saveTaskFiles(taskId, files, member.id);
  revalidatePath("/");
  redirect(withMsg(back, files.length === 1 ? "File attached." : files.length + " files attached."));
}

/** Update progress state (open / in_progress / waiting), waiting dependency, or estimate. */
export async function updateTaskProgressAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const taskId = String(formData.get("taskId") ?? "");
  const back = String(formData.get("back") ?? "/tasks/" + taskId);
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));

  const db = await desk();
  const task = db.tasks.find((t) => t.id === taskId);
  if (!task || !canEditTask(member, task)) redirect(withMsg(back, "You cannot update this task."));

  const set = setStatus(task, String(formData.get("workState") ?? "open"), String(formData.get("waitingOn") ?? ""), Date.now());
  if ("problem" in set) redirect(withMsg(back, set.problem));
  const { patch } = set as Extract<typeof set, { patch: unknown }>;
  const nextCheckRaw = String(formData.get("nextCheckAt") ?? "").trim();
  const nextCheckAt = patch.workState === "waiting" && nextCheckRaw ? parseDueAt(nextCheckRaw, task.dueAt) : null;

  await updateManagedTask(taskId, { ...patch, nextCheckAt }, member.id, "task.progress", patch.waitingOn ? "Waiting on: " + patch.waitingOn : null);

  revalidatePath("/");
  revalidatePath("/tasks/" + taskId);
  redirect(withMsg(back, "Progress updated."));
}

/**
 * A remark on a task, kept in its history with who and when (21 Dec). One action for both sides: the owner adds one
 * from the Ops person's Overview and the Lead gets a bell; a Lead adds one from the Team tasks drawer (OPS-01) and
 * the owner gets a bell. Nothing else about the task changes. Never on somebody else's private note.
 */
export async function addTaskRemarkAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const taskId = String(formData.get("taskId") ?? "");
  const back = String(formData.get("back") ?? "/tasks/" + taskId);
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));
  const remark = String(formData.get("remark") ?? "").trim();
  if (remark.length < 2) redirect(withMsg(back, "Write the remark first."));
  const task = (await desk()).tasks.find((t) => t.id === taskId);
  if (!task || !canEditTask(member, task)) redirect(withMsg(back, "You cannot add a remark to this task."));
  await updateManagedTask(taskId, {}, member.id, "task.remark", remark.slice(0, 1000));
  // Tell the other side: a Lead's remark goes to the owner, the owner's goes to whoever assigned it.
  const tell = task.assigneeId !== member.id ? task.assigneeId : task.createdBy;
  if (tell && tell !== member.id) {
    await notifyMember({
      recipientId: tell,
      type: "task.remark",
      title: "Remark on " + task.title,
      body: `${member.name}: ${remark.slice(0, 200)}`,
      subjectType: "task",
      subjectId: taskId,
      link: "/tasks/" + taskId,
      priority: "normal",
    });
  }
  revalidatePath("/");
  revalidatePath("/tasks/" + taskId);
  redirect(withMsg(back, "Remark added."));
}

/** Member submits a gated (or voluntary) task for Ops Lead approval. */
export async function requestTaskApprovalAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const taskId = String(formData.get("taskId") ?? "");
  const back = String(formData.get("back") ?? "/tasks/" + taskId);
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));

  const db = await desk();
  const task = db.tasks.find((t) => t.id === taskId);
  if (!task || !canViewTask(member, task) || task.assigneeId !== member.id) {
    redirect(withMsg(back, "You can only request approval for your own task."));
  }
  if (task.scope === "personal") redirect(withMsg(back, "Private personal notes do not go to lead approval."));

  const note = String(formData.get("note") ?? "").trim() || null;
  await updateManagedTask(
    taskId,
    { requiresApproval: true, approvalState: "pending", workState: "waiting", waitingOn: "Ops Lead approval", approvalNote: note },
    member.id,
    "task.approval_requested",
    note,
  );

  const reviewerId = task.createdBy && task.createdBy !== member.id ? task.createdBy : null;
  await createApprovalRequest(
    {
      kind: "task_execution",
      subjectType: "task",
      subjectId: taskId,
      version: 1,
      requesterId: member.id,
      reviewerId,
      state: "pending",
      reason: note,
      note: null,
      decidedAt: null,
    },
    member.id,
  );

  const leads = reviewerId
    ? [reviewerId]
    : db.members.filter((m) => m.active && isLeadRole(m) && m.id !== member.id).map((m) => m.id);
  for (const leadId of leads) {
    await notifyMember({
      recipientId: leadId,
      type: "task.approval_requested",
      title: "Approval requested: " + task.title,
      body: `${member.name} requested your approval${note ? " — " + note : "."}`,
      subjectType: "task",
      subjectId: taskId,
      link: "/tasks/" + taskId,
      priority: "high",
    });
  }

  revalidatePath("/");
  revalidatePath("/tasks/" + taskId);
  redirect(withMsg(back, "Sent to Ops Lead for approval."));
}

/** Ops Lead approves or returns a task requiring sign-off. */
export async function decideTaskApprovalAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const taskId = String(formData.get("taskId") ?? "");
  const back = String(formData.get("back") ?? "/tasks/" + taskId);
  if (!can(member, "plan.review")) redirect(withMsg(back, refusal("plan.review")));

  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  if (decision !== "approved" && decision !== "revision_required") {
    redirect(withMsg(back, "Choose Approve or Request changes."));
  }
  if (decision === "revision_required" && note.length < 3) {
    redirect(withMsg(back, "Write a short comment explaining what needs to change."));
  }

  const db = await desk();
  const task = db.tasks.find((t) => t.id === taskId);
  if (!task || task.scope === "personal") redirect(withMsg(back, "That task cannot be reviewed."));

  await updateManagedTask(
    taskId,
    {
      approvalState: decision,
      approvedBy: member.id,
      approvedAt: Date.now(),
      approvalNote: note || null,
      workState: "open",
      waitingOn: null,
    },
    member.id,
    "task.approval_" + decision,
    note || null,
  );

  const pending = await listPendingApprovals(null);
  for (const apr of pending.filter((a) => a.kind === "task_execution" && a.subjectId === taskId)) {
    await decideApprovalRequest(apr.id, decision, member.id, note || null);
  }

  await notifyMember({
    recipientId: task.assigneeId,
    type: "task.approval_" + decision,
    title: (decision === "approved" ? "Task approved: " : "Changes requested: ") + task.title,
    body: `${member.name} ${decision === "approved" ? "approved this task." : "requested changes: " + note}`,
    subjectType: "task",
    subjectId: taskId,
    link: "/tasks/" + taskId,
    priority: "high",
  });

  revalidatePath("/");
  revalidatePath("/tasks/" + taskId);
  redirect(withMsg(back, decision === "approved" ? "Task approved." : "Returned for changes."));
}

/** Member reports a blocker on a task and alerts the Ops Lead. */
export async function reportTaskBlockerAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const taskId = String(formData.get("taskId") ?? "");
  const back = String(formData.get("back") ?? "/tasks/" + taskId);
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));

  const blockerNote = String(formData.get("blockerNote") ?? "").trim();
  if (blockerNote.length < 3) redirect(withMsg(back, "Describe what is blocking this task."));

  const db = await desk();
  const task = db.tasks.find((t) => t.id === taskId);
  if (!task || !canEditTask(member, task)) redirect(withMsg(back, "You cannot update this task."));

  await updateManagedTask(
    taskId,
    { blockerNote, workState: "waiting", waitingOn: "Blocker: " + blockerNote.slice(0, 60) },
    member.id,
    "task.blocker",
    blockerNote,
  );

  const leads = db.members.filter((m) => m.active && isLeadRole(m) && m.id !== member.id).map((m) => m.id);
  for (const leadId of leads) {
    await notifyMember({
      recipientId: leadId,
      type: "task.blocker",
      title: "Blocker reported: " + task.title,
      body: `${member.name}: ${blockerNote}`,
      subjectType: "task",
      subjectId: taskId,
      link: "/tasks/" + taskId,
      priority: "urgent",
    });
  }

  revalidatePath("/");
  revalidatePath("/tasks/" + taskId);
  redirect(withMsg(back, "Blocker reported to Ops Lead."));
}

/** Member requests a deadline extension; Ops Lead approves or declines. */
export async function requestDeadlineExtensionAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const taskId = String(formData.get("taskId") ?? "");
  const back = String(formData.get("back") ?? "/tasks/" + taskId);
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));

  const newDueRaw = String(formData.get("newDueAt") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  if (!newDueRaw || reason.length < 3) redirect(withMsg(back, "Provide a new due date and a short reason."));

  const db = await desk();
  const task = db.tasks.find((t) => t.id === taskId);
  if (!task || !canEditTask(member, task)) redirect(withMsg(back, "You cannot update this task."));

  const requestedDueAt = parseDueAt(newDueRaw, task.dueAt);
  await updateManagedTask(
    taskId,
    { extensionRequestedDueAt: requestedDueAt, extensionReason: reason },
    member.id,
    "task.extension_requested",
    reason,
  );

  await createApprovalRequest(
    {
      kind: "deadline_extension",
      subjectType: "task",
      subjectId: taskId,
      version: 1,
      requesterId: member.id,
      reviewerId: task.createdBy ?? null,
      state: "pending",
      reason,
      note: null,
      decidedAt: null,
    },
    member.id,
  );

  const leads = db.members.filter((m) => m.active && isLeadRole(m) && m.id !== member.id).map((m) => m.id);
  for (const leadId of leads) {
    await notifyMember({
      recipientId: leadId,
      type: "task.extension_requested",
      title: "Deadline extension requested: " + task.title,
      body: `${member.name} asked to move the deadline (${reason}).`,
      subjectType: "task",
      subjectId: taskId,
      link: "/tasks/" + taskId,
      priority: "high",
    });
  }

  revalidatePath("/");
  revalidatePath("/tasks/" + taskId);
  redirect(withMsg(back, "Extension requested."));
}

export async function decideDeadlineExtensionAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const taskId = String(formData.get("taskId") ?? "");
  const back = String(formData.get("back") ?? "/");
  if (!can(member, "task.reassign")) redirect(withMsg(back, refusal("task.reassign")));

  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("note") ?? "").trim() || null;
  if (decision !== "approved" && decision !== "rejected") redirect(withMsg(back, "Choose Approve or Decline."));

  const db = await desk();
  const task = db.tasks.find((t) => t.id === taskId);
  if (!task || !task.extensionRequestedDueAt) redirect(withMsg(back, "No pending extension on that task."));

  await updateManagedTask(
    taskId,
    {
      dueAt: decision === "approved" ? task.extensionRequestedDueAt : task.dueAt,
      extensionRequestedDueAt: null,
      extensionReason: null,
    },
    member.id,
    "task.extension_" + decision,
    note ?? task.extensionReason ?? null,
  );

  const pending = await listPendingApprovals(null);
  for (const apr of pending.filter((a) => a.kind === "deadline_extension" && a.subjectId === taskId)) {
    await decideApprovalRequest(apr.id, decision, member.id, note);
  }

  await notifyMember({
    recipientId: task.assigneeId,
    type: "task.extension_" + decision,
    title: (decision === "approved" ? "Extension approved: " : "Extension declined: ") + task.title,
    body: `${member.name} ${decision === "approved" ? "approved your new deadline." : "kept the original deadline."}`,
    subjectType: "task",
    subjectId: taskId,
    link: "/tasks/" + taskId,
    priority: "normal",
  });

  revalidatePath("/");
  revalidatePath("/tasks/" + taskId);
  redirect(withMsg(back, decision === "approved" ? "Deadline updated." : "Extension declined."));
}

/**
 * Ops Lead sets a new deadline on an open team task (21 Dec): the Lead Overview's "Update deadline" and the Team
 * tasks drawer (OPS-01) both use this one rule. A team
 * member asks for more time through an extension request; the lead can move it directly, written to the audit.
 */
export async function setTaskDeadlineAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const taskId = String(formData.get("taskId") ?? "");
  const back = String(formData.get("back") ?? "/");
  if (!can(member, "task.reassign")) redirect(withMsg(back, refusal("task.reassign")));
  const raw = String(formData.get("dueAt") ?? "").trim();
  if (!raw) redirect(withMsg(back, "Pick the new date and time."));
  const db = await desk();
  const task = db.tasks.find((t) => t.id === taskId);
  if (!task || task.scope === "personal" || task.state !== "open") redirect(withMsg(back, "That task is finished or cannot be changed."));
  const dueAt = parseDueAt(raw, task.dueAt);
  if (dueAt === task.dueAt) redirect(withMsg(back, "That is already the deadline."));
  const when = dayShort(dueAt) + ", " + clockOf(dueAt);
  // The reason, when the form asks for one (the Team tasks drawer does), goes in the history beside the new date.
  const reason = String(formData.get("reason") ?? "").trim();
  await updateManagedTask(taskId, { dueAt, extensionRequestedDueAt: null, extensionReason: null }, member.id, "task.deadline_set", "New deadline " + when + (reason ? " · " + reason : ""));
  if (task.assigneeId !== member.id) {
    await notifyMember({
      recipientId: task.assigneeId,
      type: "task.deadline_set",
      title: "New deadline: " + task.title,
      body: `${member.name} moved the deadline to ${when}.`,
      subjectType: "task",
      subjectId: taskId,
      link: "/tasks/" + taskId,
      priority: "normal",
    });
  }
  revalidatePath("/");
  revalidatePath("/tasks/" + taskId);
  redirect(withMsg(back, "Deadline moved to " + when + "."));
}

/** Ops Lead reassigns a task to another active team member. */
export async function reassignTaskAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const taskId = String(formData.get("taskId") ?? "");
  const newAssigneeId = String(formData.get("assigneeId") ?? "").trim();
  const back = String(formData.get("back") ?? "/");
  if (!can(member, "task.reassign")) redirect(withMsg(back, refusal("task.reassign")));

  const db = await desk();
  const task = db.tasks.find((t) => t.id === taskId);
  const target = db.members.find((m) => m.id === newAssigneeId && isOperationalOps(m));
  if (!task || task.scope === "personal") redirect(withMsg(back, "That task cannot be reassigned."));
  if (!target) redirect(withMsg(back, "Pick an active Ops team member."));

  const prevAssignee = task.assigneeId;
  // Who it left, so the Team tasks Transferred group can show it under them (OPS-01).
  const moved = prevAssignee !== target.id ? { transferredFromId: prevAssignee, transferredAt: Date.now() } : {};
  await updateManagedTask(taskId, { assigneeId: target.id, ...moved }, member.id, "task.reassigned", "Reassigned to " + target.name);

  if (target.id !== member.id) {
    await notifyMember({
      recipientId: target.id,
      type: "task.reassigned",
      title: "Task reassigned to you: " + task.title,
      body: `${member.name} reassigned this task to you.`,
      subjectType: "task",
      subjectId: taskId,
      link: "/tasks/" + taskId,
      priority: "high",
    });
  }
  if (prevAssignee !== target.id && prevAssignee !== member.id) {
    await notifyMember({
      recipientId: prevAssignee,
      type: "task.reassigned",
      title: "Task moved to " + target.name + ": " + task.title,
      body: `${member.name} reassigned this task to ${target.name}.`,
      subjectType: "task",
      subjectId: taskId,
      link: "/tasks/" + taskId,
      priority: "normal",
    });
  }

  revalidatePath("/");
  revalidatePath("/tasks/" + taskId);
  redirect(withMsg(back, "Task reassigned to " + target.name + "."));
}

/** Drag a card to another column of the Tasks board. Answers with a sentence only when it could not move. */
export async function moveTaskAction(taskId: string, column: string): Promise<string> {
  const member = await currentMember();
  if (!member) return "Sign in again.";
  if (!can(member, "task.do")) return refusal("task.do");
  const task = (await desk()).tasks.find((t) => t.id === taskId);
  if (!task || task.state !== "open" || !canEditTask(member, task)) return "You cannot move this task.";
  const moved = moveToColumn(task, column, Date.now());
  if ("problem" in moved) return moved.problem;
  await updateManagedTask(taskId, moved.patch, member.id, "task.moved", column);
  revalidatePath("/");
  return "";
}

/** The person who did a task adds to or corrects what they wrote when they closed it. */
export async function updateTaskOutcomeAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const taskId = String(formData.get("taskId") ?? "");
  const back = "/tasks/" + taskId;
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));
  const task = (await desk()).tasks.find((t) => t.id === taskId);
  if (!task || task.state !== "done" || task.assigneeId !== member.id) redirect(withMsg(back, "Only the person who did a finished task can change what it says."));
  const outcome = String(formData.get("outcome") ?? "").trim();
  if (!outcome) redirect(withMsg(back, "Write what was done."));
  // A change after a review needs looking at again.
  await updateManagedTask(taskId, { outcome, reviewedBy: undefined, reviewedAt: undefined, reviewNote: undefined }, member.id, "task.outcome_updated", outcome.slice(0, 200));
  revalidatePath("/");
  redirect(withMsg(back, "Saved."));
}

/** A Lead looks over a finished task and says so, with a note for the person who did it. */
export async function reviewTaskAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const taskId = String(formData.get("taskId") ?? "");
  const back = "/tasks/" + taskId;
  if (!can(member, "plan.review")) redirect(withMsg(back, refusal("plan.review")));
  const task = (await desk()).tasks.find((t) => t.id === taskId);
  if (!task || task.state !== "done") redirect(withMsg(back, "Only a finished task can be reviewed."));
  if (task!.assigneeId === member.id) redirect(withMsg(back, "Somebody else reviews your task."));
  const note = String(formData.get("note") ?? "").trim();
  await updateManagedTask(taskId, { reviewedBy: member.id, reviewedAt: Date.now(), reviewNote: note }, member.id, "task.reviewed", note || null);
  await notifyMember({
    recipientId: task!.assigneeId,
    type: "task.reviewed",
    title: "Your task was reviewed: " + task!.title,
    body: note || member.name + " looked over what you did.",
    subjectType: "task",
    subjectId: taskId,
    link: back,
    priority: "normal",
  });
  revalidatePath("/");
  revalidatePath(back);
  redirect(withMsg(back, "Marked as reviewed."));
}

/** The status dropdown on a row or card. Answers with a sentence only when it could not change. */
export async function setTaskStatusAction(taskId: string, status: string): Promise<string> {
  const member = await currentMember();
  if (!member) return "Sign in again.";
  if (!can(member, "task.do")) return refusal("task.do");
  const task = (await desk()).tasks.find((t) => t.id === taskId);
  if (!task || task.state !== "open" || !canEditTask(member, task)) return "You cannot change this task.";
  const set = setStatus(task, status, "", Date.now());
  if ("problem" in set) return set.problem;
  await updateManagedTask(taskId, set.patch, member.id, "task.progress", status);
  revalidatePath("/");
  return "";
}

/** Delete a task you added: hidden with its reason and kept for the history, never erased. */
export async function deleteTaskAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const back = String(formData.get("back") ?? "/?view=tasks");
  const taskId = String(formData.get("taskId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));
  const db = await desk();
  const task = db.tasks.find((t) => t.id === taskId);
  if (!task) redirect(withMsg(back, "That task is already gone."));
  const problem = problemDeletingTask(member, task);
  if (problem) redirect(withMsg(back, problem));
  if (reason.length < 3) redirect(withMsg(back, "Say in a few words why you are deleting it."));

  // doneAt says when: the Team tasks Cancelled group counts today's (OPS-01); every doneAt reader checks state "done" first.
  await updateManagedTask(taskId, { state: "dismissed", outcome: "Deleted: " + reason, doneBy: member.id, doneAt: Date.now() }, member.id, "task.deleted", reason);
  const today = planDateKey();
  const planOwners = [...new Set([member.id, task.assigneeId].filter(Boolean))];
  for (const ownerId of planOwners) {
    for (const date of [today, nextPlanDateKey(today, db.holidays.map((h) => h.date))]) {
      const plan = await getDayPlan(ownerId, date);
      if (plan?.items.some((i) => i.taskId === taskId)) {
        await saveDayPlan(ownerId, date, { items: plan.items.filter((i) => i.taskId !== taskId) }, member.id, "dayPlan.saved", "Task deleted");
      }
    }
  }
  revalidatePath("/");
  revalidatePath("/tasks/" + taskId);
  redirect(withMsg(back, "Task deleted."));
}
