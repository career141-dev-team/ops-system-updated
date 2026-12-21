"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { clientSetIn, desk, ensureScheduleInterviewsTask, patchClientSet, positionIn } from "@/data/desk";
import { createBackgroundJob, updateBackgroundJob } from "@/data/domains/jobs";
import { notifyMember } from "@/data/domains/notifications";
import { createManagedTask } from "@/data/domains/tasks";
import {
  createWhatsAppImport,
  findWhatsAppImportByHash,
  getWhatsAppImport,
  listWhatsAppImports,
  patchWhatsAppImport,
} from "@/data/domains/whatsappImports";
import { deleteBytes, putBytes, readBytes } from "@/data/fileStore";
import { ask } from "@/lib/ai";
import { COLOMBO_OFFSET_MS, DAY, nextNineAm } from "@/lib/calendar";
import { keyFor, problemWithWhatsAppUpload, sha256 } from "@/lib/files";
import { can, isLeadRole, refusal } from "@/lib/roles";
import { currentMember } from "@/lib/session";
import { buildWhatsAppExtractionPrompt, validateAndReconcileFindings, type RawAiWhatsAppResponse } from "@/lib/whatsappAi";
import { chatKindOf } from "@/lib/whatsappChatKind";
import { chunkTranscript, extractWhatsAppText, parseWhatsAppTranscript } from "@/lib/whatsappParser";
import { todayDueAtColombo } from "@/lib/taskSteps";

const DEFAULT_RETENTION_DAYS = 30;

/** Every answer goes back to Inbox, WhatsApp, the only place uploads live. */
function safeBase(_raw: FormDataEntryValue | null): string {
  return "/mail?view=whatsapp";
}

function withMsg(href: string, msg: string): string {
  const safe = href.startsWith("/") && !href.startsWith("//") ? href : "/mail?view=whatsapp";
  const sep = safe.includes("?") ? "&" : "?";
  return safe + sep + "msg=" + encodeURIComponent(msg);
}

/**
 * Step 1: Upload a WhatsApp .txt or .zip export, validate archive safety, store raw bytes privately,
 * parse preview locally (senders, dates, message count, omitted media), and save as `previewed`.
 */
export async function uploadWhatsAppExportAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const back = safeBase(formData.get("back"));
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    redirect(withMsg(back, "Choose a WhatsApp .txt or .zip chat export to upload."));
  }
  const problem = problemWithWhatsAppUpload({ name: file.name, size: file.size });
  if (problem) redirect(withMsg(back, problem));
  // Which box it came in by (21 Dec, Asma): internal and client chats are never mixed, so it is never guessed.
  const chatKind = chatKindOf(formData.get("chatKind"));
  if (!chatKind) redirect(withMsg(back, "Upload it under Internal group updates or Client group updates."));

  const bytes = new Uint8Array(await file.arrayBuffer());
  const hash = sha256(bytes);

  const existing = await findWhatsAppImportByHash(hash);
  if (existing && existing.uploaderId === member.id && existing.status !== "purged") {
    redirect(withMsg(back + "&import=" + existing.id, "That exact WhatsApp export was already uploaded — opened your existing preview."));
  }

  const chosenEntry = String(formData.get("chosenEntry") ?? "").trim() || undefined;
  const extracted = await extractWhatsAppText(bytes, file.name, chosenEntry);
  if (!extracted.ok) {
    redirect(withMsg(back, extracted.reason));
  }

  const parsed = parseWhatsAppTranscript(extracted.text);
  const warnings = [...extracted.warnings, ...parsed.warnings];
  const chatLabel = String(formData.get("chatLabel") ?? "").trim() || extracted.fileName.replace(/\.(txt|zip)$/i, "");
  const timezone = String(formData.get("timezone") ?? "").trim() || "Asia/Colombo";
  const clientId = String(formData.get("clientId") ?? "").trim() || null;
  const positionId = String(formData.get("positionId") ?? "").trim() || null;

  const storageKey = keyFor("whatsapp_export", "whatsappImport", member.id, extracted.fileName);
  await putBytes(storageKey, new TextEncoder().encode(extracted.text), "text/plain; charset=utf-8");

  const created = await createWhatsAppImport(
    {
      uploaderId: member.id,
      chatLabel,
      chatKind,
      fileName: extracted.fileName,
      fileHash: hash,
      fileKey: storageKey,
      clientId,
      positionId,
      timezone,
      messageCount: parsed.messages.length,
      senders: parsed.senders.slice(0, 40),
      firstMessageAt: parsed.firstMessageAt,
      lastMessageAt: parsed.lastMessageAt,
      omittedMediaCount: parsed.omittedMediaCount,
      parseWarnings: warnings,
      status: "previewed",
      jobId: null,
      summary: null,
      modelUsed: null,
      chunksTotal: 0,
      chunksDone: 0,
      findings: [],
      retentionUntil: Date.now() + DEFAULT_RETENTION_DAYS * DAY,
    },
    member.id,
  );

  revalidatePath("/");
  revalidatePath("/mail");
  redirect(
    withMsg(
      back + "&import=" + created.id,
      `Uploaded and parsed ${parsed.messages.length} messages (${parsed.senders.length} participant(s)). Review the preview and click Analyse with AI.`,
    ),
  );
}

/**
 * Step 2: Run read-only chunked AI extraction on a previewed WhatsApp import (tracked via opsJobs).
 * Masks PII before model calls, validates citations, reconciles across chunks, and never mutates Ops records directly.
 */
export async function analyseWhatsAppImportAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const importId = String(formData.get("importId") ?? "").trim();
  const base = safeBase(formData.get("back"));
  const back = base + "&import=" + importId;
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));

  const item = await getWhatsAppImport(importId);
  if (!item || (item.uploaderId !== member.id && !isLeadRole(member))) {
    redirect(withMsg(base, "That WhatsApp import was not found or is private to another user."));
  }
  if (!item.fileKey || item.status === "purged") {
    redirect(withMsg(back, "The raw transcript has been purged; upload a fresh export to analyse."));
  }

  const rawBytes = await readBytes(item.fileKey);
  if (!rawBytes) redirect(withMsg(back, "The stored transcript bytes could not be read."));

  const text = new TextDecoder("utf-8").decode(rawBytes);
  const parsed = parseWhatsAppTranscript(text);
  const chunks = chunkTranscript(parsed.messages, 12_000, 3);
  if (chunks.length === 0) {
    redirect(withMsg(back, "No non-system messages were found to analyse."));
  }

  const db = await desk();
  const clientName = item.clientId ? db.clients.find((c) => c.id === item.clientId)?.name ?? null : null;
  const positionTitle = item.positionId ? db.positions.find((p) => p.id === item.positionId)?.title ?? null : null;

  const job = await createBackgroundJob({
    kind: "whatsapp.analyse",
    payload: { importId: item.id, chunksTotal: chunks.length },
    createdBy: member.id,
    progressTotal: chunks.length,
  });

  await patchWhatsAppImport(
    item.id,
    { status: "analysing", jobId: job.id, chunksTotal: chunks.length, chunksDone: 0 },
    member.id,
    "whatsappImport.analysing",
  );
  await updateBackgroundJob(job.id, { status: "analysing" });

  // Collect existing fingerprints across this uploader's prior imports to prevent duplicate findings on overlapping exports.
  const priorImports = await listWhatsAppImports(item.uploaderId, 30);
  const existingFingerprints = new Set<string>();
  for (const prev of priorImports) {
    if (prev.id === item.id) continue;
    for (const f of prev.findings) {
      if (f.decision === "confirmed" || f.decision === "linked") existingFingerprints.add(f.fingerprint);
    }
  }

  const chunkResponses: RawAiWhatsAppResponse[] = [];
  let modelUsed: string | null = null;
  let chunksDone = 0;
  let lastError: string | null = null;

  for (let i = 0; i < chunks.length; i++) {
    const { system, prompt } = buildWhatsAppExtractionPrompt({
      chatLabel: item.chatLabel,
      timezone: item.timezone,
      chunkIndex: i + 1,
      chunksTotal: chunks.length,
      transcriptChunk: chunks[i],
      clientName,
      positionTitle,
    });
    const res = await ask<RawAiWhatsAppResponse>({
      task: "whatsapp.extract",
      system,
      prompt,
      read: [item.chatLabel, `chunk ${i + 1}/${chunks.length}`],
    });
    if (res.model) modelUsed = res.model;
    if (res.ok && res.data) {
      chunkResponses.push(res.data);
      chunksDone++;
      await updateBackgroundJob(job.id, { progressDone: chunksDone });
    } else {
      lastError = res.because ?? "AI chunk extraction failed.";
    }
  }

  if (chunksDone === 0) {
    await updateBackgroundJob(job.id, { status: "failed", error: lastError });
    await patchWhatsAppImport(
      item.id,
      { status: "failed", chunksDone: 0, modelUsed },
      member.id,
      "whatsappImport.failed",
    );
    revalidatePath("/");
    revalidatePath("/mail");
    redirect(withMsg(back, "AI analysis could not run: " + (lastError ?? "model unavailable. Preview is kept for retry.")));
  }

  await updateBackgroundJob(job.id, { status: "reconciling" });
  const reconciled = validateAndReconcileFindings(item.chatLabel, chunkResponses, existingFingerprints);
  const partialNote = chunksDone < chunks.length ? ` (Partial coverage: ${chunksDone}/${chunks.length} sections completed.)` : "";

  await patchWhatsAppImport(
    item.id,
    {
      status: "reviewed",
      chunksDone,
      modelUsed,
      summary: reconciled.summary + partialNote,
      findings: reconciled.findings,
    },
    member.id,
    "whatsappImport.analysed",
  );
  await updateBackgroundJob(job.id, {
    status: "completed",
    progressDone: chunksDone,
    result: JSON.stringify({ findings: reconciled.findings.length, droppedInvalid: reconciled.droppedInvalid }),
  });

  await notifyMember({
    recipientId: member.id,
    type: "whatsappImport.completed",
    title: `WhatsApp analysis ready: ${item.chatLabel}`,
    body: `${reconciled.findings.length} evidence-backed finding(s) ready for human review${partialNote}`,
    subjectType: "whatsappImport",
    subjectId: item.id,
    link: back,
    priority: "normal",
  });

  revalidatePath("/");
  revalidatePath("/mail");
  revalidatePath("/notifications");
  redirect(
    withMsg(
      back,
      `Analysis complete (${modelUsed ?? "AI"}): ${reconciled.findings.length} cited finding(s) ready for review.${partialNote}`,
    ),
  );
}

/**
 * Step 3: Human review decision on a cited WhatsApp finding — Confirm (creates one task) or Dismiss (with reason).
 * Never sends emails, WhatsApp messages, or external API calls.
 */
export async function applyWhatsAppFindingAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const importId = String(formData.get("importId") ?? "").trim();
  const findingId = String(formData.get("findingId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const base = safeBase(formData.get("back"));
  const back = base + "&import=" + importId;
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));

  const item = await getWhatsAppImport(importId);
  if (!item || (item.uploaderId !== member.id && !isLeadRole(member))) {
    redirect(withMsg(base, "You cannot modify this WhatsApp import."));
  }

  const finding = item.findings.find((f) => f.id === findingId);
  if (!finding) redirect(withMsg(back, "That finding no longer exists."));
  if (finding.decision !== "pending") redirect(withMsg(back, "That finding has already been reviewed."));

  if (decision === "dismissed") {
    const reason = String(formData.get("reason") ?? "").trim() || "Not actionable";
    const updated = item.findings.map((f) =>
      f.id === findingId ? { ...f, decision: "dismissed" as const, dismissReason: reason } : f,
    );
    await patchWhatsAppImport(item.id, { findings: updated }, member.id, "whatsappImport.finding_dismissed");
    revalidatePath("/");
    revalidatePath("/mail");
    redirect(withMsg(back, "Finding dismissed."));
  }

  if (decision !== "confirmed") redirect(withMsg(back, "Choose Create task or Dismiss."));

  const editedTitle = String(formData.get("title") ?? "").trim() || finding.title;
  const dueRaw = String(formData.get("dueDate") ?? finding.dueDate ?? "").trim();
  const dueAt =
    finding.category === "client_shortlist"
      ? todayDueAtColombo()
      : /^\d{4}-\d{2}-\d{2}$/.test(dueRaw)
        ? Date.UTC(Number(dueRaw.slice(0, 4)), Number(dueRaw.slice(5, 7)) - 1, Number(dueRaw.slice(8, 10)), 17, 0) - COLOMBO_OFFSET_MS
        : nextNineAm(Date.now());

  const isWithdrawal = finding.category === "withdrawal";
  const createdTask = await createManagedTask(
    {
      kind: isWithdrawal ? "decide" : "remind",
      title: editedTitle,
      body: `${finding.proposedAction}\n\n[WhatsApp evidence · ${item.chatLabel}]\n${finding.localTime} — ${finding.speaker}: "${finding.excerpt}"`,
      assigneeId: member.id,
      dueAt,
      state: "open",
      subjectType: item.positionId ? "position" : item.clientId ? "client" : null,
      subjectId: item.positionId ?? item.clientId ?? null,
      link: item.positionId ? "/positions/" + item.positionId : item.clientId ? "/clients/" + item.clientId : back,
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdBy: member.id,
      scope: "team",
      priority: isWithdrawal ? "P1" : "P2",
      estimatedMinutes: 20,
      expectedFinishAt: null,
      workState: "open",
      waitingOn: null,
      nextCheckAt: null,
      requiresApproval: isWithdrawal,
      approvalState: "none",
      approvedBy: null,
      approvedAt: null,
      approvalNote: null,
      instructions: `From uploaded WhatsApp chat "${item.chatLabel}" (${finding.localTime}, ${finding.speaker}).`,
      blockerNote: null,
      extensionRequestedDueAt: null,
      extensionReason: null,
      carriedFromDate: null,
    },
    member.id,
  );

  const updated = item.findings.map((f) =>
    f.id === findingId ? { ...f, decision: "confirmed" as const, resultingTaskId: createdTask.id } : f,
  );
  await patchWhatsAppImport(item.id, { findings: updated }, member.id, "whatsappImport.finding_confirmed");

  revalidatePath("/");
  revalidatePath("/mail");
  redirect(withMsg(back, `Created task "${editedTitle}" from cited WhatsApp message.`));
}

/** Step 4: Purge raw transcript bytes via deleteBytes() (T3 retention) while keeping audit provenance. */
export async function purgeWhatsAppImportAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const importId = String(formData.get("importId") ?? "").trim();
  const back = safeBase(formData.get("back"));
  if (!can(member, "task.do")) redirect(withMsg(back, refusal("task.do")));

  const item = await getWhatsAppImport(importId);
  if (!item || (item.uploaderId !== member.id && !isLeadRole(member))) {
    redirect(withMsg(back, "You cannot purge this import."));
  }

  if (item.fileKey) await deleteBytes(item.fileKey);
  await patchWhatsAppImport(
    item.id,
    { fileKey: null, status: "purged" },
    member.id,
    "whatsappImport.purged",
  );

  revalidatePath("/");
  revalidatePath("/mail");
  redirect(withMsg(back, "Raw WhatsApp export bytes permanently purged."));
}

/**
 * Workstream 4 (16 Dec Ops meeting): Confirm matched candidates from a `client_shortlist` WhatsApp finding.
 * Marks each confirmed candidate External Shortlist on their set and creates/updates the position's
 * "Schedule interviews" task due TODAY with its 5 fixed steps (never guesses ambiguous matches).
 */
export async function confirmWhatsAppShortlistAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const importId = String(formData.get("importId") ?? "").trim();
  const findingId = String(formData.get("findingId") ?? "").trim();
  const base = safeBase(formData.get("back"));
  const back = base + "&import=" + importId;
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const item = await getWhatsAppImport(importId);
  if (!item || (item.uploaderId !== member.id && !isLeadRole(member))) {
    redirect(withMsg(base, "You cannot modify this WhatsApp import."));
  }
  const finding = item.findings.find((f) => f.id === findingId);
  if (!finding) redirect(withMsg(back, "That finding no longer exists."));
  if (finding.decision !== "pending") redirect(withMsg(back, "That finding has already been reviewed."));

  const picks = formData
    .getAll("pick")
    .map((v) => String(v).trim())
    .filter((v) => v.includes("|"));
  if (picks.length === 0) {
    redirect(withMsg(back, "Select at least one matched candidate before marking externally shortlisted."));
  }

  const db = await desk();
  const now = Date.now();
  const byPosition = new Map<
    string,
    { candidateId: string; candidateName: string; cvFileId: string | null; phone: string | null }[]
  >();
  let markedCount = 0;

  for (const rawPick of picks) {
    const [positionId, setId, applicationTaId] = rawPick.split("|");
    if (!positionId || !setId || !applicationTaId) continue;
    const set = clientSetIn(db, setId);
    if (!set) continue;
    const cand = set.candidates.find((c) => c.applicationTaId === applicationTaId);
    if (!cand) continue;

    const updatedCandidates = set.candidates.map((c) =>
      c.applicationTaId === applicationTaId
        ? {
            ...c,
            shortlistStage: "external" as const,
            decision: "shortlisted" as const,
            decidedAt: now,
          }
        : c,
    );
    await patchClientSet(
      set.id,
      { candidates: updatedCandidates },
      member.id,
      "clientSet.shortlist.external",
      `Marked external from WhatsApp chat "${item.chatLabel}"`,
    );
    markedCount++;

    const pos = positionIn(db, positionId);
    const manual = pos?.manualCandidates?.find((m) => m.id === applicationTaId);
    const list = byPosition.get(positionId) ?? [];
    if (!list.some((x) => x.candidateId === applicationTaId)) {
      list.push({
        candidateId: applicationTaId,
        candidateName: cand.name,
        cvFileId: cand.fileId ?? manual?.cvFileId ?? null,
        phone: manual?.phone ?? null,
      });
      byPosition.set(positionId, list);
    }
  }

  if (markedCount === 0) {
    redirect(withMsg(back, "None of the selected candidates could be found in their sets."));
  }

  const interviewDate = String(formData.get("interviewDate") ?? "").trim() || finding.interviewDate || null;
  let firstTaskId: string | null = null;
  for (const [positionId, candidates] of byPosition.entries()) {
    const task = await ensureScheduleInterviewsTask(positionId, candidates, member.id, interviewDate, now);
    if (task && !firstTaskId) firstTaskId = task.id;
    revalidatePath(`/positions/${positionId}`);
  }

  const updatedFindings = item.findings.map((f) =>
    f.id === findingId ? { ...f, decision: "confirmed" as const, resultingTaskId: firstTaskId } : f,
  );
  await patchWhatsAppImport(item.id, { findings: updatedFindings }, member.id, "whatsappImport.shortlist_confirmed");

  revalidatePath("/");
  revalidatePath("/mail");
  redirect(
    withMsg(
      back,
      `Marked ${markedCount} candidate${markedCount === 1 ? "" : "s"} External Shortlist and created the Schedule interviews task (due today).`,
    ),
  );
}
