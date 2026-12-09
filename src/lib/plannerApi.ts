import crypto from "node:crypto";
import type { OpsDatabase, OpsEsa } from "@/data/types";

export type PlannerAuthOutcome =
  | { ok: true }
  | { ok: false; status: 401 | 503; error: string };

/**
 * Constant-time bearer check for Capacity Planner -> Ops System API.
 * Fails closed with 503 when CAPACITY_PLANNER_OPS_TOKEN is unset.
 */
export function verifyPlannerOpsAuth(
  header: string | null,
  expected = process.env.CAPACITY_PLANNER_OPS_TOKEN,
): PlannerAuthOutcome {
  const secret = (expected ?? "").trim();
  if (!secret || secret.length < 32) {
    return { ok: false, status: 503, error: "Capacity Planner Ops token is not configured." };
  }
  if (!header || header.length > 520) {
    return { ok: false, status: 401, error: "Missing or invalid authorization header." };
  }
  const match = /^Bearer ([A-Za-z0-9_-]{32,})$/.exec(header.trim());
  if (!match) {
    return { ok: false, status: 401, error: "Invalid bearer token format." };
  }
  const left = crypto.createHash("sha256").update(match[1]).digest();
  const right = crypto.createHash("sha256").update(secret).digest();
  if (!crypto.timingSafeEqual(left, right)) {
    return { ok: false, status: 401, error: "Unauthorized." };
  }
  return { ok: true };
}

function activeSignedEsaFor(db: OpsDatabase, leadId: string | null, taClientId: string | null): OpsEsa | null {
  const matches = db.agreements.filter(
    (e) =>
      (e.state === "signed" || e.state === "countersigned") &&
      ((leadId && e.leadId === leadId) || (taClientId && e.clientTaId === taClientId)),
  );
  return matches.sort((a, b) => (b.signedAt ?? b.updatedAt) - (a.signedAt ?? a.updatedAt))[0] ?? null;
}

function settingNumber(db: OpsDatabase, key: string, fallback: number): number {
  const row = db.settings.find((s) => s.key === key);
  const n = Number(row?.value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** OPS-R0: Ops staff directory (for Ops owner & backup Ops assignment in Planner). */
export function projectOpsPeople(db: OpsDatabase) {
  return db.members.map((m) => ({
    opsMemberId: m.id,
    name: m.name,
    email: m.email.trim().toLowerCase(),
    role: m.role,
    active: m.active,
    taUserId: m.taUserId,
  }));
}

/** OPS-R1: Clients joined with signed ESA terms and feedback SLA. */
export function projectOpsClients(db: OpsDatabase, updatedAfter = 0) {
  const defaultChaseDays = settingNumber(db, "feedback.chaseDays", 3);
  const memberById = new Map(db.members.map((m) => [m.id, m]));
  return db.clients
    .filter((c) => c.updatedAt >= updatedAfter)
    .map((c) => {
      const esa = activeSignedEsaFor(db, c.leadId, c.taClientId);
      const owner = memberById.get(c.ownerId);
      return {
        opsClientId: c.id,
        taClientId: c.taClientId,
        name: c.name,
        nameKey: c.nameKey,
        clientType: c.clientType ?? "local",
        stage: c.stage,
        opsOwnerId: c.ownerId,
        opsOwnerEmail: owner?.email.trim().toLowerCase() ?? null,
        contacts: c.contacts ?? [],
        esa: esa
          ? {
              signedAt: esa.signedAt,
              feeMonths: Number(esa.fields?.feeMonths) || 1,
              expatFeeMonths: esa.fields?.expatFeeMonths ? Number(esa.fields.expatFeeMonths) : null,
              feeBasis: String(esa.fields?.feeBasis ?? "gross"),
              guaranteeDays: Number(esa.fields?.guaranteeDays) || 90,
              paymentDays: Number(esa.fields?.paymentDays) || 30,
            }
          : null,
        agreedAnswerDays: defaultChaseDays,
        updatedAt: c.updatedAt,
      };
    });
}

/** OPS-R2: Signed client requirements ready for Management activation in Planner. */
export function projectOpsRequirements(db: OpsDatabase, updatedAfter = 0) {
  const clientById = new Map(db.clients.map((c) => [c.id, c]));
  const memberById = new Map(db.members.map((m) => [m.id, m]));
  const linkedReqIds = new Set(db.positions.map((p) => p.requirementId).filter(Boolean));

  return db.requirements
    .filter((r) => r.practical && r.updatedAt >= updatedAfter && !linkedReqIds.has(r.id))
    .map((r) => {
      const client = r.clientId ? clientById.get(r.clientId) : null;
      const owner = memberById.get(r.ownerId);
      const fields = (r.fields ?? {}) as Record<string, unknown>;
      return {
        requirementId: r.id,
        opsClientId: r.clientId,
        taClientId: r.clientTaId || client?.taClientId || null,
        clientName: client?.name ?? String(fields.clientName ?? ""),
        opsOwnerId: r.ownerId,
        opsOwnerEmail: owner?.email.trim().toLowerCase() ?? null,
        roleTitle: String(fields.role ?? fields.title ?? "Untitled Requirement"),
        headcount: Number(fields.headcount) || 1,
        salaryMonthly: Number(fields.salaryMonthly) || null,
        salaryCurrency: String(fields.salaryCurrency ?? "LKR"),
        clientType: client?.clientType ?? "local",
        jdMarkdown: String(fields.jd ?? fields.description ?? ""),
        briefText: String(fields.brief ?? fields.notes ?? ""),
        handedOverAt: r.openedAt ?? r.updatedAt,
        updatedAt: r.updatedAt,
      };
    });
}

/** OPS-R3: Ops positions with commercial fee projections, Ops owners, and active ads. */
export function projectOpsPositions(db: OpsDatabase, updatedAfter = 0) {
  const memberById = new Map(db.members.map((m) => [m.id, m]));
  const clientById = new Map(db.clients.map((c) => [c.id, c]));
  const adsByOpening = new Map<string, typeof db.ads>();
  for (const ad of db.ads) {
    const list = adsByOpening.get(ad.openingTaId) ?? [];
    list.push(ad);
    adsByOpening.set(ad.openingTaId, list);
  }

  return db.positions
    .filter((p) => p.updatedAt >= updatedAfter)
    .map((p) => {
      const client = p.clientId ? clientById.get(p.clientId) : null;
      const esa = client ? activeSignedEsaFor(db, client.leadId, client.taClientId) : null;
      const feeMonths = esa ? Number(esa.fields?.feeMonths) || 1 : 1;
      const expectedFee = p.salaryMonthly ? Math.round(p.salaryMonthly * feeMonths) : null;
      const currency = p.salaryCurrency ?? "LKR";
      const owner = memberById.get(p.ownerId);
      const backupIds = p.backupOwnerIds ?? (p.backupOwnerId ? [p.backupOwnerId] : []);
      return {
        opsPositionId: p.id,
        openingTaId: p.openingTaId,
        requirementId: p.requirementId,
        opsClientId: p.clientId,
        taClientId: p.clientTaId,
        title: p.title,
        stage: p.stage,
        priority: p.priority ?? "P3",
        salaryMonthly: p.salaryMonthly ?? null,
        salaryCurrency: currency,
        expectedFeeLkr: currency === "LKR" ? expectedFee : null,
        expectedFeeUsd: currency === "USD" ? expectedFee : null,
        opsOwnerId: p.ownerId,
        opsOwnerEmail: owner?.email.trim().toLowerCase() ?? null,
        backupOpsOwnerIds: backupIds,
        backupOpsEmails: backupIds
          .map((id) => memberById.get(id)?.email.trim().toLowerCase())
          .filter((e): e is string => Boolean(e)),
        primaryTaId: p.primaryTaId,
        linkedInUrl: p.linkedInUrl,
        ads: (p.openingTaId ? adsByOpening.get(p.openingTaId) ?? [] : []).map((a) => ({
          channel: a.channel,
          state: a.state,
          applyAlias: a.applyAlias,
          liveAt: a.liveAt,
          closesAt: a.closesAt,
        })),
        strategies: p.strategies ?? [],
        handedOverAt: p.handedOverAt,
        closedAt: p.closedAt,
        updatedAt: p.updatedAt,
      };
    });
}

/** OPS-R4: Client sets joined with silence holds and waiting-day calculations. */
export function projectOpsClientSets(db: OpsDatabase, openingTaId?: string, updatedAfter = 0, now = Date.now()) {
  const defaultChaseDays = settingNumber(db, "feedback.chaseDays", 3);
  return db.clientSets
    .filter((s) => (!openingTaId || s.openingTaId === openingTaId) && s.updatedAt >= updatedAfter)
    .map((s) => {
      const hold = db.holds.find((h) => h.openingTaId === s.openingTaId && (h.state === "proposed" || h.state === "held"));
      const waitAnchor = s.receivedAt ?? s.sentAt;
      const daysWaiting = waitAnchor && s.state === "sent" ? Math.max(0, Math.floor((now - waitAnchor) / 86_400_000)) : 0;
      return {
        opsSetId: s.id,
        taRoundId: s.taRoundId,
        openingTaId: s.openingTaId,
        setNumber: s.setNumber,
        opsClientId: s.clientId,
        state: s.state,
        sentAt: s.sentAt,
        receivedAt: s.receivedAt,
        dueAt: s.dueAt,
        daysWaiting,
        agreedAnswerDays: defaultChaseDays,
        sentTo: s.sentTo,
        candidates: s.candidates,
        activeHold: hold
          ? { holdId: hold.id, state: hold.state, reason: hold.reason, heldAt: hold.heldAt, reviewAt: hold.reviewAt }
          : null,
        updatedAt: s.updatedAt,
      };
    });
}

/** OPS-R5: Client-side interviews and reference check states. */
export function projectOpsInterviews(db: OpsDatabase, openingTaId?: string, updatedAfter = 0) {
  const refByApp = new Map(db.references.map((r) => [r.applicationTaId, r]));
  return db.interviews
    .filter((iv) => (!openingTaId || iv.openingTaId === openingTaId) && iv.updatedAt >= updatedAfter)
    .map((iv) => {
      const ref = refByApp.get(iv.applicationTaId);
      return {
        opsInterviewId: iv.id,
        interviewTaId: iv.interviewTaId,
        applicationTaId: iv.applicationTaId,
        openingTaId: iv.openingTaId,
        opsClientId: iv.clientId,
        candidateName: iv.candidateName,
        round: iv.round,
        state: iv.state,
        scheduledAt: iv.at,
        format: iv.format,
        interviewers: iv.interviewers,
        whereOrLink: iv.whereOrLink,
        reschedules: iv.reschedules ?? [],
        attendedAt: iv.attendedAt,
        decision: iv.decision,
        decisionReason: iv.decisionReason,
        decidedAt: iv.decidedAt,
        candidateFeedback: iv.candidateFeedback,
        referenceCheck: ref ? { requestedAt: ref.requestedAt, state: ref.state } : null,
        updatedAt: iv.updatedAt,
      };
    });
}

/** OPS-R6: Offers (added in writes PR) + Placements joined with Invoices and 90-day Guarantees. */
export function projectOpsOffersAndPlacements(db: OpsDatabase, updatedAfter = 0) {
  const invoiceById = new Map(db.invoices.map((inv) => [inv.id, inv]));
  const guaranteeByPlacement = new Map(db.guarantees.map((g) => [g.placementId, g]));

  const placements = db.placements
    .filter((pl) => pl.updatedAt >= updatedAfter)
    .map((pl) => {
      const inv = pl.invoiceId ? invoiceById.get(pl.invoiceId) : null;
      const g = guaranteeByPlacement.get(pl.id);
      return {
        opsPlacementId: pl.id,
        placementTaId: pl.placementTaId,
        applicationTaId: pl.applicationTaId,
        openingTaId: pl.openingTaId,
        opsClientId: pl.clientId,
        candidateName: pl.candidateName,
        state: pl.state,
        monthlySalary: pl.monthlySalary,
        basicSalary: pl.basicSalary,
        allowances: pl.allowances,
        currency: pl.currency,
        confirmedFeeAmount: inv?.amount ?? null,
        feeMonths: pl.feeMonths,
        feeBasis: pl.feeBasis,
        joinDate: pl.joinDate,
        joinedAt: pl.joinedAt,
        noShowChoice: pl.noShowChoice,
        isReplacementOf: pl.isReplacementOf,
        invoice: inv
          ? {
              number: inv.number,
              state: inv.state,
              amount: inv.amount,
              sentAt: inv.sentAt,
              dueAt: inv.dueAt,
              paidAt: inv.paidAt,
            }
          : null,
        guarantee: g
          ? {
              guaranteeId: g.id,
              state: g.state,
              startsAt: g.startsAt,
              endsAt: g.endsAt,
              leftAt: g.leftAt,
              reason: g.reason,
              replacedByPlacementId: g.replacedByPlacementId,
              refundPct: g.refundPct,
              refundAmount: g.refundAmount,
            }
          : null,
        updatedAt: pl.updatedAt,
      };
    });

  const offers = (db.offers ?? []).filter((o) => o.updatedAt >= updatedAfter);
  return { offers, placements };
}

/** OPS-R9: Incremental Ops events feed derived from opsAudit after cursor ms. */
const AUDIT_TO_PLANNER_EVENT: Record<string, string> = {
  "client.created": "client.upserted",
  "requirement.handed_over": "requirement.ready_to_open",
  "ad.live": "ad.updated",
  "ad.closed": "ad.updated",
  "clientSet.sent": "set.dispatched",
  "clientSet.decision": "set.client_answered",
  "clientSet.clientOwned": "cv.client_owned",
  "hold.proposed": "hold.proposed",
  "hold.applied": "hold.applied",
  "hold.lifted": "hold.lifted",
  "interview.booked": "interview.booked",
  "interview.rescheduled": "interview.rescheduled",
  "interview.attendance": "interview.attendance",
  "interview.decision": "interview.decided",
  "reference.requested": "reference.requested",
  "placement.joined": "placement.joined",
  "placement.noShow": "placement.no_show",
  "invoice.sent": "placement.invoice_updated",
  "invoice.paid": "placement.invoice_updated",
  "guarantee.left": "guarantee.candidate_left",
};

export function projectOpsEvents(db: OpsDatabase, afterMs = 0, limit = 200) {
  const capped = Math.min(Math.max(1, limit), 500);
  const auditEvents = db.audit
    .filter((a) => a.at > afterMs && AUDIT_TO_PLANNER_EVENT[a.action])
    .map((a) => ({
      eventId: a.id,
      type: AUDIT_TO_PLANNER_EVENT[a.action],
      origin: "ops" as const,
      at: a.at,
      openingId: a.subjectType === "position" ? a.subjectId : null,
      opsClientId: a.subjectType === "client" ? a.subjectId : null,
      data: {
        subjectType: a.subjectType,
        subjectId: a.subjectId,
        action: a.action,
        after: a.after,
        reason: a.reason,
      },
    }));

  const directEvents = (db.plannerEvents ?? [])
    .filter((e) => e.at > afterMs)
    .map((e) => ({
      eventId: e.id,
      type: e.type,
      origin: "ops" as const,
      at: e.at,
      openingId: typeof e.data.openingTaId === "string" ? e.data.openingTaId : null,
      opsClientId: typeof e.data.clientId === "string" ? e.data.clientId : null,
      data: e.data,
    }));

  const events = [...auditEvents, ...directEvents].sort((a, b) => a.at - b.at).slice(0, capped);
  const nextCursor = events.length > 0 ? String(events[events.length - 1].at) : String(afterMs);
  return { events, nextCursor };
}
