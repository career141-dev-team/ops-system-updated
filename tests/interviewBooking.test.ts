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
  moveInviteText,
  parseEmailList,
  problemWithAssignInterview,
  problemWithInviteWhen,
  problemWithOldWhen,
  whenInWords,
  roundLabel,
  TEAMS_LINK_PLACEHOLDER,
} from "@/lib/interviewBooking";

// 2 Jan 2027: a moved interview's invite went out with the old date in its words.
const at = (iso: string) => Date.parse(iso + ":00+05:30");
const facts = { at: at("2027-01-08T16:00"), durationMin: 60, format: "online" as const, whereOrLink: "https://teams.test/old" };
const own = "Hi all, see you on 8 January 2027.\nDate: Friday, 8 January 2027\nTime: 4:00 PM (Sri Lanka time), 60 minutes\nVenue: Online (Microsoft Teams)\nLink: https://teams.test/old\nOffice closes 18 January 2027, 14:00 PM.";

test("somebody's own wording moves with the interview, and nothing else in it changes", () => {
  const to = { ...facts, at: at("2027-01-12T09:30"), durationMin: 45 };
  const moved = moveInviteText(own, facts, to);
  assert.equal(moved, "Hi all, see you on 12 January 2027.\nDate: Tuesday, 12 January 2027\nTime: 9:30 AM (Sri Lanka time), 45 minutes\nVenue: Online (Microsoft Teams)\nLink: https://teams.test/old\nOffice closes 18 January 2027, 14:00 PM.");
  assert.equal(problemWithInviteWhen(moved, to.at), null);
  assert.equal(moveInviteText(own, facts, facts), own);
  assert.equal(moveInviteText(own, facts, { ...facts, at: null }), own, "a date half typed changes nothing");
  const phone = moveInviteText(own, facts, { ...facts, format: "phone", whereOrLink: "" });
  assert.match(phone, /Venue: Phone call\nOffice closes/, "the old Teams link goes with the old meeting");
  assert.match(moveInviteText(own, facts, { ...facts, format: "onsite", whereOrLink: "1 Main St" }), /Venue: 1 Main St/);
});

test("an invite whose words do not say its time is refused, in the popup and on the server", () => {
  const to = at("2027-01-12T09:30");
  assert.match(problemWithInviteWhen("See you next week", to) ?? "", /12 January 2027 and 9:30 AM/);
  assert.match(problemWithInviteWhen("12 January 2027, 4:00 PM", to) ?? "", /9:30 AM/);
  assert.match(problemWithInviteWhen("12 January 2027, 19:30 AM", to) ?? "", /9:30 AM/);
  // The server: only a text that carries a time it moved from.
  assert.match(problemWithOldWhen(own, to, [facts.at]) ?? "", /12 January 2027/);
  assert.equal(problemWithOldWhen("See you next week", to, [facts.at]), null);
  assert.equal(problemWithOldWhen("Moved from 8 January 2027, 4:00 PM to 12 January 2027, 9:30 AM", to, [facts.at]), null);
  assert.equal(problemWithOldWhen("Tuesday at 4:00 PM", at("2027-01-12T16:00"), [facts.at]), null, "the same hour on a new day is not an old time");
  assert.equal(problemWithOldWhen("", to, [facts.at]), null);
  assert.equal(whenInWords(to).date, "Tuesday, 12 January 2027");
});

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
