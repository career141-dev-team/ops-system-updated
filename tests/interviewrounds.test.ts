import assert from "node:assert/strict";
import test from "node:test";

import { interviewRounds, roundKey, stageLabel } from "@/lib/interviewRounds";

const iv = (id: string, round: number, state: string, extra = {}) => ({ id, round, state, at: 1, candidateName: "Test " + id, updatedAt: 5, ...extra });

test("round 3 and later are the finals", () => {
  assert.deepEqual([1, 2, 3, 4].map(roundKey), [1, 2, 3, 3]);
});

test("interviews, moved ones and withdrawals land in their round", () => {
  const r = interviewRounds(
    [
      iv("a", 1, "booked", { reschedules: [{ from: 1, to: 9, at: 2, reason: "x" }] }),
      iv("b", 1, "withdrew", { reason: "Took another job" }),
      iv("c", 2, "booked"),
      iv("d", 3, "attended"),
    ],
    [{ interviewId: "c", requestedAt: 7, reason: "Not available" }],
  );
  assert.equal(r[1].interviews.length, 2);
  assert.deepEqual(r[1].reschedules, [{ interviewId: "a", candidateName: "Test a", stage: "Stage 1", to: 9, reason: "x", confirmed: true }]);
  assert.deepEqual(r[1].withdrawals.map((w) => [w.interviewId, w.approval]), [["b", "Approved"]]);
  assert.deepEqual(r[2].withdrawals.map((w) => [w.interviewId, w.approval, w.reason]), [["c", "Pending", "Not available"]]);
  assert.equal(r[3].interviews.length, 1);
});

test("stage names, and a moved interview with no reason shows an empty one", () => {
  assert.deepEqual([1, 2, 3, 4].map(stageLabel), ["Stage 1", "Stage 2", "Final", "Final"]);
  const r = interviewRounds([iv("a", 2, "booked", { reschedules: [{ from: 1, to: 9, at: 2, reason: "" }] })], []);
  assert.equal(r[2].reschedules[0]?.stage, "Stage 2");
  assert.equal(r[2].reschedules[0]?.reason, "");
});
