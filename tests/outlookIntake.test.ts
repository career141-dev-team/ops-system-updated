/**
 * Phase 3 verification: Outlook polling order, F4 bounce & internal shortlist classification,
 * CONSOLIDATED MAIL parsing, partial reply handling, and stale-reader guard (14 Dec, P4a).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  allTrackedMailboxes,
  availableMailboxesFor,
  classifyInboundMail,
  evaluatePartialReply,
  isShortlistSubject,
  normaliseMailboxAddress,
  parseConsolidatedSubject,
  problemWithReaderFreshness,
  proposeMailAction,
  SHARED_OPS_MAILBOXES,
} from "@/lib/outlookIntake";
import { mailForBoxes } from "@/lib/mailbox";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUR_DOMAINS = ["career141.com"];

test("P4a clock order: selfClock polls Outlook mail BEFORE firing chase timers", () => {
  const src = fs.readFileSync(path.join(ROOT, "src/data/selfClock.ts"), "utf8");
  const mailIdx = src.indexOf("readTheMailboxes(CLOCK_ACTOR)");
  const clocksIdx = src.indexOf("await runClocks()");
  assert(mailIdx > 0 && clocksIdx > 0, "both calls exist");
  assert(mailIdx < clocksIdx, "mail polling must run before runClocks()");
});

test("F4 fix: bounces, calendar replies, and internal Director/TA shortlists are classified and NOT dropped", () => {
  // Delivery bounce -> bounce (exception queue, never cancels a chase)
  assert.equal(
    classifyInboundMail(
      { from: "postmaster@outlook.com", subject: "Undeliverable: ACME > CTO > SET 1" },
      OUR_DOMAINS,
    ),
    "bounce",
  );

  // Calendar response -> calendar_reply
  assert.equal(
    classifyInboundMail(
      { from: "hr@client.example", subject: "Accepted: Stage 1 Interview - Head of Engineering" },
      OUR_DOMAINS,
    ),
    "calendar_reply",
  );

  // Internal Director/TA shortlist -> internal_shortlist (kept, NOT dropped by ourDomains!)
  assert.equal(
    classifyInboundMail(
      { from: "ta.lead@career141.com", subject: "ACME CORP > HEAD OF ENGINEERING > SET 02" },
      OUR_DOMAINS,
    ),
    "internal_shortlist",
  );
  assert.equal(
    classifyInboundMail(
      { from: "director@career141.com", subject: "REVISED - ACME CORP > HEAD OF ENGINEERING > CONSOLIDATED MAIL" },
      OUR_DOMAINS,
    ),
    "internal_shortlist",
  );

  // Unrelated internal chatter -> auto_ignore
  assert.equal(
    classifyInboundMail(
      { from: "colleague@career141.com", subject: "Lunch today?" },
      OUR_DOMAINS,
    ),
    "auto_ignore",
  );

  // Newsletter -> auto_ignore
  assert.equal(
    classifyInboundMail(
      { from: "news@vendor.example", subject: "Weekly digest", headers: [{ name: "List-Unsubscribe", value: "<mailto:unsub>" }] },
      OUR_DOMAINS,
    ),
    "auto_ignore",
  );

  // Genuine client reply -> client_or_candidate
  assert.equal(
    classifyInboundMail(
      { from: "hr@client.example", subject: "Re: ACME > HEAD OF ENGINEERING > SET 1" },
      OUR_DOMAINS,
    ),
    "client_or_candidate",
  );
});

test("P4a subject parser recognises CONSOLIDATED MAIL and REVISED SET subjects", () => {
  const c = parseConsolidatedSubject("Re: ACME CORP > SENIOR ENGINEER > CONSOLIDATED MAIL [C141-CLIENTSET-1234]");
  assert.deepEqual(c, { client: "ACME CORP", position: "SENIOR ENGINEER", consolidated: true });
  assert.equal(isShortlistSubject("REVISED - ACME > ROLE > SET 3"), true);
  assert.equal(isShortlistSubject("Quick hello"), false);
});

test("P4a partial reply only resolves answered candidates and keeps chase open when others remain", () => {
  const candidates = [
    { applicationTaId: "app_1", name: "Nimal Perera" },
    { applicationTaId: "app_2", name: "Dilani Silva" },
    { applicationTaId: "app_3", name: "Kasun Fernando" },
  ];
  const partial = evaluatePartialReply(candidates, "We would like to interview Nimal Perera next Tuesday. Will review the rest tomorrow.");
  assert.deepEqual(partial.answeredIds, ["app_1"]);
  assert.deepEqual(partial.stillPendingIds, ["app_2", "app_3"]);
  assert.equal(partial.cancelWholeChase, false);

  const complete = evaluatePartialReply(candidates, "Shortlisted Nimal and Dilani; rejecting Kasun Fernando.");
  assert.equal(complete.stillPendingIds.length, 0);
  assert.equal(complete.cancelWholeChase, true);
});

test("P4a stale reader guard blocks automated follow-ups after >15 minutes without a healthy pass", () => {
  const now = Date.UTC(2026, 11, 14, 6, 0);
  assert.equal(problemWithReaderFreshness(false, null, now), null);
  assert.notEqual(problemWithReaderFreshness(true, null, now), null);
  assert.equal(problemWithReaderFreshness(true, now - 10 * 60_000, now), null);
  const stale = problemWithReaderFreshness(true, now - 20 * 60_000, now);
  assert.notEqual(stale, null);
  assert.match(stale!, /stale/i);
});

test("P4a mail action proposals never auto-cancel chases on bounces or internal shortlists", () => {
  const bounce = proposeMailAction("bounce", "Undeliverable: Set 1", "postmaster@outlook.com");
  assert.equal(bounce.actionType, "delivery_exception");
  assert.equal(bounce.canAutoCancelChase, false);

  const shortlist = proposeMailAction("internal_shortlist", "ACME > CTO > SET 1", "ta@career141.com");
  assert.equal(shortlist.actionType, "shortlist_corroboration");
  assert.equal(shortlist.canAutoCancelChase, false);

  const reply = proposeMailAction("client_or_candidate", "Re: Set 1", "hr@acme.example");
  assert.equal(reply.actionType, "client_reply_review");
  assert.equal(reply.canAutoCancelChase, true);
});

test("Phase 3 multi-mailbox: shared functional boxes + per-member tracked boxes are available and polled", () => {
  const sharedAddresses = SHARED_OPS_MAILBOXES.map((b) => b.address);
  assert.ok(sharedAddresses.includes("opsteam@career141.com"));
  assert.ok(sharedAddresses.includes("interviews@career141.com"));
  assert.ok(sharedAddresses.includes("esa@career141.com"));
  assert.ok(sharedAddresses.includes("job@career141.com"));

  const boxes = availableMailboxesFor("chathuta@career141.com", ["partner@external.example", "OPSTEAM@career141.com"]);
  assert.equal(boxes[0]?.address, "chathuta@career141.com");
  assert.equal(boxes[0]?.kind, "own");
  // Deduplicated case-insensitively and preserves custom tracked mailbox
  assert.equal(boxes.filter((b) => b.address === "opsteam@career141.com").length, 1);
  assert.ok(boxes.some((b) => b.address === "partner@external.example" && b.kind === "tracked"));

  const polled = allTrackedMailboxes([
    { role: "admin", active: true, email: "chathuta@career141.com", trackedMailboxes: ["partner@external.example"] },
    { role: "ops_owner", active: true, email: "person@career141.com", trackedMailboxes: ["director@career141.com"] },
    { role: "admin", active: false, email: "inactive@career141.com", trackedMailboxes: ["should-not-poll@example.com"] },
  ]);
  assert.ok(polled.includes("chathuta@career141.com"));
  assert.ok(polled.includes("opsteam@career141.com"));
  assert.ok(polled.includes("interviews@career141.com"));
  assert.ok(polled.includes("esa@career141.com"));
  assert.ok(polled.includes("job@career141.com"));
  assert.ok(polled.includes("partner@external.example"));
  assert.ok(!polled.includes("inactive@career141.com"));
  assert.ok(!polled.includes("should-not-poll@example.com"));
  // A person who does not manage settings cannot have someone else's mailbox read.
  assert.ok(polled.includes("person@career141.com"));
  assert.ok(!polled.includes("director@career141.com"));

  assert.equal(normaliseMailboxAddress("  ESA@Career141.com "), "esa@career141.com");
  assert.equal(normaliseMailboxAddress("not-an-email"), null);
});

test("Phase 3 multi-mailbox: mailForBoxes filters inbound mail by selected mailbox or all tracked boxes", () => {
  const sample = {
    inbound: [
      { mailbox: "chathuta@career141.com", providerId: "p1" },
      { mailbox: "opsteam@career141.com", providerId: "p2" },
      { mailbox: "esa@career141.com", providerId: "p3" },
      { mailbox: "other@career141.com", providerId: "p4" },
    ],
    messages: [
      { approvedBy: "m1", createdBy: "m1", inReplyToProviderId: "p1" },
      { approvedBy: null, createdBy: "m2", inReplyToProviderId: "p2" },
    ],
  };

  const single = mailForBoxes(sample, ["opsteam@career141.com"], "m1", false);
  assert.deepEqual(single.inbound.map((i) => i.providerId), ["p2"]);
  assert.deepEqual(single.messages.map((m) => m.inReplyToProviderId), ["p2"]);

  const combined = mailForBoxes(sample, ["chathuta@career141.com", "opsteam@career141.com", "esa@career141.com"], "m1", true);
  assert.deepEqual(combined.inbound.map((i) => i.providerId), ["p1", "p2", "p3"]);
  assert.equal(combined.messages.length, 2);
});
