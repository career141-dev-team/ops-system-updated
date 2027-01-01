/**
 * One draft is one email, and an interview is booked when its invite goes (1 Jan 2027).
 * Everything runs on a throwaway JSON store; nothing is sent.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

process.env.OPS_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ops-sendonce-"));
process.env.OPS_STORE = "json";
process.env.OPS_TA_FAKE = "on";

const { repo } = await import("@/data/store");
const desk = await import("@/data/desk");
const { SENDING_LIMIT_MS, SEND_UNKNOWN_NOTE } = await import("@/lib/messages");
const { boardStatus, inviteWaiting, problemWithStaleInvite, stateOnceDrafted } = await import("@/lib/interviews");

const DAY = 86_400_000;
const draft = () =>
  repo.draftMessage({ channel: "email", to: ["hr@example.test"], subject: "s", body: "b", templateKey: null, subjectType: null, subjectId: null });
const interview = (over: Record<string, unknown> = {}) =>
  repo.addInterview({
    applicationTaId: "app1", openingTaId: "o1", positionId: null, clientId: null, candidateName: "Test Person", scheduler: "us",
    state: "agreed", round: 1, slots: [], slotLoops: 0, at: Date.now() + 5 * DAY, format: "online", interviewers: ["hr@example.test"],
    whereOrLink: "", interviewTaId: null, inviteMessageId: null, attendedAt: null, decision: null, decisionReason: null, decidedAt: null,
    candidateFeedback: null, reason: null, ownerId: "m_owner", ...over,
  } as never);
const clocks = (id: string) => repo.all().timers.filter((t) => t.subjectId === id && (t.state === "running" || t.state === "warned"));

test("two people approving one draft: one sends, the other is refused", async () => {
  repo.reset();
  const m = draft();
  const answers = await Promise.all([desk.claimMessage(m.id, "m_owner"), desk.claimMessage(m.id, "m_lead")]);
  assert.deepEqual(answers.sort(), ["busy", "ok"]);
  await desk.settleMessage(m.id, "m_owner", "sent", m.to, null, "<x@test>");
  assert.equal(await desk.claimMessage(m.id, "m_lead"), "settled");
  assert.equal(repo.message(m.id)?.sendingAt, undefined);
});

test("a message being sent cannot be reworded, and a send nobody heard back from is never repeated", async () => {
  repo.reset();
  const m = draft();
  const start = Date.now();
  await desk.claimMessage(m.id, "m_owner", start);
  repo.editMessage(m.id, { subject: "other", body: "other" }, "m_lead");
  assert.equal(repo.message(m.id)?.subject, "s");
  assert.equal(await desk.claimMessage(m.id, "m_owner", start + SENDING_LIMIT_MS), "unknown");
  assert.equal(repo.message(m.id)?.state, "failed");
  assert.equal(repo.message(m.id)?.note, SEND_UNKNOWN_NOTE);
  assert.equal(await desk.claimMessage(m.id, "m_owner", start + SENDING_LIMIT_MS + 1), "settled");
});

test("a daily-cap block can still be tried again", async () => {
  repo.reset();
  const m = draft();
  await desk.settleMessage(m.id, "m_owner", "blocked", m.to, "Daily limit reached: 5 today.");
  assert.equal(await desk.claimMessage(m.id, "m_owner"), "ok");
});

test("the Convex copy of the rule says the same as the app's", () => {
  const convex = fs.readFileSync(new URL("../convex/ops/data.ts", import.meta.url), "utf8");
  assert.ok(convex.includes(JSON.stringify(SEND_UNKNOWN_NOTE)));
  assert.ok(convex.includes("SENDING_LIMIT_MS = 10 * 60_000") && SENDING_LIMIT_MS === 10 * 60_000);
});

test("an interview is booked, with its reminders, when its own invite goes and not before", async () => {
  repo.reset();
  const old = draft();
  const invite = draft();
  const iv = interview({ inviteMessageId: invite.id });
  assert.equal(inviteWaiting(iv), true);
  assert.equal(boardStatus(iv).label, "Invite not sent");
  assert.equal(clocks(iv.id).length, 0);
  assert.equal(await desk.bookOnInviteSent(iv.id, old.id, "m_owner"), false, "an older invite does not book it");
  assert.equal(await desk.bookOnInviteSent(iv.id, invite.id, "m_owner"), true);
  assert.equal(repo.all().interviews.find((i) => i.id === iv.id)?.state, "booked");
  assert.deepEqual(clocks(iv.id).map((t) => t.kind).sort(), ["interview.day", "interview.reconfirm"]);
  assert.equal(await desk.bookOnInviteSent(iv.id, invite.id, "m_owner"), false, "once only");
});

test("setting the reminders again replaces the old time's", async () => {
  repo.reset();
  const iv = interview({ state: "booked" });
  await desk.startInterviewClocks(iv);
  const to = (iv.at as number) + DAY;
  await desk.startInterviewClocks({ ...iv, at: to });
  assert.equal(clocks(iv.id).length, 2);
  assert.equal(clocks(iv.id).find((t) => t.kind === "interview.day")?.dueAt, to);
});

test("a new time waits for its invite; a change of detail leaves a booking alone", () => {
  assert.equal(stateOnceDrafted("booked", true), "agreed");
  assert.equal(stateOnceDrafted("reconfirmed", true), "agreed");
  assert.equal(stateOnceDrafted("reconfirmed", false), "reconfirmed");
  assert.equal(stateOnceDrafted("no_show", true), "agreed");
});

test("an invite for an interview that changed, is off or was held does not go", () => {
  assert.equal(problemWithStaleInvite({ state: "agreed", inviteMessageId: "m1" }, "m1"), null);
  assert.match(problemWithStaleInvite({ state: "agreed", inviteMessageId: "m2" }, "m1") ?? "", /changed/);
  assert.match(problemWithStaleInvite({ state: "cancelled", inviteMessageId: "m1" }, "m1") ?? "", /off/);
  assert.match(problemWithStaleInvite({ state: "attended", inviteMessageId: "m1" }, "m1") ?? "", /held/);
});

test("the candidate's latest round is found whichever way the store lists them", () => {
  repo.reset();
  const one = interview({ state: "attended", at: Date.now() - 3 * DAY, decision: "next" });
  const two = interview({ state: "booked", round: 2 });
  for (const interviews of [[one, two], [two, one]]) {
    const db = { ...repo.all(), interviews };
    assert.equal(desk.interviewForApplication(db, "app1")?.id, two.id);
    assert.equal(desk.liveInterviewFor(db, "app1")?.id, two.id);
    assert.equal(desk.startedInterviewFor(db, "app1")?.id, one.id, "feedback is about the one that has happened");
  }
});
