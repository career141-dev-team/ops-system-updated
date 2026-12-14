"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { clientIn, desk, draftMessage, numberOf, positionIn } from "@/data/desk";
import { claimDispatch, dispatchEventKey } from "@/data/domains/dispatches";
import { getFileById } from "@/data/domains/files";
import { listSubmissionRevisions, recordSubmissionRevision } from "@/data/domains/submissions";
import { readBytes } from "@/data/fileStore";
import { MIN_CVS } from "@/lib/clientSets";
import {
  consolidatedMailSubject,
  consolidateSetCandidates,
  problemWithConsolidatedMail,
  problemWithRowDetails,
  renderConsolidatedHtmlTable,
  type ConsolidatedCandidateRow,
} from "@/lib/consolidatedMail";
import { setRecipients } from "@/lib/contacts";
import { sha256 } from "@/lib/files";
import { can, refusal } from "@/lib/roles";
import { currentMember } from "@/lib/session";

function backWith(positionId: string, msg: string): never {
  redirect(`/positions/${positionId}?view=sets&msg=${encodeURIComponent(msg)}`);
}

/**
 * Draft a consolidated CV email across one or more internal sets for a position (14 Dec, Phase 5 — P5 / T5).
 *
 * Deduplicates candidates by applicationTaId, validates agreement + minimum CVs + internal interviews,
 * renders an escaped HTML summary table + plain-text alternative, stores an immutable
 * `opsSubmissionRevisions` snapshot with CV file IDs/checksums, and drafts the email for human approval.
 */
export async function shareConsolidatedMailAction(formData: FormData): Promise<void> {
  const member = await currentMember();
  if (!member) redirect("/sign-in");
  const positionId = String(formData.get("positionId") ?? "").trim();
  if (!positionId) redirect("/positions");
  if (!can(member, "client.manage")) backWith(positionId, refusal("client.manage"));

  const db = await desk();
  const position = positionIn(db, positionId);
  if (!position) redirect("/positions?msg=" + encodeURIComponent("That position could not be found."));

  const selectedIds = formData
    .getAll("setIds")
    .map((v) => String(v).trim())
    .filter(Boolean);
  const matchingSets = db.clientSets.filter(
    (s) => selectedIds.includes(s.id) && s.openingTaId === position.openingTaId,
  );

  const client = position.clientId ? clientIn(db, position.clientId) : null;
  const agreementSigned = client
    ? db.agreements.some((a) => (a.clientTaId === client.taClientId || a.leadId === client.leadId) && a.state === "signed")
    : false;

  const to = setRecipients({
    position: position.contacts,
    client: client?.contacts,
  });

  const { candidates } = consolidateSetCandidates(matchingSets);
  const requireInternal = db.settings.find((s) => s.key === "set.requireInternalInterview")?.value !== false;
  const minCvs = numberOf(db, "set.minCvs", MIN_CVS);

  const problem = problemWithConsolidatedMail({
    selectedSetCount: matchingSets.length,
    candidates,
    to,
    minimum: minCvs,
    requireInternalInterview: requireInternal,
    agreementSigned,
  });
  if (problem) backWith(position.id, problem);

  const clientName = client?.name ?? matchingSets[0]?.name.split(" > ")[0] ?? "Client";
  const subject = consolidatedMailSubject(clientName, position.title);
  const introText = String(formData.get("introText") ?? "").trim();

  // Build immutable candidate rows with CV checksums (readable forever even if CVs or sets are later edited).
  const rows: ConsolidatedCandidateRow[] = [];
  const attachmentFileIds: string[] = [];
  for (const c of candidates) {
    let checksum: string | null = null;
    if (c.fileId) {
      attachmentFileIds.push(c.fileId);
      const meta = await getFileById(c.fileId);
      if (meta?.key) {
        const bytes = await readBytes(meta.key);
        if (bytes) checksum = sha256(bytes);
      }
    }
    rows.push({
      applicationTaId: c.applicationTaId,
      name: c.name,
      noticePeriod: String(formData.get(`notice_${c.applicationTaId}`) ?? "").trim(),
      // Only what the sender typed for the client. Never the internal interview notes.
      clientSafeNotes: String(formData.get(`notes_${c.applicationTaId}`) ?? "").trim(),
      currentCompany: String(formData.get(`company_${c.applicationTaId}`) ?? "").trim(),
      currentDesignation: String(formData.get(`designation_${c.applicationTaId}`) ?? "").trim(),
      currentRemuneration: String(formData.get(`currentRem_${c.applicationTaId}`) ?? "").trim(),
      expectedRemuneration: String(formData.get(`expectedRem_${c.applicationTaId}`) ?? "").trim(),
      cvFileId: c.fileId,
      cvSha256: checksum,
      sourceSetNumber: c.sourceSetNumber,
    });
  }

  const hole = problemWithRowDetails(rows);
  if (hole) backWith(position.id, hole);

  const contactName =
    position.contacts?.find((c) => c.name)?.name ??
    client?.contacts?.find((c) => c.name)?.name ??
    "";
  const rendered = renderConsolidatedHtmlTable(rows, {
    clientName,
    roleTitle: position.title,
    contactName,
    senderName: member.name,
    introText: introText || undefined,
  });

  const existingRevs = await listSubmissionRevisions(position.id, 50);
  const revisionNumber = existingRevs.length + 1;

  const message = await draftMessage({
    channel: "email",
    to,
    subject,
    body: rendered.text,
    htmlBody: rendered.html,
    templateKey: "set.consolidated",
    subjectType: "position",
    subjectId: position.id,
    attachmentFileIds,
    createdBy: member.id,
  });

  await claimDispatch(
    {
      eventKey: dispatchEventKey("position_consolidated", position.id, revisionNumber, "client"),
      subjectType: "position",
      subjectId: position.id,
      version: revisionNumber,
      audience: "client",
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

  await recordSubmissionRevision(
    {
      positionId: position.id,
      clientId: position.clientId ?? null,
      revisionNumber,
      setIds: matchingSets.map((s) => s.id),
      subject,
      to,
      cc: [],
      htmlSnapshot: rendered.html,
      textSnapshot: rendered.text,
      rows,
      messageId: message.id,
      createdBy: member.id,
    },
    member.id,
  );

  revalidatePath(`/positions/${position.id}`);
  redirect(
    `/messages/${message.id}?msg=${encodeURIComponent(
      `Consolidated mail (Revision #${revisionNumber}, ${rows.length} unique CVs) drafted and archived. Review and approve to send.`,
    )}`,
  );
}
