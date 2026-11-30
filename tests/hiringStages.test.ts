import assert from "node:assert/strict";
import test from "node:test";

import { comingInterviews, hiringDragMoves, problemWithBookingStage, problemWithCallStage, problemWithResultStage } from "@/lib/hiring";

test("a call, a booking and a result are saved only for somebody at that stage", () => {
  for (const stage of ["new", "call", "fits", "non_responsive", "not_interested"]) assert.equal(problemWithCallStage(stage), null, stage);
  for (const stage of ["interview", "shortlisted", "offered", "hired", "rejected", "declined"]) assert.ok(problemWithCallStage(stage), stage);
  assert.equal(problemWithBookingStage("fits"), null);
  assert.equal(problemWithBookingStage("interview"), null);
  for (const stage of ["new", "call", "shortlisted", "offered", "hired", "rejected"]) assert.ok(problemWithBookingStage(stage), stage);
  assert.equal(problemWithResultStage({ stage: "interview", interviewRound: 1 }, 1), null);
  assert.ok(problemWithResultStage({ stage: "shortlisted" }, 1));
  assert.ok(problemWithResultStage({ stage: "interview", interviewRound: 2, interviewer: "A" }, 1), "a stale form");
  assert.ok(problemWithResultStage({ stage: "interview", interviewRound: 2, interviewer: null }, 2), "not booked yet");
});

test("a card drags forward only, through the form that records the step", () => {
  assert.deepEqual(hiringDragMoves({ stage: "call" }), { interview1: "call" });
  assert.deepEqual(hiringDragMoves({ stage: "fits" }), { interview1: "book-interview" });
  assert.deepEqual(hiringDragMoves({ stage: "interview", interviewRound: 1 }), { interview2: "add-result", shortlisted: "add-result" });
  assert.deepEqual(hiringDragMoves({ stage: "interview", interviewRound: 3, draft: { interviewer: "A" } }), { shortlisted: "add-result" });
  assert.deepEqual(hiringDragMoves({ stage: "interview", interviewRound: 2 }), {});
  assert.deepEqual(hiringDragMoves({ stage: "shortlisted" }), { offered: "decide" });
  assert.deepEqual(hiringDragMoves({ stage: "offered" }), {});
});

test("only this vacancy's booked interviews from today on, however far ahead", () => {
  const now = Date.UTC(2026, 10, 30, 6);
  const DAY = 86_400_000;
  const one = (name: string, at: number, extra: object = {}) => ({ name, vacancyId: "v", stage: "interview", interviewAt: at, interviewRound: 1, interviewer: "A", ...extra });
  const list = [one("far", now + 60 * DAY), one("old", now - 2 * DAY), one("today", now - 3_600_000), one("other", now + DAY, { vacancyId: "w" }), one("unbooked", now + DAY, { interviewRound: 2, interviewer: null }), one("shortlisted", now + DAY, { stage: "shortlisted" })];
  assert.deepEqual(comingInterviews(list, "v", now).map((x) => x.name), ["today", "far"]);
});
