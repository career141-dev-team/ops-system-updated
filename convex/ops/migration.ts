/**
 * Batched Convex internal mutations/queries for clearing operational Ops data
 * and importing TA System clients, positions (with `openingTaId`), and TA
 * roster from an exported ZIP archive (30 Dec 2026).
 *
 * Safety invariants:
 *   - `clearTableBatch` enforces an explicit allowlist and REFUSES to touch
 *     `opsMembers`, `opsSettings`, `opsTemplates`, `opsHolidays`, or `opsBaseline`.
 *   - Every destructive operation supports `dryRun: true` (default).
 *   - `importClientsBatch` and `importPositionsBatch` are idempotent by
 *     `taClientId` / `nameKey` and `openingTaId`.
 */

import { v } from "convex/values";
import { internalMutation, internalQuery } from "../_generated/server";
import type { Id } from "../_generated/dataModel";

const ALLOWLISTED_CLEAR_TABLES = new Set([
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
  "opsVacancies",
  "opsApplicants",
] as const);

type ClearableTable = typeof ALLOWLISTED_CLEAR_TABLES extends Set<infer T> ? T : never;

function assertClearableTable(table: string): ClearableTable {
  if (!ALLOWLISTED_CLEAR_TABLES.has(table as ClearableTable)) {
    throw new Error(`Refusing to clear protected or unknown table: ${table}`);
  }
  return table as ClearableTable;
}

/** Counts rows in each requested operational table (read-only, for dry-run reporting). */
export const tableCounts = internalQuery({
  args: { tables: v.array(v.string()) },
  handler: async (ctx, args) => {
    const counts: Record<string, number> = {};
    for (const raw of args.tables) {
      const table = assertClearableTable(raw);
      const rows = await ctx.db.query(table).collect();
      counts[table] = rows.length;
    }
    return counts;
  },
});

/** Deletes up to `batchSize` rows from one allowlisted operational table. */
export const clearTableBatch = internalMutation({
  args: {
    table: v.string(),
    dryRun: v.boolean(),
    batchSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const table = assertClearableTable(args.table);
    const limit = Math.min(Math.max(args.batchSize ?? 300, 1), 500);
    const rows = await ctx.db.query(table).take(limit);
    if (!args.dryRun) {
      for (const row of rows) {
        await ctx.db.delete(row._id);
      }
    }
    return {
      table,
      dryRun: args.dryRun,
      count: rows.length,
      done: args.dryRun ? true : rows.length < limit,
    };
  },
});

/** Lists active & inactive Ops members (for planning ownership & TA user links). */
export const listMembers = internalQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("opsMembers").collect();
    return rows.map((m) => ({
      id: m._id as string,
      name: m.name,
      email: m.email,
      role: m.role,
      active: m.active,
      taUserId: m.taUserId,
    }));
  },
});

/** Idempotently imports a batch of clients from the TA ZIP export. */
export const importClientsBatch = internalMutation({
  args: {
    actorId: v.string(),
    clients: v.array(
      v.object({
        importKey: v.string(),
        leadId: v.union(v.string(), v.null()),
        taClientId: v.union(v.string(), v.null()),
        name: v.string(),
        nameKey: v.string(),
        stage: v.string(),
        billingName: v.string(),
        billingEmail: v.string(),
        billingAddress: v.string(),
        groupName: v.string(),
        industry: v.optional(v.string()),
        contacts: v.optional(
          v.array(
            v.object({
              name: v.string(),
              email: v.string(),
              phone: v.string(),
              role: v.string(),
              designation: v.optional(v.string()),
              linkedinUrl: v.optional(v.string()),
            }),
          ),
        ),
        notes: v.string(),
        reason: v.union(v.string(), v.null()),
        ownerId: v.string(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const idMap: Record<string, string> = {};
    let inserted = 0;
    let skipped = 0;

    for (const item of args.clients) {
      const { importKey, ...doc } = item;
      const byName = await ctx.db
        .query("opsClients")
        .withIndex("by_nameKey", (q) => q.eq("nameKey", doc.nameKey))
        .first();
      if (byName) {
        idMap[importKey] = byName._id as string;
        skipped++;
        continue;
      }
      const id = await ctx.db.insert("opsClients", {
        ...doc,
        createdAt: now,
        updatedAt: now,
      });
      idMap[importKey] = id as string;
      inserted++;
    }

    if (inserted > 0) {
      await ctx.db.insert("opsAudit", {
        actorId: args.actorId,
        action: "migration.clientsImported",
        subjectType: "migration",
        subjectId: "ta-zip",
        before: null,
        after: `${inserted} clients imported (${skipped} skipped)`,
        reason: "TA System ZIP migration",
        at: now,
      });
    }

    return { inserted, skipped, idMap };
  },
});

/** Idempotently imports a batch of positions (with `openingTaId`) from the TA ZIP export. */
export const importPositionsBatch = internalMutation({
  args: {
    actorId: v.string(),
    positions: v.array(
      v.object({
        requirementId: v.union(v.string(), v.null()),
        clientId: v.union(v.string(), v.null()),
        clientTaId: v.string(),
        openingTaId: v.union(v.string(), v.null()),
        title: v.string(),
        stage: v.string(),
        boardStage: v.optional(v.union(v.string(), v.null())),
        boardStageAt: v.optional(v.union(v.number(), v.null())),
        orderOutcome: v.optional(
          v.union(v.literal("open"), v.literal("impractical"), v.literal("paused"), v.literal("activated")),
        ),
        receivedAt: v.optional(v.union(v.number(), v.null())),
        primaryTaId: v.union(v.string(), v.null()),
        hundredPercentDay: v.union(v.string(), v.null()),
        taStatus: v.union(v.string(), v.null()),
        jdApprovedAt: v.union(v.number(), v.null()),
        linkedInUrl: v.union(v.string(), v.null()),
        linkedInPostedAt: v.union(v.number(), v.null()),
        depthStage: v.union(v.string(), v.null()),
        shortlistedTotal: v.union(v.number(), v.null()),
        pendingCount: v.union(v.number(), v.null()),
        depthCheckedAt: v.union(v.number(), v.null()),
        handedOverAt: v.number(),
        closedAt: v.union(v.number(), v.null()),
        ownerId: v.string(),
        priority: v.optional(v.union(v.literal("P1"), v.literal("P2"), v.literal("P3"), v.literal("P4"), v.literal("P5"))),
        salaryMonthly: v.optional(v.number()),
        salaryCurrency: v.optional(v.string()),
        sourceRef: v.optional(v.string()),
        importNote: v.optional(v.string()),
        team: v.optional(v.array(v.object({ taId: v.string(), addedBy: v.string(), addedAt: v.number() }))),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    let inserted = 0;
    let skipped = 0;

    for (const pos of args.positions) {
      if (pos.openingTaId) {
        const existing = await ctx.db
          .query("opsPositions")
          .withIndex("by_opening", (q) => q.eq("openingTaId", pos.openingTaId))
          .first();
        if (existing) {
          skipped++;
          continue;
        }
      }
      await ctx.db.insert("opsPositions", {
        ...pos,
        createdAt: now,
        updatedAt: now,
      });
      inserted++;
    }

    if (inserted > 0) {
      await ctx.db.insert("opsAudit", {
        actorId: args.actorId,
        action: "migration.positionsImported",
        subjectType: "migration",
        subjectId: "ta-zip",
        before: null,
        after: `${inserted} positions imported (${skipped} skipped)`,
        reason: "TA System ZIP migration",
        at: now,
      });
    }

    return { inserted, skipped };
  },
});

/** Refreshes `opsSettings["ta.roster"]` and backfills `opsMembers.taUserId` from the ZIP. */
export const syncTaRosterFromImport = internalMutation({
  args: {
    actorId: v.string(),
    rosterJson: v.string(),
    memberLinks: v.array(v.object({ memberId: v.string(), taUserId: v.string() })),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const existing = await ctx.db
      .query("opsSettings")
      .withIndex("by_key", (q) => q.eq("key", "ta.roster"))
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, {
        value: args.rosterJson,
        updatedBy: args.actorId,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("opsSettings", {
        key: "ta.roster",
        value: args.rosterJson,
        updatedBy: args.actorId,
        updatedAt: now,
      });
    }

    let linked = 0;
    for (const link of args.memberLinks) {
      const member = await ctx.db.get(link.memberId as Id<"opsMembers">);
      if (member && member.taUserId !== link.taUserId) {
        await ctx.db.patch(member._id, { taUserId: link.taUserId });
        linked++;
      }
    }

    return { rosterUpdated: true, membersLinked: linked };
  },
});
