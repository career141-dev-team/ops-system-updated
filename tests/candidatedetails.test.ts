import assert from "node:assert/strict";
import test from "node:test";

import {
  extractLinkedInFromText,
  hasAnyCandidateDetails,
  linkedinFromTa,
  mergeCandidateDetails,
  normalizeLinkedInUrl,
  problemWithLinkedInUrl,
  upsertCandidateOverride,
} from "../src/lib/candidateDetails";
import { submissionRows } from "../src/lib/setSubmissions";
import { detailsFromShortlist, fillBlanks, type PullCandidate } from "../src/lib/taPull";
import type { TaShortlistPerson } from "../src/lib/ta";

function sampleTa(overrides: Partial<TaShortlistPerson> = {}): TaShortlistPerson {
  return {
    id: "ta_app_1",
    candidateId: "cand_1",
    candidateName: "Nimal Perera",
    candidateEmail: "nimal@example.com",
    candidatePhone: "+94 77 111 2222",
    candidateLinkedin: "https://www.linkedin.com/in/nimal-perera",
    candidateTitle: "Finance Director",
    candidateExperience: 12,
    currentSalary: 450000,
    expectedSalary: 550000,
    noticePeriodDays: 30,
    noticePeriodText: null,
    shortlistedAt: Date.UTC(2026, 11, 20),
    hasCv: true,
    cvPath: "/integrations/v1/applications/ta_app_1/cv",
    ...overrides,
  };
}

test("normalizeLinkedInUrl and problemWithLinkedInUrl validate and normalize links", () => {
  assert.equal(normalizeLinkedInUrl("  "), "");
  assert.equal(normalizeLinkedInUrl("linkedin.com/in/jane-doe"), "https://linkedin.com/in/jane-doe");
  assert.equal(normalizeLinkedInUrl("www.linkedin.com/in/jane-doe"), "https://www.linkedin.com/in/jane-doe");
  assert.equal(normalizeLinkedInUrl("https://www.linkedin.com/in/jane-doe/"), "https://www.linkedin.com/in/jane-doe/");

  assert.equal(problemWithLinkedInUrl(""), null);
  assert.equal(problemWithLinkedInUrl("linkedin.com/in/jane-doe"), null);
  assert.equal(problemWithLinkedInUrl("https://www.linkedin.com/in/jane-doe"), null);
  assert.ok(problemWithLinkedInUrl("javascript:alert(1)"));
  assert.ok(problemWithLinkedInUrl("not a url"));
});

test("linkedinFromTa and extractLinkedInFromText pick up LinkedIn URLs from TA or notes", () => {
  assert.equal(linkedinFromTa(sampleTa()), "https://www.linkedin.com/in/nimal-perera");
  assert.equal(
    linkedinFromTa(sampleTa({ candidateLinkedin: null, linkedinUrl: "www.linkedin.com/in/fallback" })),
    "https://www.linkedin.com/in/fallback",
  );
  assert.equal(
    extractLinkedInFromText("Strong CFO background. Profile: https://www.linkedin.com/in/cfo-sri-lanka."),
    "https://www.linkedin.com/in/cfo-sri-lanka",
  );
  assert.equal(extractLinkedInFromText("No link in these notes"), "");
});

test("mergeCandidateDetails prefers Ops manual edits over TA defaults and falls back cleanly", () => {
  const merged = mergeCandidateDetails({
    inSet: {
      email: "ops.override@example.com",
      linkedinUrl: "linkedin.com/in/ops-edited",
      currentCompany: "Acme Holdings",
      notes: "Confirmed available next week",
    },
    ta: sampleTa(),
  });
  assert.equal(merged.email, "ops.override@example.com");
  assert.equal(merged.phone, "+94 77 111 2222");
  assert.equal(merged.linkedinUrl, "https://linkedin.com/in/ops-edited");
  assert.equal(merged.linkedinFromTaSystem, false);
  assert.equal(merged.currentCompany, "Acme Holdings");
  assert.equal(merged.currentDesignation, "Finance Director");
  assert.equal(merged.expectedRemuneration, "550,000");
  assert.equal(hasAnyCandidateDetails(merged), true);

  // When Ops hasn't entered LinkedIn yet, TA's LinkedIn link shows with linkedinFromTaSystem = true
  const fromTaOnly = mergeCandidateDetails({ ta: sampleTa() });
  assert.equal(fromTaOnly.linkedinUrl, "https://www.linkedin.com/in/nimal-perera");
  assert.equal(fromTaOnly.linkedinFromTaSystem, true);
});

test("detailsFromShortlist and fillBlanks copy TA LinkedIn without overwriting manual Ops values", () => {
  const ta = sampleTa();
  const pulled = detailsFromShortlist(ta);
  assert.equal(pulled.linkedinUrl, "https://www.linkedin.com/in/nimal-perera");

  const blankRow: PullCandidate = { applicationTaId: "ta_app_1", name: "Nimal Perera", fileId: null, problem: null };
  const filled = fillBlanks(blankRow, pulled);
  assert.equal(filled.linkedinUrl, "https://www.linkedin.com/in/nimal-perera");

  const manualRow: PullCandidate = {
    applicationTaId: "ta_app_1",
    name: "Nimal Perera",
    fileId: null,
    problem: null,
    linkedinUrl: "https://www.linkedin.com/in/manual-ops-link",
  };
  const preserved = fillBlanks(manualRow, pulled);
  assert.equal(preserved.linkedinUrl, "https://www.linkedin.com/in/manual-ops-link");
});

test("upsertCandidateOverride and submissionRows preserve Ops edits on ungrouped TA candidates", () => {
  const overrides = upsertCandidateOverride([], {
    applicationTaId: "ta_app_1",
    phone: "+94 71 999 8888",
    linkedinUrl: "https://www.linkedin.com/in/manual-added",
    currentCompany: "Ceylon Corp",
    notes: "Ops added contact manually",
    updatedAt: 1000,
    updatedBy: "m1",
  });
  assert.equal(overrides.length, 1);

  const rows = submissionRows([], [sampleTa({ candidatePhone: null, candidateLinkedin: null })], "pos1", overrides);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].phone, "+94 71 999 8888");
  assert.equal(rows[0].linkedinUrl, "https://www.linkedin.com/in/manual-added");
  assert.equal(rows[0].currentCompany, "Ceylon Corp");
  assert.equal(rows[0].notes, "Ops added contact manually");
});
