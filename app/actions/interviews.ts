"use server";

import { approveAndSend } from "@/app/actions";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { cancelClocksFor, clientIn, desk, draftMessage, interviewIn, noticeCandidateOut, patchInterview, positionIn, requirementIn, startInterviewClocks } from "@/data/desk";
import { createApprovalRequest, decideApprovalRequest, listPendingApprovals } from "@/data/domains/approvals";
import { claimDispatch, dispatchEventKey, getDispatchByEventKey, updateDispatch } from "@/data/domains/dispatches";
import { notifyMember } from "@/data/domains/notifications";
import {
  problemWithCandidateEmail,
  problemWithDispatchOwner,
  renderCandidateTemplate,
  type CandidateTemplateKey,
  type DispatchOwner,
} from "@/lib/candidateTemplates";
import type { InterviewFormat, InterviewState } from "@/lib/interviews";
import { interviewVars } from "@/lib/interviewBooking";
import { templateFor } from "@/data/desk";
import { can, isLeadRole, refusal } from "@/lib/roles";
import { currentMember } from "@/lib/session";

function safeBack(raw: FormDataEntryValue | null, fallback: string, msg: string): never {
  const base = typeof raw === "string" && raw.startsWith("/") && !raw.startsWith("//") ? raw : fallback;
  const sep = base.includes("?") ? "&" : "?";
  redirect(`${base}${sep}msg=${encodeURIComponent(msg)}`);
}

/**
 * Fix F7 (part 1): Request a candidate withdrawal (14 Dec, Phase 6).
 * Immediately pauses all open outreach timers for the interview, creates a Lead approval
 * (`opsApprovals` kind: "withdrawal"), notifies Ops Leads, and NEVER drafts M5 rejection.
 */
export async function requestCandidateWithdrawalAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const interviewId = String(formData.get("interviewId") ?? "").trim();
  const fallback = "/interviews/" + interviewId;
  if (!can(member, "client.manage")) safeBack(formData.get("back"), fallback, refusal("client.manage"));

  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 4) safeBack(formData.get("back"), fallback, "Write why the candidate is withdrawing.");

  const db = await desk();
  const iv = interviewIn(db, interviewId);
  if (!iv) safeBack(formData.get("back"), "/positions", "That interview could not be found.");

  // Immediately pause all open outreach clocks for this interview so nothing chases the candidate.
  await cancelClocksFor(db, "interview", iv.id, member.id, "Withdrawal approval requested: " + reason);

  const pending = await listPendingApprovals(null);
  const alreadyPending = pending.find(
    (a) => a.kind === "withdrawal" && a.subjectType === "interview" && a.subjectId === iv.id && a.state === "pending",
  );
  if (alreadyPending) {
    safeBack(formData.get("back"), fallback, "A withdrawal approval request is already waiting for Ops Lead review.");
  }

  await createApprovalRequest(
    {
      kind: "withdrawal",
      subjectType: "interview",
      subjectId: iv.id,
      version: 1,
      requesterId: member.id,
      reviewerId: null,
      state: "pending",
      reason,
      note: `Candidate withdrawal requested for ${iv.candidateName}. Outreach paused pending Ops Lead decision.`,
      decidedAt: null,
    },
    member.id,
  );

  for (const lead of db.members.filter((m) => m.active && isLeadRole(m))) {
    await notifyMember({
      recipientId: lead.id,
      type: "withdrawal_requested",
      title: `Withdrawal approval needed: ${iv.candidateName}`,
      body: `${member.name} requested withdrawal for ${iv.candidateName}. Reason: ${reason}`,
      subjectType: "interview",
      subjectId: iv.id,
      link: typeof formData.get("back") === "string" && String(formData.get("back")).startsWith("/") ? String(formData.get("back")) : fallback,
      priority: "urgent",
    });
  }

  revalidatePath(fallback);
  revalidatePath("/notifications");
  safeBack(
    formData.get("back"),
    fallback,
    "Outreach paused. Withdrawal request sent to Ops Lead for approval (no rejection email was drafted).",
  );
}

/**
 * Fix F7 (part 1): Ops Lead approves or rejects a pending candidate withdrawal request.
 * Only on Lead approval does the interview formally move to `withdrew` and draft the client notice.
 */
export async function decideWithdrawalApprovalAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const approvalId = String(formData.get("approvalId") ?? "").trim();
  const interviewId = String(formData.get("interviewId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim() || null;
  const fallback = "/interviews/" + interviewId;
  if (!can(member, "client.manage") || !isLeadRole(member)) {
    safeBack(formData.get("back"), fallback, "Only an Ops Lead may approve or reject a candidate withdrawal.");
  }
  if (decision !== "approved" && decision !== "rejected") {
    safeBack(formData.get("back"), fallback, "Choose Approve or Reject.");
  }

  const pending = await listPendingApprovals(null);
  const target = pending.find((a) => a.id === approvalId && a.kind === "withdrawal");
  if (!target) safeBack(formData.get("back"), fallback, "That withdrawal request could not be found.");

  await decideApprovalRequest(target.id, decision, member.id, note);

  if (decision === "approved") {
    const answer = await noticeCandidateOut(interviewId, target.reason ?? note ?? "Candidate withdrew", member.id);
    await notifyMember({
      recipientId: target.requesterId,
      type: "withdrawal_approved",
      title: "Withdrawal approved",
      body: `${member.name} approved the withdrawal request. Client notice drafted for review.`,
      subjectType: "interview",
      subjectId: interviewId,
      link: answer.ok ? `/messages/${answer.messageId}` : fallback,
      priority: "normal",
    });
    revalidatePath(fallback);
    revalidatePath("/notifications");
    if (answer.ok) {
      redirect(`/messages/${answer.messageId}?msg=${encodeURIComponent("Withdrawal approved by Ops Lead. Review and approve the client notice.")}`);
    }
    safeBack(formData.get("back"), fallback, answer.what);
  }

  // The request stopped the reminders; the interview is still on, so they start again (1 Jan 2027).
  const still = interviewIn(await desk(), interviewId);
  if (still && (still.state === "booked" || still.state === "reconfirmed") && still.at !== null && still.at > Date.now()) {
    await startInterviewClocks(still);
  }

  await notifyMember({
    recipientId: target.requesterId,
    type: "withdrawal_rejected",
    title: "Withdrawal request rejected",
    body: `${member.name} rejected the withdrawal request${note ? ": " + note : "."}`,
    subjectType: "interview",
    subjectId: interviewId,
    link: fallback,
    priority: "normal",
  });
  revalidatePath(fallback);
  revalidatePath("/notifications");
  safeBack(formData.get("back"), fallback, "Withdrawal request rejected.");
}

/**
 * Draft one of the 6 versioned candidate email templates (M1–M6) with F3 single-owner gate.
 */
export async function draftCandidateEmailAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const interviewId = String(formData.get("interviewId") ?? "").trim();
  const templateKey = String(formData.get("templateKey") ?? "").trim() as CandidateTemplateKey;
  const toEmail = String(formData.get("toEmail") ?? "").trim();
  const designatedOwner = (String(formData.get("designatedOwner") ?? "ops").trim() || "ops") as DispatchOwner;
  const fallback = positionId ? `/positions/${positionId}?view=interviews` : "/positions";

  if (!can(member, "client.manage")) safeBack(formData.get("back"), fallback, refusal("client.manage"));

  const db = await desk();
  const position = positionId ? positionIn(db, positionId) : null;
  const iv = interviewId ? interviewIn(db, interviewId) : null;
  const client = position?.clientId ? clientIn(db, position.clientId) : null;
  const req = position?.requirementId ? requirementIn(db, position.requirementId) : null;
  const jdText = (req?.fields?.responsibilities ?? req?.fields?.description ?? "").trim();
  const hasJd = Boolean(position?.jdApprovedAt || jdText);

  // Fix F3: Single-owner sender check
  const eventKey = dispatchEventKey(templateKey, iv?.id ?? position?.id ?? toEmail, 1, "candidate");
  const existingDispatch = await getDispatchByEventKey(eventKey);
  // A draft deleted before it went holds nothing back: the email can be drafted again (16 Dec).
  const draftGone = existingDispatch?.state === "pending_review" && !db.messages.some((m) => m.id === existingDispatch.messageId);
  // Drafted already and still waiting: open that draft rather than refuse in words nobody uses.
  if (existingDispatch?.state === "pending_review" && !draftGone && existingDispatch.messageId) {
    redirect(`/messages/${existingDispatch.messageId}?msg=${encodeURIComponent("This email is drafted already. Here it is, waiting for approval.")}`);
  }
  const ownerProblem = problemWithDispatchOwner({
    designatedOwner,
    callerSide: "ops",
    existingDispatchState: draftGone ? null : (existingDispatch?.state ?? null),
  });
  if (ownerProblem) safeBack(formData.get("back"), fallback, ownerProblem);

  // Template safety gates (M1 JD check, M4 attended-only, M5 never-for-withdrawal)
  const gateProblem = problemWithCandidateEmail(templateKey, {
    hasJd,
    interviewState: (iv?.state as InterviewState | undefined) ?? null,
    withdrawn: iv?.state === "withdrew",
    toEmail,
  });
  if (gateProblem) safeBack(formData.get("back"), fallback, gateProblem);

  // The same details as the interview's own emails (16 Dec), so every candidate email reads alike.
  const rendered = renderCandidateTemplate(
    templateKey,
    interviewVars({
      candidateName: iv?.candidateName ?? String(formData.get("candidateName") ?? "Candidate"),
      clientName: client?.name ?? "our client",
      positionTitle: position?.title ?? "Position",
      round: iv?.round ?? 1,
      at: iv?.at ?? null,
      durationMin: 60,
      format: (iv?.format as InterviewFormat | undefined) ?? "online",
      whereOrLink: iv?.whereOrLink ?? "",
      opsPersonName: member.name,
    }),
    templateFor(db, templateKey),
  );
  // A person may have changed the words in the panel before drafting it.
  const subject = String(formData.get("subject") ?? "").trim() || rendered.subject;
  const body = String(formData.get("body") ?? "").trim() || rendered.body;

  const message = await draftMessage({
    channel: "email",
    to: [toEmail],
    subject,
    body,
    templateKey,
    subjectType: iv ? "interview" : "position",
    subjectId: iv?.id ?? position?.id ?? null,
    attachmentFileIds: [],
    createdBy: member.id,
  });

  const claim = await claimDispatch(
    {
      eventKey,
      subjectType: iv ? "interview" : "position",
      subjectId: iv?.id ?? position?.id ?? toEmail,
      version: rendered.spec.version,
      audience: "candidate",
      messageId: message.id,
      state: "pending_review",
      providerMessageId: null,
      sentAt: null,
      receivedAt: null,
      actorId: member.id,
      error: null,
    },
    member.id,
  );
  // Drafted again after the first draft was deleted: the record now points at this draft.
  if (!claim.claimed && draftGone) {
    await updateDispatch(claim.dispatch.id, { messageId: message.id, state: "pending_review", actorId: member.id }, member.id, "dispatch.redrafted");
  }

  revalidatePath(fallback);
  // "Send": the same approval and outbound checks as the Approve button on the message (it redirects with the outcome).
  if (String(formData.get("intent") ?? "") === "send") {
    const approve = new FormData();
    approve.set("messageId", message.id);
    approve.set("back", fallback);
    await approveAndSend(approve);
  }
  const leadHint = rendered.spec.requiresLeadApproval
    ? " Ops Lead approval is required before this M5 non-selection email can be sent."
    : "";
  redirect(`/messages/${message.id}?msg=${encodeURIComponent(`Drafted ${rendered.spec.code} (${rendered.spec.name}).${leadHint}`)}`);
}

/**
 * The main Ops owner says they saw a move somebody else made (18 Dec, the Ops lead's "Rescheduled interview -
 * Acknowledge"). Marks the latest move seen; it leaves My work for good.
 */
export async function acknowledgeRescheduleAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  if (!can(member, "client.manage")) safeBack(formData.get("back"), "/", refusal("client.manage"));
  const interviewId = String(formData.get("interviewId") ?? "").trim();
  const db = await desk();
  const iv = interviewIn(db, interviewId);
  const moves = iv?.reschedules ?? [];
  if (!iv || moves.length === 0) safeBack(formData.get("back"), "/", "That interview move could not be found.");
  const owner = iv.positionId ? positionIn(db, iv.positionId)?.ownerId : null;
  if (owner !== member.id && !isLeadRole(member)) safeBack(formData.get("back"), "/", "Only the position's Ops owner acknowledges a move.");
  const seen = moves.map((m, n) => (n === moves.length - 1 ? { ...m, seenAt: Date.now() } : m));
  await patchInterview(iv.id, { reschedules: seen }, member.id, "interview.reschedule_seen");
  revalidatePath("/");
  safeBack(formData.get("back"), "/", "Noted: you have seen that " + iv.candidateName + "'s interview moved.");
}
