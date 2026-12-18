/**
 * The Lead View's Calendar & Upcoming Schedule counts (18 Dec): what each row counts, and what it leaves out.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { movedByOthers, scheduleSummary, thanksToSend } from "@/lib/scheduleSummary";

const NOW = Date.UTC(2026, 11, 18, 4, 30); // 10:00 Colombo
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const iv = (candidateName: string, at: number | null, state = "booked", calendarLengthMin?: number) => ({ candidateName, at, state, calendarLengthMin });

test("today, upcoming and pending confirmations come from live interviews only", () => {
  const s = scheduleSummary(
    {
      interviews: [
        iv("A", NOW + 2 * HOUR, "reconfirmed"), // today, confirmed
        iv("B", NOW + 3 * HOUR), // today, not confirmed
        iv("C", NOW + 3 * DAY, "agreed"), // upcoming, not confirmed
        iv("D", NOW + 3 * DAY, "held"), // done: not counted
        iv("E", NOW + 3 * DAY, "withdrew"), // out: not counted
        iv("F", null), // no time yet
        iv("G", NOW + 30 * DAY), // past the 14 days
      ],
      meetings: [],
      tasks: [],
    },
    NOW,
  );
  assert.equal(s.todayInterviews, 2);
  assert.equal(s.upcomingInterviews, 1);
  assert.equal(s.pendingConfirmations, 2);
  assert.equal(s.next.today, NOW + 2 * HOUR);
  assert.equal(s.next.upcoming, NOW + 3 * DAY);
});

test("meetings split into client and internal; only booked ones count", () => {
  const s = scheduleSummary(
    {
      interviews: [],
      meetings: [
        { kind: "intro", state: "booked", at: NOW + DAY },
        { kind: "requirement", state: "booked", at: NOW + 2 * DAY },
        { kind: "internal", state: "booked", at: NOW + HOUR },
        { kind: "client", state: "held", at: NOW - HOUR },
      ],
      tasks: [],
    },
    NOW,
  );
  assert.equal(s.clientMeetings, 2);
  assert.equal(s.internalMeetings, 1);
});

test("deadlines are open shared tasks due this week; personal notes stay private", () => {
  const s = scheduleSummary(
    {
      interviews: [],
      meetings: [],
      tasks: [
        { state: "open", dueAt: NOW + DAY },
        { state: "open", dueAt: NOW + 2 * DAY, scope: "personal" },
        { state: "done", dueAt: NOW + DAY },
        { state: "open", dueAt: NOW + 20 * DAY },
      ],
    },
    NOW,
  );
  assert.equal(s.deadlines, 1);
});

test("a conflict is the same candidate twice at overlapping times", () => {
  const s = scheduleSummary(
    {
      interviews: [
        iv("Kasun Wickrama", NOW + DAY),
        iv("kasun wickrama ", NOW + DAY + 30 * 60_000), // inside the hour
        iv("Kasun Wickrama", NOW + 2 * DAY), // another day: fine
        iv("Malsha Dias", NOW + DAY), // somebody else at the same time: fine
        iv("Nimal", NOW + 5 * DAY, "booked", 30),
        iv("Nimal", NOW + 5 * DAY + 30 * 60_000), // starts as the first ends: no clash
      ],
      meetings: [],
      tasks: [],
    },
    NOW,
  );
  assert.equal(s.conflicts, 1);
});

test("moved by someone else: only on your positions, only moves you did not make, gone once seen", () => {
  const mv = (by: string, seenAt?: number) => [{ from: NOW, to: NOW + DAY, by, reason: "client asked", seenAt }];
  const base = { candidateName: "X", round: 1, state: "booked" };
  const rows = movedByOthers(
    {
      positions: [{ id: "p1", ownerId: "me" }, { id: "p2", ownerId: "other" }],
      interviews: [
        { ...base, id: "a", positionId: "p1", reschedules: mv("lead") }, // shows
        { ...base, id: "b", positionId: "p1", reschedules: mv("me") }, // I moved it
        { ...base, id: "c", positionId: "p1", reschedules: mv("lead", NOW) }, // acknowledged
        { ...base, id: "d", positionId: "p2", reschedules: mv("lead") }, // not my position
        { ...base, id: "e", positionId: "p1" }, // never moved
        { ...base, id: "f", positionId: "p1", state: "cancelled", reschedules: mv("lead") }, // no longer live
      ],
    },
    "me",
  );
  assert.deepEqual(rows.map((r) => r.interviewId), ["a"]);
});

test("thank-you to send: attended this week on your position, none drafted or sent", () => {
  const base = { candidateName: "X", round: 1, state: "attended", at: null };
  const rows = thanksToSend(
    {
      positions: [{ id: "p1", ownerId: "me" }, { id: "p2", ownerId: "other" }],
      interviews: [
        { ...base, id: "a", positionId: "p1", attendedAt: NOW - DAY }, // shows
        { ...base, id: "b", positionId: "p1", attendedAt: NOW - DAY }, // already sent
        { ...base, id: "c", positionId: "p1", attendedAt: NOW - DAY }, // draft waiting in Drafts
        { ...base, id: "d", positionId: "p1", attendedAt: NOW - DAY }, // last try failed: shows
        { ...base, id: "e", positionId: "p2", attendedAt: NOW - DAY }, // not my position
        { ...base, id: "f", positionId: "p1", attendedAt: NOW - 10 * DAY }, // older than a week
        { ...base, id: "g", positionId: "p1", attendedAt: null, state: "booked" }, // not held yet
      ],
      messages: [
        { templateKey: "candidate.thank_you", subjectType: "interview", subjectId: "b", state: "sent" },
        { templateKey: "candidate.thank_you", subjectType: "interview", subjectId: "c", state: "draft" },
        { templateKey: "candidate.thank_you", subjectType: "interview", subjectId: "d", state: "failed" },
      ],
    },
    "me",
    NOW,
  );
  assert.deepEqual(rows.map((r) => r.interviewId), ["a", "d"]);
});
