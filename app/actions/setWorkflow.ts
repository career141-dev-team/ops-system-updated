"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { cvText } from "@/data/cvText";
import {
  addClientSet,
  autoTickPositionTaskStep,
  clientIn,
  clientSetIn,
  desk,
  ensureScheduleInterviewsTask,
  liveInterviewFor,
  noticeCandidateOut,
  patchClientSet,
  patchPosition,
  positionIn,
  readTheMailboxes,
  recheckWaitingSetMails,
} from "@/data/desk";
import type { OpsClientSet, OpsDatabase, OpsPosition } from "@/data/types";
import { readerEnabled } from "@/lib/graphMail";
import { getFileById } from "@/data/domains/files";
import { updateManagedTask } from "@/data/domains/tasks";
import { readBytes } from "@/data/fileStore";
import { boxToSetFields, nationalityOf, readHandCv } from "@/lib/cvParse";
import { linkedinFromTa, normalizeLinkedInUrl, problemWithLinkedInUrl, upsertCandidateOverride } from "@/lib/candidateDetails";
import { taShortlistFor } from "@/lib/positionCandidates";
import { can, refusal } from "@/lib/roles";
import { currentMember } from "@/lib/session";
import { mergeUniqueIds, planBulkSetAssignment, problemWithBulkMove, type SetCandidate } from "@/lib/setBulkActions";
import { canChangeSet, openingKey } from "@/lib/setMembers";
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
 * The candidate is out of the interview they have coming. The same road as every other drop-out (1 Jan 2027): this
 * used to change the state alone, so the client was never told, and the Outlook meeting and its clocks stayed.
 */
async function candidateOut(db: OpsDatabase, applicationTaId: string, reason: string, by: string, now: number): Promise<string> {
  const interview = liveInterviewFor(db, applicationTaId);
  if (!interview || interview.state === "no_show") return "";
  const told = await noticeCandidateOut(interview.id, reason, by, now);
  return told.ok ? " The interview is off. The notice to the client is in Drafts: read it and send it." : " " + told.what;
}

/**
 * Record candidate calling confirmation status (Confirmed / No answer / Declined) on Sets or Interviews tab (16 Dec).
 * Automatically ticks the candidate's call subtask on the position's "Schedule interviews" task.
 * If Declined, also updates the interview state to "withdrew" (the candidate pulled out).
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

  // If the candidate declined when called, the interview is off too (the candidate pulled out, not the client).
  const out = callStatus === "declined" ? await candidateOut(db, applicationTaId, "Candidate declined when called", member.id, now) : "";

  if ((callStatus === "confirmed" || callStatus === "declined") && positionId) {
    await autoTickPositionTaskStep(positionId, `call:${applicationTaId}`, member.id, now);
  }

  revalidatePath(`/positions/${positionId}`);
  revalidatePath("/");
  const label = callStatus === "confirmed" ? "Confirmed" : callStatus === "no_answer" ? "No answer (try again)" : callStatus === "declined" ? "Declined" : "Pending";
  redirect(withMsg(back, `${cand.name}: ${label}.${out}`));
}

/**
 * Record day-of double confirmation status (Attending / Not reachable / Withdrew) (16 Dec).
 * Automatically ticks the candidate's day-of step on the "Interview day" task.
 * If Withdrew, also updates the interview state to "withdrew" (the candidate pulled out).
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

  // If the candidate withdrew on the day, the interview is off too (the candidate pulled out, not the client).
  const out = dayOfStatus === "withdrew" ? await candidateOut(db, applicationTaId, "Candidate withdrew on the day", member.id, now) : "";

  if (dayOfStatus === "attending" && positionId) {
    await autoTickPositionTaskStep(positionId, `dayof:${applicationTaId}`, member.id, now);
  }

  revalidatePath(`/positions/${positionId}`);
  revalidatePath("/");
  redirect(withMsg(back, `${cand.name}: day-of status set to ${dayOfStatus.replace(/_/g, " ")}.${out}`));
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
 * Update candidate details (email, phone, LinkedIn URL, age, notice, company, designation,
 * current/expected pay, nationality, notes) from either the Candidate Details pop-up on Sets
 * or the Candidate Profile page (16 Dec; expanded 1 Jan 2027 to support contact/LinkedIn and ungrouped TA rows).
 */
export async function updateSetCandidateDetailsAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const setId = String(formData.get("setId") ?? "").trim();
  const applicationTaId = String(formData.get("applicationTaId") ?? "").trim();
  const candidateName = String(formData.get("candidateName") ?? "").trim() || "candidate";
  const back = safeBack(formData.get("back"), `/positions/${positionId}/candidates/${encodeURIComponent(applicationTaId)}`);
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));
  if (!applicationTaId) redirect(withMsg(back, "Missing candidate identifier."));

  const rawLinkedin = String(formData.get("linkedinUrl") ?? "").trim();
  const linkedinErr = problemWithLinkedInUrl(rawLinkedin);
  if (linkedinErr) redirect(withMsg(back, linkedinErr));
  const normalizedLinkedin = normalizeLinkedInUrl(rawLinkedin);

  const db = await desk();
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
    ...(formData.has("email") ? { email: clean("email") } : {}),
    ...(formData.has("phone") ? { phone: clean("phone") } : {}),
    ...(formData.has("linkedinUrl") ? { linkedinUrl: normalizedLinkedin || undefined } : {}),
    ...(formData.has("nationality") ? { nationality: String(formData.get("nationality") ?? "").trim() || undefined } : {}),
  };

  let savedName = candidateName;
  const pos = positionId ? positionIn(db, positionId) : null;

  if (setId) {
    const set = clientSetIn(db, setId);
    if (!set) redirect(withMsg(back, "That set could not be found."));
    const existing = set.candidates.find((c) => c.applicationTaId === applicationTaId);
    if (!existing) redirect(withMsg(back, "That candidate is not in this set."));
    savedName = existing.name;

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
  } else {
    if (!pos) redirect(withMsg(back, "That position could not be found."));
    const prev = (pos.candidateOverrides ?? []).find((o) => o.applicationTaId === applicationTaId);
    const nextOverrides = upsertCandidateOverride(pos.candidateOverrides, {
      ...(prev ?? { applicationTaId }),
      ...patch,
      applicationTaId,
      updatedAt: Date.now(),
      updatedBy: member.id,
    });
    await patchPosition(
      pos.id,
      { candidateOverrides: nextOverrides },
      member.id,
      "position.candidateDetailsUpdated",
      savedName,
    );
  }

  // Also keep email / phone synced on manualCandidates when this is an Ops-managed manual candidate.
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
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
        savedName,
      );
    }
  }

  revalidatePath(`/positions/${positionId}`);
  revalidatePath(`/positions/${positionId}/candidates/${encodeURIComponent(applicationTaId)}`);
  redirect(withMsg(back, `Saved candidate details for ${savedName}.`));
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

function setsForPosition(allSets: readonly OpsClientSet[], pos: OpsPosition): OpsClientSet[] {
  const key = openingKey(pos);
  return allSets.filter(
    (s) => s.state !== "withdrawn" && (s.openingTaId === key || (s.clientId === pos.clientId && s.role === pos.title)),
  );
}

async function resolveSelectedCandidates(
  position: OpsPosition,
  positionSets: readonly OpsClientSet[],
  selectedIds: readonly string[],
): Promise<Map<string, SetCandidate>> {
  const out = new Map<string, SetCandidate>();
  for (const s of positionSets) {
    for (const c of s.candidates) {
      if (!out.has(c.applicationTaId)) out.set(c.applicationTaId, c);
    }
  }
  const missing = selectedIds.filter((id) => !out.has(id));
  if (missing.length > 0 && position.openingTaId) {
    const overrideById = new Map((position.candidateOverrides ?? []).map((o) => [o.applicationTaId, o]));
    const shortlist = (await taShortlistFor(position.openingTaId)).people;
    for (const p of shortlist) {
      if (out.has(p.id)) continue;
      const ov = overrideById.get(p.id);
      const linkedinUrl = ov?.linkedinUrl || linkedinFromTa(p) || undefined;
      out.set(p.id, {
        applicationTaId: p.id,
        name: p.candidateName.trim() || "Candidate",
        fileId: null,
        problem: null,
        shortlistStage: "internal",
        email: ov?.email || p.candidateEmail || undefined,
        phone: ov?.phone || p.candidatePhone || undefined,
        linkedinUrl,
        age: ov?.age,
        nationality: ov?.nationality,
        currentCompany: ov?.currentCompany,
        currentDesignation: ov?.currentDesignation || p.candidateTitle || undefined,
        currentRemuneration: ov?.currentRemuneration || (p.currentSalary !== null ? p.currentSalary.toLocaleString("en-US") : undefined),
        expectedRemuneration: ov?.expectedRemuneration || (p.expectedSalary !== null ? p.expectedSalary.toLocaleString("en-US") : undefined),
        notice: ov?.notice || p.noticePeriodText || (p.noticePeriodDays !== null ? `${p.noticePeriodDays} days` : undefined),
        notes: ov?.notes,
      });
    }
  }
  return out;
}

/**
 * Bulk-assigns selected candidates (including TA Director-shortlist CVs without a set number)
 * into a new Set or an existing editable Set on this position (1 Jan 2027).
 */
export async function bulkAssignToSetAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const targetSet = String(formData.get("targetSet") ?? "new").trim() || "new";
  const picked = formData.getAll("pick").map((v) => String(v).trim()).filter(Boolean);
  const back = safeBack(formData.get("back"), `/positions/${positionId}?view=sets`);
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const db = await desk();
  const position = positionIn(db, positionId);
  if (!position) redirect(withMsg(back, "That position is gone."));

  const posSets = setsForPosition(db.clientSets, position);
  const byId = await resolveSelectedCandidates(position, posSets, picked);
  const plan = planBulkSetAssignment(picked, (id) => byId.get(id) ?? null, posSets, targetSet);
  if (!plan.ok) redirect(withMsg(back, plan.problem));

  if (plan.mode === "new") {
    const client = position.clientId ? clientIn(db, position.clientId) : null;
    await addClientSet({
      taRoundId: `ops_bulk_${position.id}_s${plan.nextSetNumber}_${Date.now()}`,
      openingTaId: openingKey(position),
      setNumber: plan.nextSetNumber,
      clientId: position.clientId,
      clientTaId: position.clientTaId,
      name: `${client?.name ?? position.title} — Set ${plan.nextSetNumber}`,
      role: position.title,
      state: "ready",
      candidates: plan.toAdd,
      dueAt: null,
      sentAt: null,
      sentMessageId: null,
      sentTo: [],
      receivedAt: Date.now(),
      reason: null,
      ownerId: position.ownerId,
    });
    revalidatePath(`/positions/${positionId}`);
    revalidatePath("/positions");
    redirect(withMsg(back, `Created Set ${plan.nextSetNumber} with ${plan.toAdd.length} ${plan.toAdd.length === 1 ? "candidate" : "candidates"}.`));
  }

  await patchClientSet(
    plan.targetSet.id,
    { candidates: [...plan.targetSet.candidates, ...plan.toAdd] },
    member.id,
    "clientSet.bulkAssigned",
    `Added ${plan.toAdd.length} candidate(s) to Set ${plan.targetSet.setNumber}`,
  );
  revalidatePath(`/positions/${positionId}`);
  revalidatePath("/positions");
  redirect(
    withMsg(
      back,
      `Added ${plan.toAdd.length} ${plan.toAdd.length === 1 ? "candidate" : "candidates"} to Set ${plan.targetSet.setNumber}.` +
        (plan.skippedCount ? ` (${plan.skippedCount} already in that set.)` : ""),
    ),
  );
}

/**
 * Bulk-moves selected candidates from this position to another open position's set (1 Jan 2027).
 */
export async function bulkMoveCandidatesToPositionAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const targetPositionId = String(formData.get("targetPositionId") ?? "").trim();
  const picked = [...new Set(formData.getAll("pick").map((v) => String(v).trim()).filter(Boolean))];
  const back = safeBack(formData.get("back"), `/positions/${positionId}?view=sets`);
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const db = await desk();
  const sourcePos = positionIn(db, positionId);
  const targetPos = positionIn(db, targetPositionId);
  if (!sourcePos) redirect(withMsg(back, "That position is gone."));
  const bad = problemWithBulkMove(positionId, targetPos, picked);
  if (bad) redirect(withMsg(back, bad));
  const destPos = targetPos as NonNullable<typeof targetPos>;

  const sourceSets = setsForPosition(db.clientSets, sourcePos);
  const byId = await resolveSelectedCandidates(sourcePos, sourceSets, picked);
  const moving = picked.map((id) => byId.get(id)).filter((c): c is SetCandidate => Boolean(c));
  if (moving.length === 0) redirect(withMsg(back, "None of the selected candidates could be found."));

  // Add to target position's latest editable set, or create a new Set on target position.
  const destSets = setsForPosition(db.clientSets, destPos);
  const openDest = destSets.filter((s) => canChangeSet(s.state)).sort((a, b) => b.setNumber - a.setNumber)[0] ?? null;
  let destSetNumber: number;
  if (openDest) {
    const already = new Set(openDest.candidates.map((c) => c.applicationTaId));
    const toAdd = moving.filter((c) => !already.has(c.applicationTaId));
    destSetNumber = openDest.setNumber;
    if (toAdd.length > 0) {
      await patchClientSet(
        openDest.id,
        { candidates: [...openDest.candidates, ...toAdd] },
        member.id,
        "clientSet.bulkMovedIn",
        `Moved ${toAdd.length} candidate(s) from ${sourcePos.title}`,
      );
    }
  } else {
    destSetNumber = Math.max(0, ...destSets.map((s) => s.setNumber)) + 1;
    const destClient = destPos.clientId ? clientIn(db, destPos.clientId) : null;
    await addClientSet({
      taRoundId: `ops_move_${destPos.id}_s${destSetNumber}_${Date.now()}`,
      openingTaId: openingKey(destPos),
      setNumber: destSetNumber,
      clientId: destPos.clientId,
      clientTaId: destPos.clientTaId,
      name: `${destClient?.name ?? destPos.title} — Set ${destSetNumber}`,
      role: destPos.title,
      state: "ready",
      candidates: moving,
      dueAt: null,
      sentAt: null,
      sentMessageId: null,
      sentTo: [],
      receivedAt: Date.now(),
      reason: null,
      ownerId: destPos.ownerId,
    });
  }

  // Remove from source position's editable sets and hide any TA shortlist IDs on source position.
  const pickedSet = new Set(picked);
  for (const s of sourceSets) {
    if (!canChangeSet(s.state)) continue;
    const kept = s.candidates.filter((c) => !pickedSet.has(c.applicationTaId));
    if (kept.length !== s.candidates.length) {
      await patchClientSet(s.id, { candidates: kept }, member.id, "clientSet.bulkMovedOut", `Moved to ${destPos.title}`);
    }
  }
  const taIdsToHide = picked.filter((id) => !id.startsWith("manual:"));
  if (taIdsToHide.length > 0) {
    await patchPosition(
      sourcePos.id,
      { hiddenTaCandidateIds: mergeUniqueIds(sourcePos.hiddenTaCandidateIds, taIdsToHide) },
      member.id,
      "position.candidatesMovedOut",
      `Moved ${moving.length} candidate(s) to ${destPos.title}`,
    );
  }

  revalidatePath(`/positions/${sourcePos.id}`);
  revalidatePath(`/positions/${destPos.id}`);
  revalidatePath("/positions");
  redirect(withMsg(back, `Moved ${moving.length} ${moving.length === 1 ? "candidate" : "candidates"} to ${destPos.title} (Set ${destSetNumber}).`));
}

/**
 * Bulk-removes selected candidates from this position's editable sets and hides TA shortlist IDs
 * from this position in Ops (never mutating the TA System) (1 Jan 2027).
 */
export async function bulkRemoveCandidatesAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  const picked = [...new Set(formData.getAll("pick").map((v) => String(v).trim()).filter(Boolean))];
  const back = safeBack(formData.get("back"), `/positions/${positionId}?view=sets`);
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));
  if (picked.length === 0) redirect(withMsg(back, "Tick at least one candidate to remove."));
  if (reason.length < 3) redirect(withMsg(back, "Write a short reason before removing candidates."));

  const db = await desk();
  const position = positionIn(db, positionId);
  if (!position) redirect(withMsg(back, "That position is gone."));

  const posSets = setsForPosition(db.clientSets, position);
  const pickedSet = new Set(picked);
  let removedFromSets = 0;
  for (const s of posSets) {
    if (!canChangeSet(s.state)) continue;
    const kept = s.candidates.filter((c) => !pickedSet.has(c.applicationTaId));
    if (kept.length !== s.candidates.length) {
      removedFromSets += s.candidates.length - kept.length;
      await patchClientSet(s.id, { candidates: kept }, member.id, "clientSet.bulkRemoved", reason);
    }
  }

  const taIds = picked.filter((id) => !id.startsWith("manual:"));
  const manualIds = new Set(picked.filter((id) => id.startsWith("manual:")).map((id) => id.slice("manual:".length)));
  const posPatch: Record<string, unknown> = {};
  if (taIds.length > 0) {
    posPatch.hiddenTaCandidateIds = mergeUniqueIds(position.hiddenTaCandidateIds, taIds);
  }
  if (manualIds.size > 0 && position.manualCandidates) {
    posPatch.manualCandidates = position.manualCandidates.filter((m) => !manualIds.has(m.id));
  }
  if (Object.keys(posPatch).length > 0) {
    await patchPosition(position.id, posPatch, member.id, "position.candidatesRemoved", reason);
  }

  revalidatePath(`/positions/${positionId}`);
  revalidatePath("/positions");
  redirect(
    withMsg(
      back,
      `Removed ${picked.length} ${picked.length === 1 ? "candidate" : "candidates"}${removedFromSets ? ` (${removedFromSets} from sets)` : ""}.`,
    ),
  );
}
