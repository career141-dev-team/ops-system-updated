"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  autoTickPositionTaskStep,
  clientSetIn,
  desk,
  ensureScheduleInterviewsTask,
  patchClientSet,
  positionIn,
} from "@/data/desk";
import { updateManagedTask } from "@/data/domains/tasks";
import { can, refusal } from "@/lib/roles";
import { currentMember } from "@/lib/session";
import { canEditTask } from "@/lib/taskAccess";
import { setStepDone } from "@/lib/taskSteps";

function safeBack(raw: FormDataEntryValue | null, fallback: string): string {
  const s = String(raw ?? "").trim();
  return s.startsWith("/") && !s.startsWith("//") ? s : fallback;
}

function withMsg(href: string, msg: string): string {
  const sep = href.includes("?") ? "&" : "?";
  return href + sep + "msg=" + encodeURIComponent(msg);
}

/**
 * One-click manual toggle between Internal Shortlist and External Shortlist on the Sets tab (16 Dec).
 * Marking External Shortlist also creates/updates the "Schedule interviews" task due TODAY with subtasks.
 */
export async function toggleExternalShortlistAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const setId = String(formData.get("setId") ?? "").trim();
  const applicationTaId = String(formData.get("applicationTaId") ?? "").trim();
  const target = String(formData.get("target") ?? "external").trim() === "internal" ? "internal" : "external";
  const back = safeBack(formData.get("back"), `/positions/${positionId}?view=sets`);
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const db = await desk();
  const set = clientSetIn(db, setId);
  if (!set) redirect(withMsg(back, "That set no longer exists."));
  const cand = set.candidates.find((c) => c.applicationTaId === applicationTaId);
  if (!cand) redirect(withMsg(back, "That candidate is not in this set."));

  const now = Date.now();
  const updated = set.candidates.map((c) =>
    c.applicationTaId === applicationTaId
      ? {
          ...c,
          shortlistStage: target as "internal" | "external",
          decision: target === "external" ? "shortlisted" : c.decision === "shortlisted" ? null : c.decision,
          decidedAt: target === "external" ? now : c.decidedAt ?? null,
        }
      : c,
  );
  await patchClientSet(
    set.id,
    { candidates: updated },
    member.id,
    target === "external" ? "clientSet.shortlist.external" : "clientSet.shortlist.internal",
    `${cand.name} moved to ${target} shortlist`,
  );

  if (target === "external" && positionId) {
    const pos = positionIn(db, positionId);
    const manual = pos?.manualCandidates?.find((m) => m.id === applicationTaId);
    await ensureScheduleInterviewsTask(
      positionId,
      [
        {
          candidateId: applicationTaId,
          candidateName: cand.name,
          cvFileId: cand.fileId,
          phone: manual?.phone ?? null,
        },
      ],
      member.id,
      null,
      now,
    );
  }

  revalidatePath(`/positions/${positionId}`);
  revalidatePath("/");
  redirect(
    withMsg(
      back,
      target === "external"
        ? `${cand.name} marked External Shortlist — now ready on Interviews tab & Schedule task updated.`
        : `${cand.name} moved back to Internal Shortlist.`,
    ),
  );
}

/**
 * Record candidate calling confirmation status (Confirmed / No answer / Declined) on Sets or Interviews tab (16 Dec).
 * Automatically ticks the candidate's call subtask on the position's "Schedule interviews" task.
 */
export async function updateCandidateCallStatusAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const setId = String(formData.get("setId") ?? "").trim();
  const applicationTaId = String(formData.get("applicationTaId") ?? "").trim();
  const raw = String(formData.get("callStatus") ?? "").trim();
  const callStatus: "pending" | "confirmed" | "no_answer" | "declined" =
    raw === "confirmed" || raw === "no_answer" || raw === "declined" ? raw : "pending";
  const back = safeBack(formData.get("back"), `/positions/${positionId}?view=interviews`);
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const db = await desk();
  const set = clientSetIn(db, setId);
  if (!set) redirect(withMsg(back, "That set no longer exists."));
  const cand = set.candidates.find((c) => c.applicationTaId === applicationTaId);
  if (!cand) redirect(withMsg(back, "That candidate is not in this set."));

  const now = Date.now();
  const updated = set.candidates.map((c) =>
    c.applicationTaId === applicationTaId
      ? { ...c, callStatus, callUpdatedAt: now, callUpdatedBy: member.id }
      : c,
  );
  await patchClientSet(set.id, { candidates: updated }, member.id, "clientSet.callStatus." + callStatus, cand.name);

  if ((callStatus === "confirmed" || callStatus === "declined") && positionId) {
    await autoTickPositionTaskStep(positionId, `call:${applicationTaId}`, member.id, now);
  }

  revalidatePath(`/positions/${positionId}`);
  revalidatePath("/");
  const label = callStatus === "confirmed" ? "Confirmed" : callStatus === "no_answer" ? "No answer (try again)" : callStatus === "declined" ? "Declined" : "Pending";
  redirect(withMsg(back, `${cand.name}: ${label}.`));
}

/**
 * Record day-of double confirmation status (Attending / Not reachable / Withdrew) (16 Dec).
 * Automatically ticks the candidate's day-of step on the "Interview day" task.
 */
export async function updateCandidateDayOfStatusAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const setId = String(formData.get("setId") ?? "").trim();
  const applicationTaId = String(formData.get("applicationTaId") ?? "").trim();
  const raw = String(formData.get("dayOfStatus") ?? "").trim();
  const dayOfStatus: "pending" | "attending" | "not_reachable" | "withdrew" =
    raw === "attending" || raw === "not_reachable" || raw === "withdrew" ? raw : "pending";
  const back = safeBack(formData.get("back"), `/positions/${positionId}?view=interviews`);
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const db = await desk();
  const set = clientSetIn(db, setId);
  if (!set) redirect(withMsg(back, "That set no longer exists."));
  const cand = set.candidates.find((c) => c.applicationTaId === applicationTaId);
  if (!cand) redirect(withMsg(back, "That candidate is not in this set."));

  const now = Date.now();
  const updated = set.candidates.map((c) =>
    c.applicationTaId === applicationTaId ? { ...c, dayOfStatus, dayOfUpdatedAt: now } : c,
  );
  await patchClientSet(set.id, { candidates: updated }, member.id, "clientSet.dayOfStatus." + dayOfStatus, cand.name);

  if (dayOfStatus === "attending" && positionId) {
    await autoTickPositionTaskStep(positionId, `dayof:${applicationTaId}`, member.id, now);
  }

  revalidatePath(`/positions/${positionId}`);
  revalidatePath("/");
  redirect(withMsg(back, `${cand.name}: day-of status set to ${dayOfStatus.replace(/_/g, " ")}.`));
}

/**
 * Tick or untick one subtask step on a My Work task (from the ?panel=task-detail drawer or /tasks/[id]) (16 Dec).
 */
export async function toggleTaskStepAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const taskId = String(formData.get("taskId") ?? "").trim();
  const stepId = String(formData.get("stepId") ?? "").trim();
  const done = String(formData.get("done") ?? "true") === "true";
  const back = safeBack(formData.get("back"), `/tasks/${taskId}`);
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));

  const db = await desk();
  const task = db.tasks.find((t) => t.id === taskId);
  if (!task || !canEditTask(member, task)) redirect(withMsg(back, "You cannot update this task."));

  const now = Date.now();
  const res = setStepDone(task.steps ?? [], { id: stepId }, done, member.id, now);
  if (res.changed) {
    await updateManagedTask(
      task.id,
      {
        steps: res.steps,
        ...(res.allDone && task.state === "open" && !task.requiresApproval
          ? { state: "done", workState: "done", doneBy: member.id, doneAt: now, outcome: "All subtasks completed." }
          : {}),
      },
      member.id,
      done ? "task.step.done" : "task.step.reopened",
      stepId,
    );
  }

  revalidatePath("/");
  revalidatePath(`/tasks/${taskId}`);
  redirect(withMsg(back, res.allDone ? "All subtasks complete — task marked done." : done ? "Subtask ticked." : "Subtask reopened."));
}
