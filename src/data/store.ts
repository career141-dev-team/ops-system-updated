/**
 * The store, the way the TA System does it (2 Nov).
 *
 * One interface, two modes. `json` keeps everything in a file under
 * OPS_DATA_DIR and is what the screens and the tests run against, so a screen
 * can be built and proved before the backend exists. `convex` will put the same
 * calls on the Ops Convex backend; the shape of the records is identical, so
 * nothing above this file changes when it is switched.
 *
 * It is deliberately small. Business rules live in `src/lib/*`, which is where
 * they are tested; this only reads and writes.
 */

import { canDeleteDraft } from "@/lib/mailbox";
import { SEND_UNKNOWN_NOTE, claimVerdict } from "@/lib/messages";
import fs from "node:fs";
import path from "node:path";

import type {
  Id,
  OpsAuditEntry,
  OpsBaseline,
  OpsCallLog,
  OpsClient,
  OpsClientSet,
  OpsHold,
  OpsPosition,
  OpsRequirement,
  OpsAd,
  OpsAiRun,
  OpsChatRow,
  OpsChatThread,
  OpsCloseChecklist,
  OpsGuarantee,
  OpsInterview,
  OpsInvoice,
  OpsPlacement,
  OpsReferenceRequest,
  OpsReport,
  OpsTalentPulseIssue,
  OpsDatabase,
  OpsEsa,
  OpsEvent,
  OpsFile,
  OpsInbound,
  OpsLead,
  OpsMeeting,
  OpsOutboxItem,
  OpsTaCall,
  OpsMember,
  OpsMessage,
  OpsSetting,
  OpsTask,
  OpsTeamNote,
  OpsTimer,
  OpsVacancy,
  OpsApplicant,
  OpsDayPlan,
  OpsApproval,
  OpsNotification,
  OpsDispatch,
  OpsJob,
  OpsWhatsAppImport,
  OpsSubmissionRevision,
} from "./types";
import { seed } from "./seed";
import { firstRunDesk, wantsSampleDesk } from "@/lib/firstRun";
import { tick } from "@/lib/tick";
import { reworded } from "@/lib/sendDrafts";
import { escalationFor } from "@/lib/escalation";
import { cancelledByReply } from "@/lib/timers";
import { clientDeletionTargets } from "@/lib/clients";

const dir = process.env.OPS_DATA_DIR || path.join(process.cwd(), ".data");
const file = path.join(dir, "ops.json");

let cache: OpsDatabase | null = null;
/** The file's modification time when the cache was built, so another copy's write is seen. */
let cacheStamp = 0;

/**
 * The file on disk when it changed under us (8 Nov).
 *
 * In `next dev` a server action, a page and a route handler are separate
 * bundles, and each has its own copy of this module and so its own cache. A
 * quick-add note was saved by the action, and the page it redirected to ran
 * its clock pass from a cache loaded minutes before, saved, and the note was
 * gone - last writer wins, and the line had already said "Kept". So the cache
 * is trusted only while the file is as it was when the cache was built.
 */
function stamp(): number {
  try {
    return fs.statSync(file).mtimeMs;
  } catch {
    return 0;
  }
}

/** Same rule as the Convex store (22 Nov): the invented desk only where a run asks for it. */
function freshSeed(): OpsDatabase {
  const s = seed();
  return { ...s, ...firstRunDesk(s, wantsSampleDesk(process.env)) };
}

function load(): OpsDatabase {
  if (cache && stamp() === cacheStamp) return cache;
  try {
    const onDisk = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<OpsDatabase>;
    // A file written before a collection existed has no key for it, and the
    // screens would then crash on an undefined list. Each phase adds tables, so
    // anything missing takes the sample's version rather than breaking the
    // desk (2 Nov, found when templates arrived).
    const fresh = freshSeed();
    cache = { ...fresh, ...onDisk } as OpsDatabase;
    for (const key of Object.keys(fresh) as (keyof OpsDatabase)[]) {
      if (!Array.isArray(cache[key])) (cache as unknown as Record<string, unknown>)[key] = fresh[key];
    }
    cacheStamp = stamp();
  } catch {
    cache = freshSeed();
    save();
  }
  return cache as OpsDatabase;
}

function save(): void {
  if (!cache) return;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(cache, null, 2));
  cacheStamp = stamp();
}

function id(prefix: string): Id {
  return prefix + "_" + Math.random().toString(36).slice(2, 10);
}

/** Every write records who, what, before, after and why (15, Phase 1 step 6). */
function audit(entry: Omit<OpsAuditEntry, "id" | "at">): void {
  const db = load();
  db.audit.push({ ...entry, id: id("au"), at: Date.now() });
}

export const repo = {
  /** Throws away the file and starts again from the sample data. Tests use it. */
  reset(): void {
    cache = freshSeed();
    save();
  },

  /**
   * The Openings sample (18 Nov, /dev/ta, laptop only): adds its rows after copying the file aside, so what was
   * clicked before can be put back by hand. Returns the copy's path.
   */
  addSample(rows: Partial<Record<keyof OpsDatabase, unknown[]>>): string {
    const db = load();
    const backup = path.join(dir, "ops.before-sample-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json");
    fs.copyFileSync(file, backup);
    for (const [key, list] of Object.entries(rows)) {
      // A table an older store never had (approvals is optional) starts empty rather than failing the load.
      ((db as unknown as Record<string, unknown[]>)[key] ??= []).push(...(list ?? []));
    }
    save();
    return backup;
  },

  /** Takes out every row the sample added, and everything hanging off it (its clocks, tasks, drafts, writes, history). */
  removeSample(prefix: string): number {
    const db = load() as unknown as Record<string, Record<string, unknown>[]>;
    // Rows the tester made from the sample too (a credit note drafted on a sample invoice), by what they hang off.
    const fromSample = (row: Record<string, unknown>) =>
      ["id", "subjectId", "positionId", "placementId", "clientId", "setId"].some((k) => String(row[k] ?? "").startsWith(prefix)) ||
      String(row.openingTaId ?? "").startsWith("ta_" + prefix);
    let gone = 0;
    for (const key of Object.keys(db)) {
      if (!Array.isArray(db[key])) continue;
      const before = db[key].length;
      db[key] = db[key].filter((row) => !fromSample(row));
      gone += before - db[key].length;
    }
    save();
    return gone;
  },

  /** Dev only: a running clock comes due now, so what it does can be seen without waiting days for it. */
  moveTimerToNow(timerId: Id, now: number): void {
    const timer = load().timers.find((t) => t.id === timerId);
    if (!timer) return;
    timer.dueAt = now;
    if (timer.warnAt !== null) timer.warnAt = now;
    save();
  },

  /** The whole desk, for the screens to read through `src/data/desk.ts`. */
  all(): OpsDatabase {
    return load();
  },

  members(): OpsMember[] {
    return load().members.filter((m) => m.active);
  },

  /** An ops person, from the role list on the first day (Phase 8 step 11). */
  addMember(input: Omit<OpsMember, "id">, by: Id): OpsMember {
    const db = load();
    const row: OpsMember = { ...input, id: id("m") };
    db.members.push(row);
    audit({
      actorId: by,
      action: "member.added",
      subjectType: "member",
      subjectId: row.id,
      before: null,
      after: row.name + ", " + row.role,
      reason: null,
    });
    save();
    return row;
  },

  patchMember(
    memberId: Id,
    patch: Partial<Pick<OpsMember, "name" | "role" | "active" | "trackedMailboxes">>,
    by: Id,
    what: string,
    reason: string | null = null,
  ): boolean {
    const db = load();
    const row = db.members.find((m) => m.id === memberId);
    if (!row) return false;
    const before = `${row.role}, active=${row.active}`;
    Object.assign(row, patch);
    audit({
      actorId: by,
      action: what,
      subjectType: "member",
      subjectId: memberId,
      before,
      after: `${row.role}, active=${row.active}`,
      reason,
    });
    save();
    return true;
  },

  member(memberId: Id): OpsMember | null {
    return load().members.find((m) => m.id === memberId) ?? null;
  },

  settings(): OpsSetting[] {
    return [...load().settings].sort((a, b) => a.key.localeCompare(b.key));
  },

  setting(key: string): OpsSetting | null {
    return load().settings.find((s) => s.key === key) ?? null;
  },

  setSetting(key: string, value: string | number | boolean, by: Id, reason: string): void {
    const db = load();
    const row = db.settings.find((s) => s.key === key);
    const before = row ? String(row.value) : null;
    if (row) {
      row.value = value;
      row.updatedBy = by;
      row.updatedAt = Date.now();
    } else {
      db.settings.push({ key, value, updatedBy: by, updatedAt: Date.now() });
    }
    audit({ actorId: by, action: "setting.changed", subjectType: "setting", subjectId: key, before, after: String(value), reason });
    save();
  },

  /**
   * Remembers the last scheduled pass of the clocks.
   *
   * Deliberately not audited: a pass happens every five minutes, and an entry
   * each time would bury the ten changes a person actually wants to see on the
   * health screen. The pass itself audits anything it did.
   */
  noteClockPass(value: string): void {
    repo.noteSystemSetting("clock.lastPass", value);
  },

  /**
   * A setting the system keeps for itself: the last clock pass, the events
   * cursor. Not audited, for the same reason as the pass - these change every
   * few minutes and would bury the changes a person made.
   */
  noteSystemSetting(key: string, value: string): void {
    const db = load();
    const row = db.settings.find((s) => s.key === key);
    if (row) {
      row.value = value;
      row.updatedAt = Date.now();
    } else {
      db.settings.push({ key, value, updatedBy: null, updatedAt: Date.now() });
    }
    save();
  },

  holidays(): string[] {
    return load().holidays.map((h) => h.date);
  },

  timers(): OpsTimer[] {
    return load().timers;
  },

  liveTimers(): OpsTimer[] {
    return load().timers.filter((t) => t.state === "running" || t.state === "warned");
  },

  startTimer(input: Omit<OpsTimer, "id" | "state" | "firedAt">): OpsTimer {
    const db = load();
    const timer: OpsTimer = { ...input, id: id("t"), state: "running", firedAt: null };
    db.timers.push(timer);
    audit({ actorId: input.ownerId, action: "timer.started", subjectType: "timer", subjectId: timer.id, before: null, after: timer.kind, reason: null });
    save();
    return timer;
  },

  markTimer(timerId: Id, state: OpsTimer["state"], firedAt: number | null = null): void {
    const db = load();
    const timer = db.timers.find((t) => t.id === timerId);
    if (!timer) return;
    const before = timer.state;
    timer.state = state;
    if (firedAt !== null) timer.firedAt = firedAt;
    audit({ actorId: null, action: "timer." + state, subjectType: "timer", subjectId: timerId, before, after: state, reason: null });
    save();
  },

  tasks(): OpsTask[] {
    return load().tasks;
  },

  openTasksFor(memberId: Id): OpsTask[] {
    return load()
      .tasks.filter((t) => t.state === "open" && t.assigneeId === memberId)
      .sort((a, b) => a.dueAt - b.dueAt);
  },

  task(taskId: Id): OpsTask | null {
    return load().tasks.find((t) => t.id === taskId) ?? null;
  },

  createTask(input: Omit<OpsTask, "id" | "state" | "outcome" | "doneBy" | "doneAt" | "createdAt">): OpsTask {
    const db = load();
    const task: OpsTask = {
      ...input,
      id: id("k"),
      state: "open",
      outcome: null,
      doneBy: null,
      doneAt: null,
      createdAt: Date.now(),
    };
    db.tasks.push(task);
    audit({ actorId: null, action: "task.created", subjectType: "task", subjectId: task.id, before: null, after: task.scope === "personal" ? "Private note" : task.title, reason: null });
    save();
    return task;
  },

  finishTask(taskId: Id, by: Id, outcome: string): void {
    const db = load();
    const task = db.tasks.find((t) => t.id === taskId);
    if (!task) return;
    task.state = "done";
    task.outcome = outcome.trim() || null;
    task.doneBy = by;
    task.doneAt = Date.now();
    audit({ actorId: by, action: "task.done", subjectType: "task", subjectId: taskId, before: "open", after: "done", reason: outcome.trim() || null });
    save();
  },

  messages(): OpsMessage[] {
    return load().messages;
  },

  draftsWaiting(): OpsMessage[] {
    return load()
      .messages.filter((m) => m.state === "draft")
      .sort((a, b) => a.createdAt - b.createdAt);
  },

  message(messageId: Id): OpsMessage | null {
    return load().messages.find((m) => m.id === messageId) ?? null;
  },

  editMessage(messageId: Id, patch: Pick<OpsMessage, "subject" | "body">, by: Id): void {
    const db = load();
    const message = db.messages.find((m) => m.id === messageId);
    if (!message || message.state !== "draft" || message.sendingAt) return;
    const before = message.subject + " / " + message.body.slice(0, 80);
    // The formatted copy was made from the old words; once they change, send the words the approver saw.
    if (reworded(message.body, patch.body)) delete message.htmlBody;
    message.subject = patch.subject;
    message.body = patch.body;
    audit({ actorId: by, action: "message.edited", subjectType: "message", subjectId: messageId, before, after: patch.subject, reason: null });
    save();
  },

  /** An unsent hand-written message thrown away (2 Dec). The audit row keeps who it was to and its subject. */
  deleteMessage(messageId: Id, by: Id): void {
    const db = load();
    const message = db.messages.find((m) => m.id === messageId);
    if (!message || message.sendingAt || !canDeleteDraft(message)) return;
    db.messages = db.messages.filter((m) => m.id !== messageId);
    audit({ actorId: by, action: "message.deleted", subjectType: "message", subjectId: messageId, before: message.to.join(", ") + " / " + message.subject, after: null, reason: null });
    save();
  },

  /** One person takes a draft to send it; a second is refused (1 Jan 2027). */
  claimMessage(messageId: Id, by: Id, now: number): ReturnType<typeof claimVerdict> {
    const message = load().messages.find((m) => m.id === messageId);
    if (!message) return "settled";
    const verdict = claimVerdict(message, now);
    if (verdict === "ok") {
      message.sendingAt = now;
      save();
    }
    if (verdict === "unknown") {
      const before = message.state;
      message.state = "failed";
      message.note = SEND_UNKNOWN_NOTE;
      delete message.sendingAt;
      audit({ actorId: by, action: "message.failed", subjectType: "message", subjectId: messageId, before, after: "failed", reason: SEND_UNKNOWN_NOTE });
      save();
    }
    return verdict;
  },

  /** Approval and the gate's verdict in one write, so neither can happen alone. */
  settleMessage(
    messageId: Id,
    by: Id,
    state: OpsMessage["state"],
    to: string[],
    note: string | null,
    providerMessageId?: string | null,
    cc?: string[],
  ): void {
    const db = load();
    const message = db.messages.find((m) => m.id === messageId);
    if (!message) return;
    const before = message.state;
    message.approvedBy = by;
    message.approvedAt = Date.now();
    message.state = state;
    message.note = note;
    delete message.sendingAt;
    message.to = to;
    if (cc !== undefined) message.cc = cc;
    if (state === "sent") message.sentAt = Date.now();
    if (providerMessageId !== undefined) message.providerMessageId = providerMessageId;
    audit({ actorId: by, action: "message." + state, subjectType: "message", subjectId: messageId, before, after: state, reason: note });
    save();
  },

  /**
   * Save a template's wording. Only the ops lead gets here (the screen checks
   * first), and the old wording is kept in the audit trail: "who changed the
   * chase email, and to what" is a question that gets asked.
   */
  saveTemplate(
    key: string,
    patch: { name: string; subject: string; body: string; approvedForAuto: boolean },
    by: Id,
  ): void {
    const db = load();
    const row = db.templates.find((t) => t.key === key);
    if (!row) return;
    const before = row.subject + " / " + row.body.slice(0, 120);
    row.name = patch.name;
    row.subject = patch.subject;
    row.body = patch.body;
    row.approvedForAuto = patch.approvedForAuto;
    row.updatedBy = by;
    row.updatedAt = Date.now();
    audit({
      actorId: by,
      action: "template.saved",
      subjectType: "template",
      subjectId: key,
      before,
      after: row.subject + " / " + row.body.slice(0, 120),
      reason: null,
    });
    save();
  },

  files(): OpsFile[] {
    return [...load().files].sort((a, b) => b.uploadedAt - a.uploadedAt);
  },

  file(fileId: Id): OpsFile | null {
    return load().files.find((f) => f.id === fileId) ?? null;
  },

  /**
   * Records a file that has already been written to R2 or to the folder.
   *
   * The row is written second on purpose: a row with no bytes behind it is a
   * broken link somebody will click a year from now, while bytes with no row
   * are only wasted space.
   */
  addFile(input: Omit<OpsFile, "id" | "uploadedAt">): OpsFile {
    const db = load();
    const row: OpsFile = { ...input, id: id("f"), uploadedAt: Date.now() };
    db.files.push(row);
    audit({
      actorId: input.uploadedBy,
      action: input.madeFrom ? "file.converted" : "file.kept",
      subjectType: "file",
      subjectId: row.id,
      before: null,
      after: row.kind + " · " + row.name,
      reason: null,
    });
    save();
    return row;
  },

  /* ── Leads: the front door ──────────────────────────────── */

  leads(): OpsLead[] {
    return [...load().leads].sort((a, b) => b.createdAt - a.createdAt);
  },

  lead(leadId: Id): OpsLead | null {
    return load().leads.find((l) => l.id === leadId) ?? null;
  },

  addLead(input: Omit<OpsLead, "id" | "createdAt" | "updatedAt">): OpsLead {
    const db = load();
    const now = Date.now();
    const row: OpsLead = { ...input, id: id("ld"), createdAt: now, updatedAt: now };
    db.leads.push(row);
    audit({
      actorId: input.createdBy,
      action: "lead.created",
      subjectType: "lead",
      subjectId: row.id,
      before: null,
      after: row.company + " · " + row.source,
      reason: null,
    });
    save();
    return row;
  },

  /**
   * Changes one lead, and records what changed and why.
   *
   * Every move a lead makes goes through here, so "who decided this company
   * was finance" and "why was this closed" always have an answer.
   */
  patchLead(leadId: Id, patch: Partial<OpsLead>, by: Id, what: string, reason: string | null = null): void {
    const db = load();
    const row = db.leads.find((l) => l.id === leadId);
    if (!row) return;
    const before = row.state;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({
      actorId: by,
      action: what,
      subjectType: "lead",
      subjectId: row.id,
      before,
      after: row.state,
      reason,
    });
    save();
  },

  /* ── The client agreement ───────────────────────────────── */

  agreements(): OpsEsa[] {
    return [...load().agreements].sort((a, b) => b.updatedAt - a.updatedAt);
  },

  agreement(esaId: Id): OpsEsa | null {
    return load().agreements.find((e) => e.id === esaId) ?? null;
  },

  /* ── Clients (15, Phase 2 step 19) ─────────────────────── */

  clientIn(clientId: Id): OpsClient | null {
    return load().clients.find((c) => c.id === clientId) ?? null;
  },

  addClient(input: Omit<OpsClient, "id" | "createdAt" | "updatedAt">): OpsClient {
    const db = load();
    const now = Date.now();
    const row: OpsClient = { ...input, id: id("cl"), createdAt: now, updatedAt: now };
    db.clients.push(row);
    audit({
      actorId: input.ownerId,
      action: "client.created",
      subjectType: "client",
      subjectId: row.id,
      before: null,
      after: row.name + " · " + row.stage,
      reason: null,
    });
    save();
    return row;
  },

  patchClient(clientId: Id, patch: Partial<OpsClient>, by: Id, what: string, reason: string | null = null): void {
    const db = load();
    const row = db.clients.find((c) => c.id === clientId);
    if (!row) return;
    // An owner move is the one change where the stage is not the story.
    const before = row.stage;
    const wasOwner = row.ownerId;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({
      actorId: by,
      action: what,
      subjectType: "client",
      subjectId: row.id,
      before: patch.ownerId ? wasOwner : before,
      after: patch.ownerId ? row.ownerId : row.stage,
      reason,
    });
    save();
  },

  deleteClient(clientId: Id, by: Id): { ok: boolean; name?: string } {
    const db = load();
    const targets = clientDeletionTargets(db, clientId);
    if (!targets) return { ok: false };

    const { allSubjectIds } = targets;
    db.clients = db.clients.filter((c) => c.id !== clientId);
    db.positions = db.positions.filter((p) => !targets.positionIds.has(p.id));
    db.leads = db.leads.filter((l) => !targets.leadIds.has(l.id));
    db.agreements = db.agreements.filter((a) => !targets.esaIds.has(a.id));
    db.meetings = db.meetings.filter((m) => !targets.meetingIds.has(m.id));
    db.requirements = db.requirements.filter((r) => !targets.requirementIds.has(r.id));
    db.clientSets = db.clientSets.filter((s) => !targets.setIds.has(s.id));
    db.holds = db.holds.filter((h) => !targets.holdIds.has(h.id));
    db.interviews = db.interviews.filter((i) => !targets.interviewIds.has(i.id));
    db.references = db.references.filter((r) => !targets.referenceIds.has(r.id));
    db.placements = db.placements.filter((p) => !targets.placementIds.has(p.id));
    db.invoices = db.invoices.filter((i) => !targets.invoiceIds.has(i.id));
    db.guarantees = db.guarantees.filter((g) => !targets.guaranteeIds.has(g.id));
    db.closeChecklists = db.closeChecklists.filter((c) => !targets.checklistIds.has(c.id));
    db.ads = db.ads.filter((a) => !targets.adIds.has(a.id));

    db.timers = db.timers.filter((t) => !allSubjectIds.has(t.subjectId));
    db.tasks = db.tasks.filter((t) => !(t.subjectId && allSubjectIds.has(t.subjectId)));
    db.messages = db.messages.filter((m) => !(m.subjectId && allSubjectIds.has(m.subjectId)));
    db.inbound = db.inbound.filter((i) => i.clientId !== clientId && !(i.subjectId && allSubjectIds.has(i.subjectId)));
    db.files = db.files.filter((f) => !(f.subjectId && allSubjectIds.has(f.subjectId)));
    db.calls = db.calls.filter((c) => !(c.subjectId && allSubjectIds.has(c.subjectId)));
    db.outbox = db.outbox.filter((o) => !(o.subjectId && allSubjectIds.has(o.subjectId)));
    db.aiRuns = db.aiRuns.filter((r) => !(r.subjectId && allSubjectIds.has(r.subjectId)));

    audit({
      actorId: by,
      action: "client.deleted",
      subjectType: "client",
      subjectId: clientId,
      before: targets.clientName,
      after: null,
      reason: null,
    });
    save();
    return { ok: true, name: targets.clientName };
  },

  /* ── Client sets (15, Phase 4) ──────────────────────────── */

  clientSetIn(setId: Id): OpsClientSet | null {
    return load().clientSets.find((r) => r.id === setId) ?? null;
  },

  addClientSet(input: Omit<OpsClientSet, "id" | "createdAt" | "updatedAt">): OpsClientSet {
    const db = load();
    const now = Date.now();
    const row: OpsClientSet = { ...input, id: id("set"), createdAt: now, updatedAt: now };
    db.clientSets.push(row);
    audit({
      actorId: null,
      action: "clientSet.ready",
      subjectType: "clientSet",
      subjectId: row.id,
      before: null,
      after: row.name,
      reason: null,
    });
    save();
    return row;
  },

  patchClientSet(setId: Id, patch: Partial<OpsClientSet>, by: Id | null, what: string, reason: string | null = null): void {
    const db = load();
    const row = db.clientSets.find((r) => r.id === setId);
    if (!row) return;
    const before = row.state;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({ actorId: by, action: what, subjectType: "clientSet", subjectId: row.id, before, after: row.state, reason });
    save();
  },

  /* ── Holds (15, Phase 4 steps 12 and 13) ────────────────── */

  holdIn(holdId: Id): OpsHold | null {
    return load().holds.find((h) => h.id === holdId) ?? null;
  },

  addHold(input: Omit<OpsHold, "id" | "createdAt" | "updatedAt">): OpsHold {
    const db = load();
    const now = Date.now();
    const row: OpsHold = { ...input, id: id("hold"), createdAt: now, updatedAt: now };
    db.holds.push(row);
    audit({
      actorId: null,
      action: "hold.proposed",
      subjectType: "hold",
      subjectId: row.id,
      before: null,
      after: row.openingTaId,
      reason: row.reason,
    });
    save();
    return row;
  },

  patchHold(holdId: Id, patch: Partial<OpsHold>, by: Id | null, what: string, reason: string | null = null): void {
    const db = load();
    const row = db.holds.find((h) => h.id === holdId);
    if (!row) return;
    const before = row.state;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({ actorId: by, action: what, subjectType: "hold", subjectId: row.id, before, after: row.state, reason });
    save();
  },

  /* ── Requirements and positions (15, Phase 3) ───────────── */

  requirementIn(requirementId: Id): OpsRequirement | null {
    return load().requirements.find((r) => r.id === requirementId) ?? null;
  },

  addRequirement(input: Omit<OpsRequirement, "id" | "createdAt" | "updatedAt">): OpsRequirement {
    const db = load();
    const now = Date.now();
    const row: OpsRequirement = { ...input, id: id("req"), createdAt: now, updatedAt: now };
    db.requirements.push(row);
    audit({
      actorId: input.ownerId,
      action: "requirement.saved",
      subjectType: "requirement",
      subjectId: row.id,
      before: null,
      after: "version " + row.version,
      reason: null,
    });
    save();
    return row;
  },

  patchRequirement(requirementId: Id, patch: Partial<OpsRequirement>, by: Id | null, what: string, reason: string | null = null): void {
    const db = load();
    const row = db.requirements.find((r) => r.id === requirementId);
    if (!row) return;
    const before = row.practical ? "practical" : "not practical";
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({
      actorId: by,
      action: what,
      subjectType: "requirement",
      subjectId: row.id,
      before,
      after: row.practical ? "practical" : "not practical",
      reason,
    });
    save();
  },

  positionIn(positionId: Id): OpsPosition | null {
    return load().positions.find((p) => p.id === positionId) ?? null;
  },

  addPosition(input: Omit<OpsPosition, "id" | "createdAt" | "updatedAt">): OpsPosition {
    const db = load();
    const now = Date.now();
    const row: OpsPosition = { ...input, id: id("pos"), createdAt: now, updatedAt: now };
    db.positions.push(row);
    audit({
      actorId: input.ownerId,
      action: "position.handedOver",
      subjectType: "position",
      subjectId: row.id,
      before: null,
      after: row.title,
      reason: null,
    });
    save();
    return row;
  },

  patchPosition(positionId: Id, patch: Partial<OpsPosition>, by: Id | null, what: string, reason: string | null = null): void {
    const db = load();
    const row = db.positions.find((p) => p.id === positionId);
    if (!row) return;
    const before = row.stage;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({ actorId: by, action: what, subjectType: "position", subjectId: row.id, before, after: row.stage, reason });
    save();
  },

  /* ── Talent Pulse (15, Phase 3 steps 14 and 15) ─────────── */

  issueIn(issueId: Id): OpsTalentPulseIssue | null {
    return load().talentPulse.find((i) => i.id === issueId) ?? null;
  },

  addIssue(input: Omit<OpsTalentPulseIssue, "id" | "createdAt" | "updatedAt">): OpsTalentPulseIssue {
    const db = load();
    const now = Date.now();
    const row: OpsTalentPulseIssue = { ...input, id: id("tp"), createdAt: now, updatedAt: now };
    db.talentPulse.push(row);
    audit({
      actorId: input.ownerId,
      action: "talentPulse.compiled",
      subjectType: "talentPulse",
      subjectId: row.id,
      before: null,
      after: row.weekOf + ", " + row.lines.length + " positions",
      reason: null,
    });
    save();
    return row;
  },

  patchIssue(issueId: Id, patch: Partial<OpsTalentPulseIssue>, by: Id | null, what: string, reason: string | null = null): void {
    const db = load();
    const row = db.talentPulse.find((i) => i.id === issueId);
    if (!row) return;
    const before = row.state;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({ actorId: by, action: what, subjectType: "talentPulse", subjectId: row.id, before, after: row.state, reason });
    save();
  },

  /* ── The AI layer's ledger (15, Phase 9 step 1) ─────────── */

  aiRunIn(runId: Id): OpsAiRun | null {
    return load().aiRuns.find((r) => r.id === runId) ?? null;
  },

  addChatRow(input: Omit<OpsChatRow, "id">): OpsChatRow {
    const db = load();
    const row: OpsChatRow = { ...input, id: id("ch") };
    db.chat.push(row);
    // Not audited: the thread is its own record, and the action a button
    // runs writes its own trail as it always did.
    save();
    return row;
  },

  addChatThread(input: Omit<OpsChatThread, "id">): OpsChatThread {
    const db = load();
    const thread: OpsChatThread = { ...input, id: id("ct") };
    db.chatThreads.push(thread);
    save();
    return thread;
  },

  renameChatThread(threadId: Id, name: string): void {
    const db = load();
    const thread = db.chatThreads.find((t) => t.id === threadId);
    if (!thread) return;
    thread.name = name;
    save();
  },

  /** The chat and every line of it. "" is the person's rows from before chats had names. */
  deleteChatThread(memberId: Id, threadId: Id): void {
    const db = load();
    db.chatThreads = db.chatThreads.filter((t) => !(t.id === threadId && t.memberId === memberId));
    db.chat = db.chat.filter((r) => !(r.memberId === memberId && (r.thread ?? "") === threadId));
    save();
  },

  updateChatRow(rowId: Id, patch: Partial<Pick<OpsChatRow, "state" | "text" | "actionName">>): void {
    const db = load();
    const row = db.chat.find((r) => r.id === rowId);
    if (!row) return;
    Object.assign(row, patch);
    save();
  },

  addAiRun(input: Omit<OpsAiRun, "id">): OpsAiRun {
    const db = load();
    const row: OpsAiRun = { ...input, id: id("ai") };
    db.aiRuns.push(row);
    // Not audited: these are the audit for the AI layer, and a row per ask
    // would double every trail. The outcome below is audited, because that is
    // a person's decision.
    save();
    return row;
  },

  recordAiOutcome(runId: Id, outcome: string, kept: unknown, by: Id): void {
    const db = load();
    const row = db.aiRuns.find((r) => r.id === runId);
    if (!row) return;
    row.outcome = outcome;
    row.kept = kept;
    audit({
      actorId: by,
      action: "ai." + outcome,
      subjectType: row.subjectType ?? "ai",
      subjectId: row.subjectId ?? row.id,
      before: row.task,
      after: outcome,
      reason: row.model,
    });
    save();
  },

  /* ── Paid adverts (15, Phase 3 step 12) ─────────────────── */

  adIn(adId: Id): OpsAd | null {
    return load().ads.find((a) => a.id === adId) ?? null;
  },

  addAd(input: Omit<OpsAd, "id" | "createdAt" | "updatedAt">): OpsAd {
    const db = load();
    const now = Date.now();
    const row: OpsAd = { ...input, id: id("ad"), createdAt: now, updatedAt: now };
    db.ads.push(row);
    audit({
      actorId: input.ownerId,
      action: "ad.requested",
      subjectType: "ad",
      subjectId: row.id,
      before: null,
      after: row.channel + ", " + row.title,
      reason: null,
    });
    save();
    return row;
  },

  patchAd(adId: Id, patch: Partial<OpsAd>, by: Id | null, what: string, reason: string | null = null): void {
    const db = load();
    const row = db.ads.find((a) => a.id === adId);
    if (!row) return;
    const before = row.state;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({ actorId: by, action: what, subjectType: "ad", subjectId: row.id, before, after: row.state, reason });
    save();
  },

  /* ── Guarantees and the close checklist (15, Phase 7) ───── */

  guaranteeIn(guaranteeId: Id): OpsGuarantee | null {
    return load().guarantees.find((g) => g.id === guaranteeId) ?? null;
  },

  addGuarantee(input: Omit<OpsGuarantee, "id" | "createdAt" | "updatedAt">): OpsGuarantee {
    const db = load();
    const now = Date.now();
    const row: OpsGuarantee = { ...input, id: id("gar"), createdAt: now, updatedAt: now };
    db.guarantees.push(row);
    audit({
      actorId: input.ownerId,
      action: "guarantee.started",
      subjectType: "guarantee",
      subjectId: row.id,
      before: null,
      after: row.candidateName,
      reason: null,
    });
    save();
    return row;
  },

  patchGuarantee(
    guaranteeId: Id,
    patch: Partial<OpsGuarantee>,
    by: Id | null,
    what: string,
    reason: string | null = null,
  ): void {
    const db = load();
    const row = db.guarantees.find((g) => g.id === guaranteeId);
    if (!row) return;
    const before = row.state;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({ actorId: by, action: what, subjectType: "guarantee", subjectId: row.id, before, after: row.state, reason });
    save();
  },

  checklistIn(checklistId: Id): OpsCloseChecklist | null {
    return load().closeChecklists.find((c) => c.id === checklistId) ?? null;
  },

  addChecklist(input: Omit<OpsCloseChecklist, "id" | "createdAt" | "updatedAt">): OpsCloseChecklist {
    const db = load();
    const now = Date.now();
    const row: OpsCloseChecklist = { ...input, id: id("cls"), createdAt: now, updatedAt: now };
    db.closeChecklists.push(row);
    audit({
      actorId: input.ownerId,
      action: "close.opened",
      subjectType: "close",
      subjectId: row.id,
      before: null,
      after: row.trigger,
      reason: null,
    });
    save();
    return row;
  },

  patchChecklist(
    checklistId: Id,
    patch: Partial<OpsCloseChecklist>,
    by: Id | null,
    what: string,
    reason: string | null = null,
  ): void {
    const db = load();
    const row = db.closeChecklists.find((c) => c.id === checklistId);
    if (!row) return;
    const before = row.completedAt ? "closed" : "open";
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({
      actorId: by,
      action: what,
      subjectType: "close",
      subjectId: row.id,
      before,
      after: row.completedAt ? "closed" : "open",
      reason,
    });
    save();
  },

  /* ── Placements, invoices and payments (15, Phase 6) ────── */

  placementIn(placementId: Id): OpsPlacement | null {
    return load().placements.find((p) => p.id === placementId) ?? null;
  },

  addPlacement(input: Omit<OpsPlacement, "id" | "createdAt" | "updatedAt">): OpsPlacement {
    const db = load();
    const now = Date.now();
    const row: OpsPlacement = { ...input, id: id("plc"), createdAt: now, updatedAt: now };
    db.placements.push(row);
    audit({
      actorId: input.ownerId,
      action: "placement.taken",
      subjectType: "placement",
      subjectId: row.id,
      before: null,
      after: row.candidateName,
      reason: null,
    });
    save();
    return row;
  },

  patchPlacement(
    placementId: Id,
    patch: Partial<OpsPlacement>,
    by: Id | null,
    what: string,
    reason: string | null = null,
  ): void {
    const db = load();
    const row = db.placements.find((p) => p.id === placementId);
    if (!row) return;
    const before = row.state;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({ actorId: by, action: what, subjectType: "placement", subjectId: row.id, before, after: row.state, reason });
    save();
  },

  invoiceIn(invoiceId: Id): OpsInvoice | null {
    return load().invoices.find((i) => i.id === invoiceId) ?? null;
  },

  addInvoice(input: Omit<OpsInvoice, "id" | "createdAt" | "updatedAt">): OpsInvoice {
    const db = load();
    const now = Date.now();
    const row: OpsInvoice = { ...input, id: id("inv"), createdAt: now, updatedAt: now };
    db.invoices.push(row);
    audit({
      actorId: input.ownerId,
      action: "invoice.drafted",
      subjectType: "invoice",
      subjectId: row.id,
      before: null,
      after: row.number,
      reason: null,
    });
    save();
    return row;
  },

  patchInvoice(
    invoiceId: Id,
    patch: Partial<OpsInvoice>,
    by: Id | null,
    what: string,
    reason: string | null = null,
  ): void {
    const db = load();
    const row = db.invoices.find((i) => i.id === invoiceId);
    if (!row) return;
    const before = row.state;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({ actorId: by, action: what, subjectType: "invoice", subjectId: row.id, before, after: row.state, reason });
    save();
  },

  /* ── Interviews and references (15, Phase 5) ────────────── */

  interviewIn(interviewId: Id): OpsInterview | null {
    return load().interviews.find((i) => i.id === interviewId) ?? null;
  },

  addInterview(input: Omit<OpsInterview, "id" | "createdAt" | "updatedAt">): OpsInterview {
    const db = load();
    const now = Date.now();
    const row: OpsInterview = { ...input, id: id("int"), createdAt: now, updatedAt: now };
    db.interviews.push(row);
    audit({
      actorId: input.ownerId,
      action: "interview.started",
      subjectType: "interview",
      subjectId: row.id,
      before: null,
      after: row.candidateName + ", round " + row.round,
      reason: null,
    });
    save();
    return row;
  },

  patchInterview(
    interviewId: Id,
    patch: Partial<OpsInterview>,
    by: Id | null,
    what: string,
    reason: string | null = null,
  ): void {
    const db = load();
    const row = db.interviews.find((i) => i.id === interviewId);
    if (!row) return;
    const before = row.state;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({ actorId: by, action: what, subjectType: "interview", subjectId: row.id, before, after: row.state, reason });
    save();
  },

  referenceIn(referenceId: Id): OpsReferenceRequest | null {
    return load().references.find((r) => r.id === referenceId) ?? null;
  },

  addReference(input: Omit<OpsReferenceRequest, "id" | "createdAt" | "updatedAt">): OpsReferenceRequest {
    const db = load();
    const now = Date.now();
    const row: OpsReferenceRequest = { ...input, id: id("ref"), createdAt: now, updatedAt: now };
    db.references.push(row);
    audit({
      actorId: input.ownerId,
      action: "reference.requested",
      subjectType: "reference",
      subjectId: row.id,
      before: null,
      after: row.candidateName,
      reason: null,
    });
    save();
    return row;
  },

  patchReference(
    referenceId: Id,
    patch: Partial<OpsReferenceRequest>,
    by: Id | null,
    what: string,
    reason: string | null = null,
  ): void {
    const db = load();
    const row = db.references.find((r) => r.id === referenceId);
    if (!row) return;
    const before = row.state;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({ actorId: by, action: what, subjectType: "reference", subjectId: row.id, before, after: row.state, reason });
    save();
  },

  /* ── The weekly report (15, Phase 7 step 9) ─────────────── */

  reportIn(reportId: Id): OpsReport | null {
    return load().reports.find((r) => r.id === reportId) ?? null;
  },

  addReport(input: Omit<OpsReport, "id" | "createdAt" | "updatedAt">): OpsReport {
    const db = load();
    const now = Date.now();
    const row: OpsReport = { ...input, id: id("rep"), createdAt: now, updatedAt: now };
    db.reports.push(row);
    audit({
      actorId: input.ownerId,
      action: "report.built",
      subjectType: "report",
      subjectId: row.id,
      before: null,
      after: row.weekOf + ", " + row.rows.length + " positions",
      reason: row.note,
    });
    save();
    return row;
  },

  patchReport(reportId: Id, patch: Partial<OpsReport>, by: Id | null, what: string, reason: string | null = null): void {
    const db = load();
    const row = db.reports.find((r) => r.id === reportId);
    if (!row) return;
    const before = row.state;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({ actorId: by, action: what, subjectType: "report", subjectId: row.id, before, after: row.state, reason });
    save();
  },

  addAgreement(input: Omit<OpsEsa, "id" | "createdAt" | "updatedAt">): OpsEsa {
    const db = load();
    const now = Date.now();
    const row: OpsEsa = { ...input, id: id("esa"), createdAt: now, updatedAt: now };
    db.agreements.push(row);
    audit({
      actorId: input.ownerId,
      action: "esa.started",
      subjectType: "esa",
      subjectId: row.id,
      before: null,
      after: "version " + row.version,
      reason: null,
    });
    save();
    return row;
  },

  patchAgreement(esaId: Id, patch: Partial<OpsEsa>, by: Id, what: string, reason: string | null = null): void {
    const db = load();
    const row = db.agreements.find((e) => e.id === esaId);
    if (!row) return;
    const before = row.state;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({ actorId: by, action: what, subjectType: "esa", subjectId: row.id, before, after: row.state, reason });
    save();
  },

  /**
   * Writes a message into the one way out (15, Phase 1 step 16).
   *
   * Every message starts here as a draft and leaves through the gate. Until
   * now the only drafts were the sample ones, because nothing in Phase 1
   * wrote to a client; the agreement is the first thing that does.
   */
  draftMessage(
    input: Omit<
      OpsMessage,
      "id" | "state" | "approvedBy" | "approvedAt" | "sentAt" | "providerMessageId" | "note" | "createdAt" | "attachmentFileIds"
    > & { attachmentFileIds?: Id[] },
  ): OpsMessage {
    const db = load();
    const row: OpsMessage = {
      ...input,
      attachmentFileIds: input.attachmentFileIds ?? [],
      id: id("msg"),
      state: "draft",
      approvedBy: null,
      approvedAt: null,
      sentAt: null,
      providerMessageId: null,
      note: null,
      createdAt: Date.now(),
    };
    db.messages.push(row);
    audit({
      actorId: row.createdBy ?? null,
      action: "message.drafted",
      subjectType: "message",
      subjectId: row.id,
      before: null,
      after: row.channel + " to " + row.to.join(", "),
      reason: row.templateKey,
    });
    save();
    return row;
  },

  /* ── Meetings with a client ─────────────────────────────── */

  /** Stops named clocks, with the reason they stopped. */
  cancelTimers(timerIds: Id[], by: Id, reason: string): void {
    const db = load();
    let stopped = 0;
    for (const timerId of timerIds) {
      const timer = db.timers.find((t) => t.id === timerId);
      if (!timer || (timer.state !== "running" && timer.state !== "warned")) continue;
      timer.state = "cancelled";
      stopped += 1;
      audit({ actorId: by, action: "timer.cancelled", subjectType: "timer", subjectId: timer.id, before: "running", after: "cancelled", reason });
    }
    if (stopped) save();
  },

  meetings(): OpsMeeting[] {
    return [...load().meetings].sort((a, b) => b.at - a.at);
  },

  meeting(meetingId: Id): OpsMeeting | null {
    return load().meetings.find((m) => m.id === meetingId) ?? null;
  },

  addMeeting(input: Omit<OpsMeeting, "id" | "createdAt" | "updatedAt">): OpsMeeting {
    const db = load();
    const now = Date.now();
    const row: OpsMeeting = { ...input, id: id("mt"), createdAt: now, updatedAt: now };
    db.meetings.push(row);
    audit({
      actorId: input.bookedBy,
      action: "meeting.booked",
      subjectType: "meeting",
      subjectId: row.id,
      before: null,
      after: new Date(row.at).toISOString().slice(0, 16),
      reason: null,
    });
    save();
    return row;
  },

  patchMeeting(meetingId: Id, patch: Partial<OpsMeeting>, by: Id, what: string, reason: string | null = null): void {
    const db = load();
    const row = db.meetings.find((m) => m.id === meetingId);
    if (!row) return;
    const before = row.state;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({
      actorId: by,
      action: what,
      subjectType: "meeting",
      subjectId: row.id,
      before,
      after: row.state,
      reason,
    });
    save();
  },

  /* ── Calls, by a person, never by the system ─────────────────────────── */

  calls(): OpsCallLog[] {
    return [...load().calls].sort((a, b) => b.at - a.at);
  },

  logCall(input: Omit<OpsCallLog, "id" | "at">): OpsCallLog {
    const db = load();
    const row: OpsCallLog = { ...input, id: id("c"), at: Date.now() };
    db.calls.push(row);
    audit({
      actorId: input.by,
      action: "call.logged",
      subjectType: "call",
      subjectId: row.id,
      before: null,
      after: input.to,
      reason: input.outcome,
    });
    save();
    return row;
  },

  updateCall(callId: Id, patch: { to: string; spokeTo: string; outcome: string }, by: Id): void {
    const db = load();
    const row = db.calls.find((c) => c.id === callId);
    if (!row) return;
    const before = row.to + " · " + row.spokeTo + " · " + row.outcome;
    Object.assign(row, patch);
    audit({ actorId: by, action: "call.edited", subjectType: "call", subjectId: callId, before, after: patch.to + " · " + patch.spokeTo + " · " + patch.outcome, reason: null });
    save();
  },

  /** The audit keeps what the deleted call said. */
  removeCall(callId: Id, by: Id): void {
    const db = load();
    const row = db.calls.find((c) => c.id === callId);
    if (!row) return;
    db.calls = db.calls.filter((c) => c.id !== callId);
    audit({ actorId: by, action: "call.deleted", subjectType: "call", subjectId: callId, before: row.to + " · " + row.spokeTo + " · " + row.outcome, after: null, reason: null });
    save();
  },

  /* ── Holidays: the days the office is shut ───────────────────────────── */

  holidayList(): { date: string; name: string }[] {
    return [...load().holidays].sort((a, b) => a.date.localeCompare(b.date));
  },

  /** Adds days, skipping any already on the list. Returns how many were new. */
  addHolidays(days: { date: string; name: string }[], by: Id): number {
    const db = load();
    let added = 0;
    for (const day of days) {
      if (db.holidays.some((h) => h.date === day.date)) continue;
      db.holidays.push(day);
      added += 1;
    }
    if (added) {
      audit({ actorId: by, action: "holidays.added", subjectType: "holidays", subjectId: "list", before: null, after: String(added), reason: null });
      save();
    }
    return added;
  },

  removeHoliday(date: string, by: Id): boolean {
    const db = load();
    const at = db.holidays.findIndex((h) => h.date === date);
    if (at === -1) return false;
    db.holidays.splice(at, 1);
    audit({ actorId: by, action: "holiday.removed", subjectType: "holidays", subjectId: date, before: date, after: null, reason: null });
    save();
    return true;
  },

  /* ── The baseline: how bad it is today ──────────────────────────────── */

  baseline(): OpsBaseline[] {
    return [...load().baseline].sort((a, b) => b.at - a.at);
  },

  addBaseline(input: Omit<OpsBaseline, "id" | "at">): OpsBaseline {
    const db = load();
    const row: OpsBaseline = { ...input, id: id("b"), at: Date.now() };
    db.baseline.push(row);
    audit({ actorId: input.by, action: "baseline.recorded", subjectType: "baseline", subjectId: row.id, before: null, after: input.measure + " = " + input.value, reason: input.note || null });
    save();
    return row;
  },

  /* ── The window to the TA System ─────────────────────────────────────── */

  /**
   * Keeps the last hundred calls only. The screens ask "is it working now",
   * which the newest few answer; keeping every call would grow for ever and
   * tell nobody anything more.
   */
  logTaCall(input: Omit<OpsTaCall, "id" | "at">): void {
    const db = load();
    db.taCalls.push({ ...input, id: id("tc"), at: Date.now() });
    if (db.taCalls.length > 100) db.taCalls.splice(0, db.taCalls.length - 100);
    save();
  },

  taCalls(): OpsTaCall[] {
    return [...load().taCalls].sort((a, b) => b.at - a.at);
  },

  outbox(): OpsOutboxItem[] {
    return [...load().outbox].sort((a, b) => a.createdAt - b.createdAt);
  },

  queueWrite(input: Omit<OpsOutboxItem, "id" | "state" | "attempts" | "lastError" | "nextTryAt" | "createdAt" | "sentAt">): OpsOutboxItem {
    const db = load();
    // The same key twice is the same intention twice: the first row stands.
    const already = db.outbox.find((o) => o.idempotencyKey === input.idempotencyKey);
    if (already) return already;
    const row: OpsOutboxItem = {
      ...input,
      id: id("o"),
      state: "queued",
      attempts: 0,
      lastError: null,
      nextTryAt: null,
      createdAt: Date.now(),
      sentAt: null,
    };
    db.outbox.push(row);
    audit({ actorId: null, action: "outbox.queued", subjectType: "outbox", subjectId: row.id, before: null, after: input.path, reason: null });
    save();
    return row;
  },

  /** A write that must not reach TA any more (17 Dec: its opening was connected by a pasted id). Never one already sent. */
  withdrawOutbox(itemId: Id, by: Id | null, reason: string): void {
    const db = load();
    const row = db.outbox.find((o) => o.id === itemId);
    if (!row || row.state === "sent") return;
    db.outbox = db.outbox.filter((o) => o.id !== itemId);
    audit({ actorId: by, action: "outbox.withdrawn", subjectType: "outbox", subjectId: row.id, before: row.path, after: null, reason });
    save();
  },

  /** The result of one attempt. A write that is only waiting is not a failure. */
  recordOutboxTry(itemId: Id, result: { ok: boolean; error?: string; nextTryAt?: number | null; state?: OpsOutboxItem["state"] }): void {
    const db = load();
    const row = db.outbox.find((o) => o.id === itemId);
    if (!row) return;
    row.attempts += 1;
    if (result.ok) {
      row.state = "sent";
      row.sentAt = Date.now();
      row.lastError = null;
      row.nextTryAt = null;
    } else {
      row.state = result.state ?? "queued";
      row.lastError = result.error ?? "The TA System could not be reached.";
      row.nextTryAt = result.nextTryAt ?? null;
    }
    audit({
      actorId: null,
      action: result.ok ? "outbox.sent" : row.state === "failed" ? "outbox.givenUp" : "outbox.waiting",
      subjectType: "outbox",
      subjectId: row.id,
      before: row.path,
      after: String(row.attempts) + " tries",
      reason: row.lastError,
    });
    save();
  },

  events(): OpsEvent[] {
    return [...load().events].sort((a, b) => b.receivedAt - a.receivedAt);
  },

  /** Records an event once. The same TA event twice is kept once. */
  addEvent(input: Omit<OpsEvent, "id" | "receivedAt">): OpsEvent | null {
    const db = load();
    if (db.events.some((e) => e.taEventId === input.taEventId)) return null;
    const row: OpsEvent = { ...input, id: id("e"), receivedAt: Date.now() };
    db.events.push(row);
    save();
    return row;
  },

  /** A setting as a number, with the plan's value if somebody deleted the row. */
  number(key: string, fallback: number): number {
    const value = load().settings.find((s) => s.key === key)?.value;
    return typeof value === "number" ? value : fallback;
  },

  switchedOn(key: string): boolean {
    return load().settings.find((s) => s.key === key)?.value === true;
  },

  /**
   * One pass of the clocks (15, Phase 1 steps 13 and 15).
   *
   * Clocks warn, then fire and leave a task. Open tasks that nobody has done
   * move up the ladder. The whole point is that neither depends on a person
   * remembering, so this runs on every visit to the inbox and can also be
   * pressed by hand while we are building.
   */
  runClocks(now = Date.now()): { warned: number; fired: number; escalated: number } {
    const db = load();
    if (!db.settings.some((s) => s.key === "switch.timersEnabled" && s.value === true)) {
      return { warned: 0, fired: 0, escalated: 0 };
    }

    let warned = 0;
    let fired = 0;
    for (const action of tick(db.timers, now)) {
      const timer = db.timers.find((t) => t.id === action.timerId);
      if (!timer) continue;
      timer.state = action.state;
      if (action.state === "warned") {
        warned += 1;
        continue;
      }
      fired += 1;
      timer.firedAt = now;
      if (action.task) {
        repo.createTask({ ...action.task, dueAt: now });
      }
      audit({ actorId: null, action: "timer.fired", subjectType: "timer", subjectId: timer.id, before: "running", after: "fired", reason: null });
    }

    const rules = {
      leadAfterHours: repo.number("escalation.leadAfterHours", 24),
      directorAfterHours: repo.number("escalation.directorAfterHours", 72),
    };
    let escalated = 0;
    for (const task of db.tasks) {
      const move = escalationFor(task, db.members, rules, now);
      if (!move) continue;
      const before = task.assigneeId;
      task.assigneeId = move.toMemberId;
      task.body = task.body + "\n\nPassed on: " + move.note;
      escalated += 1;
      audit({ actorId: null, action: "task.escalated", subjectType: "task", subjectId: task.id, before, after: move.toMemberId, reason: move.note });
    }

    if (warned || fired || escalated) save();
    return { warned, fired, escalated };
  },

  /**
   * The client answered. Every chase for that subject stops at once, which is
   * what stops a client who has replied being chased again (15, step 17).
   * Clocks that measure something real are left running.
   */
  recordReply(subjectType: string, subjectId: Id, by: Id): number {
    const db = load();
    const stopped = cancelledByReply(db.timers, subjectType, subjectId);
    for (const timer of stopped) {
      timer.state = "cancelled";
      audit({ actorId: by, action: "timer.cancelled", subjectType: "timer", subjectId: timer.id, before: "running", after: "cancelled", reason: "The client replied." });
    }
    if (stopped.length) save();
    return stopped.length;
  },

  /**
   * One arrival. The mail server's own id is the key: a second pass over the
   * same mailbox must never record the same email twice, which is the bug the
   * TA System fixed by hand after a candidate was answered twice (2 Oct).
   */
  noteSetMail(inboundId: Id, meta: NonNullable<OpsInbound["setMailMeta"]>, note: string): void {
    const row = load().inbound.find((i) => i.id === inboundId);
    if (!row) return;
    row.setMailMeta = meta;
    row.note = note;
    save();
  },

  recordInbound(mail: Omit<OpsInbound, "id" | "readState">): { id: Id; already: boolean } {
    const db = load();
    const seen = db.inbound.find((i) => i.providerId === mail.providerId);
    if (seen) return { id: seen.id, already: true };
    // Our own mail read back from Sent Items is never "new": nobody has to answer it.
    const row: OpsInbound = {
      ...mail,
      id: id("in"),
      readState: mail.direction === "out" ? "actioned" : mail.subjectId ? "filed" : "new",
    };
    db.inbound.push(row);
    audit({
      actorId: null,
      action: "inbound.recorded",
      subjectType: "inbound",
      subjectId: row.id,
      before: null,
      after: row.matchedBy,
      reason: row.note,
    });
    save();
    return { id: row.id, already: false };
  },

  /** A person says what it belongs to. */
  fileInbound(inboundId: Id, subjectType: string, subjectId: Id, by: Id): void {
    const db = load();
    const row = db.inbound.find((i) => i.id === inboundId);
    if (!row) return;
    const before = row.subjectId;
    row.subjectType = subjectType;
    row.subjectId = subjectId;
    row.matchedBy = "manual";
    row.readState = "filed";
    row.note = "Filed by hand.";
    audit({ actorId: by, action: "inbound.filed", subjectType: "inbound", subjectId: inboundId, before, after: subjectId, reason: null });
    save();
  },

  markInboundActioned(inboundId: Id, by: Id): void {
    const db = load();
    const row = db.inbound.find((i) => i.id === inboundId);
    if (!row) return;
    row.readState = "actioned";
    audit({ actorId: by, action: "inbound.actioned", subjectType: "inbound", subjectId: inboundId, before: "filed", after: "actioned", reason: null });
    save();
  },

  markNotEnquiry(inboundId: Id, reason: string, by: Id): void {
    const db = load();
    const row = db.inbound.find((i) => i.id === inboundId);
    if (!row) return;
    row.notEnquiry = reason;
    audit({ actorId: by, action: "inbound.notEnquiry", subjectType: "inbound", subjectId: inboundId, before: null, after: null, reason });
    save();
  },

  /** Takes a conversation out of its owner's mail lists (2 Dec). Nothing is erased. */
  removeMail(inboundIds: Id[], messageIds: Id[], by: Id): void {
    const db = load();
    const at = Date.now();
    for (const row of db.inbound.filter((i) => inboundIds.includes(i.id))) {
      row.removedAt = at;
      row.readState = "actioned";
      audit({ actorId: by, action: "inbound.removed", subjectType: "inbound", subjectId: row.id, before: null, after: row.subject, reason: null });
    }
    for (const row of db.messages.filter((m) => messageIds.includes(m.id))) {
      row.removedAt = at;
      audit({ actorId: by, action: "message.removed", subjectType: "message", subjectId: row.id, before: null, after: row.subject, reason: null });
    }
    save();
  },

  snoozeTask(taskId: Id, dueAt: number, by: Id, reason: string | null): void {
    const db = load();
    const row = db.tasks.find((t) => t.id === taskId);
    if (!row) return;
    const before = String(row.dueAt);
    row.dueAt = dueAt;
    audit({ actorId: by, action: "task.snoozed", subjectType: "task", subjectId: taskId, before, after: String(dueAt), reason });
    save();
  },

  addAuditNote(entry: Omit<OpsAuditEntry, "id" | "at">): void {
    audit(entry);
    save();
  },

  addTeamNote(authorId: Id, body: string): OpsTeamNote {
    const db = load();
    const row: OpsTeamNote = { id: id("tn"), authorId, body, createdAt: Date.now() };
    db.teamNotes.push(row);
    audit({ actorId: authorId, action: "teamNote.posted", subjectType: "teamNote", subjectId: row.id, before: null, after: body.slice(0, 120), reason: null });
    save();
    return row;
  },

  removeTeamNote(noteId: Id, actorId: Id): void {
    const db = load();
    const row = db.teamNotes.find((n) => n.id === noteId);
    if (!row || row.authorId !== actorId) return; // author only, even if the action's check is skipped
    db.teamNotes = db.teamNotes.filter((n) => n.id !== noteId);
    audit({ actorId, action: "teamNote.deleted", subjectType: "teamNote", subjectId: noteId, before: row.body.slice(0, 120), after: null, reason: null });
    save();
  },

  addVacancy(input: {
    title: string;
    places: number;
    checks: string[];
    ownerId: Id;
    source?: "scoop" | "job_post" | "referral";
    sourceDetail?: string;
    department?: string;
    dueAt?: number | null;
  }): OpsVacancy {
    const db = load();
    const now = Date.now();
    const row: OpsVacancy = {
      id: id("vac"),
      title: input.title,
      places: input.places,
      filled: 0,
      status: "open",
      checks: input.checks,
      ownerId: input.ownerId,
      ...(input.source ? { source: input.source } : {}),
      ...(input.sourceDetail ? { sourceDetail: input.sourceDetail } : {}),
      ...(input.department ? { department: input.department } : {}),
      ...(input.dueAt != null ? { dueAt: input.dueAt } : {}),
      postedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    db.vacancies.push(row);
    audit({ actorId: input.ownerId, action: "vacancy.created", subjectType: "vacancy", subjectId: row.id, before: null, after: row.title, reason: null });
    save();
    return row;
  },

  patchVacancy(vacancyId: Id, patch: Partial<OpsVacancy>, by: Id, action: string, reason: string | null): void {
    const db = load();
    const row = db.vacancies.find((v) => v.id === vacancyId);
    if (!row) return;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({ actorId: by, action, subjectType: "vacancy", subjectId: vacancyId, before: null, after: null, reason });
    save();
  },

  addApplicant(input: { vacancyId: Id; name: string; source: string; phone: string | null; email: string | null; by: Id }): OpsApplicant {
    const db = load();
    const now = Date.now();
    const row: OpsApplicant = {
      id: id("app"),
      vacancyId: input.vacancyId,
      name: input.name,
      source: input.source,
      phone: input.phone,
      email: input.email,
      stage: "new",
      tries: 0,
      detail: `CV from ${input.source}`,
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
    db.applicants.push(row);
    audit({ actorId: input.by, action: "applicant.added", subjectType: "applicant", subjectId: row.id, before: null, after: row.name, reason: null });
    save();
    return row;
  },

  patchApplicant(applicantId: Id, patch: Partial<OpsApplicant>, by: Id, action: string, reason: string | null): void {
    const db = load();
    const row = db.applicants.find((a) => a.id === applicantId);
    if (!row) return;
    const before = row.stage;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({ actorId: by, action, subjectType: "applicant", subjectId: applicantId, before, after: row.stage, reason });
    save();
  },

  /**
   * Newest first, and two entries written in the same millisecond keep the
   * order they happened in. Without that tiebreak the newest entry of a pair
   * was whichever the sort happened to put first, which made the trail read
   * backwards now and then - and made one test fail about once in twenty runs
   * (2 Nov).
   */
  audit(): OpsAuditEntry[] {
    const all = load().audit;
    return all
      .map((entry, order) => ({ entry, order }))
      .sort((a, b) => b.entry.at - a.entry.at || b.order - a.order)
      .map(({ entry }) => entry);
  },

  /* ── P1A / P1C: Targeted JSON helpers matching Convex domain queries ──── */

  filesBySubject(subjectType: string, subjectId: Id): OpsFile[] {
    return load().files.filter((f) => f.subjectType === subjectType && f.subjectId === subjectId);
  },

  fileById(fileId: Id): OpsFile | null {
    return load().files.find((f) => f.id === fileId) ?? null;
  },

  auditBySubject(subjectType: string, subjectId: Id, limit = 200): OpsAuditEntry[] {
    return this.audit()
      .filter((a) => a.subjectType === subjectType && a.subjectId === subjectId)
      .slice(0, limit);
  },

  addManagedTask(input: Omit<OpsTask, "id" | "createdAt"> & { createdAt?: number }, by: Id): OpsTask {
    const db = load();
    const row: OpsTask = {
      ...input,
      id: "task_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now().toString(36),
      createdAt: input.createdAt ?? Date.now(),
    };
    db.tasks.push(row);
    audit({ actorId: by, action: "task.created", subjectType: "task", subjectId: row.id, before: null, after: row.title, reason: null });
    save();
    return row;
  },

  patchTask(taskId: Id, patch: Partial<OpsTask>, by: Id, action: string, reason: string | null = null): OpsTask | null {
    const db = load();
    const row = db.tasks.find((t) => t.id === taskId);
    if (!row) return null;
    const before = row.state;
    Object.assign(row, patch);
    audit({
      actorId: by,
      action,
      subjectType: "task",
      subjectId: taskId,
      before,
      after: String(patch.state ?? patch.workState ?? row.state),
      reason,
    });
    save();
    return row;
  },

  dayPlanByMemberDate(memberId: Id, date: string): OpsDayPlan | null {
    const db = load();
    const list = db.dayPlans ?? [];
    return list.find((p) => p.memberId === memberId && p.date === date) ?? null;
  },

  dayPlansByDate(date: string): OpsDayPlan[] {
    const db = load();
    return (db.dayPlans ?? []).filter((p) => p.date === date);
  },

  upsertDayPlan(
    memberId: Id,
    date: string,
    patch: Partial<OpsDayPlan>,
    by: Id,
    action: string,
    reason: string | null = null,
  ): OpsDayPlan {
    const db = load();
    if (!db.dayPlans) db.dayPlans = [];
    const now = Date.now();
    const existing = db.dayPlans.find((p) => p.memberId === memberId && p.date === date);
    if (existing) {
      const before = existing.state;
      Object.assign(existing, patch, { updatedAt: now });
      audit({ actorId: by, action, subjectType: "dayPlan", subjectId: existing.id, before, after: existing.state, reason });
      save();
      return existing;
    }
    const created: OpsDayPlan = {
      id: "plan_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now().toString(36),
      memberId,
      date,
      revision: patch.revision ?? 1,
      state: patch.state ?? "draft",
      items: patch.items ?? [],
      submittedAt: patch.submittedAt ?? null,
      reviewedBy: patch.reviewedBy ?? null,
      reviewedAt: patch.reviewedAt ?? null,
      approvedAt: patch.approvedAt ?? null,
      reviewComment: patch.reviewComment ?? null,
      eod: patch.eod ?? null,
      createdAt: now,
      updatedAt: now,
    };
    db.dayPlans.push(created);
    audit({ actorId: by, action, subjectType: "dayPlan", subjectId: created.id, before: null, after: created.state, reason });
    save();
    return created;
  },

  approvalsPending(reviewerId: Id | null = null): OpsApproval[] {
    const db = load();
    const all = (db.approvals ?? []).filter((a) => a.state === "pending");
    return reviewerId ? all.filter((a) => !a.reviewerId || a.reviewerId === reviewerId) : all;
  },

  createApproval(input: Omit<OpsApproval, "id" | "createdAt">, by: Id): OpsApproval {
    const db = load();
    if (!db.approvals) db.approvals = [];
    const created: OpsApproval = {
      ...input,
      id: "apr_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now().toString(36),
      createdAt: Date.now(),
    };
    db.approvals.push(created);
    audit({ actorId: by, action: "approval.requested", subjectType: input.subjectType, subjectId: input.subjectId, before: null, after: input.kind, reason: input.reason });
    save();
    return created;
  },

  decideApproval(
    approvalId: Id,
    state: "approved" | "revision_required" | "rejected",
    reviewerId: Id,
    note: string | null = null,
  ): OpsApproval | null {
    const db = load();
    const row = (db.approvals ?? []).find((a) => a.id === approvalId);
    if (!row || row.state !== "pending") return null;
    row.state = state;
    row.reviewerId = reviewerId;
    row.note = note;
    row.decidedAt = Date.now();
    audit({ actorId: reviewerId, action: "approval." + state, subjectType: row.subjectType, subjectId: row.subjectId, before: "pending", after: state, reason: note });
    save();
    return row;
  },

  notificationsForRecipient(recipientId: Id, limit = 50): OpsNotification[] {
    const db = load();
    return (db.notifications ?? [])
      .filter((n) => n.recipientId === recipientId && !n.dismissedAt)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  },

  addNotification(input: Omit<OpsNotification, "id" | "createdAt" | "readAt" | "dismissedAt">): OpsNotification {
    const db = load();
    if (!db.notifications) db.notifications = [];
    const created: OpsNotification = {
      ...input,
      id: "ntf_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now().toString(36),
      createdAt: Date.now(),
      readAt: null,
      dismissedAt: null,
    };
    db.notifications.push(created);
    save();
    return created;
  },

  markNotificationRead(notificationId: Id, recipientId: Id): boolean {
    const db = load();
    const row = (db.notifications ?? []).find((n) => n.id === notificationId && n.recipientId === recipientId);
    if (!row) return false;
    if (!row.readAt) row.readAt = Date.now();
    save();
    return true;
  },

  markAllNotificationsRead(recipientId: Id): number {
    const db = load();
    const now = Date.now();
    let count = 0;
    for (const n of db.notifications ?? []) {
      if (n.recipientId === recipientId && !n.readAt) {
        n.readAt = now;
        count++;
      }
    }
    if (count > 0) save();
    return count;
  },

  dispatchByEventKey(eventKey: string): OpsDispatch | null {
    return (load().dispatches ?? []).find((d) => d.eventKey === eventKey) ?? null;
  },

  dispatchByMessage(messageId: Id): OpsDispatch | null {
    return (load().dispatches ?? []).find((d) => d.messageId === messageId) ?? null;
  },

  claimDispatch(
    input: Omit<OpsDispatch, "id" | "createdAt" | "updatedAt">,
    by: Id,
  ): { claimed: boolean; dispatch: OpsDispatch } {
    const db = load();
    if (!db.dispatches) db.dispatches = [];
    const existing = db.dispatches.find((d) => d.eventKey === input.eventKey);
    if (existing) return { claimed: false, dispatch: existing };
    const now = Date.now();
    const created: OpsDispatch = {
      ...input,
      id: "dsp_" + Math.random().toString(36).slice(2, 10) + "_" + now.toString(36),
      createdAt: now,
      updatedAt: now,
    };
    db.dispatches.push(created);
    audit({ actorId: by, action: "dispatch.claimed", subjectType: input.subjectType, subjectId: input.subjectId, before: null, after: input.state, reason: null });
    save();
    return { claimed: true, dispatch: created };
  },

  patchDispatch(dispatchId: Id, patch: Partial<OpsDispatch>, by: Id, action: string): OpsDispatch | null {
    const db = load();
    const row = (db.dispatches ?? []).find((d) => d.id === dispatchId);
    if (!row) return null;
    const before = row.state;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({ actorId: by, action, subjectType: row.subjectType, subjectId: row.subjectId, before, after: row.state, reason: row.error });
    save();
    return row;
  },

  jobById(jobId: Id): OpsJob | null {
    return (load().jobs ?? []).find((j) => j.id === jobId) ?? null;
  },

  jobsByCreator(createdBy: Id, limit = 50): OpsJob[] {
    return (load().jobs ?? [])
      .filter((j) => j.createdBy === createdBy)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  },

  createJob(input: Omit<OpsJob, "id" | "createdAt" | "updatedAt">): OpsJob {
    const db = load();
    if (!db.jobs) db.jobs = [];
    const now = Date.now();
    const created: OpsJob = {
      ...input,
      id: "job_" + Math.random().toString(36).slice(2, 10) + "_" + now.toString(36),
      createdAt: now,
      updatedAt: now,
    };
    db.jobs.push(created);
    save();
    return created;
  },

  patchJob(jobId: Id, patch: Partial<OpsJob>): OpsJob | null {
    const db = load();
    const row = (db.jobs ?? []).find((j) => j.id === jobId);
    if (!row) return null;
    Object.assign(row, patch, { updatedAt: Date.now() });
    save();
    return row;
  },

  logFileAccess(fileId: Id, actorId: Id, kind: string): void {
    audit({ actorId, action: "file.accessed", subjectType: "file", subjectId: fileId, before: null, after: kind, reason: null });
    save();
  },

  whatsappImportById(importId: Id): OpsWhatsAppImport | null {
    return (load().whatsappImports ?? []).find((w) => w.id === importId) ?? null;
  },

  whatsappImportsByUploader(uploaderId: Id | null, limit = 50): OpsWhatsAppImport[] {
    const list = load().whatsappImports ?? [];
    return (uploaderId ? list.filter((w) => w.uploaderId === uploaderId) : list)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  },

  whatsappImportByHash(fileHash: string): OpsWhatsAppImport | null {
    return (load().whatsappImports ?? []).find((w) => w.fileHash === fileHash) ?? null;
  },

  createWhatsappImport(input: Omit<OpsWhatsAppImport, "id" | "createdAt" | "updatedAt">, by: Id): OpsWhatsAppImport {
    const db = load();
    if (!db.whatsappImports) db.whatsappImports = [];
    const now = Date.now();
    const created: OpsWhatsAppImport = {
      ...input,
      id: "wai_" + Math.random().toString(36).slice(2, 10) + "_" + now.toString(36),
      createdAt: now,
      updatedAt: now,
    };
    db.whatsappImports.push(created);
    audit({ actorId: by, action: "whatsappImport.uploaded", subjectType: "whatsappImport", subjectId: created.id, before: null, after: created.chatLabel, reason: null });
    save();
    return created;
  },

  patchWhatsappImport(importId: Id, patch: Partial<OpsWhatsAppImport>, by: Id, action: string): OpsWhatsAppImport | null {
    const db = load();
    const row = (db.whatsappImports ?? []).find((w) => w.id === importId);
    if (!row) return null;
    const before = row.status;
    Object.assign(row, patch, { updatedAt: Date.now() });
    audit({ actorId: by, action, subjectType: "whatsappImport", subjectId: importId, before, after: row.status, reason: null });
    save();
    return row;
  },

  submissionRevisionsByPosition(positionId: Id, limit = 30): OpsSubmissionRevision[] {
    return (load().submissionRevisions ?? [])
      .filter((r) => r.positionId === positionId)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  },

  createSubmissionRevision(
    input: Omit<OpsSubmissionRevision, "id" | "createdAt">,
    by: Id,
  ): OpsSubmissionRevision {
    const db = load();
    if (!db.submissionRevisions) db.submissionRevisions = [];
    const now = Date.now();
    const created: OpsSubmissionRevision = {
      ...input,
      id: "sub_" + Math.random().toString(36).slice(2, 10) + "_" + now.toString(36),
      createdAt: now,
    };
    db.submissionRevisions.push(created);
    audit({
      actorId: by,
      action: "submissionRevision.created",
      subjectType: "position",
      subjectId: created.positionId,
      before: null,
      after: `Revision ${created.revisionNumber}: ${created.subject}`,
      reason: null,
    });
    save();
    return created;
  },
};
