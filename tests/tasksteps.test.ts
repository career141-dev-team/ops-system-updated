import assert from "node:assert/strict";
import test from "node:test";

import {
  buildInterviewDaySteps,
  buildInterviewFeedbackSteps,
  buildScheduleInterviewsSteps,
  mergeScheduleInterviewsCandidates,
  setStepDone,
  stepProgress,
  todayDueAtColombo,
} from "@/lib/taskSteps";

test("Schedule interviews checklist includes 3 groups plus per-candidate call and Teams invite steps", () => {
  const steps = buildScheduleInterviewsSteps({
    candidates: [
      { candidateId: "a1", candidateName: "Kasun Fernando", cvFileId: "f1", phone: "0771112222" },
      { candidateId: "a2", candidateName: "Ruwan Silva", cvFileId: "f2" },
    ],
    taName: "Nadeesha",
  });
  assert.equal(steps.length, 7);
  assert.ok(steps.some((s) => s.autoKey === "group:feedback_shortlist"));
  assert.ok(steps.some((s) => s.autoKey === "call:a1" && s.cvFileId === "f1" && s.phone === "0771112222"));
  assert.ok(steps.some((s) => s.autoKey === "group:interview_schedule" && s.label.includes("Nadeesha")));
  assert.ok(steps.some((s) => s.autoKey === "invite:a2"));
});

test("mergeScheduleInterviewsCandidates adds new candidates without duplicating existing steps", () => {
  const initial = buildScheduleInterviewsSteps({
    candidates: [{ candidateId: "a1", candidateName: "Kasun Fernando" }],
  });
  const merged = mergeScheduleInterviewsCandidates(initial, [
    { candidateId: "a1", candidateName: "Kasun Fernando" },
    { candidateId: "a2", candidateName: "Ruwan Silva" },
  ]);
  assert.equal(merged.length, initial.length + 2);
});

test("setStepDone ticks by autoKey or id and reports allDone when every step is complete", () => {
  let steps = buildInterviewDaySteps([{ candidateId: "a1", candidateName: "Kasun Fernando" }]);
  assert.deepEqual(stepProgress(steps), { total: 2, done: 0, left: 2 });

  const r1 = setStepDone(steps, { autoKey: "dayof:a1" }, true, "m_1", 1000);
  assert.equal(r1.changed, true);
  assert.equal(r1.allDone, false);
  steps = r1.steps;

  const r2 = setStepDone(steps, { id: "step_forward_client_confirm" }, true, "m_1", 2000);
  assert.equal(r2.changed, true);
  assert.equal(r2.allDone, true);
  assert.deepEqual(stepProgress(r2.steps), { total: 2, done: 2, left: 0 });
});

test("buildInterviewFeedbackSteps covers candidate feedback, client feedback and both group updates", () => {
  const steps = buildInterviewFeedbackSteps({ candidateId: "a1", candidateName: "Kasun Fernando" });
  assert.equal(steps.length, 4);
  assert.ok(steps.some((s) => s.autoKey === "cand_fb:a1"));
  assert.ok(steps.some((s) => s.autoKey === "client_fb:a1"));
});

test("todayDueAtColombo lands on 17:00 Sri Lanka time of the same day", () => {
  // 2026-12-16 09:00 LKT = 2026-12-16T03:30:00Z
  const morning = Date.parse("2026-12-16T03:30:00Z");
  const due = todayDueAtColombo(morning);
  // 17:00 LKT = 11:30:00Z
  assert.equal(new Date(due).toISOString(), "2026-12-16T11:30:00.000Z");
});
