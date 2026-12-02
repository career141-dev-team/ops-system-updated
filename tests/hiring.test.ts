import assert from "node:assert/strict";
import test from "node:test";

import { EMPTY_HIRING, hiringInterviewInvite, hiringView, inviteMessage, offerLetter, problemWithTeamsInvitees, totals, vacancyById, whereItStands, whyNow } from "@/lib/hiring";
import { hiringSample } from "@/lib/hiringSample";

const now = Date.UTC(2026, 10, 19, 6, 0);

test("with no backend and no sample the view is empty and says so", () => {
  const v = hiringView({}, null);
  assert.equal(v, EMPTY_HIRING);
  assert.equal(totals(v, now).toCall, 0);
  assert.match(whereItStands(v, now).headline, /No vacancies/);
});

test("the numbers count open vacancies only, and a call is a new CV or a called one", () => {
  const v = hiringSample(now);
  const t = totals(v, now);
  assert.equal(t.newCvs, 3);
  assert.equal(t.toCall, 5);
  assert.equal(t.decision, 2);
  assert.equal(t.hiredThisMonth, 1);
  assert.match(whereItStands(v, now).body, /Marketing Executive is on hold/);
});

test("why now says only what is known, and a draft is made only when every fact is there", () => {
  const v = hiringSample(now);
  const rec = vacancyById(v, "vac_recruit")!;
  const lines = whyNow(rec, rec.applicants[0], now);
  assert.ok(lines.at(-1)!.includes("none is filled"));
  assert.equal(inviteMessage(rec.applicants.find((a) => a.id === "a6")!, rec.title), null);
  assert.match(inviteMessage(rec.applicants.find((a) => a.id === "a5")!, rec.title)!, /Hello Dilini/);
  assert.equal(offerLetter(rec.applicants.find((a) => a.id === "a10")!, rec.title), null);
  assert.match(offerLetter(rec.applicants.find((a) => a.id === "a9")!, rec.title)!, /LKR 160,000/);
});

test("an interview invite is marked as internal hiring with its round, and carries the link only when there is one", () => {
  const d = { name: "Test Person", vacancyTitle: "Recruiter", interviewer: "Lead", whenText: "Monday at 16:00", place: "Teams", round: 2, organiser: "Ops" };
  const plain = hiringInterviewInvite(d);
  assert.equal(plain.subject, "Internal hiring interview (round 2): Test Person - Recruiter");
  assert.match(plain.body, /^Hi Test,/);
  assert.equal(hiringInterviewInvite({ ...d, place: "Office" }).subject, "Interview with Career 141 — Recruiter");
  assert.doesNotMatch(plain.body, /Meeting link/);
  assert.match(hiringInterviewInvite({ ...d, joinUrl: "https://teams.example/x" }).body, /Meeting link: https:\/\/teams\.example\/x/);
});

test("a Teams interview needs the candidate's email, and every added address has to be one", () => {
  const candidate = { name: "Test Person", email: "test@example.test" };
  assert.match(problemWithTeamsInvitees({ ...candidate, email: " " }, [{ name: "", email: "b@example.test" }])!, /candidate's email/);
  assert.match(problemWithTeamsInvitees({ ...candidate, email: "nope" }, [])!, /not an email/);
  assert.match(problemWithTeamsInvitees(candidate, [{ name: "B", email: "bad" }])!, /not an email/);
  assert.equal(problemWithTeamsInvitees(candidate, [candidate, { name: "B", email: "b@example.test" }]), null);
});
