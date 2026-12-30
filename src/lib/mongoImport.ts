/**
 * The old capacity planner (MongoDB) into Ops: its clients and positions (30 Nov, owner).
 *
 * Pure: it takes the exported collections and what Ops already has, and says what to add,
 * so every case is testable and a dry run is the same code as a real run.
 * `deploy/local/import-mongo.ts` does the writing.
 *
 * Safe to run twice: a client is matched by its name key (the duplicate check's), and a
 * position by its job order ("mongo:JO-001") or, when the TA import already brought the
 * same opening in, by client and title.
 */
import type { OpsClient, OpsPosition } from "@/data/types";
import { nameKey } from "@/lib/leads";
import type { Priority } from "@/lib/priority";

// The exported Extended JSON: ids as {$oid}, dates as {$date}.
type Oid = { $oid: string };
type When = { $date: string } | null | undefined;

export interface MongoClientDoc {
  _id: Oid;
  clientName: string;
  clientId?: string;
  isEngaged?: boolean;
}

export interface MongoPositionDoc {
  _id: Oid;
  jobOrderId: string;
  client: Oid;
  position: string;
  pLevel?: string;
  status?: string;
  pipelineStage?: string;
  assignee?: Oid | null;
  parallelAssignees?: (Oid | null)[];
  packageRange?: string;
  remarks?: string;
  thisWeekFocus?: string;
  cvCount?: number | null;
  salary?: { currency?: string; minAmount?: number | null; maxAmount?: number | null; period?: string | null; basis?: string; notes?: string } | null;
  receivedDate?: When;
  createdAt?: When;
  updatedAt?: When;
  placedAt?: When;
}

export interface MongoTaDoc {
  _id: Oid;
  name: string;
}

/**
 * The planner's status as an Ops stage. Fence is not yet explained by the owner, so it is a live
 * search until it is; Placed and Lost are finished work and come in closed.
 */
export const STATUS_STAGE: Record<string, string> = {
  Hold: "on_hold",
  "Yet to Activate": "handed_over",
  "A&P": "searching",
  Reactivated: "searching",
  Fence: "searching",
  Placed: "closed",
  Lost: "closed",
};

const at = (w: When): number | null => (w && typeof w.$date === "string" ? Date.parse(w.$date) : null);

/** P1 to P5 as they are; the planner's P6 is below anything Ops has, so it is P5. */
export function priorityOf(pLevel: string | undefined): Priority | undefined {
  const m = /^P([1-6])$/.exec((pLevel ?? "").trim());
  if (!m) return undefined;
  return ("P" + Math.min(Number(m[1]), 5)) as Priority;
}

/** "USD 3,000 - 4,500 a month (net)", or "" when the planner had no figures. */
function salaryWords(s: MongoPositionDoc["salary"]): string {
  if (!s || (s.minAmount == null && s.maxAmount == null)) return "";
  const n = (v: number | null | undefined) => (v == null ? "?" : v.toLocaleString("en-US"));
  const range = s.minAmount === s.maxAmount || s.maxAmount == null ? n(s.minAmount) : n(s.minAmount) + " - " + n(s.maxAmount);
  return [s.currency, range, s.period === "monthly" ? "a month" : "", s.basis && s.basis !== "unspecified" ? "(" + s.basis + ")" : "", s.notes?.trim() ? "- " + s.notes.trim() : ""]
    .filter(Boolean)
    .join(" ");
}

export interface ImportPlan {
  clients: { add: Omit<OpsClient, "id" | "createdAt" | "updatedAt">[]; matched: number };
  /** `clientMongoId` says which client each belongs to; the writer swaps it for the Ops id. */
  positions: { add: (Omit<OpsPosition, "id" | "createdAt" | "updatedAt" | "clientId" | "clientTaId" | "ownerId"> & { clientMongoId: string })[]; already: number; noClient: number };
  /** Counts of what was changed on the way in, so the dry run can say so. */
  adjusted: { p6ToP5: number; fenceAsSearching: number; unknownStatus: number };
}

export function planImport(
  mongo: { clients: MongoClientDoc[]; positions: MongoPositionDoc[]; tas: MongoTaDoc[] },
  ops: { clients: Pick<OpsClient, "id" | "nameKey">[]; positions: Pick<OpsPosition, "clientId" | "title" | "sourceRef">[] },
  ownerId: string,
  now: number,
): ImportPlan {
  const taName = new Map(mongo.tas.map((t) => [t._id.$oid, t.name]));
  const opsByKey = new Map(ops.clients.map((c) => [c.nameKey, c.id]));
  const keyOfMongo = new Map(mongo.clients.map((c) => [c._id.$oid, nameKey(c.clientName)]));
  const openClients = new Set(mongo.positions.filter((p) => STATUS_STAGE[p.status ?? ""] !== "closed").map((p) => p.client.$oid));

  const plan: ImportPlan = { clients: { add: [], matched: 0 }, positions: { add: [], already: 0, noClient: 0 }, adjusted: { p6ToP5: 0, fenceAsSearching: 0, unknownStatus: 0 } };

  const seenKeys = new Set<string>();
  for (const c of mongo.clients) {
    const key = keyOfMongo.get(c._id.$oid)!;
    if (opsByKey.has(key) || seenKeys.has(key)) {
      plan.clients.matched++;
      continue;
    }
    seenKeys.add(key);
    plan.clients.add.push({
      leadId: null,
      taClientId: null,
      name: c.clientName.trim(),
      nameKey: key,
      stage: c.isEngaged || openClients.has(c._id.$oid) ? "active" : "dormant",
      billingName: "",
      billingEmail: "",
      billingAddress: "",
      groupName: "",
      contacts: [],
      notes: "Carried over from the capacity planner (" + (c.clientId ?? c.clientName) + ") on " + new Date(now).toISOString().slice(0, 10) + ". Contacts and billing details were not in it.",
      reason: null,
      ownerId,
    });
  }

  // What Ops already holds, by job order and by client + title (the TA import's rows).
  const refs = new Set(ops.positions.map((p) => p.sourceRef).filter(Boolean));
  const opsClientOfMongo = (mongoId: string) => opsByKey.get(keyOfMongo.get(mongoId) ?? "");
  const titleKeys = new Set(ops.positions.map((p) => p.clientId + "|" + nameKey(p.title)));

  for (const p of mongo.positions) {
    const ref = "mongo:" + p.jobOrderId;
    if (!keyOfMongo.has(p.client.$oid)) {
      plan.positions.noClient++;
      continue;
    }
    const existingClient = opsClientOfMongo(p.client.$oid);
    if (refs.has(ref) || (existingClient && titleKeys.has(existingClient + "|" + nameKey(p.position)))) {
      plan.positions.already++;
      continue;
    }
    const status = p.status ?? "";
    const stage = STATUS_STAGE[status] ?? "searching";
    if (!(status in STATUS_STAGE)) plan.adjusted.unknownStatus++;
    if (status === "Fence") plan.adjusted.fenceAsSearching++;
    if (p.pLevel === "P6") plan.adjusted.p6ToP5++;

    const tas = [p.assignee, ...(p.parallelAssignees ?? [])].map((o) => (o ? taName.get(o.$oid) : undefined)).filter(Boolean);
    const note = [
      "From the capacity planner, " + p.jobOrderId + ": " + [status, p.pipelineStage].filter(Boolean).join(", ") + ".",
      tas.length ? "TAs: " + [...new Set(tas)].join(", ") + "." : "",
      p.cvCount ? "CVs sent: " + p.cvCount + "." : "",
      salaryWords(p.salary) || (p.packageRange?.trim() ? "Package: " + p.packageRange.trim() + "." : ""),
      p.thisWeekFocus?.trim() ? "This week: " + p.thisWeekFocus.trim() : "",
      p.remarks?.trim() ? "Remarks: " + p.remarks.trim() : "",
    ]
      .filter(Boolean)
      .join("\n");
    const monthly = p.salary?.period !== "monthly" ? null : p.salary.minAmount ?? p.salary.maxAmount ?? null;
    const priority = priorityOf(p.pLevel);

    plan.positions.add.push({
      clientMongoId: p.client.$oid,
      sourceRef: ref,
      importNote: note,
      ...(priority ? { priority } : {}),
      ...(monthly != null ? { salaryMonthly: monthly, salaryCurrency: p.salary?.currency ?? "LKR" } : {}),
      requirementId: null,
      openingTaId: null,
      title: p.position.trim(),
      stage,
      primaryTaId: null,
      hundredPercentDay: null,
      taStatus: null,
      jdApprovedAt: null,
      linkedInUrl: null,
      linkedInPostedAt: null,
      depthStage: null,
      shortlistedTotal: null,
      pendingCount: null,
      depthCheckedAt: null,
      handedOverAt: at(p.receivedDate) ?? at(p.createdAt) ?? now,
      closedAt: stage === "closed" ? at(p.placedAt) ?? at(p.updatedAt) ?? now : null,
    });
  }
  return plan;
}

export interface ClientSyncItem {
  name: string;
  nameKey: string;
  stage: "active" | "dormant";
  notes: string;
}

export interface ClientSyncPlan {
  add: ClientSyncItem[];
  update: ClientSyncItem[];
  unchanged: number;
  duplicatesSkipped: number;
}

/**
 * Clients-only reconciliation plan from MongoDB export into Ops (30 Dec 2026).
 * Uses positions.json solely to classify each client as active vs dormant — never adds positions.
 */
export function planClientSync(
  mongo: { clients: MongoClientDoc[]; positions: Pick<MongoPositionDoc, "client" | "status">[] },
  opsClients: { nameKey: string; stage: string; hasNotes?: boolean }[],
  now: number,
): ClientSyncPlan {
  const existingByKey = new Map(opsClients.map((c) => [c.nameKey, c]));
  const openClientIds = new Set(
    mongo.positions.filter((p) => STATUS_STAGE[p.status ?? ""] !== "closed").map((p) => p.client.$oid),
  );

  const plan: ClientSyncPlan = { add: [], update: [], unchanged: 0, duplicatesSkipped: 0 };
  const seenKeys = new Set<string>();
  const stamp = new Date(now).toISOString().slice(0, 10);

  for (const c of mongo.clients) {
    const cleanName = (c.clientName ?? "").trim();
    if (!cleanName) continue;
    const key = nameKey(cleanName);
    if (seenKeys.has(key)) {
      plan.duplicatesSkipped++;
      continue;
    }
    seenKeys.add(key);

    const stage: "active" | "dormant" = c.isEngaged || openClientIds.has(c._id.$oid) ? "active" : "dormant";
    const notes = `Carried over from the capacity planner (${c.clientId ?? cleanName}) on ${stamp}. Contacts and billing details were not in it.`;
    const existing = existingByKey.get(key);

    if (!existing) {
      plan.add.push({ name: cleanName, nameKey: key, stage, notes });
    } else if (existing.stage !== stage || existing.hasNotes === false) {
      plan.update.push({ name: cleanName, nameKey: key, stage, notes });
    } else {
      plan.unchanged++;
    }
  }
  return plan;
}
