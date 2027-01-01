/**
 * Pure transformation and planning rules for migrating clients, positions (with
 * `openingTaId`), and TA roster from a TA System scoped ZIP export into Ops
 * (30 Dec 2026).
 *
 * Pure: no database, no network, no filesystem, so every case is unit-tested
 * and dry-run runs the exact same logic as apply.
 */

import type { OpsClient, OpsMember, OpsPosition } from "@/data/types";
import { nameKey } from "@/lib/leads";
import type { Priority } from "@/lib/priority";
import { normalizeTaRole, sortTaRoster } from "@/lib/taRoster";
import type { TaPerson } from "@/lib/ta";

export const TA_EXPORT_SCHEMA_VERSION = 1;

/** Operational tables cleared during a full Ops reset (excludes staff, settings, templates, holidays, baseline). */
export const OPS_OPERATIONAL_TABLES = [
  "opsClients",
  "opsPositions",
  "opsLeads",
  "opsMeetings",
  "opsEsa",
  "opsRequirements",
  "opsClientSets",
  "opsHolds",
  "opsInterviews",
  "opsReferences",
  "opsPlacements",
  "opsInvoices",
  "opsGuarantees",
  "opsCloseChecklists",
  "opsAds",
  "opsTalentPulse",
  "opsReports",
  "opsTimers",
  "opsTasks",
  "opsMessages",
  "opsInbound",
  "opsFiles",
  "opsCalls",
  "opsTaCalls",
  "opsOutbox",
  "opsEvents",
  "opsAiRuns",
  "opsChat",
  "opsChatThreads",
  "opsTeamNotes",
  "opsAudit",
  "opsDayPlans",
  "opsApprovals",
  "opsNotifications",
  "opsDispatches",
  "opsJobs",
  "opsWhatsappImports",
  "opsSubmissionRevisions",
] as const;

export const OPS_INTERNAL_HIRING_TABLES = ["opsVacancies", "opsApplicants"] as const;

export const OPS_PRESERVED_TABLES = [
  "opsMembers",
  "opsSettings",
  "opsTemplates",
  "opsHolidays",
  "opsBaseline",
] as const;

export interface TaExportManifest {
  schemaVersion: number;
  source: string;
  exportedAt: string;
  counts?: Record<string, unknown>;
  checksums?: Record<string, string>;
}

export interface TaExportClient {
  id: string;
  name: string;
  nameKey: string;
  industry: string;
  status: "active" | "dormant" | "archived";
  esaSignedAt: number | null;
  opsOwnerEmail: string | null;
  opsOwnerName: string | null;
  researchNotes: string | null;
  contacts: {
    name: string;
    title: string;
    email: string;
    isPrimary: boolean;
  }[];
  createdAt: number;
}

export interface TaExportPosition {
  id: string;
  clientId: string | null;
  clientName: string;
  clientIndustry: string;
  title: string;
  status: "active" | "on_hold" | "filled" | "cancelled" | "draft";
  positionStatus: string | null;
  plannerStatus: string | null;
  priorityTier: string | null;
  isConfidential: boolean;
  location: string;
  taLocations: string[];
  workLocations: { id: string; name: string; vacancies: number; archived?: boolean }[];
  headcount: number;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  packageNotes: string | null;
  positionCode: string | null;
  jobOrderNumber: string | null;
  primaryRecruiterId: string;
  taLeadId: string | null;
  assignedTaIds: string[];
  jdStatus: string | null;
  jdApprovedAt: number | null;
  requirementReceivedAt: number | null;
  assignedAt: number | null;
  closedAt: number | null;
  filledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaExportUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  taRole: string | null;
  isActive: boolean;
}

export interface TaExportJobPost {
  id: string;
  openingId: string;
  channel: string;
  status: string;
  externalUrl: string | null;
  publicUrl: string | null;
  postedAt: number | null;
  createdAt: number;
}

export interface TaExportBundle {
  manifest: TaExportManifest;
  clients: TaExportClient[];
  positions: TaExportPosition[];
  users: TaExportUser[];
  jobPosts: TaExportJobPost[];
}

export function validateExportBundle(bundle: Partial<TaExportBundle>): string | null {
  if (!bundle.manifest || typeof bundle.manifest !== "object") return "ZIP is missing manifest.json.";
  if (bundle.manifest.schemaVersion !== TA_EXPORT_SCHEMA_VERSION) {
    return `Unsupported export schemaVersion ${String(bundle.manifest.schemaVersion)} (expected ${TA_EXPORT_SCHEMA_VERSION}).`;
  }
  if (!Array.isArray(bundle.clients)) return "ZIP is missing clients.json array.";
  if (!Array.isArray(bundle.positions)) return "ZIP is missing positions.json array.";
  if (!Array.isArray(bundle.users)) return "ZIP is missing users.json array.";
  if (!Array.isArray(bundle.jobPosts)) return "ZIP is missing jobPosts.json array.";
  return null;
}

/** Target safety guard for the live Ops migration runner. */
export function problemWithOpsTarget(url: string, key: string, allowLocal = false): string | null {
  const cleanUrl = String(url || "").trim().replace(/\/$/, "");
  if (allowLocal) {
    if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(cleanUrl)) {
      return "Refusing: local mode requires a loopback URL, got " + cleanUrl;
    }
    if (!String(key || "").trim()) return "Refusing: CONVEX_SELF_HOSTED_ADMIN_KEY is missing.";
    return null;
  }
  if (cleanUrl !== "http://127.0.0.1:3330") {
    return "Refusing: production migration must use the SSH tunnel http://127.0.0.1:3330, got " + cleanUrl;
  }
  if (!String(key || "").startsWith("ops-prod|")) {
    return "Refusing: CONVEX_SELF_HOSTED_ADMIN_KEY must start with 'ops-prod|'.";
  }
  return null;
}

function parseMs(value: number | string | null | undefined): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const ms = Date.parse(value);
    if (Number.isFinite(ms)) return ms;
  }
  return null;
}

export function normalizePriority(tier: string | null | undefined): Priority | undefined {
  const m = /^P([1-6])$/i.exec((tier ?? "").trim());
  if (!m) return undefined;
  return ("P" + Math.min(Number(m[1]), 5)) as Priority;
}

export interface MappedPositionStatus {
  stage: "searching" | "on_hold" | "closed";
  boardStage: "fence" | "hold" | "placed" | "lost" | null;
  orderOutcome: "activated" | "paused";
  taStatus: string;
  closedAt: number | null;
  boardStageAt: number | null;
  tile: "priority" | "active" | "fence" | "hold" | "placed" | "lost";
}

/**
 * Maps TA job status + positionStatus + plannerStatus + priority into Ops fields
 * so every position lands in the exact right Ops stage and landing tile.
 */
export function mapTaPositionStatus(pos: Pick<
  TaExportPosition,
  "status" | "positionStatus" | "plannerStatus" | "priorityTier" | "closedAt" | "filledAt" | "updatedAt"
>, now: number): MappedPositionStatus {
  const raw = (pos.positionStatus || pos.status || "active").trim().toLowerCase();
  const priority = normalizePriority(pos.priorityTier);

  if (raw === "hold" || raw === "on_hold") {
    return {
      stage: "on_hold",
      boardStage: "hold",
      orderOutcome: "paused",
      taStatus: "hold",
      closedAt: null,
      boardStageAt: null,
      tile: "hold",
    };
  }

  if (raw === "filled" || raw === "placed") {
    const closedAt = parseMs(pos.closedAt) ?? parseMs(pos.filledAt) ?? parseMs(pos.updatedAt) ?? now;
    return {
      stage: "closed",
      boardStage: "placed",
      orderOutcome: "activated",
      taStatus: "filled",
      closedAt,
      boardStageAt: closedAt,
      tile: "placed",
    };
  }

  if (raw === "cancelled" || raw === "lost" || raw === "closed") {
    const closedAt = parseMs(pos.closedAt) ?? parseMs(pos.updatedAt) ?? now;
    return {
      stage: "closed",
      boardStage: "lost",
      orderOutcome: "activated",
      taStatus: "lost",
      closedAt,
      boardStageAt: closedAt,
      tile: "lost",
    };
  }

  const isFence = (pos.plannerStatus ?? "").trim().toLowerCase() === "fence";
  return {
    stage: "searching",
    boardStage: isFence ? "fence" : null,
    orderOutcome: "activated",
    taStatus: "active",
    closedAt: null,
    boardStageAt: null,
    tile: isFence ? "fence" : priority === "P1" || priority === "P2" ? "priority" : "active",
  };
}

export function mapTaClientStage(status: TaExportClient["status"]): { stage: string; reason: string | null } {
  if (status === "dormant") return { stage: "dormant", reason: null };
  if (status === "archived") return { stage: "closed", reason: "Archived in TA System" };
  return { stage: "active", reason: null };
}

function buildImportNote(pos: TaExportPosition): string {
  const lines: string[] = [];
  const codes = [pos.jobOrderNumber, pos.positionCode].filter(Boolean).join(" / ");
  if (codes) lines.push("Code: " + codes);
  const locs = pos.taLocations?.length ? pos.taLocations.join(", ") : pos.location;
  if (locs) lines.push("Location: " + locs);
  if (pos.headcount && pos.headcount > 1) lines.push("Headcount: " + pos.headcount);
  if (pos.packageNotes?.trim()) lines.push("Package: " + pos.packageNotes.trim());
  if (pos.plannerStatus?.trim()) lines.push("Planner status: " + pos.plannerStatus.trim());
  if (pos.isConfidential) lines.push("Confidential opening");
  return lines.join("\n");
}

function pickBestLinkedInPost(posts: TaExportJobPost[]): TaExportJobPost | null {
  const withUrl = posts.filter((p) => p.channel === "linkedin" && (p.publicUrl || p.externalUrl));
  if (!withUrl.length) return null;
  // Prefer live posts, then most recently posted/created
  return [...withUrl].sort((a, b) => {
    const aLive = a.status === "live" ? 1 : 0;
    const bLive = b.status === "live" ? 1 : 0;
    if (aLive !== bLive) return bLive - aLive;
    return (b.postedAt ?? b.createdAt) - (a.postedAt ?? a.createdAt);
  })[0];
}

export type PlannedClient = Omit<OpsClient, "id" | "createdAt" | "updatedAt"> & {
  /** Symbolic lookup key used to link positions in the same import batch. */
  importKey: string;
};

export type PlannedPosition = Omit<OpsPosition, "id" | "createdAt" | "updatedAt" | "clientId"> & {
  /** Matches `PlannedClient.importKey`, or null if no client could be resolved. */
  clientImportKey: string | null;
};

export interface TaZipImportPlan {
  clients: PlannedClient[];
  positions: PlannedPosition[];
  taRoster: TaPerson[];
  memberTaLinks: { memberId: string; taUserId: string }[];
  summary: {
    clientsTotal: number;
    clientsByStage: Record<string, number>;
    synthesizedClients: number;
    positionsTotal: number;
    positionsByTile: Record<string, number>;
    positionsWithLinkedIn: number;
    positionsWithoutClient: number;
    taRosterCount: number;
    memberTaLinksCount: number;
  };
}

export function planTaZipImport(
  bundle: TaExportBundle,
  opsMembers: Pick<OpsMember, "id" | "email" | "role" | "active" | "taUserId">[],
  now: number,
): TaZipImportPlan {
  const activeMembers = opsMembers.filter((m) => m.active);
  const defaultOwner =
    activeMembers.find((m) => m.role === "ops_lead") ??
    activeMembers.find((m) => m.role === "ops_owner") ??
    activeMembers[0] ??
    opsMembers[0];
  if (!defaultOwner) {
    throw new Error("No Ops members found in Ops database to own migrated clients and positions.");
  }

  const memberByEmail = new Map(activeMembers.map((m) => [m.email.trim().toLowerCase(), m]));
  const dateLabel = new Date(now).toISOString().slice(0, 10);

  const clients: PlannedClient[] = [];
  const clientKeyByTaId = new Map<string, string>();
  const clientKeyByNameKey = new Map<string, string>();
  const clientOwnerByKey = new Map<string, string>();
  const clientsByStage: Record<string, number> = {};

  for (const c of bundle.clients) {
    const key = (c.nameKey || nameKey(c.name)).trim().toLowerCase();
    const importKey = "ta:" + c.id;
    const owner = (c.opsOwnerEmail ? memberByEmail.get(c.opsOwnerEmail.trim().toLowerCase()) : undefined) ?? defaultOwner;
    const { stage, reason } = mapTaClientStage(c.status);
    const contacts = (c.contacts ?? []).map((ct) => ({
      name: ct.name,
      email: ct.email,
      phone: "",
      role: ct.isPrimary ? "hr" : ct.title?.trim() || "contact",
      ...(ct.title?.trim() ? { designation: ct.title.trim() } : {}),
    }));
    const primaryEmail =
      contacts.find((ct) => ct.role === "hr" && ct.email.includes("@"))?.email ??
      contacts.find((ct) => ct.email.includes("@"))?.email ??
      "";
    const noteParts = [
      c.researchNotes?.trim() || "",
      c.esaSignedAt ? `ESA signed in TA: ${new Date(c.esaSignedAt).toISOString().slice(0, 10)}.` : "",
      `Migrated from TA System on ${dateLabel}.`,
    ].filter(Boolean);

    clients.push({
      importKey,
      leadId: null,
      taClientId: c.id,
      name: c.name.trim(),
      nameKey: key,
      stage,
      billingName: c.name.trim(),
      billingEmail: primaryEmail,
      billingAddress: "",
      groupName: "",
      industry: c.industry?.trim() || "Other",
      contacts,
      notes: noteParts.join("\n"),
      reason,
      ownerId: owner.id,
    });

    clientKeyByTaId.set(c.id, importKey);
    if (!clientKeyByNameKey.has(key)) clientKeyByNameKey.set(key, importKey);
    clientOwnerByKey.set(importKey, owner.id);
    clientsByStage[stage] = (clientsByStage[stage] ?? 0) + 1;
  }

  // Group LinkedIn posts by openingId for quick lookup
  const postsByOpening = new Map<string, TaExportJobPost[]>();
  for (const post of bundle.jobPosts) {
    const arr = postsByOpening.get(post.openingId) ?? [];
    arr.push(post);
    postsByOpening.set(post.openingId, arr);
  }

  const positions: PlannedPosition[] = [];
  const positionsByTile: Record<string, number> = {
    priority: 0,
    active: 0,
    fence: 0,
    hold: 0,
    placed: 0,
    lost: 0,
  };
  let synthesizedClients = 0;
  let positionsWithLinkedIn = 0;
  let positionsWithoutClient = 0;

  for (const p of bundle.positions) {
    let clientImportKey: string | null = p.clientId ? (clientKeyByTaId.get(p.clientId) ?? null) : null;
    if (!clientImportKey && p.clientName?.trim()) {
      const nk = nameKey(p.clientName);
      clientImportKey = clientKeyByNameKey.get(nk) ?? null;
      if (!clientImportKey) {
        // Legacy TA job created before normalised clients table: synthesize a client so nothing is lost.
        const synthKey = "legacy:" + nk;
        clients.push({
          importKey: synthKey,
          leadId: null,
          taClientId: p.clientId ?? null,
          name: p.clientName.trim(),
          nameKey: nk,
          stage: "active",
          billingName: p.clientName.trim(),
          billingEmail: "",
          billingAddress: "",
          groupName: "",
          industry: p.clientIndustry?.trim() || "Other",
          contacts: [],
          notes: `Synthesized from legacy TA opening (${p.id}) on ${dateLabel}.`,
          reason: null,
          ownerId: defaultOwner.id,
        });
        clientKeyByNameKey.set(nk, synthKey);
        clientOwnerByKey.set(synthKey, defaultOwner.id);
        clientsByStage.active = (clientsByStage.active ?? 0) + 1;
        synthesizedClients++;
        clientImportKey = synthKey;
      }
    }
    if (!clientImportKey) positionsWithoutClient++;

    const status = mapTaPositionStatus(p, now);
    positionsByTile[status.tile] = (positionsByTile[status.tile] ?? 0) + 1;

    const priority = normalizePriority(p.priorityTier);
    const salaryMonthly = p.salaryMax ?? p.salaryMin ?? undefined;
    const salaryCurrency = salaryMonthly !== undefined ? (p.salaryCurrency?.trim().toUpperCase() || "LKR") : undefined;
    const bestPost = pickBestLinkedInPost(postsByOpening.get(p.id) ?? []);
    const linkedInUrl = bestPost ? (bestPost.publicUrl || bestPost.externalUrl || null) : null;
    const linkedInPostedAt = bestPost ? (bestPost.postedAt ?? bestPost.createdAt ?? null) : null;
    if (linkedInUrl) positionsWithLinkedIn++;

    const ownerId = (clientImportKey ? clientOwnerByKey.get(clientImportKey) : undefined) ?? defaultOwner.id;
    const createdMs = parseMs(p.createdAt) ?? now;
    const handedOverAt = parseMs(p.assignedAt) ?? createdMs;
    const receivedAt = parseMs(p.requirementReceivedAt) ?? createdMs;
    const primaryTaId = p.primaryRecruiterId || null;
    const team = (p.assignedTaIds ?? [])
      .filter((id) => id && id !== primaryTaId)
      .map((taId) => ({ taId, addedBy: ownerId, addedAt: now }));
    const importNote = buildImportNote(p);

    positions.push({
      clientImportKey,
      requirementId: null,
      clientTaId: p.clientId ?? "",
      openingTaId: p.id,
      title: p.title.trim(),
      stage: status.stage,
      boardStage: status.boardStage,
      boardStageAt: status.boardStageAt,
      orderOutcome: status.orderOutcome,
      receivedAt,
      primaryTaId,
      hundredPercentDay: null,
      taStatus: status.taStatus,
      jdApprovedAt: p.jdApprovedAt ?? null,
      linkedInUrl,
      linkedInPostedAt,
      depthStage: null,
      shortlistedTotal: null,
      pendingCount: null,
      depthCheckedAt: null,
      handedOverAt,
      closedAt: status.closedAt,
      ownerId,
      sourceRef: "ta:" + p.id,
      ...(importNote ? { importNote } : {}),
      ...(priority ? { priority } : {}),
      ...(salaryMonthly !== undefined ? { salaryMonthly, salaryCurrency } : {}),
      ...(team.length ? { team } : {}),
    });
  }

  // TA roster for opsSettings["ta.roster"]
  const taRoster = sortTaRoster(
    bundle.users
      .filter((u) => u.isActive && u.id && u.fullName)
      .map((u) => ({
        id: u.id,
        fullName: u.fullName.trim(),
        email: u.email.trim().toLowerCase(),
        taRole: normalizeTaRole(u.taRole ?? u.role),
        isActive: true,
      })),
  );

  const taUserByEmail = new Map(bundle.users.map((u) => [u.email.trim().toLowerCase(), u.id]));
  const memberTaLinks: { memberId: string; taUserId: string }[] = [];
  for (const m of opsMembers) {
    const matchedTaId = taUserByEmail.get(m.email.trim().toLowerCase());
    if (matchedTaId && m.taUserId !== matchedTaId) {
      memberTaLinks.push({ memberId: m.id, taUserId: matchedTaId });
    }
  }

  return {
    clients,
    positions,
    taRoster,
    memberTaLinks,
    summary: {
      clientsTotal: clients.length,
      clientsByStage,
      synthesizedClients,
      positionsTotal: positions.length,
      positionsByTile,
      positionsWithLinkedIn,
      positionsWithoutClient,
      taRosterCount: taRoster.length,
      memberTaLinksCount: memberTaLinks.length,
    },
  };
}
