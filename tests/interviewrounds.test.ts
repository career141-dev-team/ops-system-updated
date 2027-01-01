import assert from "node:assert/strict";
import test from "node:test";

import { interviewRounds, problemWithRoundOrder, roundAvailabilityMap, roundKey, stageLabel } from "@/lib/interviewRounds";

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

const orderIv = (
  id: string,
  round: number,
  state: string,
  at: number | null,
  decision: string | null = null,
  applicationTaId = "cand_1",
) => ({ id, applicationTaId, round, state, at, decision });

const JAN_4 = Date.parse("2027-01-04T10:00:00+05:30");
const JAN_5 = Date.parse("2027-01-05T18:00:00+05:30");
const JAN_6 = Date.parse("2027-01-06T10:00:00+05:30");
const JAN_7 = Date.parse("2027-01-07T10:00:00+05:30");

test("problemWithRoundOrder blocks Stage 2 and Final until the previous round is held with client feedback", () => {
  // No Stage 1 yet
  assert.match(
    problemWithRoundOrder({ interviews: [], applicationTaId: "cand_1", targetRound: 2, at: JAN_6 }) ?? "",
    /Complete Stage 1 and record the client's feedback first/,
  );
  assert.match(
    problemWithRoundOrder({ interviews: [], applicationTaId: "cand_1", targetRound: 3, at: JAN_6 }) ?? "",
    /Complete Stage 2 and record the client's feedback first/,
  );
  assert.equal(problemWithRoundOrder({ interviews: [], applicationTaId: "cand_1", targetRound: 1, at: JAN_5 }), null);

  // Stage 1 booked (the exact screenshot scenario)
  const booked1 = [orderIv("iv1", 1, "booked", JAN_5)];
  assert.equal(
    problemWithRoundOrder({ interviews: booked1, applicationTaId: "cand_1", targetRound: 1, at: JAN_5 }),
    null,
    "re-booking Stage 1 while booked is allowed",
  );
  assert.match(
    problemWithRoundOrder({ interviews: booked1, applicationTaId: "cand_1", targetRound: 2, at: JAN_4 }) ?? "",
    /Stage 1 has not happened yet/,
  );
  assert.match(
    problemWithRoundOrder({ interviews: booked1, applicationTaId: "cand_1", targetRound: 3, at: JAN_6 }) ?? "",
    /Stage 2/,
  );

  // Stage 1 no-show
  assert.match(
    problemWithRoundOrder({ interviews: [orderIv("iv1", 1, "no_show", JAN_5)], applicationTaId: "cand_1", targetRound: 2, at: JAN_6 }) ?? "",
    /no-show/,
  );

  // Stage 1 held, no client feedback yet
  const heldNoFb = [orderIv("iv1", 1, "attended", JAN_5, null)];
  assert.match(
    problemWithRoundOrder({ interviews: heldNoFb, applicationTaId: "cand_1", targetRound: 2, at: JAN_6 }) ?? "",
    /Record the client's feedback for Stage 1 first/,
  );
  assert.match(
    problemWithRoundOrder({ interviews: heldNoFb, applicationTaId: "cand_1", targetRound: 1, at: JAN_6 }) ?? "",
    /already completed/,
  );

  // Stage 1 held, rejected or selected
  assert.match(
    problemWithRoundOrder({ interviews: [orderIv("iv1", 1, "attended", JAN_5, "rejected")], applicationTaId: "cand_1", targetRound: 2, at: JAN_6 }) ?? "",
    /rejected/,
  );
  assert.match(
    problemWithRoundOrder({ interviews: [orderIv("iv1", 1, "attended", JAN_5, "selected")], applicationTaId: "cand_1", targetRound: 2, at: JAN_6 }) ?? "",
    /selected/,
  );
});

test("problemWithRoundOrder enforces chronological order once the previous round moves forward", () => {
  const afterStage1 = [orderIv("iv1", 1, "attended", JAN_5, "next")];
  // Before or equal to Stage 1 is refused
  assert.match(
    problemWithRoundOrder({
      interviews: afterStage1,
      applicationTaId: "cand_1",
      targetRound: 2,
      at: JAN_4,
      formatWhen: () => "Tue 5 Jan, 18:00",
    }) ?? "",
    /Stage 2 must be scheduled after Stage 1 \(Tue 5 Jan, 18:00\)/,
  );
  assert.match(
    problemWithRoundOrder({ interviews: afterStage1, applicationTaId: "cand_1", targetRound: 2, at: JAN_5 }) ?? "",
    /Stage 2 must be scheduled after Stage 1/,
  );
  // After Stage 1 is allowed
  assert.equal(problemWithRoundOrder({ interviews: afterStage1, applicationTaId: "cand_1", targetRound: 2, at: JAN_6 }), null);
  // Cannot jump straight to Final
  assert.match(
    problemWithRoundOrder({ interviews: afterStage1, applicationTaId: "cand_1", targetRound: 3, at: JAN_7 }) ?? "",
    /Complete Stage 2/,
  );

  // After Stage 2 is booked (not held yet)
  const stage2Booked = [...afterStage1, orderIv("iv2", 2, "booked", JAN_6)];
  assert.match(
    problemWithRoundOrder({ interviews: stage2Booked, applicationTaId: "cand_1", targetRound: 3, at: JAN_7 }) ?? "",
    /Stage 2 has not happened yet/,
  );

  // After Stage 2 is held with "next"
  const afterStage2 = [...afterStage1, orderIv("iv2", 2, "attended", JAN_6, "next")];
  assert.match(
    problemWithRoundOrder({ interviews: afterStage2, applicationTaId: "cand_1", targetRound: 3, at: JAN_5 }) ?? "",
    /Final must be scheduled after Stage 2/,
  );
  assert.equal(problemWithRoundOrder({ interviews: afterStage2, applicationTaId: "cand_1", targetRound: 3, at: JAN_7 }), null);
});

test("roundAvailabilityMap ignores cancelled/withdrawn rows and supports edit mode ignoreInterviewId", () => {
  const list = [
    orderIv("old", 1, "cancelled", JAN_4),
    orderIv("iv1", 1, "attended", JAN_5, "next"),
    orderIv("iv2", 2, "booked", JAN_6),
  ];
  const bookMap = roundAvailabilityMap(list, "cand_1");
  assert.equal(bookMap[1].allowed, false);
  assert.equal(bookMap[2].allowed, true);
  assert.equal(bookMap[2].afterAt, JAN_5);
  assert.equal(bookMap[3].allowed, false);

  const editMap = roundAvailabilityMap(list, "cand_1", "iv2");
  assert.equal(editMap[2].allowed, true);
  assert.equal(editMap[2].afterAt, JAN_5);
  assert.equal(editMap[3].allowed, false);
});

test("a previous round held after an earlier no-show unlocks the next round", () => {
  const list = [
    orderIv("iv1a", 1, "no_show", JAN_4),
    orderIv("iv1b", 1, "attended", JAN_5, "next"),
  ];
  assert.equal(problemWithRoundOrder({ interviews: list, applicationTaId: "cand_1", targetRound: 2, at: JAN_6 }), null);
});
