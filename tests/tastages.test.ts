import assert from "node:assert/strict";
import test from "node:test";

import { KNOWN_TA_STAGES, taStageGroup } from "@/lib/taStages";

// Copied 17 Dec from ta-system/convex/schema.ts (`currentStage`); update here when TA adds one.
const TA_STAGES = ["new_cvs", "matched_candidates", "ta_shortlist", "ai_call", "follow_up", "second_shortlist", "director_shortlist", "client_review", "interview", "offer", "placed", "rejected", "unresponsive"];

test("every TA stage name is mapped", () => {
  for (const s of TA_STAGES) assert.notEqual(taStageGroup(s), "unknown", s);
  assert.ok(TA_STAGES.every((s) => KNOWN_TA_STAGES.includes(s)));
});

test("an unknown or empty stage is unknown, not dropped", () => {
  assert.equal(taStageGroup("something_new"), "unknown");
  assert.equal(taStageGroup(null), "unknown");
});
