/**
 * The client record (15, Phase 2 step 19).
 *
 * A lead is somebody who asked. A client is a company we work for, and from
 * the requirement meeting onwards everything hangs off this record: who owns
 * them, who we invoice, which WhatsApp group is theirs, and whether they are
 * live, quiet or finished.
 *
 * The board's reason for having it at all: today the owner of a client lives
 * in whoever remembers, the billing contact lives in Asma's inbox, and the
 * group is whichever one somebody created. One record, one owner.
 *
 * Nothing here touches a database or sends anything.
 */
import type { OpsClient, OpsDatabase, OpsEsa, OpsPosition } from "@/data/types";
import { openingKey } from "@/lib/setMembers";

export type ClientStage = "lead" | "onboarding" | "active" | "dormant" | "closed";

export const STAGE_MEANINGS: Record<ClientStage, string> = {
  lead: "Known to us, nothing agreed yet",
  onboarding: "Agreement out, not signed by both",
  active: "Agreement done — we work for them",
  dormant: "Quiet. Nothing open, nothing closed",
  closed: "Finished with, for now",
};

/** Where a client can go from where they are. Anything else is refused. */
const NEXT: Record<ClientStage, ClientStage[]> = {
  lead: ["onboarding", "active", "closed"],
  onboarding: ["active", "dormant", "closed"],
  // Active to lead is never right: they have a signed agreement behind them.
  active: ["dormant", "closed"],
  dormant: ["active", "closed"],
  closed: ["active"],
};

export function canMoveStage(from: ClientStage, to: ClientStage): boolean {
  return NEXT[from].includes(to);
}

/**
 * Moving a client by hand.
 *
 * The owner's rule is that nothing closes without a reason, and going quiet
 * is a kind of closing: in three months somebody will ask why this client
 * stopped, and "it was moved" is not an answer.
 */
export function problemWithStageMove(
  from: ClientStage,
  to: ClientStage,
  reason: string,
  agreement: { unsigned?: boolean; onFile?: boolean } = {},
): string | null {
  if (from === to) return "They are already there.";
  if (!canMoveStage(from, to)) {
    return "They cannot be moved there from here. Where they are now: " + STAGE_MEANINGS[from] + ".";
  }
  // An active client with no agreement record reads as signed before Ops, so making one by hand must say so (29 Nov).
  if (to === "active" && (from === "lead" || from === "onboarding") && agreement.unsigned) {
    if (!agreement.onFile) return "No signed agreement is recorded. Record it first, or tick “signed before Ops, on file”.";
    if (reason.trim().length < 4) return "Write where the signed agreement is kept.";
  }
  if ((to === "dormant" || to === "closed") && reason.trim().length < 4) {
    return "Write why. Nothing goes quiet or closes without a reason.";
  }
  return null;
}

/** The stage a signed-and-countersigned agreement puts them at. */
export const STAGE_AFTER_COUNTERSIGN: ClientStage = "active";

export interface BillingDetails {
  billingName: string;
  billingEmail: string;
  groupName: string;
  billingAddress?: string;
}

/**
 * The invoice has to reach a person who pays it.
 *
 * Not required while they are onboarding - we often do not know yet - but an
 * address that is not an address is worse than a blank one, because nobody
 * checks a field that looks filled in.
 */
export function problemWithBilling(details: BillingDetails): string | null {
  const email = details.billingEmail.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "That billing email does not look like an email.";
  if (email && !details.billingName.trim()) return "Say who the billing contact is, not only their address.";
  return null;
}

/**
 * The gate before an invoice is drafted or sent (16 Nov, FigJam "Billing
 * address exists? No: fix client billing record").
 *
 * Strict where problemWithBilling is lenient: an invoice with no address on it
 * is not an invoice a client can pay against, so all three are named at once.
 */
export function problemWithInvoiceBilling(client: {
  billingName: string;
  billingAddress?: string;
  billingEmail: string;
}): string | null {
  const missing: string[] = [];
  if (!client.billingName.trim()) missing.push("billing name");
  if (!(client.billingAddress ?? "").trim()) missing.push("billing address");
  if (!client.billingEmail.trim()) missing.push("billing email");
  if (!missing.length) return null;
  return "The client record is missing the " + missing.join(", ") + ". Fix it on the client page first, then the invoice can go.";
}

/** One line for the list: where they are and what is missing. */
export function whereTheyStand(client: {
  stage: string;
  billingEmail: string;
  groupName: string;
  reason: string | null;
}): string {
  const stage = STAGE_MEANINGS[client.stage as ClientStage] ?? client.stage;
  const missing: string[] = [];
  if (!client.billingEmail.trim()) missing.push("no billing contact");
  if (!client.groupName.trim()) missing.push("no WhatsApp group");
  const tail = missing.length ? " · " + missing.join(", ") : "";
  const why = client.reason ? " · " + client.reason : "";
  return stage + tail + why;
}

/**
 * Which call a client's page offers (23 Nov, the owner): the intro call is for a client we have not worked
 * for yet, and the requirement call for one opening a new role. Never both, so the two do not overlap.
 * A client is "new" until a call has been held with them or they have a position.
 */
export function callKindFor(c: { stage: string; hasPosition: boolean; heldCall: boolean }): "intro" | "requirement" {
  return c.stage === "lead" && !c.hasPosition && !c.heldCall ? "intro" : "requirement";
}

/**
 * "Agreement not signed" (26 Nov): true when there is no ESA at all, or none is signed or countersigned.
 * The positions page used to flag only an ESA that existed and was unsigned, so a client with no
 * agreement went unflagged. The one exception: an active client with no agreement record at all signed
 * before Ops, and their agreement is on file.
 */
export function agreementNotSigned(esas: { state: string }[], stage?: string): boolean {
  if (!esas.length) return stage !== "active";
  return !esas.some((e) => e.state === "signed" || e.state === "countersigned");
}

/**
 * "Agreement not signed" for one position (26 Nov, Nov 25 ops meeting): its client's answer, so a client and its
 * positions never disagree. A position with no client is read from the lead its requirement came from.
 */
export function positionAgreementNotSigned(db: OpsDatabase, position: Pick<OpsPosition, "requirementId" | "clientId">): boolean {
  if (position.clientId) return clientAgreementNotSigned(db, position.clientId);
  const lead = position.requirementId ? db.requirements.find((r) => r.id === position.requirementId)?.leadId : null;
  return agreementNotSigned(db.agreements.filter((e) => e.leadId === lead));
}

/**
 * The agreement "Chase the agreement" opens: the newest version on the requirement's lead, else on the client's lead,
 * whichever is still unsigned. Null when neither has one to chase.
 */
export function agreementToChase(db: OpsDatabase, position: Pick<OpsPosition, "requirementId" | "clientId">): OpsEsa | null {
  const reqLead = position.requirementId ? db.requirements.find((r) => r.id === position.requirementId)?.leadId : null;
  const clientLead = position.clientId ? db.clients.find((c) => c.id === position.clientId)?.leadId : null;
  for (const leadId of [reqLead, clientLead]) {
    const latest = db.agreements.filter((e) => e.leadId === leadId).sort((a, b) => b.version - a.version)[0];
    if (latest && agreementNotSigned([latest])) return latest;
  }
  return null;
}

/**
 * The one "signed" rule for chips, filters and positions: the ESAs of the client's own lead and of every lead whose
 * requirement has a position for it. An unsigned record on any other lead of theirs ends the before-Ops exception:
 * a client with an unsigned agreement is never signed through it.
 */
export function clientAgreementNotSigned(db: OpsDatabase, clientId: string): boolean {
  const client = db.clients.find((c) => c.id === clientId);
  const leadIds = new Set<string>(client?.leadId ? [client.leadId] : []);
  for (const p of db.positions) {
    if (p.clientId !== clientId || !p.requirementId) continue;
    const lead = db.requirements.find((r) => r.id === p.requirementId)?.leadId;
    if (lead) leadIds.add(lead);
  }
  const esas = db.agreements.filter((e) => leadIds.has(e.leadId));
  const elsewhere = !esas.length && db.agreements.some((e) => agreementNotSigned([e]) && clientForLead(db, e.leadId)?.id === clientId);
  return agreementNotSigned(esas, elsewhere ? undefined : client?.stage);
}

/**
 * A position's value (26 Nov, Nov 25 ops meeting, PR 4): the monthly salary times the fee months of the
 * client's signed agreement (1 when there is none yet). Null when nobody has typed a salary, so a screen
 * shows "—" rather than a zero that looks like a real number. Local rate: nationality is unknown until a hire.
 */
export function positionValue(
  db: OpsDatabase,
  position: Pick<OpsPosition, "requirementId" | "clientId" | "salaryMonthly">,
): number | null {
  const salary = position.salaryMonthly;
  if (!salary || !(salary > 0)) return null;
  const reqLead = position.requirementId ? db.requirements.find((r) => r.id === position.requirementId)?.leadId : null;
  const clientLead = position.clientId ? db.clients.find((c) => c.id === position.clientId)?.leadId : null;
  const signed = db.agreements
    .filter((e) => (e.leadId === reqLead || e.leadId === clientLead) && (e.state === "signed" || e.state === "countersigned"))
    .sort((a, b) => b.version - a.version)[0];
  const months = Number(signed?.fields.feeMonths);
  return Math.round(salary * (months > 0 ? months : 1));
}

/** Renaming a client (23 Nov): one company, one record, so a name another client already has is refused. */
export function problemWithClientRename(name: string, clash: boolean): string | null {
  if (name.trim().length < 2) return "Write the client's name.";
  if (clash) return "Another client already has that name. One company has one record.";
  return null;
}

/**
 * The client a lead belongs to. A returning company keeps its first lead's id on its record, so a second
 * lead finds it by name or by the TA client, the same way the desk makes one (23 Nov: a position made from
 * the second lead had no client and showed under no client at all).
 */
export function clientForLead(db: OpsDatabase, leadId: string): OpsClient | null {
  const byLead = db.clients.find((c) => c.leadId === leadId);
  if (byLead) return byLead;
  const lead = db.leads.find((l) => l.id === leadId);
  if (!lead) return null;
  return (
    db.clients.find((c) => c.nameKey === lead.nameKey) ??
    (lead.clientTaId ? db.clients.find((c) => c.taClientId === lead.clientTaId) : undefined) ??
    null
  );
}

export interface ClientDeletionTargets {
  clientId: string;
  clientName: string;
  positionIds: Set<string>;
  leadIds: Set<string>;
  esaIds: Set<string>;
  meetingIds: Set<string>;
  requirementIds: Set<string>;
  setIds: Set<string>;
  holdIds: Set<string>;
  interviewIds: Set<string>;
  referenceIds: Set<string>;
  placementIds: Set<string>;
  invoiceIds: Set<string>;
  guaranteeIds: Set<string>;
  checklistIds: Set<string>;
  adIds: Set<string>;
  allSubjectIds: Set<string>;
}

/**
 * Everything that belongs to a client and its positions, so deleting a client
 * removes all of its details and positions without leaving orphaned rows.
 */
export function clientDeletionTargets(db: OpsDatabase, clientId: string): ClientDeletionTargets | null {
  const client = db.clients.find((c) => c.id === clientId);
  if (!client) return null;

  const positions = db.positions.filter((p) => p.clientId === clientId);
  const positionIds = new Set(positions.map((p) => p.id));
  const openingTaIds = new Set(positions.map((p) => openingKey(p)));

  const leadIds = new Set<string>();
  if (client.leadId && !db.clients.some((c) => c.id !== clientId && c.leadId === client.leadId)) {
    leadIds.add(client.leadId);
  }

  const esaIds = new Set(db.agreements.filter((a) => leadIds.has(a.leadId)).map((a) => a.id));
  const meetingIds = new Set(
    db.meetings
      .filter((m) => leadIds.has(m.leadId) || (m.positionId ? positionIds.has(m.positionId) : false))
      .map((m) => m.id),
  );
  const requirementIds = new Set(
    db.requirements.filter((r) => r.clientId === clientId || leadIds.has(r.leadId)).map((r) => r.id),
  );
  for (const p of positions) if (p.requirementId) requirementIds.add(p.requirementId);

  const setIds = new Set(
    db.clientSets.filter((s) => s.clientId === clientId || openingTaIds.has(s.openingTaId)).map((s) => s.id),
  );
  const holdIds = new Set(
    db.holds
      .filter((h) => h.clientId === clientId || openingTaIds.has(h.openingTaId) || (h.setId ? setIds.has(h.setId) : false))
      .map((h) => h.id),
  );
  const interviewIds = new Set(
    db.interviews
      .filter((i) => i.clientId === clientId || (i.positionId ? positionIds.has(i.positionId) : false) || openingTaIds.has(i.openingTaId))
      .map((i) => i.id),
  );
  const referenceIds = new Set(
    db.references.filter((r) => openingTaIds.has(r.openingTaId)).map((r) => r.id),
  );
  const placementIds = new Set(
    db.placements
      .filter((p) => p.clientId === clientId || (p.positionId ? positionIds.has(p.positionId) : false) || openingTaIds.has(p.openingTaId))
      .map((p) => p.id),
  );
  const invoiceIds = new Set(
    db.invoices
      .filter(
        (i) =>
          i.clientId === clientId ||
          (i.placementId ? placementIds.has(i.placementId) : false) ||
          (i.setId ? setIds.has(i.setId) : false),
      )
      .map((i) => i.id),
  );
  const guaranteeIds = new Set(
    db.guarantees.filter((g) => g.clientId === clientId || placementIds.has(g.placementId)).map((g) => g.id),
  );
  const checklistIds = new Set(
    db.closeChecklists
      .filter((c) => c.clientId === clientId || (c.positionId ? positionIds.has(c.positionId) : false) || openingTaIds.has(c.openingTaId))
      .map((c) => c.id),
  );
  const adIds = new Set(
    db.ads
      .filter((a) => a.clientId === clientId || (a.positionId ? positionIds.has(a.positionId) : false) || openingTaIds.has(a.openingTaId))
      .map((a) => a.id),
  );

  const allSubjectIds = new Set<string>([
    clientId,
    ...positionIds,
    ...leadIds,
    ...esaIds,
    ...meetingIds,
    ...requirementIds,
    ...setIds,
    ...holdIds,
    ...interviewIds,
    ...referenceIds,
    ...placementIds,
    ...invoiceIds,
    ...guaranteeIds,
    ...checklistIds,
    ...adIds,
  ]);

  return {
    clientId,
    clientName: client.name,
    positionIds,
    leadIds,
    esaIds,
    meetingIds,
    requirementIds,
    setIds,
    holdIds,
    interviewIds,
    referenceIds,
    placementIds,
    invoiceIds,
    guaranteeIds,
    checklistIds,
    adIds,
    allSubjectIds,
  };
}
