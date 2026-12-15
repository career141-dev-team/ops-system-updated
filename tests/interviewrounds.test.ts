import assert from "node:assert/strict";
import test from "node:test";

import { interviewRounds, roundKey } from "@/lib/interviewRounds";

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
  assert.deepEqual(r[1].reschedules, [{ interviewId: "a", candidateName: "Test a", to: 9, confirmed: true }]);
  assert.deepEqual(r[1].withdrawals.map((w) => [w.interviewId, w.approval]), [["b", "Approved"]]);
  assert.deepEqual(r[2].withdrawals.map((w) => [w.interviewId, w.approval, w.reason]), [["c", "Pending", "Not available"]]);
  assert.equal(r[3].interviews.length, 1);
});
