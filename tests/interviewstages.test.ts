/** Interview stages and the owner's email templates (16 Dec). Invented people only. */
import assert from "node:assert/strict";
import test from "node:test";

import { fillTemplate, renderCandidateTemplate } from "@/lib/candidateTemplates";
import { buildInterviewEmails, problemWithAssignInterview } from "@/lib/interviewBooking";
import { nextRoundFor, waitingForRound } from "@/lib/interviewRounds";

const iv = (o: Partial<{ id: string; applicationTaId: string; candidateName: string; round: number; state: string; decision: string | null }>) => ({
  id: "i", applicationTaId: "a", candidateName: "Asha", round: 1, state: "attended", decision: null, ...o,
});

test("the next round: Stage 1 first, one on after 'another round', never past the Final", () => {
  assert.equal(nextRoundFor([], "a"), 1);
  assert.equal(nextRoundFor([iv({ decision: "next" })], "a"), 2);
  assert.equal(nextRoundFor([iv({ decision: "next" }), iv({ id: "j", round: 2, decision: "next" })], "a"), 3);
  assert.equal(nextRoundFor([iv({ round: 3, decision: "next" })], "a"), 3);
  assert.equal(nextRoundFor([iv({ state: "cancelled" })], "a"), 1, "a called-off Stage 1 is booked again as Stage 1");
});

test("a candidate the client moved on waits in the next round's table until booked", () => {
  const all = [iv({ decision: "next" }), iv({ id: "k", applicationTaId: "b", candidateName: "Ben", decision: "rejected" })];
  assert.deepEqual(waitingForRound(all, 2).map((w) => w.candidateName), ["Asha"]);
  assert.deepEqual(waitingForRound([...all, iv({ id: "m", round: 2, state: "booked" })], 2), [], "booked: no longer waiting");
  assert.deepEqual(waitingForRound(all, 3), []);
});

test("a fourth round is refused", () => {
  const ok = { at: Date.now() + 86_400_000, durationMin: 60, format: "online", makeTeams: true, teamsAvailable: true, whereOrLink: "", clientEmails: ["hr@example.com"], sendCandidateEmail: false, candidateEmail: "" };
  assert.equal(problemWithAssignInterview({ ...ok, round: 3 }), null);
  assert.match(problemWithAssignInterview({ ...ok, round: 4 }) ?? "", /at most three/);
});

test("an empty field drops its whole line, never a bare label", () => {
  assert.equal(fillTemplate("A\nPanel: {{panel}}\n\n{{prep}}\n\nB {{x}}", { x: "y" }), "A\n\nB y");
});

const base = {
  candidateName: "Asha Test", clientName: "Example Foods", positionTitle: "Finance Manager",
  at: Date.parse("2026-12-18T10:30:00+05:30"), durationMin: 60, opsPersonName: "Sample Ops", panel: "CFO",
};

test("Stage 1 online: the owner's wording, the link and the website, no contact point", () => {
  const e = buildInterviewEmails({ ...base, round: 1, format: "online", whereOrLink: "", website: "www.example.com" });
  assert.equal(e.candidateSubject, "INTERVIEW INVITATION - Finance Manager AT Example Foods");
  assert.match(e.candidateBody, /^INTERVIEW - STAGE 1\n\nDear Asha Test,/);
  assert.match(e.candidateBody, /first interview with Example Foods for the position of Finance Manager/);
  assert.match(e.candidateBody, /Date: Friday, 18 December 2026\nTime: 10:30 AM \(Sri Lanka time\), 60 minutes\nVenue: Online \(Microsoft Teams\)\nCompany Website: www.example.com\nPanel: CFO/);
  assert.match(e.candidateBody, /Interview Process Overview:\n1\. Interview 1 \(Virtual\)\n2\. Personality Test \(Online\)\n3\. IQ Test \(Online\)\n4\. Skill Assessment Test \(Online\)\n5\. Final Interview \(Onsite \/ Online\)/);
  assert.match(e.candidateBody, /Document Submission - Service Letter from your most recent employment and certified pay slips for the last 2 months\n7\. Reference Check/);
  assert.match(e.candidateBody, /confirm your availability for the first interview by accepting the meeting invite/);
  assert.match(e.candidateBody, /Thank You\nBest Regards,\nSample Ops/);
  assert.match(e.candidateBody, /Link: \{\{teamsLink\}\}/);
  assert.doesNotMatch(e.candidateBody, /Contact point/);
  assert.match(e.clientSubject, /STAGE 1 - Asha Test - Finance Manager/);
});

test("Stage 2 in person: the contact point and the preparation, no link", () => {
  const e = buildInterviewEmails({ ...base, round: 2, format: "onsite", whereOrLink: "12 Main St", contactPoint: "Nimal, 077 000 0000", preparation: "A 10-minute case study" });
  assert.match(e.candidateBody, /^INTERVIEW - STAGE 2/);
  assert.match(e.candidateBody, /Venue: 12 Main St/);
  assert.match(e.candidateBody, /Contact point: Nimal, 077 000 0000/);
  assert.match(e.candidateBody, /Please prepare: A 10-minute case study/);
  assert.match(e.candidateBody, /Please confirm your availability\. Should you have any questions or need any guidance before the interview, I am happy to assist\./);
  assert.match(e.candidateBody, /Wishing you all the best for this stage of the process!\n\nThank You\nBest Regards,\nSample Ops/);
  assert.doesNotMatch(e.candidateBody, /Link:/);
});

test("Round 3 is the Final, with the client's own final email", () => {
  const e = buildInterviewEmails({ ...base, round: 3, format: "online", whereOrLink: "https://teams.example/x" });
  assert.equal(e.candidateSubject, "Final Interview with Example Foods - Finance Manager");
  assert.match(e.candidateBody, /shortlisted for the final round of interviews/);
  assert.match(e.clientBody, /^FINAL INTERVIEW/);
});

test("post-interview, rejection and offer use the owner's wording", () => {
  const vars = { candidate: "Asha Test", role: "Finance Manager", client: "Example Foods", opsPerson: "Sample Ops" };
  assert.equal(renderCandidateTemplate("candidate.thank_you", vars).subject, "Update on Your Interview with Example Foods - Appreciation of participation");
  assert.match(renderCandidateTemplate("candidate.non_selection", vars).body, /decided to move forward with another candidate/);
  assert.match(renderCandidateTemplate("candidate.offer_issued", vars).body, /^Dear Asha Test,\n\nCongratulations once again!/);
});

test("after the Final the client selects or rejects; no fourth round", async () => {
  const { problemWithRoundDecision } = await import("@/lib/interviews");
  assert.equal(problemWithRoundDecision("next", "", 2), null);
  assert.match(problemWithRoundDecision("next", "", 3) ?? "", /final interview/);
  assert.equal(problemWithRoundDecision("selected", "", 3), null);
});

test("every candidate template can be saved on the Templates screen: no placeholder it cannot fill", async () => {
  const { problemWith } = await import("@/lib/templates");
  const { CANDIDATE_TEMPLATES } = await import("@/lib/candidateTemplates");
  for (const t of Object.values(CANDIDATE_TEMPLATES)) assert.equal(problemWith({ ...t, channel: "email" }), null, t.key);
});

test("a stored template nobody edited shows the owner's wording; an edited one keeps its words", async () => {
  const { currentWording, CANDIDATE_TEMPLATES } = await import("@/lib/candidateTemplates");
  const old = { key: "candidate.thank_you", subject: "old", body: "old", updatedBy: null as string | null };
  assert.equal(currentWording(old).subject, CANDIDATE_TEMPLATES["candidate.thank_you"].subject);
  assert.equal(currentWording({ ...old, updatedBy: "m_lead" }).subject, "old");
  assert.equal(currentWording({ ...old, key: "esa.chase.1" }).subject, "old", "other templates are untouched");
});
