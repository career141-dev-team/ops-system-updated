/** CC, the address tags and whose draft it is (2 Dec). */
import assert from "node:assert/strict";
import test from "node:test";

import { buildThreads, canDeleteDraft, forwardOf, ownMail, problemWithCompose, splitAddresses } from "@/lib/mailbox";
import { gate, messageInWords, sentToday, type SendContext } from "@/lib/messages";
import { copiesFor, sendEmail } from "@/lib/senders";

const ctx = (over: Partial<SendContext> = {}): SendContext => ({
  outreachLive: true,
  testRecipient: "test@example.test",
  doNotContact: [],
  dailyMessagesSent: 0,
  dailyMessageLimit: 4,
  dailyLimitScope: "recipient",
  ...over,
});
const message = { channel: "email" as const, state: "approved" as const, to: ["hr@example.test"], cc: ["md@example.test"] };

test("test mode drops every copy and says who they were", () => {
  const verdict = gate(message, ctx({ outreachLive: false }));
  assert.ok(verdict.ok);
  assert.deepEqual([verdict.to, verdict.cc], [["test@example.test"], []]);
  assert.match(verdict.note ?? "", /md@example\.test/);
});

test("live, the copy goes through; a do-not-contact copy stops the whole message", () => {
  const ok = gate(message, ctx());
  assert.ok(ok.ok && ok.cc?.[0] === "md@example.test");
  assert.equal(gate(message, ctx({ doNotContact: ["MD@example.test"] })).ok, false);
});

test("a copy counts towards the daily cap, and is shown", () => {
  const now = Date.now();
  assert.equal(sentToday([{ ...message, state: "sent", sentAt: now }], ["md@example.test"], now), 1);
  assert.equal(messageInWords(message), "Email to hr@example.test, copy md@example.test");
});

test("the outbound lock reads the copies too", async () => {
  const before = { ...process.env };
  Object.assign(process.env, { OPS_SEND: "on", OPS_OUTBOUND_LOCK: "on", OPS_OUTBOUND_ALLOW_EMAILS: "hr@elsewhere.test" });
  try {
    const out = await sendEmail({ from: "me@example.test", to: ["hr@elsewhere.test"], cc: ["stranger@other.test"], subject: "s", body: "b" });
    assert.equal(out.ok, false);
    assert.match(out.reason ?? "", /outbound lock/i);
  } finally {
    process.env = before;
  }
});

test("copies are listed once, never repeating the To line", () => {
  assert.deepEqual(copiesFor(["a@x.test"], ["A@x.test", "b@x.test"], "b@x.test"), ["b@x.test"]);
});

test("ten addresses is ten across To and CC", () => {
  const many = Array.from({ length: 10 }, (_, i) => "p" + i + "@example.test");
  assert.match(problemWithCompose(many, "Subject", "Body", ["one@example.test"]) ?? "", /more than ten/);
});

test("the tag box takes addresses, skips repeats and keeps what is not one", () => {
  assert.deepEqual(splitAddresses("a@x.test; b@x.test, A@x.test oops", []), { good: ["a@x.test", "b@x.test"], rest: "oops" });
  assert.deepEqual(splitAddresses("a@x.test", ["a@x.test"]), { good: [], rest: "" });
});

test("a draft is its writer's, and keeps its copies in the thread", () => {
  const draft = { id: "m1", channel: "email", to: ["hr@example.test"], cc: ["md@example.test"], subject: "Hello", body: "Hi", state: "draft", subjectType: null, subjectId: null, providerMessageId: null, attachmentFileIds: [], sentAt: null, createdAt: 1, approvedBy: null, createdBy: "me" };
  const db = { inbound: [], messages: [draft] };
  assert.equal(ownMail(db, "me@example.test", "me").messages.length, 1);
  assert.equal(ownMail(db, "you@example.test", "you").messages.length, 0);
  const [thread] = buildThreads([], [draft]);
  assert.ok(thread.hasDraft);
  assert.deepEqual(thread.items[0].cc, ["md@example.test"]);
});

test("only your own hand-written mail that never went can be thrown away", () => {
  for (const state of ["draft", "blocked", "failed"]) assert.equal(canDeleteDraft({ state, createdBy: "me" }), true, state);
  for (const state of ["sent", "approved", "queued"]) assert.equal(canDeleteDraft({ state, createdBy: "me" }), false, state);
  assert.equal(canDeleteDraft({ state: "draft", createdBy: null }), false, "a system draft belongs to its flow");
});

test("what its owner deleted leaves their mail lists, and Forward quotes the latest mail", () => {
  const inbound = { id: "i1", channel: "email", mailbox: "me@example.test", providerId: "p1", from: "hr@example.test", fromName: "HR", receivedAt: 1, subject: "Re: Roles", body: "Please send CVs.", inReplyTo: null, subjectType: null, subjectId: null, clientId: null, attachments: ["jd.pdf"] };
  assert.equal(ownMail({ inbound: [{ ...inbound, removedAt: 5 }], messages: [] }, "me@example.test", "me").inbound.length, 0);
  const forwarded = forwardOf(buildThreads([inbound], [])[0], () => "today");
  assert.equal(forwarded.subject, "Fwd: Roles");
  assert.doesNotMatch(forwardOf(buildThreads([{ ...inbound, body: "<html><body><p>Hello there</p></body></html>" }], [])[0], () => "today").body, /<p>/);
  assert.match(forwarded.body, /HR <hr@example\.test>[\s\S]*not included\): jd\.pdf[\s\S]*Please send CVs\./);
});

test("in test mode the common mailbox is not copied back in", async () => {
  const before = { ...process.env };
  Object.assign(process.env, { OPS_SEND: "on", OPS_OUTBOUND_LOCK: "on", OPS_OUTBOUND_ALLOW_EMAILS: "test@example.test", OPS_COMMON_MAILBOX: "opsteam@example.test", MS_CLIENT_SECRET: "", GRAPH_CLIENT_SECRET: "" });
  try {
    const mail = { from: "me@example.test", to: ["test@example.test"], subject: "s", body: "b" };
    // Live: the common box is a recipient, so the lock sees it and refuses.
    assert.match((await sendEmail(mail)).reason ?? "", /outbound lock/i);
    // Test mode: it is not added, so the lock has nothing to object to.
    assert.doesNotMatch((await sendEmail({ ...mail, testMode: true })).reason ?? "", /outbound lock/i);
  } finally {
    process.env = before;
  }
});
