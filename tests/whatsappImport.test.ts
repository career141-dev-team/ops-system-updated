/**
 * Phase 4 verification: Upload-only WhatsApp .txt/.zip parser, archive safety, PII masking,
 * chunking, read-only AI finding validation/reconciliation, and live webhook block (14 Dec, P4b).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import JSZip from "jszip";

import { TASK_LIMITS } from "@/lib/ai";
import { buildWhatsAppExtractionPrompt, validateAndReconcileFindings } from "@/lib/whatsappAi";
import { chunkTranscript, extractWhatsAppText, maskSensitiveText, parseWhatsAppTranscript } from "@/lib/whatsappParser";

const ROOT = path.resolve(import.meta.dirname, "..");

test("P4b parser handles Android, iOS, multiline, Sinhala/Tamil, and omitted media notices", () => {
  const sample = [
    "10/12/2026, 09:00 - Client HR: Can we meet Candidate A tomorrow at 10?",
    "10/12/2026, 09:30 - Client HR: Move that to 2 pm instead.",
    "Also please send Candidate B's salary details.",
    "[10/12/2026, 10:00:05] Ops Chathuta: 2 pm confirmed with Candidate A. Still waiting on B. හෙට උදේ confirm කරන්නම්.",
    "10/12/2026, 10:05 - Client HR: <Media omitted>",
  ].join("\n");

  const parsed = parseWhatsAppTranscript(sample);
  assert.equal(parsed.messages.length, 4);
  assert.deepEqual(parsed.senders, ["Client HR", "Ops Chathuta"]);
  assert.equal(parsed.omittedMediaCount, 1);
  assert.match(parsed.messages[1].text, /salary details/);
  assert.match(parsed.messages[2].text, /හෙට උදේ/);
});

test("P4b zip extractor reads .zip transcript safely and rejects nested zips / executables", async () => {
  const goodZip = new JSZip();
  goodZip.file("_chat.txt", "10/12/2026, 09:00 - Ops: Confirmed 2 pm.");
  goodZip.file("IMG-001.jpg", new Uint8Array([1, 2, 3]));
  const goodBytes = await goodZip.generateAsync({ type: "uint8array" });

  const ok = await extractWhatsAppText(goodBytes, "WhatsApp Chat.zip");
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.match(ok.text, /Confirmed 2 pm/);
    assert.equal(ok.warnings.length, 1); // skipped 1 media file
  }

  // Nested zip rejected
  const nestedZip = new JSZip();
  nestedZip.file("inner.zip", new Uint8Array([1, 2]));
  const nestedBytes = await nestedZip.generateAsync({ type: "uint8array" });
  const bad1 = await extractWhatsAppText(nestedBytes, "bad.zip");
  assert.equal(bad1.ok, false);

  // Executable rejected
  const exeZip = new JSZip();
  exeZip.file("payload.exe", new Uint8Array([1, 2]));
  const exeBytes = await exeZip.generateAsync({ type: "uint8array" });
  const bad2 = await extractWhatsAppText(exeBytes, "bad.zip");
  assert.equal(bad2.ok, false);
});

test("P4b PII masker redacts Sri Lankan NIC, bank accounts, and passwords before AI calls", () => {
  const masked = maskSensitiveText("NIC 199512345678 and old 951234567V, account 1234 5678 9012 3456, password: secret123");
  assert.doesNotMatch(masked, /199512345678/);
  assert.doesNotMatch(masked, /951234567V/);
  assert.doesNotMatch(masked, /1234 5678 9012 3456/);
  assert.doesNotMatch(masked, /secret123/);
  assert.match(masked, /\[REDACTED_ID\]/);
  assert.match(masked, /\[REDACTED_ACCOUNT\]/);
  assert.match(masked, /\[REDACTED\]/);
});

test("P4b AI validation drops uncited findings and deduplicates overlapping uploads", () => {
  const reconciled = validateAndReconcileFindings("Lanka Solar Group", [
    {
      summary: "Interview moved to 2 pm.",
      findings: [
        {
          category: "interview",
          title: "Confirm 2 pm slot with Candidate A",
          proposedAction: "Verify 11 Dec 14:00 booking in Ops",
          excerpt: "2 pm confirmed with Candidate A.",
          speaker: "Ops Chathuta",
          localTime: "10/12/2026 10:00",
          confidence: "high",
        },
        // Duplicate in overlapping chunk -> deduplicated
        {
          category: "interview",
          title: "Confirm 2 pm slot with Candidate A",
          proposedAction: "Verify 11 Dec 14:00 booking in Ops",
          excerpt: "2 pm confirmed with Candidate A.",
          speaker: "Ops Chathuta",
          localTime: "10/12/2026 10:00",
          confidence: "high",
        },
        // Missing excerpt -> dropped as invalid
        {
          category: "commitment",
          title: "Hallucinated task",
          proposedAction: "Do something",
          excerpt: "",
          speaker: "Ops Chathuta",
          localTime: "10/12/2026 10:00",
        },
      ],
    },
  ]);
  assert.equal(reconciled.findings.length, 1);
  assert.equal(reconciled.droppedInvalid, 1);
});

test("P4b T7 task config sets extended timeout/input for whatsapp.extract and live webhook is blocked by default", () => {
  assert.equal(TASK_LIMITS["whatsapp.extract"]?.timeoutMs, 45_000);
  const prompt = buildWhatsAppExtractionPrompt({
    chatLabel: "Test",
    timezone: "Asia/Colombo",
    chunkIndex: 1,
    chunksTotal: 1,
    transcriptChunk: "line",
  });
  assert.match(prompt.system, /untrusted evidence/i);

  const chunks = chunkTranscript(parseWhatsAppTranscript("10/12/2026, 09:00 - A: hi\n10/12/2026, 09:01 - B: hello").messages);
  assert.equal(chunks.length, 1);

  const route = fs.readFileSync(path.join(ROOT, "app/api/whatsapp/route.ts"), "utf8");
  assert.match(route, /liveWhatsAppAllowed\(\)/);
  assert.match(route, /status:\s*410/);
});
