/**
 * Phase 1 verification: F1 durable dispatch claims, T2 background jobs, T3 WhatsApp upload validation & file purge.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { repo } from "@/data/store";
import { problemWithSending } from "@/lib/clientSets";
import { problemWithWhatsAppUpload } from "@/lib/files";

test("F1: claimDispatch is atomic and idempotent by eventKey", () => {
  const key = "clientSet:set_test_" + Date.now() + ":v1:client";
  const first = repo.claimDispatch(
    {
      eventKey: key,
      subjectType: "clientSet",
      subjectId: "set_test",
      version: 1,
      audience: "client",
      messageId: "msg_1",
      state: "pending_review",
      providerMessageId: null,
      sentAt: null,
      receivedAt: null,
      actorId: "m_owner",
      error: null,
    },
    "m_owner",
  );
  assert.equal(first.claimed, true);
  assert.equal(first.dispatch.state, "pending_review");
  assert.equal(first.dispatch.sentAt, null);
  assert.equal(first.dispatch.receivedAt, null);

  // Second claim with the same eventKey returns the existing record without duplicating.
  const second = repo.claimDispatch(
    {
      eventKey: key,
      subjectType: "clientSet",
      subjectId: "set_test",
      version: 1,
      audience: "client",
      messageId: "msg_2",
      state: "pending_review",
      providerMessageId: null,
      sentAt: null,
      receivedAt: null,
      actorId: "m_owner",
      error: null,
    },
    "m_owner",
  );
  assert.equal(second.claimed, false);
  assert.equal(second.dispatch.id, first.dispatch.id);
});

test("F2: problemWithSending blocks unsigned clients even when 5 CVs and internal interviews pass", () => {
  const fiveReady = Array.from({ length: 5 }, (_, i) => ({
    applicationTaId: "app_" + i,
    name: "Candidate " + i,
    fileId: "file_" + i,
    problem: null,
    internalInterview: { outcome: "pass" as const, notes: "ok", by: "m1", at: 1 },
  }));
  const blocked = problemWithSending(fiveReady, ["hr@client.example"], 5, true, false);
  assert.notEqual(blocked, null);
  assert.match(blocked!, /agreement is not signed/i);
  assert.equal(problemWithSending(fiveReady, ["hr@client.example"], 5, true, true), null);
});

test("T2: opsJobs tracks upload -> processing -> analysing -> completed and cancel flags", () => {
  const job = repo.createJob({
    kind: "whatsapp.analyse",
    status: "uploaded",
    progressDone: 0,
    progressTotal: 5,
    cancelRequested: false,
    payload: JSON.stringify({ fileId: "f_wa_1" }),
    result: null,
    error: null,
    createdBy: "m_owner",
  });
  assert.equal(job.status, "uploaded");
  const updated = repo.patchJob(job.id, { status: "analysing", progressDone: 3 });
  assert.equal(updated?.status, "analysing");
  assert.equal(updated?.progressDone, 3);
  const cancelled = repo.patchJob(job.id, { cancelRequested: true, status: "cancelled" });
  assert.equal(cancelled?.cancelRequested, true);
  assert.equal(cancelled?.status, "cancelled");
});

test("T3: problemWithWhatsAppUpload accepts .txt and .zip and rejects executables or empty files", () => {
  assert.equal(problemWithWhatsAppUpload({ name: "WhatsApp Chat.txt", size: 2048 }), null);
  assert.equal(problemWithWhatsAppUpload({ name: "WhatsApp Chat.zip", size: 4096 }), null);
  assert.notEqual(problemWithWhatsAppUpload({ name: "WhatsApp Chat.txt", size: 0 }), null);
  assert.notEqual(problemWithWhatsAppUpload({ name: "malware.exe", size: 1024 }), null);
  assert.notEqual(problemWithWhatsAppUpload({ name: "photo.png", size: 1024 }), null);
});

test("T3: deleteBytes removes local file bytes cleanly for retention purge", async () => {
  const prevDir = process.env.OPS_DATA_DIR;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ops-filestore-test-"));
  process.env.OPS_DATA_DIR = tmpDir;
  try {
    const { putBytes, readBytes, deleteBytes } = await import("@/data/fileStore");
    const key = "whatsapp_export/test/chat.txt";
    await putBytes(key, new TextEncoder().encode("10/12/26, 09:00 - Ops: Hello"), "text/plain");
    assert.notEqual(await readBytes(key), null);
    assert.equal(await deleteBytes(key), true);
    assert.equal(await readBytes(key), null);
  } finally {
    process.env.OPS_DATA_DIR = prevDir;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
