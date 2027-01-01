import { v } from "convex/values";

import { internalMutation, internalQuery, type MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { messageChannel, taskKind, timerState } from "../schema";

/**
 * The Ops backend, in one module (15, Phase 1).
 *
 * The app reads the whole desk in a single query and writes through named
 * mutations, which is the shape the data allows: these tables are small — the
 * people, the settings, the holidays, the live clocks, the open tasks and the
 * messages waiting. Reading them together is one round trip instead of seven,
 * and it keeps the app's store a thin thing over either this or the JSON file.
 *
 * Every write records who, what, before, after and why, because the rule the
 * owner set for the screens is the same rule underneath them.
 */

const AUDIT_SHOWN = 50;

function row<T extends { _id: unknown; _creationTime: number }>(doc: T): Omit<T, "_id" | "_creationTime"> & { id: string } {
  const { _id, _creationTime, ...rest } = doc;
  return { ...rest, id: _id as string };
}

async function writeAudit(
  ctx: MutationCtx,
  entry: {
    actorId: string | null;
    action: string;
    subjectType: string;
    subjectId: string;
    before?: string | null;
    after?: string | null;
    reason?: string | null;
  },
): Promise<void> {
  await ctx.db.insert("opsAudit", {
    actorId: entry.actorId,
    action: entry.action,
    subjectType: entry.subjectType,
    subjectId: entry.subjectId,
    before: entry.before ?? null,
    after: entry.after ?? null,
    reason: entry.reason ?? null,
    at: Date.now(),
  });
}

/** Everything a screen needs, in one read. */
export const snapshot = internalQuery({
  args: {},
  handler: async (ctx) => {
    const [members, settings, templates, holidays, timers, tasks, messages, inbound, files, leads, meetings, agreements, clients, clientSets, holds, requirements, positions, talentPulse, reports, interviews, references, placements, invoices, guarantees, closeChecklists, ads, aiRuns, chat, chatThreads, calls, baseline, taCalls, outbox, events, teamNotes, vacancies, applicants, audit] =
      await Promise.all([
      ctx.db.query("opsMembers").collect(),
      ctx.db.query("opsSettings").collect(),
      ctx.db.query("opsTemplates").collect(),
      ctx.db.query("opsHolidays").collect(),
      // Finished clocks are history; the screens only ever show the live ones
      // and the ones that fired today.
      ctx.db.query("opsTimers").collect(),
      ctx.db.query("opsTasks").collect(),
      ctx.db.query("opsMessages").collect(),
      ctx.db.query("opsInbound").withIndex("by_received").order("desc").take(100),
      // The newest 200 files: the registry grows for ever, the screen does not.
      ctx.db.query("opsFiles").withIndex("by_uploaded").order("desc").take(200),
      ctx.db.query("opsLeads").withIndex("by_created").order("desc").take(300),
      ctx.db.query("opsMeetings").withIndex("by_at").order("desc").take(300),
      ctx.db.query("opsEsa").collect(),
      ctx.db.query("opsClients").withIndex("by_created").order("desc").take(300),
      ctx.db.query("opsClientSets").withIndex("by_created").order("desc").take(300),
      ctx.db.query("opsHolds").withIndex("by_created").order("desc").take(300),
      ctx.db.query("opsRequirements").withIndex("by_created").order("desc").take(300),
      ctx.db.query("opsPositions").withIndex("by_created").order("desc").take(300),
      ctx.db.query("opsTalentPulse").withIndex("by_created").order("desc").take(60),
      ctx.db.query("opsReports").withIndex("by_created").order("desc").take(26),
      ctx.db.query("opsInterviews").withIndex("by_created").order("desc").take(200),
      ctx.db.query("opsReferences").withIndex("by_created").order("desc").take(100),
      ctx.db.query("opsPlacements").withIndex("by_created").order("desc").take(200),
      ctx.db.query("opsInvoices").withIndex("by_created").order("desc").take(300),
      ctx.db.query("opsGuarantees").withIndex("by_created").order("desc").take(200),
      ctx.db.query("opsCloseChecklists").withIndex("by_created").order("desc").take(200),
      ctx.db.query("opsAds").withIndex("by_created").order("desc").take(200),
      ctx.db.query("opsAiRuns").withIndex("by_at").order("desc").take(300),
      ctx.db.query("opsChat").withIndex("by_at").order("desc").take(400),
      ctx.db.query("opsChatThreads").collect(),
      ctx.db.query("opsCalls").withIndex("by_at").order("desc").take(100),
      ctx.db.query("opsBaseline").collect(),
      ctx.db.query("opsTaCalls").withIndex("by_at").order("desc").take(100),
      ctx.db.query("opsOutbox").collect(),
      ctx.db.query("opsEvents").withIndex("by_received").order("desc").take(200),
      ctx.db.query("opsTeamNotes").withIndex("by_created").order("desc").take(100),
      ctx.db.query("opsVacancies").withIndex("by_created").order("desc").take(100),
      ctx.db.query("opsApplicants").withIndex("by_created").order("desc").take(300),
      ctx.db.query("opsAudit").withIndex("by_at").order("desc").take(AUDIT_SHOWN),
    ]);

    return {
      members: members.map(row),
      settings: settings.map((s: Doc<"opsSettings">) => ({
        key: s.key,
        value: s.value,
        updatedBy: s.updatedBy,
        updatedAt: s.updatedAt,
      })),
      templates: templates.map(row),
      holidays: holidays.map((h: Doc<"opsHolidays">) => ({ date: h.date, name: h.name })),
      timers: timers.map(row),
      tasks: tasks.map(row),
      messages: messages.map(row),
      inbound: inbound.map(row),
      files: files.map(row),
      leads: leads.map(row),
      meetings: meetings.map(row),
      agreements: agreements.map(row),
      clients: clients.map(row),
      clientSets: clientSets.map(row),
      holds: holds.map(row),
      requirements: requirements.map(row),
      positions: positions.map(row),
      talentPulse: talentPulse.map(row),
      reports: reports.map(row),
      interviews: interviews.map(row),
      references: references.map(row),
      placements: placements.map(row),
      invoices: invoices.map(row),
      guarantees: guarantees.map(row),
      closeChecklists: closeChecklists.map(row),
      ads: ads.map(row),
      aiRuns: aiRuns.map(row),
      chat: chat.map(row),
      chatThreads: chatThreads.map(row),
      calls: calls.map(row),
      baseline: baseline.map(row),
      taCalls: taCalls.map(row),
      outbox: outbox.map(row),
      events: events.map(row),
      teamNotes: teamNotes.map(row),
      vacancies: vacancies.map(row),
      applicants: applicants.map(row),
      audit: audit.map(row),
    };
  },
});

/** True once the settings are in. Used to decide whether to seed. */
export const isSeeded = internalQuery({
  args: {},
  handler: async (ctx) => {
    const one = await ctx.db.query("opsSettings").first();
    return one !== null;
  },
});

/**
 * First run only: the people, the settings, the holidays. It refuses to run
 * twice, so it can never quietly overwrite a desk that is already working.
 */
export const seed = internalMutation({
  args: {
    members: v.array(
      v.object({
        name: v.string(),
        email: v.string(),
        role: v.union(
          v.literal("ops_owner"),
          v.literal("ops_lead"),
          v.literal("admin"),
          v.literal("accounts"),
          v.literal("director_ops"),
          v.literal("marketing"),
          v.literal("director_ro"),
          v.literal("ta_lead_ro"),
        ),
        active: v.boolean(),
        taUserId: v.union(v.string(), v.null()),
      }),
    ),
    settings: v.array(v.object({ key: v.string(), value: v.union(v.string(), v.number(), v.boolean()) })),
    holidays: v.array(v.object({ date: v.string(), name: v.string() })),
    templates: v.array(
      v.object({
        key: v.string(),
        channel: messageChannel,
        name: v.string(),
        subject: v.string(),
        body: v.string(),
        approvedForAuto: v.boolean(),
      }),
    ),
    timers: v.array(
      v.object({
        kind: v.string(),
        subjectType: v.string(),
        subjectId: v.string(),
        startsAt: v.number(),
        dueAt: v.number(),
        warnAt: v.union(v.number(), v.null()),
        state: timerState,
        firedAt: v.union(v.number(), v.null()),
        ownerRole: v.string(),
        payload: v.record(v.string(), v.string()),
      }),
    ),
    tasks: v.array(
      v.object({
        kind: taskKind,
        title: v.string(),
        body: v.string(),
        ownerRole: v.string(),
        dueAt: v.number(),
        subjectType: v.union(v.string(), v.null()),
        subjectId: v.union(v.string(), v.null()),
        createdAt: v.number(),
      }),
    ),
    messages: v.array(
      v.object({
        channel: messageChannel,
        to: v.array(v.string()),
        subject: v.string(),
        body: v.string(),
        templateKey: v.union(v.string(), v.null()),
        subjectType: v.union(v.string(), v.null()),
        subjectId: v.union(v.string(), v.null()),
        createdAt: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const already = await ctx.db.query("opsSettings").first();
    if (already) return { seeded: false, reason: "This desk already has its settings." };

    // Members first: the sample clocks and tasks belong to a role, and the
    // real member id only exists once they are in.
    const idByRole = new Map<string, string>();
    for (const member of args.members) {
      const id = await ctx.db.insert("opsMembers", member);
      if (!idByRole.has(member.role)) idByRole.set(member.role, id as string);
    }
    const owner = (role: string) => idByRole.get(role) ?? idByRole.get("ops_owner") ?? "";

    for (const setting of args.settings) {
      await ctx.db.insert("opsSettings", { ...setting, updatedBy: null, updatedAt: null });
    }
    for (const holiday of args.holidays) await ctx.db.insert("opsHolidays", holiday);
    for (const timer of args.timers) {
      await ctx.db.insert("opsTimers", {
        kind: timer.kind,
        subjectType: timer.subjectType,
        subjectId: timer.subjectId,
        startsAt: timer.startsAt,
        dueAt: timer.dueAt,
        warnAt: timer.warnAt,
        state: timer.state,
        firedAt: timer.firedAt,
        ownerId: owner(timer.ownerRole),
        payload: timer.payload,
      });
    }
    for (const task of args.tasks) {
      await ctx.db.insert("opsTasks", {
        kind: task.kind,
        title: task.title,
        body: task.body,
        assigneeId: owner(task.ownerRole),
        dueAt: task.dueAt,
        state: "open",
        subjectType: task.subjectType,
        subjectId: task.subjectId,
        link: null,
        outcome: null,
        doneBy: null,
        doneAt: null,
        createdAt: task.createdAt,
      });
    }
    for (const template of args.templates) {
      await ctx.db.insert("opsTemplates", { ...template, updatedBy: null, updatedAt: null });
    }
    for (const message of args.messages) {
      await ctx.db.insert("opsMessages", {
        channel: message.channel,
        to: message.to,
        subject: message.subject,
        body: message.body,
        templateKey: message.templateKey,
        state: "draft",
        subjectType: message.subjectType,
        subjectId: message.subjectId,
        approvedBy: null,
        approvedAt: null,
        sentAt: null,
        providerMessageId: null,
        note: null,
        attachmentFileIds: [],
        createdAt: message.createdAt,
      });
    }
    await writeAudit(ctx, { actorId: null, action: "desk.seeded", subjectType: "desk", subjectId: "desk" });
    return { seeded: true, reason: null };
  },
});

/**
 * Records a file already written to R2 (15, Phase 1 step 23).
 *
 * The row comes second, after the bytes, so a link in the registry always
 * leads somewhere.
 */
export const addFile = internalMutation({
  args: {
    kind: v.string(),
    key: v.string(),
    name: v.string(),
    size: v.number(),
    mime: v.string(),
    sha256: v.string(),
    subjectType: v.union(v.string(), v.null()),
    subjectId: v.union(v.string(), v.null()),
    madeFrom: v.union(v.string(), v.null()),
    uploadedBy: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const uploadedAt = Date.now();
    const id = await ctx.db.insert("opsFiles", { ...args, uploadedAt });
    await writeAudit(ctx, {
      actorId: args.uploadedBy,
      action: args.madeFrom ? "file.converted" : "file.kept",
      subjectType: "file",
      subjectId: id as string,
      after: args.kind + " · " + args.name,
    });
    return { ...args, id: id as string, uploadedAt };
  },
});

/** A meeting with a client (15, Phase 2 step 7). */
export const addMeeting = internalMutation({
  args: {
    // 26 Nov: the Nov 25 ops meeting: the position, JD and salary scale talked about.
    positionId: v.optional(v.string()),
    jd: v.optional(v.string()),
    salaryScale: v.optional(v.string()),
    leadId: v.string(),
    kind: v.string(),
    at: v.number(),
    state: v.string(),
    taLeadId: v.string(),
    rebookCount: v.number(),
    brief: v.string(),
    role: v.string(),
    packageSaid: v.string(),
    reason: v.union(v.string(), v.null()),
    bookedBy: v.string(),
    heldAt: v.union(v.number(), v.null()),
    alsoRequirement: v.optional(v.boolean()),
    lengthMin: v.optional(v.number()),
    organiserId: v.optional(v.string()),
    attendees: v.optional(v.array(v.object({ name: v.string(), email: v.string() }))),
    joinUrl: v.optional(v.union(v.string(), v.null())),
    graphEventId: v.optional(v.union(v.string(), v.null())),
    teamsProblem: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsMeetings", { ...args, createdAt: now, updatedAt: now });
    await writeAudit(ctx, {
      actorId: args.bookedBy,
      action: "meeting.booked",
      subjectType: "meeting",
      subjectId: id as string,
      after: new Date(args.at).toISOString().slice(0, 16),
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

export const patchMeeting = internalMutation({
  args: {
    meetingId: v.string(),
    patch: v.any(),
    by: v.string(),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const meeting = await ctx.db.get(args.meetingId as Id<"opsMeetings">);
    if (!meeting) return { ok: false };
    await ctx.db.patch(meeting._id, { ...args.patch, updatedAt: Date.now() });
    const after = await ctx.db.get(meeting._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "meeting",
      subjectId: meeting._id as string,
      before: meeting.state,
      after: after?.state ?? null,
      reason: args.reason,
    });
    return { ok: true };
  },
});

/** The client agreement (15, Phase 2 step 9). */
export const addAgreement = internalMutation({
  args: {
    // 26 Nov: the Nov 25 ops meeting: absent = final.
    mode: v.optional(v.union(v.literal("draft"), v.literal("final"))),
    leadId: v.string(),
    clientTaId: v.union(v.string(), v.null()),
    state: v.string(),
    version: v.number(),
    fields: v.any(),
    draftFileId: v.union(v.string(), v.null()),
    sentAt: v.union(v.number(), v.null()),
    sentMessageId: v.union(v.string(), v.null()),
    chaseStep: v.number(),
    expiresAt: v.union(v.number(), v.null()),
    signedAt: v.union(v.number(), v.null()),
    signedFileId: v.union(v.string(), v.null()),
    countersignedAt: v.union(v.number(), v.null()),
    countersignedFileId: v.union(v.string(), v.null()),
    reason: v.union(v.string(), v.null()),
    ownerId: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsEsa", { ...args, createdAt: now, updatedAt: now });
    await writeAudit(ctx, {
      actorId: args.ownerId,
      action: "esa.started",
      subjectType: "esa",
      subjectId: id as string,
      after: "version " + String(args.version),
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

/** A company we work for (15, Phase 2 step 19). */
export const addClient = internalMutation({
  args: {
    // 26 Nov: the Nov 25 ops meeting: local or international client.
    clientType: v.optional(v.union(v.literal("local"), v.literal("international"))),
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
    countries: v.optional(v.array(v.string())),
    contacts: v.optional(
      v.array(v.object({ name: v.string(), email: v.string(), phone: v.string(), role: v.string(), designation: v.optional(v.string()), linkedinUrl: v.optional(v.string()) })),
    ),
    notes: v.string(),
    reason: v.union(v.string(), v.null()),
    ownerId: v.string(),
    shortCodes: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsClients", { ...args, createdAt: now, updatedAt: now });
    await writeAudit(ctx, {
      actorId: args.ownerId,
      action: "client.created",
      subjectType: "client",
      subjectId: id as string,
      after: args.name + " · " + args.stage,
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

/** Delete a client, its positions, and every record hanging off them. */
export const deleteClient = internalMutation({
  args: { clientId: v.string(), actorId: v.string() },
  handler: async (ctx, args) => {
    const clients = await ctx.db.query("opsClients").collect();
    const client = clients.find((c) => (c._id as string) === args.clientId);
    if (!client) return { ok: false };

    const [
      positions,
      agreements,
      meetings,
      requirements,
      clientSets,
      holds,
      interviews,
      references,
      placements,
      invoices,
      guarantees,
      closeChecklists,
      ads,
      timers,
      tasks,
      messages,
      inbound,
      files,
      calls,
      outbox,
      aiRuns,
    ] = await Promise.all([
      ctx.db.query("opsPositions").collect(),
      ctx.db.query("opsEsa").collect(),
      ctx.db.query("opsMeetings").collect(),
      ctx.db.query("opsRequirements").collect(),
      ctx.db.query("opsClientSets").collect(),
      ctx.db.query("opsHolds").collect(),
      ctx.db.query("opsInterviews").collect(),
      ctx.db.query("opsReferences").collect(),
      ctx.db.query("opsPlacements").collect(),
      ctx.db.query("opsInvoices").collect(),
      ctx.db.query("opsGuarantees").collect(),
      ctx.db.query("opsCloseChecklists").collect(),
      ctx.db.query("opsAds").collect(),
      ctx.db.query("opsTimers").collect(),
      ctx.db.query("opsTasks").collect(),
      ctx.db.query("opsMessages").collect(),
      ctx.db.query("opsInbound").collect(),
      ctx.db.query("opsFiles").collect(),
      ctx.db.query("opsCalls").collect(),
      ctx.db.query("opsOutbox").collect(),
      ctx.db.query("opsAiRuns").collect(),
    ]);

    const clientPositions = positions.filter((p) => p.clientId === args.clientId);
    const positionIds = new Set(clientPositions.map((p) => p._id as string));
    const openingTaIds = new Set(clientPositions.map((p) => p.openingTaId).filter((id): id is string => !!id));

    const leadIds = new Set<string>();
    if (client.leadId && !clients.some((c) => (c._id as string) !== args.clientId && c.leadId === client.leadId)) {
      leadIds.add(client.leadId);
    }

    const esaIds = new Set(agreements.filter((a) => leadIds.has(a.leadId)).map((a) => a._id as string));
    const meetingIds = new Set(
      meetings
        .filter((m) => leadIds.has(m.leadId) || (m.positionId ? positionIds.has(m.positionId) : false))
        .map((m) => m._id as string),
    );
    const requirementIds = new Set(
      requirements.filter((r) => r.clientId === args.clientId || leadIds.has(r.leadId)).map((r) => r._id as string),
    );
    for (const p of clientPositions) if (p.requirementId) requirementIds.add(p.requirementId);

    const setIds = new Set(
      clientSets.filter((s) => s.clientId === args.clientId || openingTaIds.has(s.openingTaId)).map((s) => s._id as string),
    );
    const holdIds = new Set(
      holds
        .filter((h) => h.clientId === args.clientId || openingTaIds.has(h.openingTaId) || (h.setId ? setIds.has(h.setId) : false))
        .map((h) => h._id as string),
    );
    const interviewIds = new Set(
      interviews
        .filter((i) => i.clientId === args.clientId || (i.positionId ? positionIds.has(i.positionId) : false) || openingTaIds.has(i.openingTaId))
        .map((i) => i._id as string),
    );
    const referenceIds = new Set(
      references.filter((r) => openingTaIds.has(r.openingTaId)).map((r) => r._id as string),
    );
    const placementIds = new Set(
      placements
        .filter((p) => p.clientId === args.clientId || (p.positionId ? positionIds.has(p.positionId) : false) || openingTaIds.has(p.openingTaId))
        .map((p) => p._id as string),
    );
    const invoiceIds = new Set(
      invoices
        .filter(
          (i) =>
            i.clientId === args.clientId ||
            (i.placementId ? placementIds.has(i.placementId) : false) ||
            (i.setId ? setIds.has(i.setId) : false),
        )
        .map((i) => i._id as string),
    );
    const guaranteeIds = new Set(
      guarantees.filter((g) => g.clientId === args.clientId || placementIds.has(g.placementId)).map((g) => g._id as string),
    );
    const checklistIds = new Set(
      closeChecklists
        .filter((c) => c.clientId === args.clientId || (c.positionId ? positionIds.has(c.positionId) : false) || openingTaIds.has(c.openingTaId))
        .map((c) => c._id as string),
    );
    const adIds = new Set(
      ads
        .filter((a) => a.clientId === args.clientId || (a.positionId ? positionIds.has(a.positionId) : false) || openingTaIds.has(a.openingTaId))
        .map((a) => a._id as string),
    );

    const allSubjectIds = new Set<string>([
      args.clientId,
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

    const toDelete: Array<Id<any>> = [client._id];
    for (const p of clientPositions) toDelete.push(p._id);
    for (const lid of leadIds) toDelete.push(lid as Id<"opsLeads">);
    for (const a of agreements) if (esaIds.has(a._id as string)) toDelete.push(a._id);
    for (const m of meetings) if (meetingIds.has(m._id as string)) toDelete.push(m._id);
    for (const r of requirements) if (requirementIds.has(r._id as string)) toDelete.push(r._id);
    for (const s of clientSets) if (setIds.has(s._id as string)) toDelete.push(s._id);
    for (const h of holds) if (holdIds.has(h._id as string)) toDelete.push(h._id);
    for (const i of interviews) if (interviewIds.has(i._id as string)) toDelete.push(i._id);
    for (const r of references) if (referenceIds.has(r._id as string)) toDelete.push(r._id);
    for (const p of placements) if (placementIds.has(p._id as string)) toDelete.push(p._id);
    for (const i of invoices) if (invoiceIds.has(i._id as string)) toDelete.push(i._id);
    for (const g of guarantees) if (guaranteeIds.has(g._id as string)) toDelete.push(g._id);
    for (const c of closeChecklists) if (checklistIds.has(c._id as string)) toDelete.push(c._id);
    for (const a of ads) if (adIds.has(a._id as string)) toDelete.push(a._id);

    for (const t of timers) if (allSubjectIds.has(t.subjectId)) toDelete.push(t._id);
    for (const t of tasks) if (t.subjectId && allSubjectIds.has(t.subjectId)) toDelete.push(t._id);
    for (const m of messages) if (m.subjectId && allSubjectIds.has(m.subjectId)) toDelete.push(m._id);
    for (const i of inbound) if (i.clientId === args.clientId || (i.subjectId && allSubjectIds.has(i.subjectId))) toDelete.push(i._id);
    for (const f of files) if (f.subjectId && allSubjectIds.has(f.subjectId)) toDelete.push(f._id);
    for (const c of calls) if (c.subjectId && allSubjectIds.has(c.subjectId)) toDelete.push(c._id);
    for (const o of outbox) if (o.subjectId && allSubjectIds.has(o.subjectId)) toDelete.push(o._id);
    for (const r of aiRuns) if (r.subjectId && allSubjectIds.has(r.subjectId)) toDelete.push(r._id);

    await Promise.all(toDelete.map((id) => ctx.db.delete(id)));
    await writeAudit(ctx, {
      actorId: args.actorId,
      action: "client.deleted",
      subjectType: "client",
      subjectId: args.clientId,
      before: client.name,
    });
    return { ok: true, name: client.name };
  },
});

/** One round of CVs for a client (15, Phase 4 step 2). */
export const addClientSet = internalMutation({
  args: {
    taRoundId: v.string(),
    openingTaId: v.string(),
    setNumber: v.number(),
    clientId: v.union(v.string(), v.null()),
    clientTaId: v.string(),
    name: v.string(),
    role: v.string(),
    state: v.string(),
    candidates: v.any(),
    dueAt: v.union(v.number(), v.null()),
    sentAt: v.union(v.number(), v.null()),
    sentMessageId: v.union(v.string(), v.null()),
    sentTo: v.array(v.string()),
    receivedAt: v.union(v.number(), v.null()),
    reason: v.union(v.string(), v.null()),
    ownerId: v.string(),
    // 16 Dec: where a set read from the mail came from. Same as the schema.
    sourceMailId: v.optional(v.union(v.string(), v.null())),
    setVersion: v.optional(v.number()),
    sentByTa: v.optional(v.union(v.string(), v.null())),
    approvedByMail: v.optional(v.union(v.string(), v.null())),
    approvedAtMail: v.optional(v.union(v.number(), v.null())),
    approvalStatus: v.optional(v.union(v.literal("approved"), v.literal("partial_pending"), v.literal("waiting"), v.literal("not_approved"))),
    mailWarnings: v.optional(v.array(v.string())),
    trackerRow: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsClientSets", { ...args, createdAt: now, updatedAt: now });
    await writeAudit(ctx, {
      actorId: null,
      action: "clientSet.ready",
      subjectType: "clientSet",
      subjectId: id as string,
      after: args.name,
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

/** A position held because the client went quiet (15, Phase 4 step 12). */
export const addHold = internalMutation({
  args: {
    openingTaId: v.string(),
    setId: v.union(v.string(), v.null()),
    clientId: v.union(v.string(), v.null()),
    state: v.string(),
    reason: v.string(),
    liftedReason: v.union(v.string(), v.null()),
    noticeMessageId: v.union(v.string(), v.null()),
    proposedAt: v.number(),
    heldAt: v.union(v.number(), v.null()),
    liftedAt: v.union(v.number(), v.null()),
    reviewAt: v.union(v.number(), v.null()),
    ownerId: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsHolds", { ...args, createdAt: now, updatedAt: now });
    await writeAudit(ctx, {
      actorId: null,
      action: "hold.proposed",
      subjectType: "hold",
      subjectId: id as string,
      after: args.openingTaId,
      reason: args.reason,
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

/** What the client said they want (15, Phase 3 step 3). */
export const addRequirement = internalMutation({
  args: {
    leadId: v.string(),
    clientId: v.union(v.string(), v.null()),
    clientTaId: v.string(),
    meetingId: v.union(v.string(), v.null()),
    version: v.number(),
    fields: v.any(),
    practical: v.boolean(),
    reason: v.union(v.string(), v.null()),
    inviteBackAt: v.union(v.number(), v.null()),
    openedAt: v.union(v.number(), v.null()),
    ownerId: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsRequirements", { ...args, createdAt: now, updatedAt: now });
    await writeAudit(ctx, {
      actorId: args.ownerId,
      action: "requirement.saved",
      subjectType: "requirement",
      subjectId: id as string,
      after: "version " + String(args.version),
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

export const patchRequirement = internalMutation({
  args: {
    requirementId: v.string(),
    patch: v.any(),
    by: v.union(v.string(), v.null()),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const found = await ctx.db.get(args.requirementId as Id<"opsRequirements">);
    if (!found) return { ok: false };
    await ctx.db.patch(found._id, { ...args.patch, updatedAt: Date.now() });
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "requirement",
      subjectId: found._id as string,
      reason: args.reason,
    });
    return { ok: true };
  },
});

/** Our side of an opening in the TA System (15, Phase 3 step 6). */
export const addPosition = internalMutation({
  args: {
    // 26 Nov: the Nov 25 ops meeting: main and backup ops per position, a priority, and the salary the client named.
    backupOwnerId: v.optional(v.string()),
    // 1 Dec: a position may have several backups; the field above stays the first of them.
    backupOwnerIds: v.optional(v.array(v.string())),
    priority: v.optional(v.union(v.literal("P1"), v.literal("P2"), v.literal("P3"), v.literal("P4"), v.literal("P5"))),
    salaryMonthly: v.optional(v.number()),
    salaryCurrency: v.optional(v.string()),
    // 30 Nov: rows carried over from the old capacity planner (Mongo): where each came from, so a second run adds nothing, and its remarks.
    sourceRef: v.optional(v.string()),
    importNote: v.optional(v.string()),
    requirementId: v.union(v.string(), v.null()),
    clientId: v.union(v.string(), v.null()),
    clientTaId: v.string(),
    openingTaId: v.union(v.string(), v.null()),
    title: v.string(),
    stage: v.string(),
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
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsPositions", { ...args, createdAt: now, updatedAt: now });
    await writeAudit(ctx, {
      actorId: args.ownerId,
      action: "position.handedOver",
      subjectType: "position",
      subjectId: id as string,
      after: args.title,
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

/** An ops person (15, Phase 8 step 11). */
export const addMember = internalMutation({
  args: {
    name: v.string(),
    email: v.string(),
    role: v.union(
      v.literal("ops_owner"),
      v.literal("ops_lead"),
      v.literal("admin"),
      v.literal("accounts"),
      v.literal("director_ops"),
      v.literal("marketing"),
      v.literal("director_ro"),
      v.literal("ta_lead_ro"),
    ),
    active: v.boolean(),
    taUserId: v.union(v.string(), v.null()),
    color: v.optional(v.union(v.string(), v.null())),
    by: v.string(),
  },
  handler: async (ctx, args) => {
    const { by, ...member } = args;
    const id = await ctx.db.insert("opsMembers", member);
    await writeAudit(ctx, {
      actorId: by,
      action: "member.added",
      subjectType: "member",
      subjectId: id as string,
      after: member.name + ", " + member.role,
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

/** Update a member's name, role, or active status (20 Nov, Account & help people management). */
export const patchMember = internalMutation({
  args: {
    memberId: v.string(),
    patch: v.any(),
    by: v.string(),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const found = await ctx.db.get(args.memberId as Id<"opsMembers">);
    if (!found) return { ok: false };
    await ctx.db.patch(found._id, args.patch);
    const after = await ctx.db.get(found._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "member",
      subjectId: found._id as string,
      before: `${found.role}, active=${found.active}`,
      after: after ? `${after.role}, active=${after.active}` : null,
      reason: args.reason,
    });
    return { ok: true };
  },
});

/** One run of the AI layer (15, Phase 9 step 1). */
export const addChatRow = internalMutation({
  args: {
    memberId: v.string(),
    who: v.string(),
    text: v.string(),
    buttons: v.array(v.object({ label: v.string(), action: v.string(), fields: v.record(v.string(), v.string()), shows: v.array(v.object({ label: v.string(), value: v.string(), href: v.string(), field: v.string() })) })),
    state: v.string(),
    actionName: v.union(v.string(), v.null()),
    runId: v.union(v.string(), v.null()),
    at: v.number(),
    thread: v.optional(v.string()),
    ui: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("opsChat", args);
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

export const addChatThread = internalMutation({
  args: { memberId: v.string(), name: v.string(), at: v.number() },
  handler: async (ctx, args) => {
    const written = await ctx.db.get(await ctx.db.insert("opsChatThreads", args));
    return written ? row(written) : null;
  },
});

export const renameChatThread = internalMutation({
  args: { threadId: v.string(), name: v.string() },
  handler: async (ctx, { threadId, name }) => {
    const found = await ctx.db.get(threadId as Id<"opsChatThreads">);
    if (found) await ctx.db.patch(found._id, { name });
  },
});

/** The chat and every line of it; "" is the rows from before chats had names. */
export const deleteChatThread = internalMutation({
  args: { memberId: v.string(), threadId: v.string() },
  handler: async (ctx, { memberId, threadId }) => {
    if (threadId) {
      const found = await ctx.db.get(threadId as Id<"opsChatThreads">);
      if (found && found.memberId === memberId) await ctx.db.delete(found._id);
    }
    const rows = await ctx.db.query("opsChat").withIndex("by_member", (q) => q.eq("memberId", memberId)).collect();
    for (const r of rows) if ((r.thread ?? "") === threadId) await ctx.db.delete(r._id);
  },
});

export const updateChatRow = internalMutation({
  args: {
    rowId: v.string(),
    state: v.optional(v.string()),
    text: v.optional(v.string()),
    actionName: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, args) => {
    const { rowId, ...patch } = args;
    const found = await ctx.db.get(rowId as Id<"opsChat">);
    if (!found) return;
    const clean: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(patch)) if (val !== undefined) clean[k] = val;
    await ctx.db.patch(found._id, clean);
  },
});

export const addAiRun = internalMutation({
  args: {
    task: v.string(),
    provider: v.string(),
    model: v.union(v.string(), v.null()),
    read: v.array(v.string()),
    proposed: v.any(),
    outcome: v.union(v.string(), v.null()),
    kept: v.any(),
    ok: v.boolean(),
    because: v.union(v.string(), v.null()),
    tokensIn: v.number(),
    tokensOut: v.number(),
    cost: v.number(),
    ms: v.number(),
    subjectType: v.union(v.string(), v.null()),
    subjectId: v.union(v.string(), v.null()),
    by: v.string(),
    at: v.number(),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("opsAiRuns", args);
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

export const recordAiOutcome = internalMutation({
  args: { runId: v.string(), outcome: v.string(), kept: v.any(), by: v.string() },
  handler: async (ctx, args) => {
    const found = await ctx.db.get(args.runId as Id<"opsAiRuns">);
    if (!found) return { ok: false };
    await ctx.db.patch(found._id, { outcome: args.outcome, kept: args.kept });
    await writeAudit(ctx, {
      actorId: args.by,
      action: "ai." + args.outcome,
      subjectType: found.subjectType ?? "ai",
      subjectId: (found.subjectId ?? found._id) as string,
      before: found.task,
      after: args.outcome,
      reason: found.model,
    });
    return { ok: true };
  },
});

/** One paid advert (15, Phase 3 step 12). */
export const addAd = internalMutation({
  args: {
    channel: v.string(),
    openingTaId: v.string(),
    positionId: v.union(v.string(), v.null()),
    clientId: v.union(v.string(), v.null()),
    title: v.string(),
    state: v.string(),
    kind: v.string(),
    cost: v.union(v.number(), v.null()),
    flyerFileId: v.union(v.string(), v.null()),
    applyAlias: v.union(v.string(), v.null()),
    orderMessageId: v.union(v.string(), v.null()),
    requestedAt: v.number(),
    orderedAt: v.union(v.number(), v.null()),
    liveAt: v.union(v.number(), v.null()),
    closesAt: v.union(v.number(), v.null()),
    closedAt: v.union(v.number(), v.null()),
    cvCount: v.union(v.number(), v.null()),
    reason: v.union(v.string(), v.null()),
    ownerId: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsAds", { ...args, createdAt: now, updatedAt: now });
    await writeAudit(ctx, {
      actorId: args.ownerId,
      action: "ad.requested",
      subjectType: "ad",
      subjectId: id as string,
      after: args.channel + ", " + args.title,
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

export const patchAd = internalMutation({
  args: {
    adId: v.string(),
    patch: v.any(),
    by: v.union(v.string(), v.null()),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const found = await ctx.db.get(args.adId as Id<"opsAds">);
    if (!found) return { ok: false };
    await ctx.db.patch(found._id, { ...args.patch, updatedAt: Date.now() });
    const after = await ctx.db.get(found._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "ad",
      subjectId: found._id as string,
      before: found.state,
      after: after?.state ?? null,
      reason: args.reason,
    });
    return { ok: true };
  },
});

/** One guarantee (15, Phase 7 step 2). */
export const addGuarantee = internalMutation({
  args: {
    placementId: v.string(),
    openingTaId: v.string(),
    clientId: v.union(v.string(), v.null()),
    candidateName: v.string(),
    state: v.string(),
    startsAt: v.number(),
    endsAt: v.number(),
    feePaidAt: v.union(v.number(), v.null()),
    leftAt: v.union(v.number(), v.null()),
    reason: v.union(v.string(), v.null()),
    deadlineAt: v.union(v.number(), v.null()),
    replacedByPlacementId: v.union(v.string(), v.null()),
    refundPct: v.union(v.number(), v.null()),
    refundAmount: v.union(v.number(), v.null()),
    decidedBy: v.union(v.string(), v.null()),
    decidedAt: v.union(v.number(), v.null()),
    ownerId: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsGuarantees", { ...args, createdAt: now, updatedAt: now });
    await writeAudit(ctx, {
      actorId: args.ownerId,
      action: "guarantee.started",
      subjectType: "guarantee",
      subjectId: id as string,
      after: args.candidateName,
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

export const patchGuarantee = internalMutation({
  args: {
    guaranteeId: v.string(),
    patch: v.any(),
    by: v.union(v.string(), v.null()),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const found = await ctx.db.get(args.guaranteeId as Id<"opsGuarantees">);
    if (!found) return { ok: false };
    await ctx.db.patch(found._id, { ...args.patch, updatedAt: Date.now() });
    const after = await ctx.db.get(found._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "guarantee",
      subjectId: found._id as string,
      before: found.state,
      after: after?.state ?? null,
      reason: args.reason,
    });
    return { ok: true };
  },
});

/** The close checklist (15, Phase 7 step 11). */
export const addChecklist = internalMutation({
  args: {
    openingTaId: v.string(),
    positionId: v.union(v.string(), v.null()),
    clientId: v.union(v.string(), v.null()),
    trigger: v.string(),
    items: v.any(),
    completedAt: v.union(v.number(), v.null()),
    ownerId: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsCloseChecklists", { ...args, createdAt: now, updatedAt: now });
    await writeAudit(ctx, {
      actorId: args.ownerId,
      action: "close.opened",
      subjectType: "close",
      subjectId: id as string,
      after: args.trigger,
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

export const patchChecklist = internalMutation({
  args: {
    checklistId: v.string(),
    patch: v.any(),
    by: v.union(v.string(), v.null()),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const found = await ctx.db.get(args.checklistId as Id<"opsCloseChecklists">);
    if (!found) return { ok: false };
    await ctx.db.patch(found._id, { ...args.patch, updatedAt: Date.now() });
    const after = await ctx.db.get(found._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "close",
      subjectId: found._id as string,
      before: found.completedAt ? "closed" : "open",
      after: after?.completedAt ? "closed" : "open",
      reason: args.reason,
    });
    return { ok: true };
  },
});

/** A placement taken from TA (15, Phase 6 step 3). */
export const addPlacement = internalMutation({
  args: {
    // 26 Nov: the Nov 25 ops meeting: expat fee, payment days, nationality (from the CV, then confirmed), payment details, testimonials.
    expatFeeMonths: v.optional(v.number()),
    paymentDays: v.optional(v.number()),
    nationality: v.optional(v.string()),
    nationalityFromCv: v.optional(v.string()),
    nationalityConfirmedBy: v.optional(v.string()),
    nationalityConfirmedAt: v.optional(v.number()),
    paymentDetails: v.optional(v.object({ offeredSalary: v.number(), receivedAt: v.number(), by: v.string(), note: v.optional(v.string()) })),
    testimonial: v.optional(v.object({ candidate: v.union(v.literal("pending"), v.literal("done")), client: v.union(v.literal("pending"), v.literal("done")), channel: v.optional(v.string()), doneAt: v.optional(v.number()), by: v.optional(v.string()), candidateChannel: v.optional(v.string()), candidateDoneAt: v.optional(v.number()), candidateBy: v.optional(v.string()), clientChannel: v.optional(v.string()), clientDoneAt: v.optional(v.number()), clientBy: v.optional(v.string()) })),
    placementTaId: v.string(),
    applicationTaId: v.string(),
    openingTaId: v.string(),
    positionId: v.union(v.string(), v.null()),
    clientId: v.union(v.string(), v.null()),
    candidateName: v.string(),
    state: v.string(),
    monthlySalary: v.union(v.number(), v.null()),
    basicSalary: v.union(v.number(), v.null()),
    allowances: v.number(),
    package: v.string(),
    currency: v.string(),
    offerLetterFileRef: v.union(v.string(), v.null()),
    joinDate: v.union(v.number(), v.null()),
    joinedAt: v.union(v.number(), v.null()),
    dojHistory: v.any(),
    feeMonths: v.number(),
    feeBasis: v.string(),
    isReplacementOf: v.union(v.string(), v.null()),
    invoiceId: v.union(v.string(), v.null()),
    reason: v.union(v.string(), v.null()),
    noShowChoice: v.union(v.string(), v.null()),
    ownerId: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsPlacements", { ...args, createdAt: now, updatedAt: now });
    await writeAudit(ctx, {
      actorId: args.ownerId,
      action: "placement.taken",
      subjectType: "placement",
      subjectId: id as string,
      after: args.candidateName,
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

export const patchPlacement = internalMutation({
  args: {
    placementId: v.string(),
    patch: v.any(),
    by: v.union(v.string(), v.null()),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const found = await ctx.db.get(args.placementId as Id<"opsPlacements">);
    if (!found) return { ok: false };
    await ctx.db.patch(found._id, { ...args.patch, updatedAt: Date.now() });
    const after = await ctx.db.get(found._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "placement",
      subjectId: found._id as string,
      before: found.state,
      after: after?.state ?? null,
      reason: args.reason,
    });
    return { ok: true };
  },
});

/** One invoice (15, Phase 6 step 9). */
export const addInvoice = internalMutation({
  args: {
    // 26 Nov: the Nov 25 ops meeting: reminders sent, and when the client's details were asked for.
    remindersSent: v.optional(v.number()),
    detailsRequestedAt: v.optional(v.number()),
    number: v.string(),
    kind: v.string(),
    placementId: v.union(v.string(), v.null()),
    about: v.union(v.string(), v.null()),
    setId: v.union(v.string(), v.null()),
    againstInvoiceId: v.union(v.string(), v.null()),
    clientId: v.union(v.string(), v.null()),
    state: v.string(),
    amount: v.number(),
    currency: v.string(),
    lateCharge: v.number(),
    lateMonths: v.number(),
    disputed: v.boolean(),
    disputedReason: v.union(v.string(), v.null()),
    payments: v.any(),
    sentAt: v.union(v.number(), v.null()),
    sentMessageId: v.union(v.string(), v.null()),
    dueAt: v.union(v.number(), v.null()),
    paidAt: v.union(v.number(), v.null()),
    writtenOffAt: v.union(v.number(), v.null()),
    reason: v.union(v.string(), v.null()),
    hiredStartDate: v.optional(v.union(v.string(), v.null())),
    ownerId: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsInvoices", { ...args, createdAt: now, updatedAt: now });
    await writeAudit(ctx, {
      actorId: args.ownerId,
      action: "invoice.drafted",
      subjectType: "invoice",
      subjectId: id as string,
      after: args.number,
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

export const patchInvoice = internalMutation({
  args: {
    invoiceId: v.string(),
    patch: v.any(),
    by: v.union(v.string(), v.null()),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const found = await ctx.db.get(args.invoiceId as Id<"opsInvoices">);
    if (!found) return { ok: false };
    await ctx.db.patch(found._id, { ...args.patch, updatedAt: Date.now() });
    const after = await ctx.db.get(found._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "invoice",
      subjectId: found._id as string,
      before: found.state,
      after: after?.state ?? null,
      reason: args.reason,
    });
    return { ok: true };
  },
});

/** One interview, the client's side of it (15, Phase 5). */
export const addInterview = internalMutation({
  args: {
    applicationTaId: v.string(),
    openingTaId: v.string(),
    positionId: v.union(v.string(), v.null()),
    clientId: v.union(v.string(), v.null()),
    candidateName: v.string(),
    scheduler: v.string(),
    state: v.string(),
    round: v.number(),
    slots: v.array(v.number()),
    slotLoops: v.number(),
    at: v.union(v.number(), v.null()),
    format: v.string(),
    interviewers: v.array(v.string()),
    whereOrLink: v.string(),
    interviewTaId: v.union(v.string(), v.null()),
    inviteMessageId: v.union(v.string(), v.null()),
    calendarEventId: v.optional(v.union(v.string(), v.null())),
    calendarOrganiser: v.optional(v.union(v.string(), v.null())),
    calendarLengthMin: v.optional(v.union(v.number(), v.null())),
    bookedAt: v.optional(v.union(v.number(), v.null())),
    bookedBy: v.optional(v.union(v.string(), v.null())),
    attendedAt: v.union(v.number(), v.null()),
    decision: v.union(v.string(), v.null()),
    decisionReason: v.union(v.string(), v.null()),
    decidedAt: v.union(v.number(), v.null()),
    candidateFeedback: v.union(v.string(), v.null()),
    reason: v.union(v.string(), v.null()),
    ownerId: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsInterviews", { ...args, createdAt: now, updatedAt: now });
    await writeAudit(ctx, {
      actorId: args.ownerId,
      action: "interview.started",
      subjectType: "interview",
      subjectId: id as string,
      after: args.candidateName + ", round " + args.round,
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

export const patchInterview = internalMutation({
  args: {
    interviewId: v.string(),
    patch: v.any(),
    by: v.union(v.string(), v.null()),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const found = await ctx.db.get(args.interviewId as Id<"opsInterviews">);
    if (!found) return { ok: false };
    await ctx.db.patch(found._id, { ...args.patch, updatedAt: Date.now() });
    const after = await ctx.db.get(found._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "interview",
      subjectId: found._id as string,
      before: found.state,
      after: after?.state ?? null,
      reason: args.reason,
    });
    return { ok: true };
  },
});

/** A reference check (15, Phase 5 step 17). */
export const addReference = internalMutation({
  args: {
    applicationTaId: v.string(),
    openingTaId: v.string(),
    candidateName: v.string(),
    state: v.string(),
    report: v.union(v.string(), v.null()),
    requestedAt: v.number(),
    reportedAt: v.union(v.number(), v.null()),
    relayMessageId: v.union(v.string(), v.null()),
    decision: v.union(v.string(), v.null()),
    reason: v.union(v.string(), v.null()),
    ownerId: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsReferences", { ...args, createdAt: now, updatedAt: now });
    await writeAudit(ctx, {
      actorId: args.ownerId,
      action: "reference.requested",
      subjectType: "reference",
      subjectId: id as string,
      after: args.candidateName,
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

export const patchReference = internalMutation({
  args: {
    referenceId: v.string(),
    patch: v.any(),
    by: v.union(v.string(), v.null()),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const found = await ctx.db.get(args.referenceId as Id<"opsReferences">);
    if (!found) return { ok: false };
    await ctx.db.patch(found._id, { ...args.patch, updatedAt: Date.now() });
    const after = await ctx.db.get(found._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "reference",
      subjectId: found._id as string,
      before: found.state,
      after: after?.state ?? null,
      reason: args.reason,
    });
    return { ok: true };
  },
});

/** One weekly report (15, Phase 7 step 9). */
export const addReport = internalMutation({
  args: {
    kind: v.string(),
    weekOf: v.string(),
    state: v.string(),
    rows: v.any(),
    note: v.union(v.string(), v.null()),
    builtAt: v.number(),
    approvedBy: v.union(v.string(), v.null()),
    approvedAt: v.union(v.number(), v.null()),
    messageId: v.union(v.string(), v.null()),
    sentAt: v.union(v.number(), v.null()),
    ownerId: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsReports", { ...args, createdAt: now, updatedAt: now });
    await writeAudit(ctx, {
      actorId: args.ownerId,
      action: "report.built",
      subjectType: "report",
      subjectId: id as string,
      after: args.weekOf,
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

export const patchReport = internalMutation({
  args: {
    reportId: v.string(),
    patch: v.any(),
    by: v.union(v.string(), v.null()),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const found = await ctx.db.get(args.reportId as Id<"opsReports">);
    if (!found) return { ok: false };
    await ctx.db.patch(found._id, { ...args.patch, updatedAt: Date.now() });
    const after = await ctx.db.get(found._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "report",
      subjectId: found._id as string,
      before: found.state,
      after: after?.state ?? null,
      reason: args.reason,
    });
    return { ok: true };
  },
});

/** One week's Talent Pulse (15, Phase 3 step 14). */
export const addIssue = internalMutation({
  args: {
    weekOf: v.string(),
    state: v.string(),
    lines: v.any(),
    postedAt: v.union(v.number(), v.null()),
    postedBy: v.union(v.string(), v.null()),
    ownerId: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsTalentPulse", { ...args, createdAt: now, updatedAt: now });
    await writeAudit(ctx, {
      actorId: args.ownerId,
      action: "talentPulse.compiled",
      subjectType: "talentPulse",
      subjectId: id as string,
      after: args.weekOf,
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

export const patchIssue = internalMutation({
  args: {
    issueId: v.string(),
    patch: v.any(),
    by: v.union(v.string(), v.null()),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const found = await ctx.db.get(args.issueId as Id<"opsTalentPulse">);
    if (!found) return { ok: false };
    await ctx.db.patch(found._id, { ...args.patch, updatedAt: Date.now() });
    const after = await ctx.db.get(found._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "talentPulse",
      subjectId: found._id as string,
      before: found.state,
      after: after?.state ?? null,
      reason: args.reason,
    });
    return { ok: true };
  },
});

export const patchPosition = internalMutation({
  args: {
    positionId: v.string(),
    patch: v.any(),
    by: v.union(v.string(), v.null()),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const found = await ctx.db.get(args.positionId as Id<"opsPositions">);
    if (!found) return { ok: false };
    const patch = { ...args.patch, updatedAt: Date.now() };
    // "" clears the priority: an undefined never reaches here, and the schema allows only P1 to P5.
    if (patch.priority === "") patch.priority = undefined;
    await ctx.db.patch(found._id, patch);
    const after = await ctx.db.get(found._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "position",
      subjectId: found._id as string,
      before: found.stage,
      after: after?.stage ?? null,
      reason: args.reason,
    });
    return { ok: true };
  },
});

export const patchHold = internalMutation({
  args: {
    holdId: v.string(),
    patch: v.any(),
    by: v.union(v.string(), v.null()),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.holdId as Id<"opsHolds">);
    if (!hold) return { ok: false };
    await ctx.db.patch(hold._id, { ...args.patch, updatedAt: Date.now() });
    const after = await ctx.db.get(hold._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "hold",
      subjectId: hold._id as string,
      before: hold.state,
      after: after?.state ?? null,
      reason: args.reason,
    });
    return { ok: true };
  },
});

export const patchClientSet = internalMutation({
  args: {
    setId: v.string(),
    patch: v.any(),
    by: v.union(v.string(), v.null()),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const set = await ctx.db.get(args.setId as Id<"opsClientSets">);
    if (!set) return { ok: false };
    await ctx.db.patch(set._id, { ...args.patch, updatedAt: Date.now() });
    const after = await ctx.db.get(set._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "clientSet",
      subjectId: set._id as string,
      before: set.state,
      after: after?.state ?? null,
      reason: args.reason,
    });
    return { ok: true };
  },
});

export const patchClient = internalMutation({
  args: {
    clientId: v.string(),
    patch: v.any(),
    by: v.string(),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const client = await ctx.db.get(args.clientId as Id<"opsClients">);
    if (!client) return { ok: false };
    await ctx.db.patch(client._id, { ...args.patch, updatedAt: Date.now() });
    const after = await ctx.db.get(client._id);
    // An owner move is the one change where the stage is not the story.
    const movingOwner = typeof args.patch?.ownerId === "string";
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "client",
      subjectId: client._id as string,
      before: movingOwner ? client.ownerId : client.stage,
      after: (movingOwner ? after?.ownerId : after?.stage) ?? null,
      reason: args.reason,
    });
    return { ok: true };
  },
});

export const patchAgreement = internalMutation({
  args: {
    esaId: v.string(),
    patch: v.any(),
    by: v.string(),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const esa = await ctx.db.get(args.esaId as Id<"opsEsa">);
    if (!esa) return { ok: false };
    await ctx.db.patch(esa._id, { ...args.patch, updatedAt: Date.now() });
    const after = await ctx.db.get(esa._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "esa",
      subjectId: esa._id as string,
      before: esa.state,
      after: after?.state ?? null,
      reason: args.reason,
    });
    return { ok: true };
  },
});

/** A message written as a draft for somebody to approve. */
export const draftMessage = internalMutation({
  args: {
    channel: messageChannel,
    to: v.array(v.string()),
    cc: v.optional(v.array(v.string())),
    createdBy: v.optional(v.union(v.string(), v.null())),
    subject: v.string(),
    body: v.string(),
    htmlBody: v.optional(v.string()),
    templateKey: v.union(v.string(), v.null()),
    subjectType: v.union(v.string(), v.null()),
    subjectId: v.union(v.string(), v.null()),
    attachmentFileIds: v.optional(v.array(v.string())),
    inReplyToProviderId: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("opsMessages", {
      ...args,
      state: "draft" as const,
      approvedBy: null,
      approvedAt: null,
      sentAt: null,
      providerMessageId: null,
      note: null,
      // A caller may leave it out; the row never does (6 Nov).
      attachmentFileIds: args.attachmentFileIds ?? [],
      createdAt: Date.now(),
    });
    await writeAudit(ctx, {
      actorId: args.createdBy ?? null,
      action: "message.drafted",
      subjectType: "message",
      subjectId: id as string,
      after: args.channel + " to " + args.to.join(", "),
      reason: args.templateKey,
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

/** A new lead (15, Phase 2 step 2). */
export const addLead = internalMutation({
  args: {
    company: v.string(),
    nameKey: v.string(),
    contactName: v.string(),
    contactEmail: v.string(),
    contactPhone: v.string(),
    source: v.string(),
    industry: v.string(),
    website: v.string(),
    notes: v.string(),
    industryFlagged: v.boolean(),
    industryBecause: v.union(v.string(), v.null()),
    industryConfirmedBy: v.union(v.string(), v.null()),
    state: v.string(),
    reason: v.union(v.string(), v.null()),
    doNotInvite: v.boolean(),
    clientTaId: v.union(v.string(), v.null()),
    ownerId: v.string(),
    createdBy: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsLeads", { ...args, createdAt: now, updatedAt: now });
    await writeAudit(ctx, {
      actorId: args.createdBy,
      action: "lead.created",
      subjectType: "lead",
      subjectId: id as string,
      after: args.company + " · " + args.source,
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

/** One change to a lead, with what changed and why. */
export const patchLead = internalMutation({
  args: {
    leadId: v.string(),
    patch: v.any(),
    by: v.string(),
    what: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const lead = await ctx.db.get(args.leadId as Id<"opsLeads">);
    if (!lead) return { ok: false };
    await ctx.db.patch(lead._id, { ...args.patch, updatedAt: Date.now() });
    const after = await ctx.db.get(lead._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.what,
      subjectType: "lead",
      subjectId: lead._id as string,
      before: lead.state,
      after: after?.state ?? null,
      reason: args.reason,
    });
    return { ok: true };
  },
});

/** A call a person made (15, Phase 1 step 24). */
export const logCall = internalMutation({
  args: {
    taskId: v.union(v.string(), v.null()),
    to: v.string(),
    toName: v.string(),
    purpose: v.string(),
    spokeTo: v.string(),
    outcome: v.string(),
    subjectType: v.union(v.string(), v.null()),
    subjectId: v.union(v.string(), v.null()),
    by: v.string(),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("opsCalls", { ...args, at: Date.now() });
    await writeAudit(ctx, {
      actorId: args.by,
      action: "call.logged",
      subjectType: "call",
      subjectId: id as string,
      after: args.to,
      reason: args.outcome,
    });
    return { ok: true };
  },
});

/** A logged call corrected (3 Dec). */
export const updateCall = internalMutation({
  args: { callId: v.string(), to: v.string(), spokeTo: v.string(), outcome: v.string(), by: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.callId as Id<"opsCalls">);
    if (!row) return { ok: false };
    await ctx.db.patch(row._id, { to: args.to, spokeTo: args.spokeTo, outcome: args.outcome });
    await writeAudit(ctx, {
      actorId: args.by,
      action: "call.edited",
      subjectType: "call",
      subjectId: args.callId,
      before: row.to + " · " + row.spokeTo + " · " + row.outcome,
      after: args.to + " · " + args.spokeTo + " · " + args.outcome,
    });
    return { ok: true };
  },
});

/** A logged call deleted (3 Dec). The audit keeps what it said. */
export const removeCall = internalMutation({
  args: { callId: v.string(), by: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.callId as Id<"opsCalls">);
    if (!row) return { ok: false };
    await ctx.db.delete(row._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: "call.deleted",
      subjectType: "call",
      subjectId: args.callId,
      before: row.to + " · " + row.spokeTo + " · " + row.outcome,
    });
    return { ok: true };
  },
});

/** Days the office is shut. Skips any already on the list; returns how many were new. */
export const addHolidays = internalMutation({
  args: { days: v.array(v.object({ date: v.string(), name: v.string() })), by: v.string() },
  handler: async (ctx, args) => {
    const have = await ctx.db.query("opsHolidays").collect();
    let added = 0;
    for (const day of args.days) {
      if (have.some((h) => h.date === day.date)) continue;
      await ctx.db.insert("opsHolidays", day);
      added += 1;
    }
    if (added) {
      await writeAudit(ctx, {
        actorId: args.by,
        action: "holidays.added",
        subjectType: "holidays",
        subjectId: "list",
        after: String(added),
      });
    }
    return added;
  },
});

export const removeHoliday = internalMutation({
  args: { date: v.string(), by: v.string() },
  handler: async (ctx, args) => {
    const row = (await ctx.db.query("opsHolidays").collect()).find((h) => h.date === args.date);
    if (!row) return { ok: false };
    await ctx.db.delete(row._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: "holiday.removed",
      subjectType: "holidays",
      subjectId: args.date,
      before: args.date,
    });
    return { ok: true };
  },
});

/** Today's numbers, typed in from the archive before we change anything. */
export const addBaseline = internalMutation({
  args: {
    measure: v.string(),
    period: v.string(),
    value: v.number(),
    note: v.string(),
    by: v.string(),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("opsBaseline", { ...args, at: Date.now() });
    await writeAudit(ctx, {
      actorId: args.by,
      action: "baseline.recorded",
      subjectType: "baseline",
      subjectId: id as string,
      after: args.measure + " = " + String(args.value),
      reason: args.note || null,
    });
    return { ok: true };
  },
});

/** One call to the TA System. Not audited, and only the last hundred are kept. */
export const logTaCall = internalMutation({
  args: {
    direction: v.string(),
    path: v.string(),
    ok: v.boolean(),
    status: v.union(v.number(), v.null()),
    ms: v.number(),
    note: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("opsTaCalls", { ...args, at: Date.now() });
    const old = await ctx.db.query("opsTaCalls").withIndex("by_at").order("desc").collect();
    for (const row of old.slice(100)) await ctx.db.delete(row._id);
    return { ok: true };
  },
});

/** A write that must not reach TA any more (17 Dec: its opening was connected by a pasted id). Never one already sent. */
export const withdrawOutbox = internalMutation({
  args: { itemId: v.string(), by: v.union(v.string(), v.null()), reason: v.string() },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.itemId as Id<"opsOutbox">);
    if (!item || item.state === "sent") return { ok: false };
    await ctx.db.delete(item._id);
    await writeAudit(ctx, {
      actorId: args.by,
      action: "outbox.withdrawn",
      subjectType: "outbox",
      subjectId: item._id as string,
      before: item.path,
      after: null,
      reason: args.reason,
    });
    return { ok: true };
  },
});

/** Queues a write to the TA System. The same key twice is the same intention. */
export const queueWrite = internalMutation({
  args: {
    path: v.string(),
    body: v.any(),
    idempotencyKey: v.string(),
    subjectType: v.union(v.string(), v.null()),
    subjectId: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const already = await ctx.db
      .query("opsOutbox")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", args.idempotencyKey))
      .first();
    if (already) return row(already);
    const createdAt = Date.now();
    const id = await ctx.db.insert("opsOutbox", {
      ...args,
      state: "queued" as const,
      attempts: 0,
      lastError: null,
      nextTryAt: null,
      createdAt,
      sentAt: null,
    });
    await writeAudit(ctx, {
      actorId: null,
      action: "outbox.queued",
      subjectType: "outbox",
      subjectId: id as string,
      after: args.path,
    });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

/** The result of one attempt. A write that is only waiting is not a failure. */
export const recordOutboxTry = internalMutation({
  args: {
    itemId: v.string(),
    ok: v.boolean(),
    error: v.union(v.string(), v.null()),
    nextTryAt: v.union(v.number(), v.null()),
    state: v.union(v.literal("queued"), v.literal("failed"), v.null()),
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.itemId as Id<"opsOutbox">);
    if (!item) return { ok: false };
    const attempts = item.attempts + 1;
    const patch = args.ok
      ? { state: "sent" as const, attempts, sentAt: Date.now(), lastError: null, nextTryAt: null }
      : {
          state: args.state ?? ("queued" as const),
          attempts,
          lastError: args.error ?? "The TA System could not be reached.",
          nextTryAt: args.nextTryAt,
        };
    await ctx.db.patch(item._id, patch);
    await writeAudit(ctx, {
      actorId: null,
      action: args.ok ? "outbox.sent" : patch.state === "failed" ? "outbox.givenUp" : "outbox.waiting",
      subjectType: "outbox",
      subjectId: item._id as string,
      before: item.path,
      after: String(attempts) + " tries",
      reason: args.error,
    });
    return { ok: true };
  },
});

/** Records a TA event once. The same event twice is kept once. */
export const addEvent = internalMutation({
  args: {
    taEventId: v.string(),
    type: v.string(),
    data: v.any(),
    handledAt: v.union(v.number(), v.null()),
    attempts: v.number(),
    lastError: v.union(v.string(), v.null()),
    note: v.string(),
  },
  handler: async (ctx, args) => {
    const already = await ctx.db
      .query("opsEvents")
      .withIndex("by_taEventId", (q) => q.eq("taEventId", args.taEventId))
      .first();
    if (already) return null;
    const receivedAt = Date.now();
    const id = await ctx.db.insert("opsEvents", { ...args, receivedAt });
    const written = await ctx.db.get(id);
    return written ? row(written) : null;
  },
});

/** A setting the system keeps for itself. Not audited: it changes every pass. */
export const noteSystemSetting = internalMutation({
  args: { key: v.string(), value: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("opsSettings")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .first();
    if (existing) await ctx.db.patch(existing._id, { value: args.value, updatedAt: Date.now() });
    else await ctx.db.insert("opsSettings", { key: args.key, value: args.value, updatedBy: null, updatedAt: Date.now() });
    return { ok: true };
  },
});

/** The last scheduled clock pass. Not audited: it happens every five minutes. */
export const noteClockPass = internalMutation({
  args: { value: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("opsSettings")
      .withIndex("by_key", (q) => q.eq("key", "clock.lastPass"))
      .first();
    if (row) {
      await ctx.db.patch(row._id, { value: args.value, updatedAt: Date.now() });
    } else {
      await ctx.db.insert("opsSettings", { key: "clock.lastPass", value: args.value, updatedBy: null, updatedAt: Date.now() });
    }
    return { ok: true };
  },
});

export const setSetting = internalMutation({
  args: {
    key: v.string(),
    value: v.union(v.string(), v.number(), v.boolean()),
    by: v.string(),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("opsSettings")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .first();
    const before = row ? String(row.value) : null;
    if (row) {
      await ctx.db.patch(row._id, { value: args.value, updatedBy: args.by, updatedAt: Date.now() });
    } else {
      await ctx.db.insert("opsSettings", { key: args.key, value: args.value, updatedBy: args.by, updatedAt: Date.now() });
    }
    await writeAudit(ctx, {
      actorId: args.by,
      action: "setting.changed",
      subjectType: "setting",
      subjectId: args.key,
      before,
      after: String(args.value),
      reason: args.reason,
    });
    return { ok: true };
  },
});

export const startTimer = internalMutation({
  args: {
    kind: v.string(),
    subjectType: v.string(),
    subjectId: v.string(),
    startsAt: v.number(),
    dueAt: v.number(),
    warnAt: v.union(v.number(), v.null()),
    ownerId: v.string(),
    payload: v.record(v.string(), v.string()),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("opsTimers", { ...args, state: "running", firedAt: null });
    await writeAudit(ctx, {
      actorId: args.ownerId,
      action: "timer.started",
      subjectType: "timer",
      subjectId: id as string,
      after: args.kind,
    });
    return { id: id as string };
  },
});

export const createTask = internalMutation({
  args: {
    kind: v.union(
      v.literal("approve"),
      v.literal("call"),
      v.literal("record"),
      v.literal("decide"),
      v.literal("remind"),
      v.literal("escalation"),
      v.literal("check"),
    ),
    title: v.string(),
    body: v.string(),
    assigneeId: v.string(),
    dueAt: v.number(),
    subjectType: v.union(v.string(), v.null()),
    subjectId: v.union(v.string(), v.null()),
    link: v.union(v.string(), v.null()),
    scope: v.optional(v.literal("personal")),
    steps: v.optional(v.any()),
    workflowKind: v.optional(v.union(v.literal("schedule_interviews"), v.literal("interview_day"), v.literal("interview_feedback"))),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("opsTasks", {
      ...args,
      state: "open",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdAt: Date.now(),
    });
    await writeAudit(ctx, { actorId: null, action: "task.created", subjectType: "task", subjectId: id as string, after: args.scope === "personal" ? "Private note" : args.title });
    return { id: id as string };
  },
});

export const finishTask = internalMutation({
  args: { taskId: v.string(), by: v.string(), outcome: v.string() },
  handler: async (ctx, args) => {
    const task = await ctx.db.get(args.taskId as never);
    if (!task) return { ok: false };
    await ctx.db.patch(args.taskId as never, {
      state: "done",
      outcome: args.outcome.trim() || null,
      doneBy: args.by,
      doneAt: Date.now(),
    });
    await writeAudit(ctx, {
      actorId: args.by,
      action: "task.done",
      subjectType: "task",
      subjectId: args.taskId,
      before: "open",
      after: "done",
      reason: args.outcome.trim() || null,
    });
    return { ok: true };
  },
});

export const editMessage = internalMutation({
  args: { messageId: v.string(), subject: v.string(), body: v.string(), by: v.string() },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId as never);
    if (!message) return { ok: false };
    const row = message as unknown as Doc<"opsMessages">;
    // A message that has already gone is a record of what was sent, not a draft.
    if (row.state !== "draft" || row.sendingAt) return { ok: false };
    // The formatted copy was made from the old words; once they change, send the words the approver saw.
    const reworded = args.body.replace(/\r\n/g, "\n") !== row.body.replace(/\r\n/g, "\n");
    await ctx.db.patch(args.messageId as never, { subject: args.subject, body: args.body, ...(reworded ? { htmlBody: undefined } : {}) });
    await writeAudit(ctx, {
      actorId: args.by,
      action: "message.edited",
      subjectType: "message",
      subjectId: args.messageId,
      before: row.subject,
      after: args.subject,
    });
    return { ok: true };
  },
});

/** An unsent hand-written message thrown away (2 Dec); the audit row keeps who it was to and its subject. */
export const deleteMessage = internalMutation({
  args: { messageId: v.string(), by: v.string() },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId as never);
    if (!message) return { ok: false };
    const row = message as unknown as Doc<"opsMessages">;
    if (!row.createdBy || row.sendingAt || !["draft", "blocked", "failed"].includes(row.state)) return { ok: false };
    await ctx.db.delete(args.messageId as never);
    await writeAudit(ctx, {
      actorId: args.by,
      action: "message.deleted",
      subjectType: "message",
      subjectId: args.messageId,
      before: row.to.join(", ") + " / " + row.subject,
      after: null,
    });
    return { ok: true };
  },
});

/**
 * The same rule as `claimVerdict` in src/lib/messages.ts, which the JSON store uses. Written out here because
 * this folder is deployed by itself and imports nothing from the app. Change both together (tests/sendonce).
 */
const SENDING_LIMIT_MS = 10 * 60_000;
const SEND_UNKNOWN_NOTE =
  "A send was started and never confirmed, so it may have gone. Check Sent Items in Outlook before you write it again.";

/** One person takes a draft to send it; a second is refused (1 Jan 2027). Convex runs this as one transaction. */
export const claimMessage = internalMutation({
  args: { messageId: v.string(), by: v.string(), now: v.number() },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId as never);
    if (!message) return { verdict: "settled" as const };
    const row = message as unknown as Doc<"opsMessages">;
    const sendable = row.state === "draft" || (row.state === "blocked" && (row.note ?? "").startsWith("Daily limit reached:"));
    const verdict = !sendable
      ? ("settled" as const)
      : !row.sendingAt
        ? ("ok" as const)
        : args.now - row.sendingAt < SENDING_LIMIT_MS
          ? ("busy" as const)
          : ("unknown" as const);
    if (verdict === "ok") await ctx.db.patch(args.messageId as never, { sendingAt: args.now });
    if (verdict === "unknown") {
      await ctx.db.patch(args.messageId as never, { state: "failed", note: SEND_UNKNOWN_NOTE, sendingAt: undefined });
      await writeAudit(ctx, { actorId: args.by, action: "message.failed", subjectType: "message", subjectId: args.messageId, before: row.state, after: "failed", reason: SEND_UNKNOWN_NOTE });
    }
    return { verdict };
  },
});

/** Approval and what the gate decided, in one write, so neither happens alone. */
export const settleMessage = internalMutation({
  args: {
    messageId: v.string(),
    by: v.string(),
    // "approved" is where a group post stops: a person posts it (3 Nov).
    state: v.union(v.literal("sent"), v.literal("failed"), v.literal("blocked"), v.literal("queued"), v.literal("approved")),
    to: v.array(v.string()),
    /** The copies that really went; left alone when not said. */
    cc: v.optional(v.array(v.string())),
    note: v.union(v.string(), v.null()),
    /** What the mail server called it, once a sender knows. */
    providerMessageId: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId as never);
    if (!message) return { ok: false };
    const row = message as unknown as Doc<"opsMessages">;
    await ctx.db.patch(args.messageId as never, {
      approvedBy: args.by,
      approvedAt: Date.now(),
      state: args.state,
      note: args.note,
      to: args.to,
      sendingAt: undefined,
      ...(args.cc === undefined ? {} : { cc: args.cc }),
      ...(args.state === "sent" ? { sentAt: Date.now() } : {}),
      ...(args.providerMessageId === undefined ? {} : { providerMessageId: args.providerMessageId }),
    });
    await writeAudit(ctx, {
      actorId: args.by,
      action: "message." + args.state,
      subjectType: "message",
      subjectId: args.messageId,
      before: row.state,
      after: args.state,
      reason: args.note,
    });
    return { ok: true };
  },
});

/** The ops lead changes the wording; the old wording stays in the audit trail. */
export const saveTemplate = internalMutation({
  args: {
    key: v.string(),
    name: v.string(),
    subject: v.string(),
    body: v.string(),
    approvedForAuto: v.boolean(),
    by: v.string(),
  },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("opsTemplates")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .first();
    if (!row) return { ok: false };
    await ctx.db.patch(row._id, {
      name: args.name,
      subject: args.subject,
      body: args.body,
      approvedForAuto: args.approvedForAuto,
      updatedBy: args.by,
      updatedAt: Date.now(),
    });
    await writeAudit(ctx, {
      actorId: args.by,
      action: "template.saved",
      subjectType: "template",
      subjectId: args.key,
      before: row.subject + " / " + row.body.slice(0, 120),
      after: args.subject + " / " + args.body.slice(0, 120),
      reason: null,
    });
    return { ok: true };
  },
});

/** One pass of the clocks, decided by the app and applied here in one go. */
export const applyTick = internalMutation({
  args: {
    warned: v.array(v.string()),
    fired: v.array(v.string()),
    firedAt: v.number(),
    tasks: v.array(
      v.object({
        kind: v.union(
          v.literal("approve"),
          v.literal("call"),
          v.literal("record"),
          v.literal("decide"),
          v.literal("remind"),
          v.literal("escalation"),
          v.literal("check"),
        ),
        title: v.string(),
        body: v.string(),
        assigneeId: v.string(),
        dueAt: v.number(),
        subjectType: v.union(v.string(), v.null()),
        subjectId: v.union(v.string(), v.null()),
        link: v.union(v.string(), v.null()),
      }),
    ),
    escalations: v.array(v.object({ taskId: v.string(), toMemberId: v.string(), note: v.string() })),
  },
  handler: async (ctx, args) => {
    for (const id of args.warned) await ctx.db.patch(id as never, { state: "warned" });
    for (const id of args.fired) {
      await ctx.db.patch(id as never, { state: "fired", firedAt: args.firedAt });
      await writeAudit(ctx, { actorId: null, action: "timer.fired", subjectType: "timer", subjectId: id, before: "running", after: "fired" });
    }
    for (const task of args.tasks) {
      await ctx.db.insert("opsTasks", {
        ...task,
        state: "open",
        outcome: null,
        doneBy: null,
        doneAt: null,
        createdAt: args.firedAt,
      });
    }
    for (const move of args.escalations) {
      const task = await ctx.db.get(move.taskId as never);
      if (!task) continue;
      const row = task as unknown as Doc<"opsTasks">;
      await ctx.db.patch(move.taskId as never, {
        assigneeId: move.toMemberId,
        body: row.body + "\n\nPassed on: " + move.note,
      });
      await writeAudit(ctx, {
        actorId: null,
        action: "task.escalated",
        subjectType: "task",
        subjectId: move.taskId,
        before: row.assigneeId,
        after: move.toMemberId,
        reason: move.note,
      });
    }
    return { warned: args.warned.length, fired: args.fired.length, escalated: args.escalations.length };
  },
});

/** One arrival, recorded once. The mail server's id is the key. */
export const recordInbound = internalMutation({
  args: {
    channel: v.union(v.literal("email"), v.literal("whatsapp")),
    mailbox: v.string(),
    from: v.string(),
    fromName: v.string(),
    receivedAt: v.number(),
    subject: v.string(),
    body: v.string(),
    providerId: v.string(),
    inReplyTo: v.union(v.string(), v.null()),
    matchedBy: v.union(
      v.literal("reference"),
      v.literal("thread"),
      v.literal("house"),
      v.literal("domain"),
      v.literal("phone"),
      v.literal("manual"),
      v.literal("none"),
    ),
    subjectType: v.union(v.string(), v.null()),
    subjectId: v.union(v.string(), v.null()),
    clientId: v.union(v.string(), v.null()),
    note: v.string(),
    direction: v.optional(v.union(v.literal("in"), v.literal("out"))),
    to: v.optional(v.array(v.string())),
    attachments: v.optional(v.array(v.string())),
    conversationId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const seen = await ctx.db
      .query("opsInbound")
      .withIndex("by_provider", (q) => q.eq("providerId", args.providerId))
      .first();
    if (seen) return { id: seen._id as string, already: true };

    const id = await ctx.db.insert("opsInbound", {
      ...args,
      readState: args.direction === "out" ? ("actioned" as const) : args.subjectId ? ("filed" as const) : ("new" as const),
    });
    await writeAudit(ctx, {
      actorId: null,
      action: "inbound.recorded",
      subjectType: "inbound",
      subjectId: id as string,
      after: args.matchedBy,
      reason: args.note,
    });
    return { id: id as string, already: false };
  },
});

/** Why a set mail did or did not become a set: kept on the mail, where a person reads it. */
export const noteSetMail = internalMutation({
  args: { inboundId: v.string(), meta: v.any(), note: v.string() },
  handler: async (ctx, args) => {
    const found = await ctx.db.get(args.inboundId as never);
    if (!found) return { ok: false };
    await ctx.db.patch(args.inboundId as never, { setMailMeta: args.meta, note: args.note } as never);
    return { ok: true };
  },
});

export const fileInbound = internalMutation({
  args: { inboundId: v.string(), subjectType: v.string(), subjectId: v.string(), by: v.string() },
  handler: async (ctx, args) => {
    const found = await ctx.db.get(args.inboundId as never);
    if (!found) return { ok: false };
    const row = found as unknown as Doc<"opsInbound">;
    await ctx.db.patch(args.inboundId as never, {
      subjectType: args.subjectType,
      subjectId: args.subjectId,
      matchedBy: "manual",
      readState: "filed",
      note: "Filed by hand.",
    });
    await writeAudit(ctx, {
      actorId: args.by,
      action: "inbound.filed",
      subjectType: "inbound",
      subjectId: args.inboundId,
      before: row.subjectId,
      after: args.subjectId,
    });
    return { ok: true };
  },
});

export const markInboundActioned = internalMutation({
  args: { inboundId: v.string(), by: v.string() },
  handler: async (ctx, args) => {
    const found = await ctx.db.get(args.inboundId as never);
    if (!found) return { ok: false };
    await ctx.db.patch(args.inboundId as never, { readState: "actioned" });
    await writeAudit(ctx, {
      actorId: args.by,
      action: "inbound.actioned",
      subjectType: "inbound",
      subjectId: args.inboundId,
      before: "filed",
      after: "actioned",
    });
    return { ok: true };
  },
});

export const markNotEnquiry = internalMutation({
  args: { inboundId: v.string(), reason: v.string(), by: v.string() },
  handler: async (ctx, args) => {
    const found = await ctx.db.get(args.inboundId as never);
    if (!found) return { ok: false };
    await ctx.db.patch(args.inboundId as never, { notEnquiry: args.reason });
    await writeAudit(ctx, { actorId: args.by, action: "inbound.notEnquiry", subjectType: "inbound", subjectId: args.inboundId, reason: args.reason });
    return { ok: true };
  },
});

/** Takes a conversation out of its owner's mail lists (2 Dec). Nothing is erased. */
export const removeMail = internalMutation({
  args: { inboundIds: v.array(v.string()), messageIds: v.array(v.string()), by: v.string() },
  handler: async (ctx, args) => {
    const removedAt = Date.now();
    for (const [ids, kind] of [[args.inboundIds, "inbound"], [args.messageIds, "message"]] as const) {
      for (const id of ids) {
        const found = await ctx.db.get(id as never);
        if (!found) continue;
        await ctx.db.patch(id as never, kind === "inbound" ? { removedAt, readState: "actioned" } : { removedAt });
        await writeAudit(ctx, { actorId: args.by, action: kind + ".removed", subjectType: kind, subjectId: id, before: null, after: (found as { subject: string }).subject });
      }
    }
    return { ok: true };
  },
});

/** The client answered: every chase for that subject stops at once. */
export const cancelTimers = internalMutation({
  args: { timerIds: v.array(v.string()), by: v.string() },
  handler: async (ctx, args) => {
    for (const id of args.timerIds) {
      await ctx.db.patch(id as never, { state: "cancelled" });
      await writeAudit(ctx, {
        actorId: args.by,
        action: "timer.cancelled",
        subjectType: "timer",
        subjectId: id,
        before: "running",
        after: "cancelled",
        reason: "The client replied.",
      });
    }
    return { cancelled: args.timerIds.length };
  },
});

/** Move an open task to a later due date/time (W4 Tasks -> Later, 19 Nov). */
export const snoozeTask = internalMutation({
  args: { taskId: v.string(), dueAt: v.number(), by: v.string(), reason: v.union(v.string(), v.null()) },
  handler: async (ctx, args) => {
    const doc = (await ctx.db.get(args.taskId as never)) as Doc<"opsTasks"> | null;
    if (!doc) return { ok: false };
    await ctx.db.patch(doc._id, { dueAt: args.dueAt });
    await writeAudit(ctx, {
      actorId: args.by,
      action: "task.snoozed",
      subjectType: "task",
      subjectId: args.taskId,
      before: String(doc.dueAt),
      after: String(args.dueAt),
      reason: args.reason,
    });
    return { ok: true };
  },
});

/** Append an immutable audit note (e.g. history correction, manual chase, HR follow-up). */
export const addAuditNote = internalMutation({
  args: {
    actorId: v.union(v.string(), v.null()),
    action: v.string(),
    subjectType: v.string(),
    subjectId: v.string(),
    before: v.union(v.string(), v.null()),
    after: v.union(v.string(), v.null()),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    await writeAudit(ctx, args);
    return { ok: true };
  },
});

/** Post a team note in Inbox -> Team news (I3, 19 Nov). */
export const addTeamNote = internalMutation({
  args: { authorId: v.string(), body: v.string() },
  handler: async (ctx, args) => {
    const now = Date.now();
    const id = await ctx.db.insert("opsTeamNotes", { authorId: args.authorId, body: args.body, createdAt: now });
    await writeAudit(ctx, {
      actorId: args.authorId,
      action: "teamNote.posted",
      subjectType: "teamNote",
      subjectId: id as string,
      after: args.body.slice(0, 120),
    });
    return { id: id as string, authorId: args.authorId, body: args.body, createdAt: now };
  },
});

/** Delete a team note; the author check is in the action (22 Nov). */
export const removeTeamNote = internalMutation({
  args: { noteId: v.string(), actorId: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.noteId as Id<"opsTeamNotes">);
    if (!row || row.authorId !== args.actorId) return { ok: false }; // author only
    await ctx.db.delete(row._id);
    await writeAudit(ctx, {
      actorId: args.actorId,
      action: "teamNote.deleted",
      subjectType: "teamNote",
      subjectId: args.noteId,
      before: row.body.slice(0, 120),
    });
    return { ok: true };
  },
});

/** Internal hiring: create a Career141 vacancy (H1, 19 Nov; source added 26 Nov). */
export const addVacancy = internalMutation({
  args: {
    title: v.string(),
    places: v.number(),
    checks: v.array(v.string()),
    ownerId: v.string(),
    source: v.optional(v.union(v.literal("scoop"), v.literal("job_post"), v.literal("referral"))),
    sourceDetail: v.optional(v.string()),
    department: v.optional(v.string()),
    dueAt: v.optional(v.union(v.number(), v.null())),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const doc = {
      title: args.title,
      places: args.places,
      filled: 0,
      status: "open",
      checks: args.checks,
      ownerId: args.ownerId,
      ...(args.source ? { source: args.source } : {}),
      ...(args.sourceDetail ? { sourceDetail: args.sourceDetail } : {}),
      ...(args.department ? { department: args.department } : {}),
      ...(args.dueAt != null ? { dueAt: args.dueAt } : {}),
      postedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    const id = await ctx.db.insert("opsVacancies", doc);
    await writeAudit(ctx, {
      actorId: args.ownerId,
      action: "vacancy.created",
      subjectType: "vacancy",
      subjectId: id as string,
      after: args.title,
    });
    return { id: id as string, ...doc };
  },
});

export const patchVacancy = internalMutation({
  args: {
    vacancyId: v.string(),
    patch: v.any(),
    by: v.string(),
    action: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const doc = (await ctx.db.get(args.vacancyId as never)) as Doc<"opsVacancies"> | null;
    if (!doc) return { ok: false };
    await ctx.db.patch(doc._id, { ...(args.patch as Record<string, unknown>), updatedAt: Date.now() });
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.action,
      subjectType: "vacancy",
      subjectId: args.vacancyId,
      reason: args.reason,
    });
    return { ok: true };
  },
});

/** Internal hiring: add an applicant to a vacancy (H2, 19 Nov). */
export const addApplicant = internalMutation({
  args: {
    vacancyId: v.string(),
    name: v.string(),
    source: v.string(),
    phone: v.union(v.string(), v.null()),
    email: v.union(v.string(), v.null()),
    by: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const doc = {
      vacancyId: args.vacancyId,
      name: args.name,
      source: args.source,
      phone: args.phone,
      email: args.email,
      stage: "new",
      tries: 0,
      detail: `CV from ${args.source}`,
      checkResults: {},
      interviewAt: null,
      interviewer: null,
      place: null,
      score: null,
      notes: null,
      salary: null,
      startDate: null,
      rejectReason: null,
      cvFileId: null,
      createdAt: now,
      updatedAt: now,
    };
    const id = await ctx.db.insert("opsApplicants", doc);
    await writeAudit(ctx, {
      actorId: args.by,
      action: "applicant.added",
      subjectType: "applicant",
      subjectId: id as string,
      after: args.name,
    });
    return { id: id as string, ...doc };
  },
});

export const patchApplicant = internalMutation({
  args: {
    applicantId: v.string(),
    patch: v.any(),
    by: v.string(),
    action: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const doc = (await ctx.db.get(args.applicantId as never)) as Doc<"opsApplicants"> | null;
    if (!doc) return { ok: false };
    await ctx.db.patch(doc._id, { ...(args.patch as Record<string, unknown>), updatedAt: Date.now() });
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.action,
      subjectType: "applicant",
      subjectId: args.applicantId,
      before: doc.stage,
      after: String((args.patch as Record<string, unknown>).stage ?? doc.stage),
      reason: args.reason,
    });
    return { ok: true };
  },
});

/* ── P1A / P1C: Targeted queries & mutations (kept outside snapshot()) ─────── */

/** One record's files, however old (the snapshot only carries the newest 200). */
export const filesBySubject = internalQuery({
  args: { subjectType: v.string(), subjectId: v.string() },
  handler: async (ctx, args) => {
    const docs = await ctx.db
      .query("opsFiles")
      .withIndex("by_subject", (q) => q.eq("subjectType", args.subjectType).eq("subjectId", args.subjectId))
      .collect();
    return docs.map((doc) => row(doc));
  },
});

/** Direct file lookup by ID (fixes T1 200-file snapshot cap). */
export const fileById = internalQuery({
  args: { fileId: v.string() },
  handler: async (ctx, args) => {
    const doc = (await ctx.db.get(args.fileId as never)) as Doc<"opsFiles"> | null;
    return doc ? row(doc) : null;
  },
});

/** Direct audit history lookup for a subject (fixes T1 50-row snapshot cap). */
export const auditBySubject = internalQuery({
  args: { subjectType: v.string(), subjectId: v.string(), limit: v.number() },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("opsAudit")
      .withIndex("by_subject", (q) => q.eq("subjectType", args.subjectType).eq("subjectId", args.subjectId))
      .order("desc")
      .take(Math.max(1, Math.min(args.limit, 500)));
    return rows.map(row);
  },
});

/** Create a managed task with two-level assignment & supervision fields. */
export const addManagedTask = internalMutation({
  args: {
    task: v.any(),
    by: v.string(),
  },
  handler: async (ctx, args) => {
    const t = args.task as Record<string, unknown>;
    const id = await ctx.db.insert("opsTasks", t as never);
    await writeAudit(ctx, {
      actorId: args.by,
      action: "task.created",
      subjectType: "task",
      subjectId: id as string,
      after: String(t.title ?? ""),
    });
    return { id: id as string, ...t };
  },
});

/** Patch an existing task with audit trail. */
export const patchTask = internalMutation({
  args: {
    taskId: v.string(),
    patch: v.any(),
    by: v.string(),
    action: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const doc = (await ctx.db.get(args.taskId as never)) as Doc<"opsTasks"> | null;
    if (!doc) return null;
    await ctx.db.patch(doc._id, args.patch as Record<string, unknown>);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.action,
      subjectType: "task",
      subjectId: args.taskId,
      before: doc.state,
      after: String((args.patch as Record<string, unknown>).state ?? (args.patch as Record<string, unknown>).workState ?? doc.state),
      reason: args.reason,
    });
    const updated = (await ctx.db.get(doc._id)) as Doc<"opsTasks"> | null;
    return updated ? row(updated) : null;
  },
});

/** Targeted Day Plan queries & mutations (outside snapshot). */
export const dayPlanByMemberDate = internalQuery({
  args: { memberId: v.string(), date: v.string() },
  handler: async (ctx, args) => {
    const doc = await ctx.db
      .query("opsDayPlans")
      .withIndex("by_member_date", (q) => q.eq("memberId", args.memberId).eq("date", args.date))
      .first();
    return doc ? row(doc) : null;
  },
});

export const dayPlansByDate = internalQuery({
  args: { date: v.string() },
  handler: async (ctx, args) => {
    const docs = await ctx.db
      .query("opsDayPlans")
      .withIndex("by_date", (q) => q.eq("date", args.date))
      .collect();
    return docs.map(row);
  },
});

export const upsertDayPlan = internalMutation({
  args: {
    memberId: v.string(),
    date: v.string(),
    patch: v.any(),
    by: v.string(),
    action: v.string(),
    reason: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const existing = await ctx.db
      .query("opsDayPlans")
      .withIndex("by_member_date", (q) => q.eq("memberId", args.memberId).eq("date", args.date))
      .first();
    const p = args.patch as Record<string, unknown>;
    if (existing) {
      await ctx.db.patch(existing._id, { ...p, updatedAt: now });
      await writeAudit(ctx, {
        actorId: args.by,
        action: args.action,
        subjectType: "dayPlan",
        subjectId: existing._id as string,
        before: existing.state,
        after: String(p.state ?? existing.state),
        reason: args.reason,
      });
      const updated = (await ctx.db.get(existing._id)) as Doc<"opsDayPlans">;
      return row(updated);
    }
    const doc = {
      memberId: args.memberId,
      date: args.date,
      revision: Number(p.revision ?? 1),
      state: (p.state ?? "draft") as Doc<"opsDayPlans">["state"],
      items: (p.items ?? []) as Doc<"opsDayPlans">["items"],
      submittedAt: (p.submittedAt ?? null) as number | null,
      reviewedBy: (p.reviewedBy ?? null) as string | null,
      reviewedAt: (p.reviewedAt ?? null) as number | null,
      approvedAt: (p.approvedAt ?? null) as number | null,
      reviewComment: (p.reviewComment ?? null) as string | null,
      eod: (p.eod ?? null) as Doc<"opsDayPlans">["eod"],
      createdAt: now,
      updatedAt: now,
    };
    const id = await ctx.db.insert("opsDayPlans", doc);
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.action,
      subjectType: "dayPlan",
      subjectId: id as string,
      after: doc.state,
      reason: args.reason,
    });
    return { id: id as string, ...doc };
  },
});

/** Versioned approval queue (outside snapshot). */
export const approvalsPending = internalQuery({
  args: { reviewerId: v.union(v.string(), v.null()) },
  handler: async (ctx, args) => {
    const docs = await ctx.db
      .query("opsApprovals")
      .withIndex("by_state", (q) => q.eq("state", "pending"))
      .collect();
    const filtered = args.reviewerId ? docs.filter((d) => !d.reviewerId || d.reviewerId === args.reviewerId) : docs;
    return filtered.map(row);
  },
});

export const createApproval = internalMutation({
  args: {
    approval: v.any(),
    by: v.string(),
  },
  handler: async (ctx, args) => {
    const doc = args.approval as Record<string, unknown>;
    const id = await ctx.db.insert("opsApprovals", doc as never);
    await writeAudit(ctx, {
      actorId: args.by,
      action: "approval.requested",
      subjectType: String(doc.subjectType ?? "approval"),
      subjectId: String(doc.subjectId ?? id),
      after: String(doc.kind ?? ""),
    });
    return { id: id as string, ...doc };
  },
});

export const decideApproval = internalMutation({
  args: {
    approvalId: v.string(),
    state: v.union(v.literal("approved"), v.literal("revision_required"), v.literal("rejected")),
    reviewerId: v.string(),
    note: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const doc = (await ctx.db.get(args.approvalId as never)) as Doc<"opsApprovals"> | null;
    if (!doc || doc.state !== "pending") return null;
    const now = Date.now();
    await ctx.db.patch(doc._id, {
      state: args.state,
      reviewerId: args.reviewerId,
      note: args.note,
      decidedAt: now,
    });
    await writeAudit(ctx, {
      actorId: args.reviewerId,
      action: "approval." + args.state,
      subjectType: doc.subjectType,
      subjectId: doc.subjectId,
      before: "pending",
      after: args.state,
      reason: args.note,
    });
    const updated = (await ctx.db.get(doc._id)) as Doc<"opsApprovals">;
    return row(updated);
  },
});

/** Persistent per-user in-app notifications (outside snapshot). */
export const notificationsForRecipient = internalQuery({
  args: { recipientId: v.string(), limit: v.number() },
  handler: async (ctx, args) => {
    const docs = await ctx.db
      .query("opsNotifications")
      .withIndex("by_recipient_created", (q) => q.eq("recipientId", args.recipientId))
      .order("desc")
      .take(Math.max(1, Math.min(args.limit, 200)));
    return docs.map(row);
  },
});

export const addNotification = internalMutation({
  args: { notification: v.any() },
  handler: async (ctx, args) => {
    const doc = args.notification as Record<string, unknown>;
    const id = await ctx.db.insert("opsNotifications", doc as never);
    return { id: id as string, ...doc };
  },
});

export const markNotificationRead = internalMutation({
  args: { notificationId: v.string(), recipientId: v.string() },
  handler: async (ctx, args) => {
    const doc = (await ctx.db.get(args.notificationId as never)) as Doc<"opsNotifications"> | null;
    if (!doc || doc.recipientId !== args.recipientId) return { ok: false };
    await ctx.db.patch(doc._id, { readAt: doc.readAt ?? Date.now() });
    return { ok: true };
  },
});

export const markAllNotificationsRead = internalMutation({
  args: { recipientId: v.string() },
  handler: async (ctx, args) => {
    const unread = await ctx.db
      .query("opsNotifications")
      .withIndex("by_recipient_read", (q) => q.eq("recipientId", args.recipientId).eq("readAt", null))
      .collect();
    const now = Date.now();
    for (const item of unread) {
      await ctx.db.patch(item._id, { readAt: now });
    }
    return { count: unread.length };
  },
});

/* ── P1C: Durable Dispatches (F1) & Background Jobs (T2) ───────────────────── */

export const dispatchByEventKey = internalQuery({
  args: { eventKey: v.string() },
  handler: async (ctx, args) => {
    const doc = await ctx.db.query("opsDispatches").withIndex("by_eventKey", (q) => q.eq("eventKey", args.eventKey)).first();
    return doc ? row(doc) : null;
  },
});

export const dispatchByMessage = internalQuery({
  args: { messageId: v.string() },
  handler: async (ctx, args) => {
    const doc = await ctx.db.query("opsDispatches").withIndex("by_message", (q) => q.eq("messageId", args.messageId)).first();
    return doc ? row(doc) : null;
  },
});

export const claimDispatch = internalMutation({
  args: { dispatch: v.any(), by: v.string() },
  handler: async (ctx, args) => {
    const d = args.dispatch as Record<string, unknown>;
    const eventKey = String(d.eventKey ?? "");
    const existing = await ctx.db.query("opsDispatches").withIndex("by_eventKey", (q) => q.eq("eventKey", eventKey)).first();
    if (existing) return { claimed: false, dispatch: row(existing) };
    const now = Date.now();
    const doc = { ...d, createdAt: now, updatedAt: now };
    const id = await ctx.db.insert("opsDispatches", doc as never);
    await writeAudit(ctx, {
      actorId: args.by,
      action: "dispatch.claimed",
      subjectType: String(d.subjectType ?? "dispatch"),
      subjectId: String(d.subjectId ?? id),
      after: String(d.state ?? "pending_review"),
    });
    return { claimed: true, dispatch: { id: id as string, ...doc } };
  },
});

export const patchDispatch = internalMutation({
  args: { dispatchId: v.string(), patch: v.any(), by: v.string(), action: v.string() },
  handler: async (ctx, args) => {
    const doc = (await ctx.db.get(args.dispatchId as never)) as Doc<"opsDispatches"> | null;
    if (!doc) return null;
    const p = args.patch as Record<string, unknown>;
    await ctx.db.patch(doc._id, { ...p, updatedAt: Date.now() });
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.action,
      subjectType: doc.subjectType,
      subjectId: doc.subjectId,
      before: doc.state,
      after: String(p.state ?? doc.state),
    });
    const updated = (await ctx.db.get(doc._id)) as Doc<"opsDispatches">;
    return row(updated);
  },
});

export const jobById = internalQuery({
  args: { jobId: v.string() },
  handler: async (ctx, args) => {
    const doc = (await ctx.db.get(args.jobId as never)) as Doc<"opsJobs"> | null;
    return doc ? row(doc) : null;
  },
});

export const jobsByCreator = internalQuery({
  args: { createdBy: v.string(), limit: v.number() },
  handler: async (ctx, args) => {
    const docs = await ctx.db
      .query("opsJobs")
      .withIndex("by_creator_created", (q) => q.eq("createdBy", args.createdBy))
      .order("desc")
      .take(Math.max(1, Math.min(args.limit, 100)));
    return docs.map(row);
  },
});

export const createJob = internalMutation({
  args: { job: v.any() },
  handler: async (ctx, args) => {
    const j = args.job as Record<string, unknown>;
    const now = Date.now();
    const doc = { ...j, createdAt: now, updatedAt: now };
    const id = await ctx.db.insert("opsJobs", doc as never);
    return { id: id as string, ...doc };
  },
});

export const patchJob = internalMutation({
  args: { jobId: v.string(), patch: v.any() },
  handler: async (ctx, args) => {
    const doc = (await ctx.db.get(args.jobId as never)) as Doc<"opsJobs"> | null;
    if (!doc) return null;
    await ctx.db.patch(doc._id, { ...(args.patch as Record<string, unknown>), updatedAt: Date.now() });
    const updated = (await ctx.db.get(doc._id)) as Doc<"opsJobs">;
    return row(updated);
  },
});

export const logFileAccess = internalMutation({
  args: { fileId: v.string(), actorId: v.string(), kind: v.string() },
  handler: async (ctx, args) => {
    await writeAudit(ctx, {
      actorId: args.actorId,
      action: "file.accessed",
      subjectType: "file",
      subjectId: args.fileId,
      after: args.kind,
    });
    return { ok: true };
  },
});

/* ── Phase 4 (P4b): WhatsApp Export Imports (outside snapshot()) ───────────── */

export const whatsappImportById = internalQuery({
  args: { importId: v.string() },
  handler: async (ctx, args) => {
    const doc = (await ctx.db.get(args.importId as never)) as Doc<"opsWhatsappImports"> | null;
    return doc ? row(doc) : null;
  },
});

export const whatsappImportsByUploader = internalQuery({
  args: { uploaderId: v.union(v.string(), v.null()), limit: v.number() },
  handler: async (ctx, args) => {
    const max = Math.max(1, Math.min(args.limit, 100));
    if (args.uploaderId) {
      const docs = await ctx.db
        .query("opsWhatsappImports")
        .withIndex("by_uploader_created", (q) => q.eq("uploaderId", args.uploaderId!))
        .order("desc")
        .take(max);
      return docs.map(row);
    }
    const docs = await ctx.db.query("opsWhatsappImports").order("desc").take(max);
    return docs.map(row);
  },
});

export const whatsappImportByHash = internalQuery({
  args: { fileHash: v.string() },
  handler: async (ctx, args) => {
    const doc = await ctx.db.query("opsWhatsappImports").withIndex("by_hash", (q) => q.eq("fileHash", args.fileHash)).first();
    return doc ? row(doc) : null;
  },
});

export const createWhatsappImport = internalMutation({
  args: { item: v.any(), by: v.string() },
  handler: async (ctx, args) => {
    const doc = args.item as Record<string, unknown>;
    const now = Date.now();
    const full = { ...doc, createdAt: now, updatedAt: now };
    const id = await ctx.db.insert("opsWhatsappImports", full as never);
    await writeAudit(ctx, {
      actorId: args.by,
      action: "whatsappImport.uploaded",
      subjectType: "whatsappImport",
      subjectId: id as string,
      after: String(doc.chatLabel ?? ""),
    });
    return { id: id as string, ...full };
  },
});

export const patchWhatsappImport = internalMutation({
  args: { importId: v.string(), patch: v.any(), by: v.string(), action: v.string() },
  handler: async (ctx, args) => {
    const doc = (await ctx.db.get(args.importId as never)) as Doc<"opsWhatsappImports"> | null;
    if (!doc) return null;
    const p = args.patch as Record<string, unknown>;
    await ctx.db.patch(doc._id, { ...p, updatedAt: Date.now() });
    await writeAudit(ctx, {
      actorId: args.by,
      action: args.action,
      subjectType: "whatsappImport",
      subjectId: args.importId,
      before: doc.status,
      after: String(p.status ?? doc.status),
    });
    const updated = (await ctx.db.get(doc._id)) as Doc<"opsWhatsappImports">;
    return row(updated);
  },
});

/* ── Immutable CV submission revisions (14 Dec, Phase 5 — P5) ───────────────── */

export const submissionRevisionsByPosition = internalQuery({
  args: { positionId: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const docs = await ctx.db
      .query("opsSubmissionRevisions")
      .withIndex("by_position_created", (q) => q.eq("positionId", args.positionId))
      .order("desc")
      .take(args.limit ?? 30);
    return docs.map(row);
  },
});

export const createSubmissionRevision = internalMutation({
  args: { item: v.any(), by: v.string() },
  handler: async (ctx, args) => {
    const doc = args.item as Record<string, unknown>;
    const full = { ...doc, createdAt: Date.now() };
    const id = await ctx.db.insert("opsSubmissionRevisions", full as never);
    await writeAudit(ctx, {
      actorId: args.by,
      action: "submissionRevision.created",
      subjectType: "position",
      subjectId: String(doc.positionId ?? ""),
      after: `Revision ${String(doc.revisionNumber ?? "")}: ${String(doc.subject ?? "")}`,
    });
    return { id: id as string, ...full };
  },
});
