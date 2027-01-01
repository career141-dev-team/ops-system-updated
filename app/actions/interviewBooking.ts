"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  addFile,
  addInterview,
  cancelClocksFor,
  clientIn,
  desk,
  draftMessage,
  interviewIn,
  liveInterviewFor,
  member as memberIn,
  patchClientSet,
  patchInterview,
  patchPosition,
  positionIn,
  switchedOn,
  templateFor,
} from "@/data/desk";
import { claimDispatch, dispatchEventKey } from "@/data/domains/dispatches";
import { putBytes } from "@/data/fileStore";
import { syncOutlookInterviews } from "@/data/outlookSync";
import type { Id, OpsDatabase, OpsMember, OpsPosition } from "@/data/types";
import { COLOMBO_OFFSET_MS } from "@/lib/calendar";
import { upsertCandidateOverride } from "@/lib/candidateDetails";
import { keyFor, safeName, sha256 } from "@/lib/files";
import { teamsFake } from "@/lib/graphCalendar";
import { buildInvite } from "@/lib/ics";
import {
  applyTeamsLink,
  buildInterviewEmails,
  candidateTemplateKeyForRound,
  parseEmailList,
  problemWithAssignInterview,
  problemWithOldWhen,
} from "@/lib/interviewBooking";
import { isOff, stateOnceDrafted, type InterviewFormat } from "@/lib/interviews";
import { problemWithRoundOrder, roundAvailabilityMap, roundKey, stageLabel } from "@/lib/interviewRounds";
import { can, refusal } from "@/lib/roles";
import { slotWords } from "@/lib/roleInterviews";
import { senderMailbox } from "@/lib/senders";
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

/** Every time this interview has had, so an invite that still carries an old one can be refused. */
const timesBefore = (iv: { at: number | null; reschedules?: { from: number }[] }): number[] =>
  [iv.at, ...(iv.reschedules ?? []).map((r) => r.from)].filter((t): t is number => t !== null);

/**
 * Persists an edited candidate email onto the candidate's set row, manual candidate record,
 * and position overrides so reopening Edit interview never reverts to the old email (1 Jan 2027).
 */
async function persistCandidateEmail(
  db: OpsDatabase,
  position: OpsPosition,
  setId: string,
  applicationTaId: string,
  candidateName: string,
  candidateEmail: string,
  member: OpsMember,
  now: number,
): Promise<void> {
  if (!candidateEmail) return;
  const targetSet =
    (setId ? db.clientSets.find((s) => s.id === setId) : null) ??
    db.clientSets.find((s) => s.state !== "withdrawn" && s.candidates.some((c) => c.applicationTaId === applicationTaId)) ??
    null;
  if (targetSet) {
    const existingCand = targetSet.candidates.find((c) => c.applicationTaId === applicationTaId);
    if (existingCand && (existingCand.email ?? "").trim().toLowerCase() !== candidateEmail) {
      await patchClientSet(
        targetSet.id,
        {
          candidates: targetSet.candidates.map((c) =>
            c.applicationTaId === applicationTaId ? { ...c, email: candidateEmail } : c,
          ),
        },
        member.id,
        "clientSet.candidate.detailsUpdated",
        candidateName,
      );
    }
  }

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
  } else {
    const prev = (position.candidateOverrides ?? []).find((o) => o.applicationTaId === applicationTaId);
    if ((prev?.email ?? "").trim().toLowerCase() !== candidateEmail) {
      const nextOverrides = upsertCandidateOverride(position.candidateOverrides, {
        ...(prev ?? { applicationTaId }),
        applicationTaId,
        email: candidateEmail,
        updatedAt: now,
        updatedBy: member.id,
      });
      await patchPosition(
        position.id,
        { candidateOverrides: nextOverrides },
        member.id,
        "position.candidateEmailSaved",
        candidateName,
      );
    }
  }
}

/**
 * Draft-first Interview Booking & Re-book action (1 Jan 2027):
 * 1. Validates inputs and records reschedules whenever re-booking moves an existing interview time.
 * 2. Persists any updated candidate email so edits are never lost.
 * 3. Always saves ONE unified Calendar Invite Draft (Client + Candidate in To, internal teammates in CC,
 *    full Career 141 details in body) and opens the Draft Review page so Ops double-checks before sending.
 *    When approved on the Draft Review page, Graph sends ONE native Outlook/Teams Calendar Invite.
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

  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const db = await desk();
  const position = positionIn(db, positionId);
  if (!position) redirect(withMsg("/positions", "That position could not be found."));

  const round = Math.max(1, Number(formData.get("round") ?? 1));
  const durationMin = Number(formData.get("durationMin") ?? 60) || 60;
  const format = (String(formData.get("format") ?? "online").trim() || "online") as InterviewFormat;
  const makeTeams = formData.get("makeTeams") === "on" || formData.get("makeTeams") === "1";
  const manualWhere = String(formData.get("whereOrLink") ?? "").trim();
  const at = parseColomboLocal(String(formData.get("at") ?? ""));
  const updateReason = String(formData.get("updateReason") ?? "").trim();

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
    makeTeams: makeTeams || (format === "online" && teamsAvailable),
    teamsAvailable,
    whereOrLink: manualWhere,
    clientEmails,
    sendCandidateEmail,
    candidateEmail,
    now,
  });
  if (problem) redirect(withMsg(back, problem));

  const roundOrderProblem = problemWithRoundOrder({
    interviews: db.interviews,
    applicationTaId,
    targetRound: round,
    at,
    formatWhen: slotWords,
  });
  if (roundOrderProblem) redirect(withMsg(back, roundOrderProblem));

  const existingLive = liveInterviewFor(db, applicationTaId);
  const typedBody = String(formData.get("inviteBody") ?? formData.get("clientBody") ?? "").trim();
  const oldWhen = existingLive?.round === round ? problemWithOldWhen(typedBody, at, timesBefore(existingLive)) : null;
  if (oldWhen) redirect(withMsg(back, "Nothing was saved. " + oldWhen));

  const client = position.clientId ? clientIn(db, position.clientId) : null;
  const clientName = client?.name ?? "Client";
  const organiserId = String(formData.get("organiserId") ?? "").trim();
  const organiser = (organiserId ? memberIn(db, organiserId) : null) ?? member;
  const organiserEmail = senderMailbox(organiser.email, devSignInAllowed());

  // 1. Ensure candidate is External Shortlist on their set and persist any updated candidate email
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
              ...(candidateEmail ? { email: candidateEmail } : {}),
            }
          : c,
      );
      await patchClientSet(targetSet.id, { candidates: updated }, member.id, "clientSet.shortlist.external", candidateName);
    }
  }
  await persistCandidateEmail(db, position, setId, applicationTaId, candidateName, candidateEmail, member, now);

  // 2. Create or update OpsInterview — recording reschedules when Assign / Re-book moves an existing time!
  const openingTaId = position.openingTaId ?? `ops-pos:${position.id}`;
  let interviewId: Id;
  let sequence = 1;
  let whereOrLink = manualWhere || (existingLive?.format === format ? existingLive.whereOrLink : "");

  if (existingLive && existingLive.round === round) {
    interviewId = existingLive.id;
    const timeChanged = existingLive.at !== null && existingLive.at !== at;
    const nextReschedules = timeChanged
      ? [
          ...(existingLive.reschedules ?? []),
          {
            from: existingLive.at as number,
            to: at,
            reason: updateReason || "Re-booked by Ops",
            by: member.id,
            at: now,
          },
        ]
      : existingLive.reschedules;
    sequence = (nextReschedules?.length ?? 0) + 1;
    await patchInterview(
      interviewId,
      {
        // Booked only once the invite below goes (bookOnInviteSent); a change of detail leaves a booked one booked.
        state: stateOnceDrafted(existingLive.state, timeChanged),
        at,
        format,
        whereOrLink,
        interviewers: clientEmails,
        // The meeting lives in the organiser's own calendar: while there is one, its organiser stays.
        calendarOrganiser: existingLive.calendarEventId ? existingLive.calendarOrganiser : organiserEmail,
        calendarLengthMin: durationMin,
        ...(nextReschedules ? { reschedules: nextReschedules } : {}),
      },
      member.id,
      timeChanged ? "interview.rescheduled" : "interview.updated",
      timeChanged ? (updateReason || "Re-booked by Ops") : null,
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
      state: "agreed",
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
      calendarEventId: null,
      calendarOrganiser: organiserEmail,
      calendarLengthMin: durationMin,
      bookedBy: member.id,
    });
    interviewId = created.id;
  }

  // 3. Build .ics calendar attachment (used if Teams/Outlook is off or phone-only fallback)
  const allRecipients = parseEmailList([
    ...clientEmails,
    ...(sendCandidateEmail && candidateEmail ? [candidateEmail] : []),
  ]);
  const icsText = buildInvite({
    uid: `interview-${interviewId}`,
    sequence,
    summary: `${round <= 1 ? "Stage 1" : round === 2 ? "Stage 2" : "Final"} Interview — ${candidateName} (${position.title})`,
    startsAt: at,
    endsAt: at + durationMin * 60_000,
    location: whereOrLink || (format === "online" ? "Microsoft Teams" : "Phone"),
    ...(format === "online" && whereOrLink ? { url: whereOrLink } : {}),
    description: `Interview for ${position.title} at ${clientName}.\nCandidate: ${candidateName}\nLink / Location: ${whereOrLink || "Microsoft Teams"}`,
    organizer: { name: organiser.name, email: organiserEmail },
    attendees: allRecipients,
    now,
  });
  const icsBytes = new TextEncoder().encode(icsText);
  const icsName = safeName(`interview-${candidateName}-round-${round}${sequence > 1 ? `-v${sequence}` : ""}.ics`);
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

  // 4. Build ONE unified Calendar Invite Draft (Client + Candidate in To, Ops/TA in CC)
  const defaults = buildInterviewEmails(
    {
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
    },
    { [candidateTemplateKeyForRound(round)]: templateFor(db, candidateTemplateKeyForRound(round)) ?? undefined },
  );

  const inviteSubject =
    String(formData.get("inviteSubject") ?? formData.get("clientSubject") ?? "").trim() || defaults.clientSubject;
  const rawBody = typedBody || defaults.clientBody;
  const inviteBody = applyTeamsLink(rawBody, format === "online" ? whereOrLink || null : null).replace(
    /\n?Link:\s*\{\{\s*teamsLink\s*\}\}\s*/gi,
    "\n",
  );

  const inviteMsg = await draftMessage({
    channel: "email",
    to: allRecipients,
    cc: internalAttendees,
    subject: inviteSubject,
    body: inviteBody.trim(),
    templateKey: "interview.invite",
    subjectType: "interview",
    subjectId: interviewId,
    attachmentFileIds: [icsFile.id],
    createdBy: member.id,
  });
  await patchInterview(interviewId, { inviteMessageId: inviteMsg.id }, member.id, "interview.inviteDrafted", null);
  await claimDispatch(
    {
      eventKey: dispatchEventKey("interview.invite", interviewId, sequence, "unified"),
      subjectType: "interview",
      subjectId: interviewId,
      version: sequence,
      audience: "client",
      messageId: inviteMsg.id,
      state: "pending_review",
      providerMessageId: null,
      sentAt: null,
      receivedAt: null,
      actorId: member.id,
      error: null,
    },
    member.id,
  );

  // 5. A new time stops the reminders for the old one. The new ones, the task's step and "booked" all wait for the
  // invite to go: an invite nobody sent used to leave an interview nobody was coming to (1 Jan 2027).
  if (interviewIn(await desk(), interviewId)?.state === "agreed") {
    await cancelClocksFor(db, "interview", interviewId, member.id, "Waiting for the new invite to go.", ["interview.reconfirm", "interview.day"]);
  }

  revalidatePath(`/positions/${position.id}`);
  revalidatePath("/calendar");
  revalidatePath("/");

  // Always land on the Draft Review page so Ops double-checks before sending!
  redirect(
    withMsg(
      `/messages/${inviteMsg.id}`,
      `Calendar invite draft saved for ${candidateName}. Double-check the attendees and details below, then send it. The interview is booked once it goes.`,
    ),
  );
}

/**
 * Draft-first Edit Booked Interview action (1 Jan 2027):
 * Saves all edits (date/time, duration, format, link/venue, client emails, candidateEmail, subject, body),
 * records reschedules when the time moves, and saves ONE unified updated Calendar Invite Draft for review.
 */
export async function updateBookedInterviewAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");

  const interviewId = String(formData.get("interviewId") ?? "").trim();
  const positionId = String(formData.get("positionId") ?? "").trim();
  const setId = String(formData.get("setId") ?? "").trim();
  const fallback = `/positions/${positionId}?view=interviews`;
  const back = safeBack(formData.get("back"), fallback);
  const saveDraft = String(formData.get("sendUpdatedInvite") ?? "1") === "1";

  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const db = await desk();
  const existing = interviewIn(db, interviewId);
  if (!existing) redirect(withMsg(back, "That interview could not be found."));
  const position = positionIn(db, positionId || existing.positionId || "");
  if (!position) redirect(withMsg("/positions", "That position could not be found."));

  const round = Math.max(1, Number(formData.get("round") ?? existing.round) || existing.round);
  const durationMin = Number(formData.get("durationMin") ?? existing.calendarLengthMin ?? 60) || 60;
  const format = (String(formData.get("format") ?? existing.format).trim() || existing.format) as InterviewFormat;
  const manualWhere = String(formData.get("whereOrLink") ?? "").trim();
  const at = parseColomboLocal(String(formData.get("at") ?? ""));
  const updateReason = String(formData.get("updateReason") ?? "").trim();

  const selectedClientEmails = formData.getAll("clientEmail").map((v) => String(v));
  const extraClientEmails = String(formData.get("extraClientEmails") ?? "");
  const clientEmails = parseEmailList([...selectedClientEmails, ...parseEmailList(extraClientEmails)]);

  const sendCandidateEmail = formData.get("sendCandidateEmail") !== "0";
  const candidateEmail = String(formData.get("candidateEmail") ?? "").trim().toLowerCase();
  const internalAttendees = parseEmailList(formData.getAll("internalAttendee").map((v) => String(v)));
  const now = Date.now();

  if (!Number.isFinite(at)) redirect(withMsg(back, "Pick a valid interview date and time."));
  if (isOff(existing.state) || existing.state === "attended" || existing.state === "no_show") {
    redirect(withMsg(back, "That interview is finished, so it cannot be edited. Assign a new one instead."));
  }
  if (at !== existing.at && at < now - 15 * 60_000) redirect(withMsg(back, "The interview time is in the past. Pick a future date and time."));
  if (!Number.isInteger(round) || round < 1 || round > 3) {
    redirect(withMsg(back, "Choose Stage 1, Stage 2 or the Final: a position has at most three interview rounds."));
  }
  if (round !== existing.round) {
    const roundOrderProblem = problemWithRoundOrder({
      interviews: db.interviews,
      applicationTaId: existing.applicationTaId,
      targetRound: round,
      at,
      ignoreInterviewId: existing.id,
      formatWhen: slotWords,
    });
    if (roundOrderProblem) redirect(withMsg(back, roundOrderProblem));
  } else if (roundKey(round) >= 2) {
    const prevAfterAt = roundAvailabilityMap(db.interviews, existing.applicationTaId, existing.id)[roundKey(round)].afterAt;
    if (prevAfterAt !== null && at <= prevAfterAt) {
      const prevRound = (roundKey(round) - 1) as 1 | 2;
      redirect(withMsg(back, `${stageLabel(round)} must be scheduled after ${stageLabel(prevRound)} (${slotWords(prevAfterAt)}).`));
    }
  }
  if (clientEmails.length === 0) redirect(withMsg(back, "Select or enter at least one client email."));
  if (format === "onsite" && !manualWhere) redirect(withMsg(back, "Enter the office address for an in-person interview."));
  if (saveDraft && sendCandidateEmail && !candidateEmail) {
    redirect(withMsg(back, "Enter the candidate's email address (or uncheck Send calendar invite to candidate)."));
  }
  const typedBody = String(formData.get("inviteBody") ?? formData.get("clientBody") ?? "").trim();
  const oldWhen = saveDraft ? problemWithOldWhen(typedBody, at, timesBefore(existing)) : null;
  if (oldWhen) redirect(withMsg(back, "Nothing was saved. " + oldWhen));

  const client = position.clientId ? clientIn(db, position.clientId) : null;
  const clientName = client?.name ?? "Client";
  const organiserId = String(formData.get("organiserId") ?? "").trim();
  const organiser = (organiserId ? memberIn(db, organiserId) : null) ?? member;
  const organiserEmail = senderMailbox(organiser.email, devSignInAllowed());

  // Always persist edited candidateEmail so reopening Edit interview keeps it!
  await persistCandidateEmail(
    db,
    position,
    setId,
    existing.applicationTaId,
    existing.candidateName,
    candidateEmail,
    member,
    now,
  );

  const whereOrLink = manualWhere || (format === existing.format ? existing.whereOrLink : "");
  const timeChanged = existing.at !== null && existing.at !== at;
  const state = stateOnceDrafted(existing.state, timeChanged);
  // The meeting lives in the organiser's own calendar. Writing down somebody else left Ops looking for it in the wrong
  // mailbox, where "not found" reads as "deleted" and cancels the interview (1 Jan 2027).
  const keepsOrganiser = Boolean(existing.calendarEventId);
  const organiserNote =
    keepsOrganiser && organiserId && existing.calendarOrganiser && organiserEmail.toLowerCase() !== existing.calendarOrganiser.toLowerCase()
      ? ` The organiser stays ${existing.calendarOrganiser}, because the Outlook meeting is in their calendar.`
      : "";
  const nextReschedules = timeChanged
    ? [
        ...(existing.reschedules ?? []),
        { from: existing.at as number, to: at, reason: updateReason || "Interview updated by Ops", by: member.id, at: now },
      ]
    : existing.reschedules;

  await patchInterview(
    existing.id,
    {
      state,
      at,
      round,
      format,
      whereOrLink,
      interviewers: clientEmails,
      calendarOrganiser: keepsOrganiser ? existing.calendarOrganiser : organiserEmail,
      // An unsent invite with the old time in it must not go.
      ...(timeChanged ? { inviteMessageId: null } : {}),
      calendarLengthMin: durationMin,
      ...(nextReschedules ? { reschedules: nextReschedules } : {}),
    },
    member.id,
    timeChanged ? "interview.rescheduled" : "interview.updated",
    updateReason || null,
  );

  // The old time's reminders stop now; the new ones start when the updated invite goes.
  if (timeChanged) {
    await cancelClocksFor(db, "interview", existing.id, member.id, "The interview moved.", ["interview.reconfirm", "interview.day"]);
  }

  if (saveDraft) {
    const sequence = (nextReschedules?.length ?? 0) + 1;
    const allRecipients = parseEmailList([
      ...clientEmails,
      ...(sendCandidateEmail && candidateEmail ? [candidateEmail] : []),
    ]);
    const icsText = buildInvite({
      uid: `interview-${existing.id}`,
      sequence,
      summary: `${round <= 1 ? "Stage 1" : round === 2 ? "Stage 2" : "Final"} Interview — ${existing.candidateName} (${position.title})`,
      startsAt: at,
      endsAt: at + durationMin * 60_000,
      location: whereOrLink || (format === "online" ? "Microsoft Teams" : "Phone"),
      ...(format === "online" && whereOrLink ? { url: whereOrLink } : {}),
      description: `Updated interview for ${position.title} at ${clientName}.\nCandidate: ${existing.candidateName}\nLink / Location: ${whereOrLink || "Microsoft Teams"}`,
      organizer: { name: organiser.name, email: organiserEmail },
      attendees: allRecipients,
      now,
    });
    const icsBytes = new TextEncoder().encode(icsText);
    const icsName = safeName(`interview-${existing.candidateName}-round-${round}-v${sequence}.ics`);
    const icsKey = keyFor("invite", "interview", existing.id, icsName, now);
    await putBytes(icsKey, icsBytes, "text/calendar; charset=utf-8");
    const icsFile = await addFile({
      kind: "invite",
      key: icsKey,
      name: icsName,
      size: icsBytes.byteLength,
      mime: "text/calendar; charset=utf-8",
      sha256: sha256(icsBytes),
      subjectType: "interview",
      subjectId: existing.id,
      madeFrom: null,
      uploadedBy: member.id,
    });

    const defaults = buildInterviewEmails(
      {
        candidateName: existing.candidateName,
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
      },
      { [candidateTemplateKeyForRound(round)]: templateFor(db, candidateTemplateKeyForRound(round)) ?? undefined },
    );

    const inviteSubject =
      String(formData.get("inviteSubject") ?? formData.get("clientSubject") ?? "").trim() ||
      `Updated: ${defaults.clientSubject}`;
    const rawBody = typedBody || defaults.clientBody;
    const inviteBody = applyTeamsLink(rawBody, format === "online" ? whereOrLink || null : null).replace(
      /\n?Link:\s*\{\{\s*teamsLink\s*\}\}\s*/gi,
      "\n",
    );

    const inviteMsg = await draftMessage({
      channel: "email",
      to: allRecipients,
      cc: internalAttendees,
      subject: inviteSubject,
      body: inviteBody.trim(),
      templateKey: "interview.invite",
      subjectType: "interview",
      subjectId: existing.id,
      attachmentFileIds: [icsFile.id],
      createdBy: member.id,
    });
    await patchInterview(existing.id, { inviteMessageId: inviteMsg.id }, member.id, "interview.inviteRedrafted", null);
    await claimDispatch(
      {
        eventKey: dispatchEventKey("interview.invite", existing.id, sequence + 100, "unified"),
        subjectType: "interview",
        subjectId: existing.id,
        version: sequence + 100,
        audience: "client",
        messageId: inviteMsg.id,
        state: "pending_review",
        providerMessageId: null,
        sentAt: null,
        receivedAt: null,
        actorId: member.id,
        error: null,
      },
      member.id,
    );

    revalidatePath(`/positions/${position.id}`);
    revalidatePath("/calendar");
    revalidatePath("/");
    redirect(
      withMsg(
        `/messages/${inviteMsg.id}`,
        `Updated calendar invite draft saved for ${existing.candidateName}. Double-check below, then send it.${state === "agreed" ? " The interview is booked once it goes." : ""}${organiserNote}`,
      ),
    );
  }

  revalidatePath(`/positions/${position.id}`);
  revalidatePath("/calendar");
  revalidatePath("/");
  const colomboIso = new Date(at + COLOMBO_OFFSET_MS).toISOString().slice(0, 16).replace("T", " ");
  redirect(withMsg(back, `Interview details saved (${existing.candidateName}, ${colomboIso} IST).${timeChanged ? " Nobody has been told the new time: it is booked once an updated invite goes." : ""}${organiserNote}`));
}

/**
 * On-demand Outlook Calendar sync for one position (1 Jan 2027):
 * Checks booked interviews with an Outlook calendarEventId and marks any deleted/cancelled
 * Outlook meetings as "cancelled" in Ops.
 */
export async function syncPositionOutlookAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  const back = safeBack(formData.get("back"), positionId ? `/positions/${positionId}?view=interviews` : "/positions");
  if (!can(member, "client.manage")) redirect(withMsg(back, refusal("client.manage")));

  const res = await syncOutlookInterviews({ positionId: positionId || null, actorId: member.id });
  if (positionId) revalidatePath(`/positions/${positionId}`);
  revalidatePath("/calendar");

  const msg =
    res.cancelled > 0
      ? `Outlook synced: ${res.cancelled} deleted/cancelled ${res.cancelled === 1 ? "meeting" : "meetings"} marked Cancelled.`
      : res.checked > 0
        ? `Outlook synced: all ${res.checked} booked ${res.checked === 1 ? "interview is" : "interviews are"} active in Outlook.`
        : "Outlook sync: no booked Outlook meetings to check (or Teams sync is off).";
  redirect(withMsg(back, msg));
}
