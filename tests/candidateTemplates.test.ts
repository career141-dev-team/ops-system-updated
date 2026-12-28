/**
 * Phase 6 verification: Candidate templates M1–M6, F3 single-owner dispatch gate,
 * F7 part 1 Lead-approved withdrawal workflow, and client-safe Interview Schedule (14 Dec, P6).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { seed } from "@/data/seed";
import {
  buildClientInterviewSchedule,
  CANDIDATE_TEMPLATES,
  problemWithCandidateEmail,
  problemWithDispatchOwner,
  renderCandidateTemplate,
} from "@/lib/candidateTemplates";

const ROOT = path.resolve(import.meta.dirname, "..");

test("P6 all 6 candidate templates (M1–M6) are seeded and versioned", () => {
  const db = seed();
  const seededKeys = new Set(db.templates.map((t) => t.key));
  for (const key of Object.keys(CANDIDATE_TEMPLATES)) {
    assert.ok(seededKeys.has(key), "template missing from seed(): " + key);
  }
  assert.equal(CANDIDATE_TEMPLATES["candidate.non_selection"].requiresLeadApproval, true);
  assert.equal(CANDIDATE_TEMPLATES["candidate.non_selection"].allowBatchApprove, false);
});

test("P6 M1 blocks missing JD, M4 is attended-only, and M5 never sends for a withdrawal", () => {
  // M1: blocks without JD, allows with JD
  assert.match(
    problemWithCandidateEmail("candidate.stage1_invite", {
      hasJd: false,
      toEmail: "cand@example.test",
    }) ?? "",
    /JD/i,
  );
  assert.equal(
    problemWithCandidateEmail("candidate.stage1_invite", {
      hasJd: true,
      toEmail: "cand@example.test",
    }),
    null,
  );

  // M4: attended-only — blocked on booked, cancelled, withdrew, no_show
  for (const state of ["slots", "booked", "cancelled", "withdrew", "no_show"] as const) {
    assert.match(
      problemWithCandidateEmail("candidate.thank_you", {
        interviewState: state,
        toEmail: "cand@example.test",
      }) ?? "",
      /attended/i,
      "M4 must block state=" + state,
    );
  }
  assert.equal(
    problemWithCandidateEmail("candidate.thank_you", {
      interviewState: "attended",
      toEmail: "cand@example.test",
    }),
    null,
  );

  // M5: never sent for a withdrawal
  assert.match(
    problemWithCandidateEmail("candidate.non_selection", {
      withdrawn: true,
      toEmail: "cand@example.test",
    }) ?? "",
    /withdrew/i,
  );

  const rendered = renderCandidateTemplate("candidate.offer_issued", {
    candidate: "Nimal Perera",
    role: "CTO",
    client: "Lanka Solar",
    opsPerson: "Chathuta",
  });
  assert.match(rendered.subject, /CTO/);
  assert.match(rendered.body, /Nimal Perera/);
});

test("F3 single-owner dispatch gate blocks TA/client-owned or duplicate dispatches", () => {
  assert.match(
    problemWithDispatchOwner({ designatedOwner: "ta", callerSide: "ops" }) ?? "",
    /single-owner/i,
  );
  assert.match(
    problemWithDispatchOwner({ designatedOwner: null, callerSide: "ops" }) ?? "",
    /Disputed sender ownership/i,
  );
  assert.match(
    problemWithDispatchOwner({
      designatedOwner: "ops",
      callerSide: "ops",
      existingDispatchState: "sent",
    }) ?? "",
    /Duplicate dispatch/i,
  );
  assert.equal(
    problemWithDispatchOwner({
      designatedOwner: "ops",
      callerSide: "ops",
      existingDispatchState: null,
    }),
    null,
  );
});

test("F7 part 1 & M5 guards are enforced in app/actions.ts", () => {
  const src = fs.readFileSync(path.join(ROOT, "app/actions.ts"), "utf8");
  assert.match(src, /message\.templateKey === "candidate\.non_selection" && !isLeadRole\(member\)/);
  assert.match(src, /m\.templateKey !== "candidate\.non_selection"/);
  const outIdx = src.indexOf("export async function recordCandidateOut");
  assert(outIdx > 0);
  const outBody = src.slice(outIdx, outIdx + 2000);
  assert.match(outBody, /if \(!isLeadRole\(member\)\)/);
  assert.match(outBody, /kind:\s*"withdrawal"/);
});

test("P6 client-safe interview schedule filters by round/date and exposes no internal remarks", () => {
  const t1 = Date.UTC(2026, 11, 15, 4, 30); // 10:00 IST on 2026-12-15
  const t2 = Date.UTC(2026, 11, 16, 8, 30); // 14:00 IST on 2026-12-16
  const rows = buildClientInterviewSchedule(
    [
      { id: "iv1", candidateName: "Alice", round: 1, at: t1, format: "online", state: "booked" },
      { id: "iv2", candidateName: "Bob", round: 2, at: t2, format: "onsite", state: "reconfirmed" },
      { id: "iv3", candidateName: "Carol", round: 1, at: t1, format: "phone", state: "withdrew" },
    ],
    "Head of Engineering",
    "Acme",
  );
  assert.equal(rows.length, 2); // withdrew excluded
  assert.equal(rows[0]?.candidateName, "Alice");
  assert.equal(rows[0]?.dateTimeColombo, "2026-12-15 10:00 IST");
  assert.deepEqual([rows[0]?.clientName, rows[0]?.date, rows[0]?.time, rows[0]?.modeShort], ["Acme", "Tue 15 Dec", "10:00", "Online"]);
  assert.equal(rows[1]?.modeShort, "Physical");
  assert.equal(rows[0]?.confirmationStatus, "Confirmed");
  // Verify no private/internal keys exist on output
  const keys = Object.keys(rows[0] ?? {});
  assert.ok(!keys.includes("notes"));
  assert.ok(!keys.includes("fee"));
  assert.ok(!keys.includes("phone"));

  const round2Only = buildClientInterviewSchedule(
    [
      { id: "iv1", candidateName: "Alice", round: 1, at: t1, format: "online", state: "booked" },
      { id: "iv2", candidateName: "Bob", round: 2, at: t2, format: "onsite", state: "reconfirmed" },
    ],
    "Head of Engineering",
    "Acme",
    { round: 2 },
  );
  assert.equal(round2Only.length, 1);
  assert.equal(round2Only[0]?.candidateName, "Bob");
});

test("17 Dec: one row per interview, with the candidate's email", () => {
  const t = Date.UTC(2026, 11, 15, 4, 30);
  const rows = buildClientInterviewSchedule(
    [
      { id: "i1", candidateName: "Alice", round: 1, at: t, format: "online", state: "attended", email: "alice@example.com" },
      { id: "i2", candidateName: "Alice", round: 2, at: t + 86_400_000, format: "onsite", state: "booked", email: "alice@example.com" },
      { id: "i3", candidateName: "Bob", round: 1, at: null, format: "phone", state: "slots" },
    ],
    "Analyst",
    "Acme",
  );
  assert.equal(rows.filter((r) => r.candidateName === "Alice").length, 2);
  assert.equal(rows[0]?.contactEmail, "alice@example.com");
  assert.equal(rows[2]?.contactEmail, "");
  assert.equal(rows[2]?.date, "TBC");
});

test("17 Dec: older free-text formats still read as Physical or Online", () => {
  const [a, b] = buildClientInterviewSchedule(
    [
      { id: "i1", candidateName: "A", round: 1, at: 1, format: "Teams", state: "booked" },
      { id: "i2", candidateName: "B", round: 1, at: 2, format: "in person", state: "booked" },
    ],
    "Analyst",
    "Acme",
  );
  assert.deepEqual([a?.modeShort, b?.modeShort], ["Online", "Physical"]);
});
