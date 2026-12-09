/**
 * Capacity Planner -> Ops System idempotent write handlers (OPS-W0..OPS-W7)
 * plus Gap #8 Ops-initiated Offers & Placements (`recordOpsOffer`, `confirmOpsPlacement`).
 *
 * Pure business logic operating on an `OpsDatabase` so every rule is unit-testable
 * without booting Next.js or Convex. Route handlers load `desk()`, run these functions,
 * and persist the mutated collections.
 */

import { timingSafeEqual } from "node:crypto";
import type {
  OpsClient,
  OpsClientSet,
  OpsDatabase,
  OpsOffer,
  OpsPlacement,
  OpsPlannerApiWrite,
  OpsPlannerEvent,
  OpsPlannerMessage,
  OpsPosition,
  OpsTask,
} from "../data/types.ts";
import { isPriority, type Priority } from "./priority.ts";

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export function authorizePlannerWrite(
  request: Request,
  body: Record<string, unknown> | null,
  env: Record<string, string | undefined> = process.env,
): { ok: true; idempotencyKey: string } | { ok: false; status: number; error: string } {
  const token = (env.CAPACITY_PLANNER_OPS_TOKEN ?? "").trim();
  if (!token) {
    return { ok: false, status: 503, error: "Capacity Planner Ops token is not configured." };
  }
  const auth = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
  if (!match || !safeEqual(match[1].trim(), token)) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  if ((env.OPS_PLANNER_WRITES_ENABLED ?? "").trim().toLowerCase() !== "on") {
    return { ok: false, status: 503, error: "Capacity Planner Ops writes are switched off (OPS_PLANNER_WRITES_ENABLED)." };
  }
  if (!body || typeof body !== "object") {
    return { ok: false, status: 400, error: "Send a JSON body." };
  }
  const headerKey = (request.headers.get("idempotency-key") ?? "").trim();
  const bodyKey = typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim() : "";
  const key = headerKey || bodyKey;
  if (key.length < 8 || key.length > 200) {
    return { ok: false, status: 400, error: "Every write requires an idempotency-key of 8 to 200 characters." };
  }
  return { ok: true, idempotencyKey: key };
}

export function emitPlannerEvent(db: OpsDatabase, type: string, data: Record<string, unknown>): OpsPlannerEvent {
  if (!db.plannerEvents) db.plannerEvents = [];
  const ev: OpsPlannerEvent = { id: uid("pev"), type, at: Date.now(), data };
  db.plannerEvents.push(ev);
  return ev;
}

export function withIdempotency<T extends Record<string, unknown>>(
  db: OpsDatabase,
  path: string,
  idempotencyKey: string,
  fn: () => T,
): T & { repeated?: boolean } {
  if (!db.plannerApiWrites) db.plannerApiWrites = [];
  const seen = db.plannerApiWrites.find((w: OpsPlannerApiWrite) => w.idempotencyKey === idempotencyKey);
  if (seen) {
    try {
      return { ...(JSON.parse(seen.answer) as T), repeated: true };
    } catch {
      return { ok: true, repeated: true } as unknown as T & { repeated?: boolean };
    }
  }
  const answer = fn();
  db.plannerApiWrites.push({
    idempotencyKey,
    path,
    answer: JSON.stringify(answer).slice(0, 4000),
    createdAt: Date.now(),
  });
  return answer;
}

function defaultOpsOwner(db: OpsDatabase): string {
  return (
    db.members.find((m) => m.active && (m.role === "ops_lead" || m.role === "ops_owner"))?.id ??
    db.members[0]?.id ??
    "ops_default"
  );
}

function addOpsTask(
  db: OpsDatabase,
  input: {
    kind: OpsTask["kind"];
    title: string;
    body: string;
    assigneeId: string;
    subjectType?: string | null;
    subjectId?: string | null;
    dueInHours?: number;
  },
): OpsTask {
  const now = Date.now();
  const task: OpsTask = {
    id: uid("task"),
    kind: input.kind,
    title: input.title.slice(0, 180),
    body: input.body.slice(0, 1000),
    assigneeId: input.assigneeId,
    dueAt: now + (input.dueInHours ?? 4) * 3_600_000,
    state: "open",
    subjectType: input.subjectType ?? null,
    subjectId: input.subjectId ?? null,
    link: null,
    outcome: null,
    doneBy: null,
    doneAt: null,
    createdAt: now,
  };
  db.tasks.push(task);
  return task;
}

/** OPS-W0: Upsert client from Capacity Planner so clientId exists before position creation. */
export function upsertClientFromPlanner(
  db: OpsDatabase,
  body: Record<string, unknown>,
): { ok: true; clientId: string; created: boolean } {
  const name = String(body.name ?? "").trim();
  if (!name) throw new Error("Client name is required.");
  const taClientId = typeof body.taClientId === "string" ? body.taClientId : null;
  const existing = db.clients.find(
    (c) => (taClientId && c.taClientId === taClientId) || c.name.trim().toLowerCase() === name.toLowerCase(),
  );
  if (existing) {
    if (taClientId && !existing.taClientId) existing.taClientId = taClientId;
    if (typeof body.ownerId === "string" && body.ownerId) existing.ownerId = body.ownerId;
    return { ok: true, clientId: existing.id, created: false };
  }
  const now = Date.now();
  const client: OpsClient = {
    id: uid("cli"),
    taClientId,
    leadId: null,
    name,
    domain: typeof body.domain === "string" ? body.domain : "",
    country: typeof body.country === "string" ? body.country : "LK",
    industry: typeof body.industry === "string" ? body.industry : "",
    invoiceAddress: "",
    contacts: Array.isArray(body.contacts) ? (body.contacts as OpsClient["contacts"]) : [],
    ownerId: typeof body.ownerId === "string" && body.ownerId ? body.ownerId : defaultOpsOwner(db),
    status: "active",
    createdAt: now,
  };
  db.clients.push(client);
  return { ok: true, clientId: client.id, created: true };
}

/** OPS-W1: Receive clean, TA-Lead-approved Client Set directly from Capacity Planner. */
export function receiveClientSetFromPlanner(
  db: OpsDatabase,
  body: Record<string, unknown>,
): { ok: true; opsSetId: string; state: string; candidateCount: number } {
  const openingTaId = String(body.openingTaId ?? "").trim();
  if (!openingTaId) throw new Error("openingTaId is required.");
  const candidates = Array.isArray(body.candidates) ? (body.candidates as Record<string, unknown>[]) : [];
  if (candidates.length === 0) throw new Error("At least one approved candidate is required.");

  const pos = db.positions.find((p) => p.openingTaId === openingTaId) ?? null;
  const ownerId = pos?.ownerId ?? defaultOpsOwner(db);
  const now = Date.now();
  const setNumber = typeof body.setNumber === "number" ? body.setNumber : 1;

  const setRow: OpsClientSet = {
    id: uid("set"),
    openingTaId,
    clientId: pos?.clientId ?? null,
    taRoundId: typeof body.taRoundId === "string" && body.taRoundId ? body.taRoundId : uid("plround"),
    setNumber,
    members: candidates.map((c) => ({
      applicationTaId: String(c.applicationId ?? ""),
      candidateName: String(c.candidateName ?? "Candidate"),
      status: "pending",
      reason: null,
      clientOwnedAt: null,
      decidedAt: null,
      decidedBy: null,
      inRound: true,
    })),
    state: "ready",
    readyAt: typeof body.sentAt === "number" ? body.sentAt : now,
    sentAt: null,
    receivedAt: null,
    sentMessageId: null,
    ownerId,
    chases: 0,
    lastChasedAt: null,
    note: typeof body.coverNote === "string" ? body.coverNote : "",
  };
  db.clientSets.push(setRow);

  addOpsTask(db, {
    kind: "approve",
    title: `Send Set #${setNumber} (${candidates.length} CVs) — ${pos?.title ?? openingTaId}`,
    body: `Approved in Capacity Planner by ${String(body.sentBy ?? "TA Lead")}. Review and dispatch to client.`,
    assigneeId: ownerId,
    subjectType: "client_set",
    subjectId: setRow.id,
    dueInHours: 4,
  });

  emitPlannerEvent(db, "set.received", {
    opsSetId: setRow.id,
    openingTaId,
    setNumber,
    candidateCount: candidates.length,
  });

  return { ok: true, opsSetId: setRow.id, state: setRow.state, candidateCount: candidates.length };
}

/** OPS-W2: Create Ops position from Capacity Planner (Planner-originated or synced). */
export function createPositionFromPlanner(
  db: OpsDatabase,
  body: Record<string, unknown>,
): { ok: true; opsPositionId: string; created: boolean } {
  const openingTaId = String(body.openingTaId ?? "").trim();
  const title = String(body.title ?? "").trim();
  if (!openingTaId || !title) throw new Error("openingTaId and title are required.");

  const existing = db.positions.find((p) => p.openingTaId === openingTaId);
  if (existing) {
    return { ok: true, opsPositionId: existing.id, created: false };
  }

  const now = Date.now();
  const backupIds = Array.isArray(body.backupOpsUserIds)
    ? body.backupOpsUserIds.map(String).filter(Boolean)
    : [];
  const rawPriority = body.priority;
  const priority: Priority | undefined = isPriority(rawPriority) ? rawPriority : undefined;

  const pos: OpsPosition = {
    id: uid("pos"),
    requirementId: typeof body.requirementId === "string" ? body.requirementId : null,
    clientId: typeof body.opsClientId === "string" ? body.opsClientId : null,
    clientTaId: String(body.taClientId ?? ""),
    openingTaId,
    title,
    stage: typeof body.stage === "string" ? body.stage : "live",
    primaryTaId: typeof body.primaryTaId === "string" ? body.primaryTaId : null,
    parallelTaIds: Array.isArray(body.parallelTaIds) ? body.parallelTaIds.map(String) : [],
    plannerStatus: typeof body.plannerStatus === "string" ? body.plannerStatus : "Open",
    plannerFlags: Array.isArray(body.plannerFlags) ? body.plannerFlags.map(String) : [],
    confident:
      body.confident === "yes" || body.confident === "no" || body.confident === "not_set"
        ? body.confident
        : "not_set",
    headcount: typeof body.headcount === "number" ? body.headcount : 1,
    hundredPercentDay: typeof body.hundredPercentDay === "string" ? body.hundredPercentDay : null,
    taStatus: typeof body.taStatus === "string" ? body.taStatus : null,
    jdApprovedAt: typeof body.jdApprovedAt === "number" ? body.jdApprovedAt : now,
    linkedInUrl: null,
    linkedInPostedAt: null,
    depthStage: null,
    shortlistedTotal: 0,
    pendingCount: 0,
    depthCheckedAt: null,
    handedOverAt: now,
    closedAt: null,
    ownerId: typeof body.opsOwnerUserId === "string" && body.opsOwnerUserId ? body.opsOwnerUserId : defaultOpsOwner(db),
    backupOwnerId: backupIds[0],
    backupOwnerIds: backupIds,
    priority,
    salaryMonthly: typeof body.salaryMonthly === "number" ? body.salaryMonthly : undefined,
    salaryCurrency: typeof body.salaryCurrency === "string" ? body.salaryCurrency : undefined,
  };
  db.positions.push(pos);
  return { ok: true, opsPositionId: pos.id, created: true };
}

/** OPS-W3: Sync position priority, status, flags, confident, Ops owner/backups, and TA team from Planner. */
export function syncPositionFromPlanner(
  db: OpsDatabase,
  openingTaId: string,
  body: Record<string, unknown>,
): { ok: true; opsPositionId: string } {
  const pos = db.positions.find((p) => p.openingTaId === openingTaId || p.id === openingTaId);
  if (!pos) throw new Error(`Position ${openingTaId} not found in Ops.`);

  if (typeof body.opsOwnerUserId === "string" && body.opsOwnerUserId) pos.ownerId = body.opsOwnerUserId;
  if (Array.isArray(body.backupOpsUserIds)) {
    const ids = body.backupOpsUserIds.map(String).filter(Boolean);
    pos.backupOwnerIds = ids;
    pos.backupOwnerId = ids[0];
  }
  if (isPriority(body.priority)) pos.priority = body.priority;
  if (typeof body.stage === "string" && body.stage) pos.stage = body.stage;
  if (typeof body.plannerStatus === "string") pos.plannerStatus = body.plannerStatus;
  if (Array.isArray(body.plannerFlags)) pos.plannerFlags = body.plannerFlags.map(String);
  if (body.confident === "yes" || body.confident === "no" || body.confident === "not_set") pos.confident = body.confident;
  if (typeof body.primaryTaId === "string" || body.primaryTaId === null) pos.primaryTaId = body.primaryTaId;
  if (Array.isArray(body.parallelTaIds)) pos.parallelTaIds = body.parallelTaIds.map(String);
  if (typeof body.hundredPercentDay === "string" || body.hundredPercentDay === null) {
    pos.hundredPercentDay = body.hundredPercentDay;
  }
  if (typeof body.headcount === "number") pos.headcount = body.headcount;
  if (pos.stage === "filled" || pos.stage === "closed") pos.closedAt = pos.closedAt ?? Date.now();
  else if (pos.stage === "live") pos.closedAt = null;

  return { ok: true, opsPositionId: pos.id };
}

/** OPS-W4: Apply CV/fact correction to an already-sent client set and alert Ops owner. */
export function applySetCorrectionFromPlanner(
  db: OpsDatabase,
  opsSetId: string,
  body: Record<string, unknown>,
): { ok: true; opsSetId: string } {
  const setRow = db.clientSets.find((s) => s.id === opsSetId);
  if (!setRow) throw new Error(`Client set ${opsSetId} not found.`);
  const note = String(body.note ?? "Updated candidate facts/CV from Capacity Planner.").trim();
  setRow.note = setRow.note ? `${setRow.note}\n[Planner correction] ${note}` : `[Planner correction] ${note}`;
  addOpsTask(db, {
    kind: "check",
    title: `Set #${setRow.setNumber} updated by Capacity Planner`,
    body: note,
    assigneeId: setRow.ownerId,
    subjectType: "client_set",
    subjectId: setRow.id,
    dueInHours: 2,
  });
  return { ok: true, opsSetId: setRow.id };
}

/** OPS-W5: Management chase request to Ops owner. */
export function createChaseRequestFromPlanner(
  db: OpsDatabase,
  body: Record<string, unknown>,
): { ok: true; taskId: string } {
  const openingTaId = String(body.openingTaId ?? "").trim();
  const pos = db.positions.find((p) => p.openingTaId === openingTaId) ?? null;
  const assigneeId =
    (typeof body.opsOwnerUserId === "string" && body.opsOwnerUserId) || pos?.ownerId || defaultOpsOwner(db);
  const task = addOpsTask(db, {
    kind: "remind",
    title: `Chase client — ${pos?.title ?? openingTaId}`,
    body: String(body.note ?? "Management requested an immediate client follow-up from Capacity Planner."),
    assigneeId,
    subjectType: pos ? "position" : null,
    subjectId: pos?.id ?? null,
    dueInHours: 2,
  });
  return { ok: true, taskId: task.id };
}

/** OPS-W6: Management interview booking request to Ops owner. */
export function createInterviewRequestFromPlanner(
  db: OpsDatabase,
  body: Record<string, unknown>,
): { ok: true; taskId: string } {
  const openingTaId = String(body.openingTaId ?? "").trim();
  const candidateName = String(body.candidateName ?? "Candidate").trim();
  const pos = db.positions.find((p) => p.openingTaId === openingTaId) ?? null;
  const assigneeId =
    (typeof body.opsOwnerUserId === "string" && body.opsOwnerUserId) || pos?.ownerId || defaultOpsOwner(db);
  const task = addOpsTask(db, {
    kind: "call",
    title: `Book interview: ${candidateName} — ${pos?.title ?? openingTaId}`,
    body: String(body.note ?? "Requested from Capacity Planner."),
    assigneeId,
    subjectType: pos ? "position" : null,
    subjectId: pos?.id ?? null,
    dueInHours: 4,
  });
  return { ok: true, taskId: task.id };
}

/** OPS-W7: Candidate withdrew — update client sets, cancel open interviews, and alert Ops owner. */
export function markCandidateWithdrawnFromPlanner(
  db: OpsDatabase,
  applicationTaId: string,
  body: Record<string, unknown>,
): { ok: true; updatedSets: number; cancelledInterviews: number } {
  const reason = String(body.reason ?? "Candidate withdrew (reported via Capacity Planner)").trim();
  const now = Date.now();
  let updatedSets = 0;
  let cancelledInterviews = 0;

  for (const s of db.clientSets) {
    for (const m of s.members) {
      if (m.applicationTaId === applicationTaId && m.status === "pending") {
        m.status = "rejected";
        m.reason = reason;
        m.decidedAt = now;
        updatedSets++;
        addOpsTask(db, {
          kind: "check",
          title: `Candidate withdrew: ${m.candidateName}`,
          body: reason,
          assigneeId: s.ownerId,
          subjectType: "client_set",
          subjectId: s.id,
          dueInHours: 2,
        });
      }
    }
  }
  for (const iv of db.interviews) {
    if (iv.applicationTaId === applicationTaId && (iv.state === "booked" || iv.state === "scheduled")) {
      iv.state = "cancelled";
      iv.note = reason;
      cancelledInterviews++;
    }
  }
  return { ok: true, updatedSets, cancelledInterviews };
}

/** Direct Planner -> Ops message thread. */
export function recordMessageFromPlanner(
  db: OpsDatabase,
  body: Record<string, unknown>,
): { ok: true; messageId: string } {
  if (!db.plannerMessages) db.plannerMessages = [];
  const text = String(body.text ?? "").trim();
  if (!text) throw new Error("Message text is required.");
  const msg: OpsPlannerMessage = {
    id: uid("pmsg"),
    direction: "from_planner",
    fromName: String(body.fromName ?? "Director / TA Lead"),
    toOpsUserId: typeof body.toOpsUserId === "string" ? body.toOpsUserId : null,
    openingTaId: typeof body.openingTaId === "string" ? body.openingTaId : null,
    text: text.slice(0, 1000),
    inReplyTo: typeof body.inReplyTo === "string" ? body.inReplyTo : null,
    createdAt: Date.now(),
  };
  db.plannerMessages.push(msg);
  addOpsTask(db, {
    kind: "check",
    title: `Message from ${msg.fromName}`,
    body: msg.text,
    assigneeId: msg.toOpsUserId ?? defaultOpsOwner(db),
    subjectType: "planner_message",
    subjectId: msg.id,
    dueInHours: 4,
  });
  return { ok: true, messageId: msg.id };
}

/** Gap #8: Ops records or updates a client Offer and emits Lane-2 event to Capacity Planner. */
export function recordOpsOffer(
  db: OpsDatabase,
  input: {
    offerId?: string;
    openingTaId: string;
    applicationTaId: string;
    clientId?: string | null;
    candidateName: string;
    offeredSalary: number;
    currency: string;
    salaryBasis?: "monthly" | "annual";
    packageText?: string;
    dueAt?: number | null;
    status?: OpsOffer["status"];
    declineReason?: string | null;
    ownerId?: string;
  },
): { ok: true; offer: OpsOffer; event: OpsPlannerEvent } {
  if (!db.offers) db.offers = [];
  const now = Date.now();
  const status: OpsOffer["status"] = input.status ?? "pending";
  const existing = input.offerId
    ? db.offers.find((o) => o.id === input.offerId)
    : db.offers.find((o) => o.applicationTaId === input.applicationTaId);

  let offer: OpsOffer;
  if (existing) {
    existing.offeredSalary = input.offeredSalary;
    existing.currency = input.currency;
    existing.salaryBasis = input.salaryBasis ?? existing.salaryBasis;
    existing.packageText = input.packageText ?? existing.packageText;
    existing.dueAt = input.dueAt ?? existing.dueAt;
    existing.status = status;
    existing.declineReason = input.declineReason ?? existing.declineReason;
    existing.updatedAt = now;
    offer = existing;
  } else {
    offer = {
      id: uid("off"),
      openingTaId: input.openingTaId,
      applicationTaId: input.applicationTaId,
      clientId: input.clientId ?? db.positions.find((p) => p.openingTaId === input.openingTaId)?.clientId ?? null,
      candidateName: input.candidateName,
      offeredSalary: input.offeredSalary,
      currency: input.currency,
      salaryBasis: input.salaryBasis ?? "monthly",
      packageText: input.packageText ?? "",
      offeredAt: now,
      dueAt: input.dueAt ?? null,
      status,
      declineReason: input.declineReason ?? null,
      ownerId: input.ownerId ?? defaultOpsOwner(db),
      createdAt: now,
      updatedAt: now,
    };
    db.offers.push(offer);
  }

  const eventType =
    status === "accepted" ? "offer.accepted" : status === "declined" ? "offer.declined" : "offer.made";
  const event = emitPlannerEvent(db, eventType, {
    offerId: offer.id,
    openingTaId: offer.openingTaId,
    applicationId: offer.applicationTaId,
    candidateName: offer.candidateName,
    offeredSalary: offer.offeredSalary,
    currency: offer.currency,
    salaryBasis: offer.salaryBasis,
    packageText: offer.packageText,
    declineReason: offer.declineReason,
  });
  return { ok: true, offer, event };
}

/** Gap #8: Ops confirms a Placement and emits `placement.created` to Capacity Planner (which relays to TA). */
export function confirmOpsPlacement(
  db: OpsDatabase,
  input: {
    openingTaId: string;
    applicationTaId: string;
    candidateName: string;
    placedSalary: number;
    currency: string;
    joinDateMs: number;
    feePercent?: number | null;
    flatFee?: number | null;
    ownerId?: string;
  },
): { ok: true; placement: OpsPlacement; event: OpsPlannerEvent } {
  const now = Date.now();
  const pos = db.positions.find((p) => p.openingTaId === input.openingTaId) ?? null;
  const offer = (db.offers ?? []).find((o) => o.applicationTaId === input.applicationTaId);
  if (offer) {
    offer.status = "accepted";
    offer.updatedAt = now;
  }

  const placement: OpsPlacement = {
    id: uid("plc"),
    placementTaId: uid("opsplc"),
    applicationTaId: input.applicationTaId,
    openingTaId: input.openingTaId,
    clientId: pos?.clientId ?? null,
    candidateName: input.candidateName,
    ownerId: input.ownerId ?? pos?.ownerId ?? defaultOpsOwner(db),
    joinDate: input.joinDateMs,
    joinedAt: null,
    monthlySalary: input.placedSalary,
    currency: input.currency,
    feeRate: input.feePercent ?? null,
    flatFee: input.flatFee ?? null,
    guaranteeDays: 90,
    offerLetterFileRef: null,
    state: "joining",
    note: "Confirmed in Ops System",
    createdAt: now,
  };
  db.placements.push(placement);

  const event = emitPlannerEvent(db, "placement.created", {
    opsPlacementId: placement.id,
    openingTaId: input.openingTaId,
    applicationId: input.applicationTaId,
    candidateName: input.candidateName,
    placedSalary: input.placedSalary,
    currency: input.currency,
    joinDate: new Date(input.joinDateMs).toISOString().slice(0, 10),
    joinDateMs: input.joinDateMs,
  });
  return { ok: true, placement, event };
}
