/**
 * Verification for the unified "Assign Interview & Teams Meeting" popup (16 Dec):
 * pure email builders (Client + Candidate), Teams link injection, pre-Graph validation,
 * and email list parsing.
 */
import assert from "node:assert/strict";
import test from "node:test";

import {
  applyTeamsLink,
  buildInterviewEmails,
  candidateTemplateKeyForRound,
  parseEmailList,
  problemWithAssignInterview,
  roundLabel,
  TEAMS_LINK_PLACEHOLDER,
} from "@/lib/interviewBooking";

test("roundLabel & candidateTemplateKeyForRound map stages 1, 2, and Final cleanly", () => {
  assert.equal(roundLabel(1), "Stage 1");
  assert.equal(roundLabel(2), "Stage 2");
  assert.equal(roundLabel(3), "Final");
  assert.equal(candidateTemplateKeyForRound(1), "candidate.stage1_invite");
  assert.equal(candidateTemplateKeyForRound(2), "candidate.stage2_invite");
  assert.equal(candidateTemplateKeyForRound(3), "candidate.final_invite");
});

test("buildInterviewEmails generates both client and candidate emails and applyTeamsLink injects Graph joinUrl", () => {
  const built = buildInterviewEmails({
    candidateName: "Malki Lokuge",
    clientName: "CKDL",
    positionTitle: "General Manager Operations",
    round: 1,
    at: Date.parse("2026-12-18T10:30:00+05:30"),
    durationMin: 60,
    format: "online",
    whereOrLink: "",
    opsPersonName: "Chathuta",
    candidateRoleSummary: "Assistant Manager HR & Operations at Trikonsult",
  });

  assert.match(built.clientSubject, /STAGE 1 - Malki Lokuge - General Manager Operations/);
  assert.equal(built.candidateSubject, "INTERVIEW INVITATION - General Manager Operations AT CKDL");
  assert.ok(built.clientBody.includes(TEAMS_LINK_PLACEHOLDER));
  assert.ok(built.candidateBody.includes(TEAMS_LINK_PLACEHOLDER));

  const joinUrl = "https://teams.microsoft.com/l/meetup-join/test-123";
  const finalClient = applyTeamsLink(built.clientBody, joinUrl);
  const finalCandidate = applyTeamsLink(built.candidateBody, joinUrl);
  assert.ok(finalClient.includes(joinUrl));
  assert.ok(!finalClient.includes(TEAMS_LINK_PLACEHOLDER));
  assert.ok(finalCandidate.includes(joinUrl));
  assert.ok(!finalCandidate.includes(TEAMS_LINK_PLACEHOLDER));

  // If user edited out placeholder, applyTeamsLink appends it cleanly
  assert.match(applyTeamsLink("Custom message without placeholder.", joinUrl), /Teams Meeting Link: https:\/\/teams\.microsoft\.com/);
});

test("an in-person invite uses its office address and has no stale Teams link", () => {
  const built = buildInterviewEmails({
    candidateName: "Malki Lokuge",
    clientName: "CKDL",
    positionTitle: "General Manager Operations",
    round: 1,
    at: Date.parse("2026-12-18T10:30:00+05:30"),
    durationMin: 60,
    format: "onsite",
    whereOrLink: "TEST office, Colombo",
    opsPersonName: "Chathuta",
  });

  assert.match(built.clientBody, /Venue: TEST office, Colombo/);
  assert.doesNotMatch(built.clientBody, /teams\.microsoft\.com|teamsLink/);
  assert.doesNotMatch(built.candidateBody, /teams\.microsoft\.com|teamsLink/);
});

test("problemWithAssignInterview validates inputs before calling Microsoft Graph", () => {
  const now = Date.UTC(2026, 11, 16, 6, 0);
  const tomorrow = now + 86_400_000;

  assert.match(
    problemWithAssignInterview({
      at: now - 3_600_000,
      round: 1,
      durationMin: 60,
      format: "online",
      makeTeams: true,
      teamsAvailable: true,
      whereOrLink: "",
      clientEmails: ["hr@ckdl.test"],
      sendCandidateEmail: true,
      candidateEmail: "malki@example.test",
      now,
    }) ?? "",
    /past/i,
  );

  assert.match(
    problemWithAssignInterview({
      at: tomorrow,
      round: 1,
      durationMin: 60,
      format: "online",
      makeTeams: true,
      teamsAvailable: true,
      whereOrLink: "",
      clientEmails: [],
      sendCandidateEmail: true,
      candidateEmail: "malki@example.test",
      now,
    }) ?? "",
    /client email/i,
  );

  assert.match(
    problemWithAssignInterview({
      at: tomorrow,
      round: 1,
      durationMin: 60,
      format: "online",
      makeTeams: true,
      teamsAvailable: true,
      whereOrLink: "",
      clientEmails: ["hr@ckdl.test"],
      sendCandidateEmail: true,
      candidateEmail: "not-an-email",
      now,
    }) ?? "",
    /candidate email/i,
  );

  // Valid input passes
  assert.equal(
    problemWithAssignInterview({
      at: tomorrow,
      round: 2,
      durationMin: 45,
      format: "online",
      makeTeams: true,
      teamsAvailable: true,
      whereOrLink: "",
      clientEmails: ["hr@ckdl.test"],
      sendCandidateEmail: true,
      candidateEmail: "malki@example.test",
      now,
    }),
    null,
  );
});

test("parseEmailList deduplicates and drops invalid entries", () => {
  assert.deepEqual(
    parseEmailList("HR@CKDL.test, invalid, director@ckdl.test; hr@ckdl.test"),
    ["hr@ckdl.test", "director@ckdl.test"],
  );
});
