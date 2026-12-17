/**
 * P0 Baseline characterization suite (14 Dec 2026).
 *
 * Proves the exact current behaviour of defects F1-F7 and technical gaps T1-T6
 * on invented data before P1A-P7 fixes land. As each fix is implemented in its
 * package, flip the corresponding assertion here (or move it into the feature's
 * permanent regression suite) so no defect can silently survive or regress.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { seed } from "@/data/seed";
import type { OpsDatabase, OpsMessage, OpsTask } from "@/data/types";
import { problemWithSending } from "@/lib/clientSets";
import { problemWithUpload } from "@/lib/files";
import { joinClocks } from "@/lib/money";
import { bucketOf, workView } from "@/lib/myWorkView";
import { ASSIGNABLE_ROLES } from "@/lib/roles";
import { MAX_ATTACHMENT_BYTES } from "@/lib/senders";

const ROOT = path.resolve(import.meta.dirname, "..");

test("F1 FIXED: sendClientSet drafts and claims a dispatch without marking sent/received or starting receipt clocks", () => {
  const src = fs.readFileSync(path.join(ROOT, "app/actions.ts"), "utf8");
  const start = src.indexOf("export async function sendClientSet");
  assert(start > 0, "sendClientSet exists");
  const body = src.slice(start, start + 3500);
  assert.match(body, /const message = await draftMessage\(/);
  assert.match(body, /await claimDispatch\(/);
  assert.doesNotMatch(body, /state:\s*"sent",\s*sentAt:\s*now,\s*sentMessageId:\s*message\.id,\s*sentTo:\s*to,\s*receivedAt:\s*now/);
  assert.doesNotMatch(body, /await startReceiptClocks\(/);
});

test("F2 FIXED: problemWithSending blocks unsigned clients and createPosition gates TA opening on agreement", () => {
  const fiveReady = Array.from({ length: 5 }, (_, i) => ({
    applicationTaId: "app_" + i,
    name: "Candidate " + i,
    fileId: "file_" + i,
    problem: null,
    internalInterview: { outcome: "pass" as const, notes: "ok", by: "m1", at: 1 },
  }));
  assert.notEqual(problemWithSending(fiveReady, ["hr@invented-client.example"], 5, true, false), null);
  assert.equal(problemWithSending(fiveReady, ["hr@invented-client.example"], 5, true, true), null);

  const src = fs.readFileSync(path.join(ROOT, "app/actions.ts"), "utf8");
  const start = src.indexOf("export async function createPosition");
  assert(start > 0, "createPosition exists");
  const body = src.slice(start, start + 4600);
  assert.match(body, /stage:\s*canActivateTa \? "handed_over" : "draft"/);
  // A pasted TA Opening ID (17 Dec) connects to a job TA already has, so nothing is queued for it either.
  assert.match(body, /if \(canActivateTa( && !pastedTaId)?\)/);
});

test("F5 FIXED: myWorkView scopes drafts by owner/role instead of exposing unrelated drafts", () => {
  const db: OpsDatabase = seed();
  const otherDraft: OpsMessage = {
    id: "msg_other_owner",
    channel: "email",
    to: ["client@invented-other.example"],
    subject: "Other person's draft",
    body: "Should not appear as a personal approval for an unrelated ops owner.",
    templateKey: "feedback.chase",
    state: "draft",
    subjectType: "clientSet",
    subjectId: "set_unrelated",
    approvedBy: null,
    approvedAt: null,
    sentAt: null,
    providerMessageId: null,
    inReplyToProviderId: null,
    attachmentFileIds: [],
    note: null,
    createdAt: Date.now() - 60_000,
    createdBy: "someone_else",
  };
  db.messages = [otherDraft];
  db.tasks = [];

  const view = workView(db, "unrelated_member", Date.now(), (n, id) => `?panel=${n}&on=${id}`);
  assert.equal(view.drafts.length, 0);
});

test("F6 FIXED: bucketOf uses explicit workState='waiting' and waitsCount excludes future Later tasks", () => {
  const now = Date.UTC(2026, 11, 14, 4, 30); // 10:00 Colombo
  const explicitWaiting = { title: "Client shortlist feedback", dueAt: now - 3_600_000, workState: "waiting" as const };
  const plainFuture: OpsTask = {
    id: "t_future",
    kind: "remind",
    title: "Prepare shortlist next week",
    body: "Personal future task, not waiting on anyone.",
    assigneeId: "m1",
    dueAt: now + 3 * 86_400_000,
    state: "open",
    subjectType: null,
    subjectId: null,
    link: null,
    outcome: null,
    doneBy: null,
    doneAt: null,
    createdAt: now - 1000,
    workState: "open",
  };

  assert.equal(bucketOf(explicitWaiting, now), "waits");
  assert.equal(bucketOf(plainFuture, now), "later");

  const db = seed();
  db.tasks = [plainFuture];
  db.messages = [];
  const view = workView(db, "m1", now, (n, id) => `?panel=${n}&on=${id}`);
  assert.equal(view.waitsCount, 0);
});

test("F7 FIXED: joinClocks schedules at -14 and -1 days plus joining-day check", () => {
  const now = Date.UTC(2026, 11, 1, 0, 0);
  const joinDate = Date.UTC(2026, 11, 20, 0, 0);
  const clocks = joinClocks(joinDate, now);
  const kinds = clocks.map((c) => c.kind);
  assert.deepEqual(kinds, ["doj.remind.fortnight", "doj.remind.day", "doj.join"]);
  const dayGap = Math.round((clocks[2].dueAt - clocks[0].dueAt) / 86_400_000);
  assert.equal(dayGap, 14);
});

test("T1 baseline: Convex snapshot currently hard-caps opsFiles at 200 and opsAudit at 50", () => {
  const src = fs.readFileSync(path.join(ROOT, "convex/ops/data.ts"), "utf8");
  assert.match(src, /const AUDIT_SHOWN = 50;/);
  assert.match(src, /ctx\.db\.query\("opsFiles"\)\.withIndex\("by_uploaded"\)\.order\("desc"\)\.take\(200\)/);
});

test("T3 FIXED: download route uses targeted getFileById + canAccessFile + auditSensitiveFileAccess, and deleteBytes exists", () => {
  const route = fs.readFileSync(path.join(ROOT, "app/api/files/[id]/route.ts"), "utf8");
  assert.match(route, /getFileById\(id\)/);
  assert.match(route, /canAccessFile\(member, row/);
  assert.match(route, /auditSensitiveFileAccess\(row, member\.id\)/);

  const fileStore = fs.readFileSync(path.join(ROOT, "src/data/fileStore.ts"), "utf8");
  assert.match(fileStore, /export async function deleteBytes/);
});

test("T5 FIXED: Graph sender supports HTML body, payload preflight, and createUploadSession for >3 MB attachments", () => {
  assert.equal(MAX_ATTACHMENT_BYTES, 3 * 1024 * 1024);
  const src = fs.readFileSync(path.join(ROOT, "src/lib/senders.ts"), "utf8");
  assert.match(src, /contentType:\s*"HTML"/);
  assert.match(src, /createUploadSession/);
  assert.match(src, /problemWithEmailPayload/);
});

test("T6 FIXED: ASSIGNABLE_ROLES includes accounts and director_ops", () => {
  assert.equal(ASSIGNABLE_ROLES.includes("accounts"), true);
  assert.equal(ASSIGNABLE_ROLES.includes("director_ops"), true);
});
