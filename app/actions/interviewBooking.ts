"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  addFile,
  addInterview,
  autoTickPositionTaskStep,
  clientIn,
  desk,
  templateFor,
  draftMessage,
  liveInterviewFor,
  member as memberIn,
  numberOf,
  patchClientSet,
  patchInterview,
  patchPosition,
  positionIn,
  settleMessage,
  startInterviewClocks,
  switchedOn,
} from "@/data/desk";
import { claimDispatch, dispatchEventKey, updateDispatch } from "@/data/domains/dispatches";
import { putBytes, readBytes } from "@/data/fileStore";
import type { Id, OpsDatabase, OpsMember, OpsMessage } from "@/data/types";
import { COLOMBO_OFFSET_MS } from "@/lib/calendar";
import { keyFor, safeName, sha256 } from "@/lib/files";
import { createTeamsEvent, teamsFake } from "@/lib/graphCalendar";
import { buildInvite } from "@/lib/ics";
import {
  applyTeamsLink,
  buildInterviewEmails,
  candidateTemplateKeyForRound,
  parseEmailList,
  problemWithAssignInterview,
} from "@/lib/interviewBooking";
import type { InterviewFormat } from "@/lib/interviews";
import { doNotContactFrom, gate, sentToday } from "@/lib/messages";
import { can, refusal } from "@/lib/roles";
import {
  outreachLiveInEnv,
  sendEmail,
  senderMailbox,
  subjectWithReference,
} from "@/lib/senders";
import { currentMember, devSignInAllowed } from "@/lib/session";

function safeBack(raw: FormDataEntryValue | null, fallback: string): string {
  const s = String(raw ?? "").trim();
  return s.startsWith("/") && !s.startsWith("//") ? s : fallback;
}

function withMsg(href: string, msg: string): string {
  const sep = href.includes("?") ? "&" : "?";
  return href + sep + "msg=" + encodeURIComponent(msg);
}

function parseColomboLocal(value: string): number {
  const clean = value.trim();
  if (!clean) return NaN;
  const iso = clean.length === 16 ? clean + ":00+05:30" : clean + "+05:30";
  return Date.parse(iso.replace(" ", "T"));
}

async function sendDraftedThroughGate(
  member: OpsMember,
  db: OpsDatabase,
  message: OpsMessage,
  fromEmail: string,
  attachments: { name: string; mime: string; bytes: Uint8Array }[],
  dispatchId: Id | null,
): Promise<{ sent: boolean; note: string }> {
  const fresh = await desk();
  const outreachLive = switchedOn(db, "switch.outreachLive") && outreachLiveInEnv();
  const verdict = gate(
    { ...message, state: "approved" },
    {
      outreachLive,
      testRecipient: (process.env.OPS_TEST_EMAIL ?? "").trim() || "test@example.test",
      doNotContact: doNotContactFrom(fresh.leads),
      sentToClientToday: sentToday(fresh.messages, message.to),
      dailyCapPerClient: numberOf(db, "message.dailyCapPerClient", 4),
    },
  );
  if (!verdict.ok) {
    await settleMessage(message.id, member.id, verdict.state, message.to, verdict.note);
    if (dispatchId) {
      await updateDispatch(dispatchId, { state: "failed", error: verdict.note }, member.id, "dispatch.blocked");
    }
    return { sent: false, note: verdict.note };
  }

  if (dispatchId) {
    await updateDispatch(dispatchId, { state: "dispatching", actorId: member.id }, member.id, "dispatch.dispatching");
  }

  const subject = subjectWithReference(message.subject, message.subjectType, message.subjectId);
  const outcome = await sendEmail({
    from: fromEmail,
    to: verdict.to,
    cc: verdict.cc,
    subject,
    body: message.body,
    attachments,
    inReplyTo: message.inReplyToProviderId ?? null,
  });

  const said = [verdict.note, outcome.reason].filter(Boolean).join(" ") || null;
  await settleMessage(
    message.id,
    member.id,
    outcome.ok ? "sent" : "failed",
    verdict.to,
    said,
    outcome.providerMessageId,
  );
  if (dispatchId) {
    await updateDispatch(
      dispatchId,
      {
        state: outcome.ok ? "sent" : "failed",
        providerMessageId: outcome.providerMessageId,
        sentAt: outcome.ok ? Date.now() : null,
        error: outcome.ok ? null : (said ?? "Failed to send"),
      },
      member.id,
      outcome.ok ? "dispatch.sent" : "dispatch.failed",
    );
  }
  return {
    sent: outcome.ok,
    note: outcome.ok ? (verdict.note ? `Sent (${verdict.note})` : "Sent") : (said ?? "Could not send"),
  };
}

/**
 * Unified "Assign Interview & Teams Meeting" server action (16 Dec).
 *
 * In one verified transaction:
 * 1. Validates inputs before touching Microsoft Graph.
 * 2. Creates the Teams meeting + Outlook calendar event via Microsoft Graph (`createTeamsEvent`).
 * 3. Creates or updates the `OpsInterview` row + ensures External Shortlist + updates candidate email.
 * 4. Drafts BOTH Client Interview Email (with .ics attachment) and Candidate Interview Email (with Teams link).
 * 5. When `sendNow === "1"`, dispatches both through the outbound safety gate (`gate()` + `sendEmail()`).
 * 6. Starts interview clocks and auto-ticks the candidate's invite step on the position's Schedule task.
 */
export async function assignInterviewAndSendAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");

  const positionId = String(formData.get("positionId") ?? "").trim();
  const setId = String(formData.get("setId") ?? "").trim();
  const applicationTaId = String(formData.get("applicationTaId") ?? "").trim();
  const candidateName = String(formData.get("candidateName") ?? "").trim();
  const fallback = `/positions/${positionId}?view=interviews`;
  const back = safeBack(formData.get("back"), fallback);
  const sendNow = String(formData.get("sendNow") ?? "0") === "1";

  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));
  if (sendNow && !can(member, "message.approve")) redirect(withMsg(back, refusal("message.approve")));

  const db = await desk();
  const position = positionIn(db, positionId);
  if (!position) redirect(withMsg("/positions", "That position could not be found."));

  const round = Math.max(1, Number(formData.get("round") ?? 1));
  const durationMin = Number(formData.get("durationMin") ?? 60) || 60;
  const format = (String(formData.get("format") ?? "online").trim() || "online") as InterviewFormat;
  const makeTeams = formData.get("makeTeams") === "on" || formData.get("makeTeams") === "1";
  const manualWhere = String(formData.get("whereOrLink") ?? "").trim();
  const at = parseColomboLocal(String(formData.get("at") ?? ""));

  const selectedClientEmails = formData.getAll("clientEmail").map((v) => String(v));
  const extraClientEmails = String(formData.get("extraClientEmails") ?? "");
  const clientEmails = parseEmailList([...selectedClientEmails, ...parseEmailList(extraClientEmails)]);

  const sendCandidateEmail = formData.get("sendCandidateEmail") !== "0";
  const candidateEmail = String(formData.get("candidateEmail") ?? "").trim().toLowerCase();
  const internalAttendees = parseEmailList(formData.getAll("internalAttendee").map((v) => String(v)));

  const teamsAvailable = teamsFake() || switchedOn(db, "switch.teamsEnabled");
  const now = Date.now();

  const problem = problemWithAssignInterview({
    at,
    round,
    durationMin,
    format,
    makeTeams,
    teamsAvailable,
    whereOrLink: manualWhere,
    clientEmails,
    sendCandidateEmail,
    candidateEmail,
    now,
  });
  if (problem) redirect(withMsg(back, problem));

  const client = position.clientId ? clientIn(db, position.clientId) : null;
  const clientName = client?.name ?? "Client";
  const organiserId = String(formData.get("organiserId") ?? "").trim();
  const organiser = (organiserId ? memberIn(db, organiserId) : null) ?? member;
  const organiserEmail = senderMailbox(organiser.email, devSignInAllowed());

  // 1. Create Microsoft Graph Teams meeting + Outlook calendar event
  let whereOrLink = manualWhere;
  let calendarEventId: string | null = null;
  let calendarNote = "";
  const shouldCreateGraphEvent = makeTeams && (format === "online" || format === "onsite") && !(format === "online" && manualWhere);
  if (shouldCreateGraphEvent) {
    const made = await createTeamsEvent(organiserEmail, {
      company: clientName,
      kind: "interview",
      subject: `${round <= 1 ? "Stage 1" : round === 2 ? "Stage 2" : "Final"} Interview: ${candidateName} — ${position.title}`,
      at,
      lengthMin: durationMin,
      online: format === "online",
      location: format === "onsite" ? manualWhere : undefined,
      internalAttendees: internalAttendees.map((email) => ({ name: email, email })),
    });
    if (made.ok) {
      calendarEventId = made.eventId;
      if (format === "online") whereOrLink = made.joinUrl;
    } else {
      calendarNote = ` (Calendar/Teams note: ${made.reason})`;
      if (format === "online" && !whereOrLink) {
        redirect(withMsg(back, `Could not create Teams meeting via Microsoft Graph: ${made.reason}`));
      }
    }
  }

  // 2. Ensure candidate is External Shortlist on their set and save candidate email if updated
  if (setId) {
    const targetSet = db.clientSets.find((s) => s.id === setId);
    if (targetSet) {
      const updated = targetSet.candidates.map((c) =>
        c.applicationTaId === applicationTaId
          ? {
              ...c,
              shortlistStage: "external" as const,
              decision: "shortlisted" as const,
              decidedAt: c.decidedAt ?? now,
            }
          : c,
      );
      await patchClientSet(targetSet.id, { candidates: updated }, member.id, "clientSet.shortlist.external", candidateName);
    }
  }
  if (candidateEmail) {
    const manualId = applicationTaId.startsWith("manual:") ? applicationTaId.slice("manual:".length) : applicationTaId;
    const hasManual = (position.manualCandidates ?? []).some((m) => m.id === manualId);
    if (hasManual) {
      await patchPosition(
        position.id,
        {
          manualCandidates: (position.manualCandidates ?? []).map((m) =>
            m.id === manualId ? { ...m, email: candidateEmail } : m,
          ),
        },
        member.id,
        "position.candidateEmailSaved",
        candidateName,
      );
    }
  }

  // 3. Create or update the OpsInterview row as "booked"
  const openingTaId = position.openingTaId ?? `ops-pos:${position.id}`;
  const existingLive = liveInterviewFor(db, applicationTaId);
  let interviewId: Id;
  if (existingLive && existingLive.round === round) {
    interviewId = existingLive.id;
    await patchInterview(
      interviewId,
      {
        state: "booked",
        at,
        format,
        whereOrLink,
        interviewers: clientEmails,
        calendarEventId,
        calendarOrganiser: calendarEventId ? organiserEmail : null,
        calendarLengthMin: calendarEventId ? durationMin : null,
      },
      member.id,
      "interview.booked",
      null,
    );
  } else {
    const created = await addInterview({
      applicationTaId,
      openingTaId,
      positionId: position.id,
      clientId: position.clientId,
      candidateName,
      round,
      scheduler: "us",
      state: "booked",
      slots: [at],
      slotLoops: 1,
      at,
      format,
      whereOrLink,
      interviewers: clientEmails,
      inviteMessageId: null,
      decision: null,
      decisionReason: null,
      candidateFeedback: null,
      reason: null,
      interviewTaId: null,
      attendedAt: null,
      decidedAt: null,
      ownerId: position.ownerId || member.id,
      calendarEventId,
      calendarOrganiser: calendarEventId ? organiserEmail : null,
      calendarLengthMin: calendarEventId ? durationMin : null,
      bookedBy: member.id,
    });
    interviewId = created.id;
  }

  // 4. Build .ics calendar attachment & store it in fileStore
  const icsText = buildInvite({
    uid: `interview-${interviewId}`,
    summary: `${round <= 1 ? "Stage 1" : round === 2 ? "Stage 2" : "Final"} Interview — ${candidateName} (${position.title})`,
    startsAt: at,
    endsAt: at + durationMin * 60_000,
    location: whereOrLink || "Online",
    ...(format === "online" && whereOrLink ? { url: whereOrLink } : {}),
    description: `Interview for ${position.title} at ${clientName}.\nCandidate: ${candidateName}\nLink / Location: ${whereOrLink}`,
    organizer: { name: organiser.name, email: organiserEmail },
    attendees: [
      ...clientEmails,
      ...(sendCandidateEmail && candidateEmail ? [candidateEmail] : []),
    ],
    now,
  });
  const icsBytes = new TextEncoder().encode(icsText);
  const icsName = safeName(`interview-${candidateName}-round-${round}.ics`);
  const icsKey = keyFor("invite", "interview", interviewId, icsName, now);
  await putBytes(icsKey, icsBytes, "text/calendar; charset=utf-8");
  const icsFile = await addFile({
    kind: "invite",
    key: icsKey,
    name: icsName,
    size: icsBytes.byteLength,
    mime: "text/calendar; charset=utf-8",
    sha256: sha256(icsBytes),
    subjectType: "interview",
    subjectId: interviewId,
    madeFrom: null,
    uploadedBy: member.id,
  });

  // 5. Prepare final Client & Candidate emails with real Teams joinUrl injected
  const defaults = buildInterviewEmails({
    candidateName,
    clientName,
    positionTitle: position.title,
    round,
    at,
    durationMin,
    format,
    whereOrLink,
    opsPersonName: member.name,
    panel: String(formData.get("panel") ?? "").trim(),
    contactPoint: String(formData.get("contactPoint") ?? "").trim(),
    website: String(formData.get("website") ?? "").trim(),
    preparation: String(formData.get("preparation") ?? "").trim(),
  }, { [candidateTemplateKeyForRound(round)]: templateFor(db, candidateTemplateKeyForRound(round)) ?? undefined });

  const clientSubject = String(formData.get("clientSubject") ?? "").trim() || defaults.clientSubject;
  const clientBody = applyTeamsLink(
    String(formData.get("clientBody") ?? "").trim() || defaults.clientBody,
    format === "online" ? whereOrLink : null,
  );
  const candidateSubject = String(formData.get("candidateSubject") ?? "").trim() || defaults.candidateSubject;
  const candidateBody = applyTeamsLink(
    String(formData.get("candidateBody") ?? "").trim() || defaults.candidateBody,
    format === "online" ? whereOrLink : null,
  );

  // Draft Client Email
  const clientMsg = await draftMessage({
    channel: "email",
    to: clientEmails,
    subject: clientSubject,
    body: clientBody,
    templateKey: "interview.invite",
    subjectType: "interview",
    subjectId: interviewId,
    attachmentFileIds: [icsFile.id],
    createdBy: member.id,
  });
  await patchInterview(interviewId, { inviteMessageId: clientMsg.id }, member.id, "interview.inviteDrafted", null);
  const clientDispatch = await claimDispatch(
    {
      eventKey: dispatchEventKey("interview.invite", interviewId, round, "client"),
      subjectType: "interview",
      subjectId: interviewId,
      version: round,
      audience: "client",
      messageId: clientMsg.id,
      state: "pending_review",
      providerMessageId: null,
      sentAt: null,
      receivedAt: null,
      actorId: member.id,
      error: null,
    },
    member.id,
  );

  // Draft Candidate Email (when checked)
  let candMsg: OpsMessage | null = null;
  let candDispatchId: Id | null = null;
  if (sendCandidateEmail && candidateEmail) {
    candMsg = await draftMessage({
      channel: "email",
      to: [candidateEmail],
      subject: candidateSubject,
      body: candidateBody,
      templateKey: defaults.candidateTemplateKey,
      subjectType: "interview",
      subjectId: interviewId,
      attachmentFileIds: [icsFile.id],
      createdBy: member.id,
    });
    const candDispatch = await claimDispatch(
      {
        eventKey: dispatchEventKey(defaults.candidateTemplateKey, interviewId, round, "candidate"),
        subjectType: "interview",
        subjectId: interviewId,
        version: round,
        audience: "candidate",
        messageId: candMsg.id,
        state: "pending_review",
        providerMessageId: null,
        sentAt: null,
        receivedAt: null,
        actorId: member.id,
        error: null,
      },
      member.id,
    );
    candDispatchId = candDispatch.dispatch.id;
  }

  // 6. Send both through outbound safety gate when user clicked "Create Teams & Send Emails"
  const icsAttachment = [{ name: icsName, mime: "text/calendar; charset=utf-8", bytes: (await readBytes(icsKey)) ?? icsBytes }];
  let sendSummary = "Emails saved as drafts for review.";
  if (sendNow) {
    const clientRes = await sendDraftedThroughGate(member, db, clientMsg, organiserEmail, icsAttachment, clientDispatch.dispatch.id);
    if (candMsg) {
      const candRes = await sendDraftedThroughGate(member, db, candMsg, organiserEmail, icsAttachment, candDispatchId);
      sendSummary = `Client email: ${clientRes.note}. Candidate email: ${candRes.note}.`;
    } else {
      sendSummary = `Client email: ${clientRes.note}.`;
    }
  }

  // 7. Start interview clocks and auto-tick the Schedule Interviews task step
  const latestDb = await desk();
  const bookedRow = latestDb.interviews.find((iv) => iv.id === interviewId);
  if (bookedRow) {
    await startInterviewClocks(bookedRow, now);
  }
  await autoTickPositionTaskStep(position.id, `invite:${applicationTaId}`, member.id, now);

  revalidatePath(`/positions/${position.id}`);
  revalidatePath("/calendar");
  revalidatePath("/");

  const colomboIso = new Date(at + COLOMBO_OFFSET_MS).toISOString().slice(0, 16).replace("T", " ");
  const teamsStatus = calendarEventId ? "Teams meeting & calendar event created." : "Interview booked.";
  redirect(
    withMsg(
      `/positions/${position.id}?view=interviews`,
      `${teamsStatus} (${candidateName}, ${colomboIso} IST). ${sendSummary}${calendarNote}`,
    ),
  );
}
