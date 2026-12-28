"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { cvText } from "@/data/cvText";
import {
  autoTickPositionTaskStep,
  clientSetIn,
  desk,
  ensureScheduleInterviewsTask,
  patchClientSet,
  patchPosition,
  positionIn,
  readTheMailboxes,
  recheckWaitingSetMails,
} from "@/data/desk";
import { readerEnabled } from "@/lib/graphMail";
import { getFileById } from "@/data/domains/files";
import { updateManagedTask } from "@/data/domains/tasks";
import { readBytes } from "@/data/fileStore";
import { boxToSetFields, nationalityOf, readHandCv } from "@/lib/cvParse";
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
 * Ops' remark on one CV row of the Sets table, typed in place (21 Dec, Asma D4). Blank clears it, and the row shows the
 * client's reason again. Kept on the set's candidate so it stays with the submission history.
 */
export async function saveSetRemarksAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const setId = String(formData.get("setId") ?? "").trim();
  const applicationTaId = String(formData.get("applicationTaId") ?? "").trim();
  const remarks = String(formData.get("remarks") ?? "").trim().slice(0, 500);
  const back = safeBack(formData.get("back"), `/positions/${positionId}?view=sets`);
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const set = clientSetIn(await desk(), setId);
  if (!set) redirect(withMsg(back, "That set no longer exists."));
  const cand = set.candidates.find((c) => c.applicationTaId === applicationTaId);
  if (!cand) redirect(withMsg(back, "That candidate is not in this set."));
  if ((cand.remarks ?? "") === remarks) redirect(back);

  await patchClientSet(
    set.id,
    { candidates: set.candidates.map((c) => (c.applicationTaId === applicationTaId ? { ...c, remarks } : c)) },
    member.id,
    "clientSet.remarks",
    remarks ? `Remarks on ${cand.name}: ${remarks}` : `Remarks on ${cand.name} cleared`,
  );
  if (positionId) revalidatePath(`/positions/${positionId}`);
  redirect(withMsg(back, "Remarks saved."));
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

/**
 * Update candidate details (age, notice, company, designation, current/expected pay, notes, phone, email)
 * from inside the Candidate Profile page (16 Dec).
 */
export async function updateSetCandidateDetailsAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const setId = String(formData.get("setId") ?? "").trim();
  const applicationTaId = String(formData.get("applicationTaId") ?? "").trim();
  const back = safeBack(formData.get("back"), `/positions/${positionId}/candidates/${encodeURIComponent(applicationTaId)}`);
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const db = await desk();
  const set = clientSetIn(db, setId);
  if (!set) redirect(withMsg(back, "That set could not be found."));
  const existing = set.candidates.find((c) => c.applicationTaId === applicationTaId);
  if (!existing) redirect(withMsg(back, "That candidate is not in this set."));

  const clean = (key: string) => {
    const v = String(formData.get(key) ?? "").trim();
    return v ? v : undefined;
  };

  const patch = {
    age: clean("age"),
    notice: clean("notice"),
    currentCompany: clean("currentCompany"),
    currentDesignation: clean("currentDesignation"),
    currentRemuneration: clean("currentRemuneration"),
    expectedRemuneration: clean("expectedRemuneration"),
    notes: clean("notes"),
    ...(formData.has("nationality") ? { nationality: String(formData.get("nationality") ?? "").trim() } : {}),
  };

  const updatedCandidates = set.candidates.map((c) =>
    c.applicationTaId === applicationTaId ? { ...c, ...patch } : c,
  );
  await patchClientSet(
    set.id,
    { candidates: updatedCandidates },
    member.id,
    "clientSet.candidate.detailsUpdated",
    existing.name,
  );

  // Also update email / phone on manualCandidates when this is an Ops-managed candidate
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const pos = positionId ? positionIn(db, positionId) : null;
  if (pos && (formData.has("email") || formData.has("phone"))) {
    const manualId = applicationTaId.startsWith("manual:") ? applicationTaId.slice("manual:".length) : applicationTaId;
    const hasManual = (pos.manualCandidates ?? []).some((m) => m.id === manualId);
    if (hasManual) {
      await patchPosition(
        pos.id,
        {
          manualCandidates: (pos.manualCandidates ?? []).map((m) =>
            m.id === manualId ? { ...m, email, phone } : m,
          ),
        },
        member.id,
        "position.candidateContactUpdated",
        existing.name,
      );
    }
  }

  revalidatePath(`/positions/${positionId}`);
  revalidatePath(`/positions/${positionId}/candidates/${encodeURIComponent(applicationTaId)}`);
  redirect(withMsg(back, `Saved candidate details for ${existing.name}.`));
}

/**
 * Fast local (zero-AI) CV extraction for a single candidate inside their profile (16 Dec).
 * Only fills blank fields; never overwrites details already captured from email or manual editing.
 */
export async function extractSetCandidateCvAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const setId = String(formData.get("setId") ?? "").trim();
  const applicationTaId = String(formData.get("applicationTaId") ?? "").trim();
  const back = safeBack(formData.get("back"), `/positions/${positionId}/candidates/${encodeURIComponent(applicationTaId)}`);
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const db = await desk();
  const set = clientSetIn(db, setId);
  if (!set) redirect(withMsg(back, "That set could not be found."));
  const existing = set.candidates.find((c) => c.applicationTaId === applicationTaId);
  if (!existing) redirect(withMsg(back, "That candidate is not in this set."));
  // A hand-added candidate keeps the CV on the position, not on the set row.
  const manualCv = (positionIn(db, positionId)?.manualCandidates ?? []).find((m) => "manual:" + m.id === applicationTaId)?.cvFileId;
  const fileId = existing.fileId || manualCv;
  if (!fileId) redirect(withMsg(back, "No CV file is attached to this candidate yet."));

  const meta = await getFileById(fileId);
  const bytes = meta?.key ? await readBytes(meta.key) : null;
  if (!meta || !bytes) redirect(withMsg(back, "The stored CV file could not be read."));

  const { text, why } = await cvText(bytes, meta.name);
  if (!text || text.trim().length < 40) {
    redirect(withMsg(back, why ?? "This CV looks like a scanned image — update the details manually below."));
  }

  const parsed = readHandCv(text);
  const nat = nationalityOf(text);
  const found: string[] = [];

  // Only blanks are filled: what the set email or a person typed stays.
  const nextCand = { ...existing };
  const fromBox: Record<string, string | undefined> = { ...boxToSetFields(parsed.box), nationality: nat || undefined };
  for (const [key, value] of Object.entries(fromBox)) {
    const k = key as keyof typeof nextCand;
    if (value && !nextCand[k]) {
      (nextCand as Record<string, unknown>)[key] = value;
      found.push(key);
    }
  }

  if (found.length > 0) {
    await patchClientSet(
      set.id,
      { candidates: set.candidates.map((c) => (c.applicationTaId === applicationTaId ? nextCand : c)) },
      member.id,
      "clientSet.candidate.cvExtracted",
      found.join(", "),
    );
  }

  const pos = positionId ? positionIn(db, positionId) : null;
  if (pos && (parsed.email || parsed.phone)) {
    const manualId = applicationTaId.startsWith("manual:") ? applicationTaId.slice("manual:".length) : applicationTaId;
    const match = (pos.manualCandidates ?? []).find((m) => m.id === manualId);
    if (match) {
      const nextEmail = match.email || parsed.email;
      const nextPhone = match.phone || parsed.phone;
      if (nextEmail !== match.email) found.push("email");
      if (nextPhone !== match.phone) found.push("phone");
      if (nextEmail !== match.email || nextPhone !== match.phone) {
        await patchPosition(
          pos.id,
          {
            manualCandidates: (pos.manualCandidates ?? []).map((m) =>
              m.id === manualId ? { ...m, email: nextEmail, phone: nextPhone } : m,
            ),
          },
          member.id,
          "position.candidateContactExtracted",
          existing.name,
        );
      }
    }
  }

  revalidatePath(`/positions/${positionId}/candidates/${encodeURIComponent(applicationTaId)}`);
  redirect(
    withMsg(
      back,
      found.length > 0
        ? `Extracted ${found.join(", ")} from the CV. Any other missing details can be updated below.`
        : "No additional readable details found in this CV — you can update them manually below.",
    ),
  );
}

/**
 * Re-check unfiled approved set emails in the inbox for a newly created/confirmed position (16 Dec).
 */
export async function recheckSetMailsAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const back = safeBack(formData.get("back"), positionId ? `/positions/${positionId}?view=sets` : "/positions");
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  // Poll Microsoft Graph first when enabled so freshly arrived set mails in opsteam@career141.com are pulled in.
  let pollFiled = 0;
  let pollNote = "";
  if (readerEnabled()) {
    const polled = await readTheMailboxes(member.id);
    pollFiled = polled.filed;
    if (!polled.ok && polled.reason) pollNote = ` (Mail reader: ${polled.reason})`;
  }
  const res = await recheckWaitingSetMails(member.id);
  const totalFiled = pollFiled + res.filed;
  const boxLabel = res.mailbox || "opsteam@career141.com";
  if (positionId) revalidatePath(`/positions/${positionId}`);
  revalidatePath("/mail");
  const msg =
    totalFiled > 0
      ? `Matched ${totalFiled} approved set email${totalFiled === 1 ? "" : "s"} from ${boxLabel}.`
      : res.checked > 0
        ? `Checked ${res.checked} waiting set email${res.checked === 1 ? "" : "s"} in ${boxLabel} — none matched yet (check that TA has confirmed this opening and the email is approved by joborders@ or shamra@).${pollNote}`
        : `No waiting set emails found in ${boxLabel}.${pollNote}`;
  redirect(withMsg(back, msg));
}
