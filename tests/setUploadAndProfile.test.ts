/**
 * Verification for 50+ CV manual set uploads, selective extraction, and Candidate Profile details (16 Dec).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  batchFilesForUpload,
  MAX_SET_CVS,
  planCvUpload,
} from "@/lib/setMembers";

const ROOT = path.resolve(import.meta.dirname, "..");

test("MAX_SET_CVS supports at least 50 CVs and batchFilesForUpload splits 55 CVs into safe batches", () => {
  assert.ok(MAX_SET_CVS >= 50, `expected MAX_SET_CVS >= 50, got ${MAX_SET_CVS}`);

  const fiftyFive = Array.from({ length: 55 }, (_, i) => ({
    name: `Candidate_${i + 1}_CV.pdf`,
    size: 1.8 * 1024 * 1024, // 1.8 MB each -> 99 MB total
  }));

  const batches = batchFilesForUpload(fiftyFive, {
    maxFilesPerBatch: 8,
    maxBytesPerBatch: 15 * 1024 * 1024,
  });

  // Never exceeds 8 files or 15 MB per batch, and preserves every single file
  assert.ok(batches.length >= 7);
  for (const b of batches) {
    assert.ok(b.length <= 8);
    const bytes = b.reduce((sum, f) => sum + f.size, 0);
    assert.ok(bytes <= 15 * 1024 * 1024);
  }
  assert.equal(batches.flat().length, 55);
});

test("planCvUpload deduplicates repeated hashes and candidate names across bulk uploads", () => {
  const files = [
    { name: "Malki_Lokuge_CV.pdf", hash: "h1", problem: null },
    { name: "Malki Lokuge - updated.pdf", hash: "h2", problem: null },
    { name: "Kasun_Fernando_CV.pdf", hash: "h1", problem: null },
    { name: "Ruwan_Silva_CV.pdf", hash: "h3", problem: null },
  ];
  const plan = planCvUpload(files, { names: [], hashes: [] });
  assert.deepEqual(
    plan.add.map((x) => x.person),
    ["Malki Lokuge", "Ruwan Silva"],
  );
  assert.equal(plan.skipped.length, 2);
});

test("Sets list stays clean while Candidate Profile renders & edits full email/CV details", () => {
  const submissionsSrc = fs.readFileSync(
    path.join(ROOT, "app/(positions)/positions/[id]/tabs/sets/Submissions.tsx"),
    "utf8",
  );
  assert.doesNotMatch(submissionsSrc, /Age \/ Notice/);
  assert.doesNotMatch(submissionsSrc, /Remuneration/);

  const profileSrc = fs.readFileSync(
    path.join(ROOT, "app/(positions)/positions/[id]/candidates/[candidateId]/page.tsx"),
    "utf8",
  );
  for (const label of [
    "Age",
    "Notice Period",
    "Current Company",
    "Current Designation",
    "Current Remuneration",
    "Expected Remuneration",
    "Notes &amp; Highlights",
  ]) {
    assert.ok(profileSrc.includes(label), "Candidate profile missing field: " + label);
  }
  assert.match(profileSrc, /updateSetCandidateDetailsAction/);
  assert.match(profileSrc, /extractSetCandidateCvAction/);
});
