import { v } from "convex/values";

import { internalMutation, internalQuery } from "../_generated/server";
import type { TableNames } from "../_generated/dataModel";

/**
 * Guarded production maintenance queries and mutations (30 Dec 2026).
 *
 * Used strictly by dry-run-first GitHub Actions pipelines (clean-production-data.yml,
 * import-mongo-clients.yml) over the ops-prod SSH tunnel. Never exposed as public
 * queries/mutations; never touches protected configuration or staff tables.
 */

export const PROTECTED_TABLES = [
  "opsMembers",
  "opsSettings",
  "opsTemplates",
  "opsHolidays",
] as const satisfies readonly TableNames[];

export const WIPEABLE_TABLES = [
  "opsClients",
  "opsLeads",
  "opsMeetings",
  "opsEsa",
  "opsRequirements",
  "opsPositions",
  "opsClientSets",
  "opsInterviews",
  "opsReferences",
  "opsHolds",
  "opsPlacements",
  "opsGuarantees",
  "opsInvoices",
  "opsCloseChecklists",
  "opsSubmissionRevisions",
  "opsTasks",
  "opsDayPlans",
  "opsApprovals",
  "opsTimers",
  "opsNotifications",
  "opsDispatches",
  "opsJobs",
  "opsMessages",
  "opsInbound",
  "opsCalls",
  "opsTeamNotes",
  "opsWhatsappImports",
  "opsVacancies",
  "opsApplicants",
  "opsAds",
  "opsTalentPulse",
  "opsReports",
  "opsChat",
  "opsChatThreads",
  "opsAiRuns",
  "opsFiles",
  "opsOutbox",
  "opsEvents",
  "opsTaCalls",
  "opsAudit",
  "opsBaseline",
] as const satisfies readonly TableNames[];

type WipeableTable = (typeof WIPEABLE_TABLES)[number];
type AnyMaintTable = (typeof PROTECTED_TABLES)[number] | WipeableTable;
const WIPEABLE_SET = new Set<string>(WIPEABLE_TABLES);
const ALL_TABLES_SET = new Set<string>([...PROTECTED_TABLES, ...WIPEABLE_TABLES]);

/** Paginated per-table count so large tables (opsInbound, opsAudit, opsMessages) never hit Convex's 16 MB read cap. */
export const countTablePage = internalQuery({
  args: {
    table: v.string(),
    cursor: v.union(v.string(), v.null()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, { table, cursor, pageSize }) => {
    if (!ALL_TABLES_SET.has(table)) {
      throw new Error(`Unknown table: ${table}`);
    }
    const numItems = Math.max(1, Math.min(200, Math.floor(pageSize ?? 50)));
    const res = await ctx.db.query(table as AnyMaintTable).paginate({ numItems, cursor });
    return { count: res.page.length, isDone: res.isDone, continueCursor: res.continueCursor };
  },
});

/** Role breakdown of opsMembers (counts only, zero PII). */
export const membersSummary = internalQuery({
  args: {},
  handler: async (ctx) => {
    const members = await ctx.db.query("opsMembers").collect();
    const byRole: Record<string, number> = {};
    let activeMembers = 0;
    for (const m of members) {
      if (m.active) {
        activeMembers += 1;
        byRole[m.role] = (byRole[m.role] ?? 0) + 1;
      }
    }
    return { total: members.length, active: activeMembers, inactive: members.length - activeMembers, byRole };
  },
});

/** Deletes one batch from an allowlisted operational table. Refuses protected tables. */
export const clearTableBatch = internalMutation({
  args: {
    table: v.string(),
    batchSize: v.optional(v.number()),
    dryRun: v.boolean(),
  },
  handler: async (ctx, { table, batchSize, dryRun }) => {
    if (!WIPEABLE_SET.has(table)) {
      throw new Error(`Refusing to clear protected or unknown table: ${table}`);
    }
    const limit = Math.max(1, Math.min(200, Math.floor(batchSize ?? 50)));
    const rows = await ctx.db.query(table as WipeableTable).take(limit + 1);
    const hasMore = rows.length > limit;
    const slice = rows.slice(0, limit);
    if (!dryRun) {
      for (const doc of slice) {
        await ctx.db.delete(doc._id);
      }
    }
    return { table, dryRun, deleted: slice.length, hasMore };
  },
});

/** Clears stale mail/event sync cursors in opsSettings while preserving all rules, switches & bank details. */
export const resetSyncCursors = internalMutation({
  args: { dryRun: v.boolean() },
  handler: async (ctx, { dryRun }) => {
    const settings = await ctx.db.query("opsSettings").collect();
    const cursors = settings.filter(
      (s) => s.key.startsWith("cursor.") || s.key.startsWith("mail.cursor.") || s.key === "ta.events.cursor" || s.key === "clock.lastRun",
    );
    if (!dryRun) {
      for (const s of cursors) {
        await ctx.db.delete(s._id);
      }
    }
    return { dryRun, cleared: cursors.length, keys: cursors.map((c) => c.key) };
  },
});

/** Resolves the default active ops_lead (or ops_owner) id without exposing member PII. */
export const defaultOwnerId = internalQuery({
  args: {},
  handler: async (ctx) => {
    const members = await ctx.db.query("opsMembers").collect();
    const owner =
      members.find((m) => m.active && m.role === "ops_lead") ??
      members.find((m) => m.active && m.role === "ops_owner") ??
      members.find((m) => m.active);
    return owner ? String(owner._id) : null;
  },
});

/** Minimal client index for pure idempotent client sync (nameKey, stage, notes only — zero PII). */
export const clientSyncIndex = internalQuery({
  args: {},
  handler: async (ctx) => {
    const clients = await ctx.db.query("opsClients").collect();
    return clients.map((c) => ({
      id: String(c._id),
      nameKey: c.nameKey,
      stage: c.stage,
      hasNotes: Boolean(c.notes?.trim()),
    }));
  },
});

/** Adds or updates a single client from MongoDB export, never duplicating by nameKey. */
export const upsertClientFromMongo = internalMutation({
  args: {
    dryRun: v.boolean(),
    name: v.string(),
    nameKey: v.string(),
    stage: v.string(),
    notes: v.string(),
    ownerId: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("opsClients")
      .withIndex("by_nameKey", (q) => q.eq("nameKey", args.nameKey))
      .first();
    const now = Date.now();
    if (existing) {
      const patch: { stage?: string; notes?: string; updatedAt: number } = { updatedAt: now };
      let changed = false;
      if (existing.stage !== args.stage) {
        patch.stage = args.stage;
        changed = true;
      }
      if (!existing.notes?.trim() && args.notes.trim()) {
        patch.notes = args.notes;
        changed = true;
      }
      if (!changed) return { outcome: "unchanged" as const, id: String(existing._id) };
      if (!args.dryRun) await ctx.db.patch(existing._id, patch);
      return { outcome: "updated" as const, id: String(existing._id) };
    }
    if (args.dryRun) return { outcome: "added" as const, id: null };
    const id = await ctx.db.insert("opsClients", {
      leadId: null,
      taClientId: null,
      name: args.name,
      nameKey: args.nameKey,
      stage: args.stage,
      billingName: "",
      billingEmail: "",
      billingAddress: "",
      groupName: "",
      contacts: [],
      notes: args.notes,
      reason: null,
      ownerId: args.ownerId,
      createdAt: now,
      updatedAt: now,
    });
    return { outcome: "added" as const, id: String(id) };
  },
});

/** Links opsMembers.taUserId by email from TA users.json without adding or deleting staff. */
export const linkMemberTaUserIds = internalMutation({
  args: {
    dryRun: v.boolean(),
    users: v.array(v.object({ id: v.string(), email: v.string() })),
  },
  handler: async (ctx, { dryRun, users }) => {
    const byEmail = new Map(users.map((u) => [u.email.trim().toLowerCase(), u.id]));
    const members = await ctx.db.query("opsMembers").collect();
    let linked = 0;
    let unchanged = 0;
    for (const m of members) {
      const taId = byEmail.get(m.email.trim().toLowerCase());
      if (!taId) continue;
      if (m.taUserId === taId) {
        unchanged++;
        continue;
      }
      if (!dryRun) await ctx.db.patch(m._id, { taUserId: taId });
      linked++;
    }
    return { dryRun, linked, unchanged };
  },
});

/** Upserts one client from the TA System export (ta-to-ops-export-*.zip), matched by taClientId or nameKey. */
export const upsertClientFromTaExport = internalMutation({
  args: {
    dryRun: v.boolean(),
    taClientId: v.string(),
    name: v.string(),
    nameKey: v.string(),
    stage: v.string(),
    industry: v.optional(v.string()),
    billingEmail: v.string(),
    contacts: v.array(
      v.object({
        name: v.string(),
        email: v.string(),
        phone: v.string(),
        role: v.string(),
        designation: v.optional(v.string()),
      }),
    ),
    notes: v.string(),
    opsOwnerEmail: v.optional(v.union(v.string(), v.null())),
    fallbackOwnerId: v.string(),
    createdAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const members = await ctx.db.query("opsMembers").collect();
    const matchedOwner = args.opsOwnerEmail
      ? members.find((m) => m.active && m.email.trim().toLowerCase() === args.opsOwnerEmail!.trim().toLowerCase())
      : undefined;
    const ownerId = matchedOwner ? String(matchedOwner._id) : args.fallbackOwnerId;

    const byKey = await ctx.db
      .query("opsClients")
      .withIndex("by_nameKey", (q) => q.eq("nameKey", args.nameKey))
      .first();
    const allClients = byKey ? null : await ctx.db.query("opsClients").collect();
    const existing = byKey ?? allClients?.find((c) => c.taClientId === args.taClientId) ?? null;
    const now = Date.now();

    if (existing) {
      if (!args.dryRun) {
        await ctx.db.patch(existing._id, {
          taClientId: args.taClientId,
          stage: args.stage,
          ...(args.industry ? { industry: args.industry } : {}),
          ...(existing.billingEmail ? {} : { billingEmail: args.billingEmail }),
          ...(existing.contacts?.length ? {} : { contacts: args.contacts }),
          ...(existing.notes?.trim() ? {} : { notes: args.notes }),
          updatedAt: now,
        });
      }
      return { outcome: "updated" as const, id: String(existing._id), ownerId: existing.ownerId };
    }

    if (args.dryRun) return { outcome: "added" as const, id: null, ownerId };
    const id = await ctx.db.insert("opsClients", {
      leadId: null,
      taClientId: args.taClientId,
      name: args.name,
      nameKey: args.nameKey,
      stage: args.stage,
      billingName: args.name,
      billingEmail: args.billingEmail,
      billingAddress: "",
      groupName: "",
      ...(args.industry ? { industry: args.industry } : {}),
      contacts: args.contacts,
      notes: args.notes,
      reason: null,
      ownerId,
      createdAt: args.createdAt ?? now,
      updatedAt: now,
    });
    return { outcome: "added" as const, id: String(id), ownerId };
  },
});

/** Upserts one position from the TA System export, matched by openingTaId. */
export const upsertPositionFromTaExport = internalMutation({
  args: {
    dryRun: v.boolean(),
    openingTaId: v.string(),
    clientTaId: v.string(),
    clientId: v.union(v.string(), v.null()),
    title: v.string(),
    stage: v.string(),
    boardStage: v.union(v.string(), v.null()),
    taStatus: v.union(v.string(), v.null()),
    primaryTaId: v.union(v.string(), v.null()),
    team: v.array(v.object({ taId: v.string(), addedBy: v.string(), addedAt: v.number() })),
    priority: v.optional(v.union(v.literal("P1"), v.literal("P2"), v.literal("P3"), v.literal("P4"), v.literal("P5"))),
    salaryMonthly: v.optional(v.number()),
    salaryCurrency: v.optional(v.string()),
    jdApprovedAt: v.union(v.number(), v.null()),
    linkedInUrl: v.union(v.string(), v.null()),
    linkedInPostedAt: v.union(v.number(), v.null()),
    receivedAt: v.union(v.number(), v.null()),
    handedOverAt: v.number(),
    closedAt: v.union(v.number(), v.null()),
    ownerId: v.string(),
    sourceRef: v.string(),
    importNote: v.optional(v.string()),
    createdAt: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("opsPositions")
      .withIndex("by_opening", (q) => q.eq("openingTaId", args.openingTaId))
      .first();
    const now = Date.now();
    if (existing) {
      if (!args.dryRun) {
        await ctx.db.patch(existing._id, {
          title: args.title,
          stage: args.stage,
          boardStage: args.boardStage,
          taStatus: args.taStatus,
          primaryTaId: args.primaryTaId,
          team: args.team,
          ...(args.priority ? { priority: args.priority } : {}),
          ...(args.salaryMonthly !== undefined ? { salaryMonthly: args.salaryMonthly } : {}),
          ...(args.salaryCurrency ? { salaryCurrency: args.salaryCurrency } : {}),
          jdApprovedAt: args.jdApprovedAt,
          linkedInUrl: args.linkedInUrl,
          linkedInPostedAt: args.linkedInPostedAt,
          receivedAt: args.receivedAt,
          closedAt: args.closedAt,
          updatedAt: now,
        });
      }
      return { outcome: "updated" as const, id: String(existing._id) };
    }
    if (args.dryRun) return { outcome: "added" as const, id: null };
    const id = await ctx.db.insert("opsPositions", {
      requirementId: null,
      clientId: args.clientId,
      clientTaId: args.clientTaId,
      openingTaId: args.openingTaId,
      title: args.title,
      stage: args.stage,
      boardStage: args.boardStage,
      boardStageAt: args.boardStage ? (args.closedAt ?? now) : null,
      taStatus: args.taStatus,
      primaryTaId: args.primaryTaId,
      team: args.team,
      ...(args.priority ? { priority: args.priority } : {}),
      ...(args.salaryMonthly !== undefined ? { salaryMonthly: args.salaryMonthly } : {}),
      ...(args.salaryCurrency ? { salaryCurrency: args.salaryCurrency } : {}),
      hundredPercentDay: null,
      jdApprovedAt: args.jdApprovedAt,
      linkedInUrl: args.linkedInUrl,
      linkedInPostedAt: args.linkedInPostedAt,
      depthStage: null,
      shortlistedTotal: null,
      pendingCount: null,
      depthCheckedAt: null,
      receivedAt: args.receivedAt,
      handedOverAt: args.handedOverAt,
      closedAt: args.closedAt,
      ownerId: args.ownerId,
      sourceRef: args.sourceRef,
      ...(args.importNote ? { importNote: args.importNote } : {}),
      createdAt: args.createdAt,
      updatedAt: now,
    });
    return { outcome: "added" as const, id: String(id) };
  },
});

/**
 * Purges tasks, day plans, and related approvals/notifications assigned to any `admin` member,
 * and optionally reassigns clients/leads/positions owned by an `admin` to the default active Ops Lead
 * (30 Dec 2026). Prints counts only — zero PII.
 */
export const purgeAdminWork = internalMutation({
  args: {
    dryRun: v.boolean(),
    reassignOwnedRecords: v.optional(v.boolean()),
  },
  handler: async (ctx, { dryRun, reassignOwnedRecords = true }) => {
    const members = await ctx.db.query("opsMembers").collect();
    const adminIds = new Set(members.filter((m) => m.role === "admin").map((m) => String(m._id)));

    const fallbackOwner =
      members.find((m) => m.active && m.role === "ops_lead") ??
      members.find((m) => m.active && m.role === "ops_owner") ??
      null;
    const fallbackOwnerId = fallbackOwner ? String(fallbackOwner._id) : null;

    const deletedTaskIds = new Set<string>();
    const deletedPlanIds = new Set<string>();
    let tasksDeleted = 0;
    let dayPlansDeleted = 0;
    let approvalsDeleted = 0;
    let notificationsDeleted = 0;
    let clientsReassigned = 0;
    let leadsReassigned = 0;
    let positionsReassigned = 0;
    let backupsStripped = 0;

    if (adminIds.size === 0) {
      return {
        dryRun,
        adminMemberCount: 0,
        fallbackOwnerFound: Boolean(fallbackOwnerId),
        tasksDeleted,
        dayPlansDeleted,
        approvalsDeleted,
        notificationsDeleted,
        clientsReassigned,
        leadsReassigned,
        positionsReassigned,
        backupsStripped,
      };
    }

    const tasks = await ctx.db.query("opsTasks").collect();
    for (const t of tasks) {
      if (adminIds.has(t.assigneeId)) {
        deletedTaskIds.add(String(t._id));
        tasksDeleted++;
        if (!dryRun) await ctx.db.delete(t._id);
      }
    }

    const plans = await ctx.db.query("opsDayPlans").collect();
    for (const p of plans) {
      if (adminIds.has(p.memberId)) {
        deletedPlanIds.add(String(p._id));
        dayPlansDeleted++;
        if (!dryRun) await ctx.db.delete(p._id);
      }
    }

    const approvals = await ctx.db.query("opsApprovals").collect();
    for (const a of approvals) {
      const targetsDeleted =
        (a.subjectType === "task" && deletedTaskIds.has(a.subjectId)) ||
        (a.subjectType === "day_plan" && deletedPlanIds.has(a.subjectId));
      if (targetsDeleted) {
        approvalsDeleted++;
        if (!dryRun) await ctx.db.delete(a._id);
      }
    }

    const notifications = await ctx.db.query("opsNotifications").collect();
    for (const n of notifications) {
      const linkedToDeleted =
        (n.subjectType === "task" && n.subjectId && deletedTaskIds.has(n.subjectId)) ||
        (n.subjectType === "day_plan" && n.subjectId && deletedPlanIds.has(n.subjectId)) ||
        (adminIds.has(n.recipientId) && (n.subjectType === "task" || n.subjectType === "day_plan"));
      if (linkedToDeleted) {
        notificationsDeleted++;
        if (!dryRun) await ctx.db.delete(n._id);
      }
    }

    const now = Date.now();
    if (reassignOwnedRecords && fallbackOwnerId) {
      const clients = await ctx.db.query("opsClients").collect();
      for (const c of clients) {
        if (adminIds.has(c.ownerId)) {
          clientsReassigned++;
          if (!dryRun) await ctx.db.patch(c._id, { ownerId: fallbackOwnerId, updatedAt: now });
        }
      }

      const leads = await ctx.db.query("opsLeads").collect();
      for (const l of leads) {
        if (adminIds.has(l.ownerId)) {
          leadsReassigned++;
          if (!dryRun) await ctx.db.patch(l._id, { ownerId: fallbackOwnerId, updatedAt: now });
        }
      }

      const positions = await ctx.db.query("opsPositions").collect();
      for (const p of positions) {
        const ownerIsAdmin = adminIds.has(p.ownerId);
        const oldBackups = p.backupOwnerIds ?? (p.backupOwnerId ? [p.backupOwnerId] : []);
        const cleanBackups = oldBackups.filter((id) => !adminIds.has(id));
        const hadAdminBackup = cleanBackups.length !== oldBackups.length || (p.backupOwnerId ? adminIds.has(p.backupOwnerId) : false);
        if (ownerIsAdmin || hadAdminBackup) {
          if (ownerIsAdmin) positionsReassigned++;
          if (hadAdminBackup) backupsStripped++;
          if (!dryRun) {
            await ctx.db.patch(p._id, {
              ...(ownerIsAdmin ? { ownerId: fallbackOwnerId } : {}),
              ...(hadAdminBackup ? { backupOwnerIds: cleanBackups, backupOwnerId: cleanBackups[0] ?? "" } : {}),
              updatedAt: now,
            });
          }
        }
      }
    }

    return {
      dryRun,
      adminMemberCount: adminIds.size,
      fallbackOwnerFound: Boolean(fallbackOwnerId),
      tasksDeleted,
      dayPlansDeleted,
      approvalsDeleted,
      notificationsDeleted,
      clientsReassigned,
      leadsReassigned,
      positionsReassigned,
      backupsStripped,
    };
  },
});

/** Writes one summary audit record after a maintenance run. */
export const recordMaintenanceAudit = internalMutation({
  args: {
    action: v.string(),
    summary: v.string(),
    actorId: v.union(v.string(), v.null()),
  },
  handler: async (ctx, { action, summary, actorId }) => {
    await ctx.db.insert("opsAudit", {
      actorId,
      action,
      subjectType: "system",
      subjectId: "ops-prod",
      before: null,
      after: summary,
      reason: "Scheduled production maintenance via GitHub Actions pipeline",
      at: Date.now(),
    });
  },
});
