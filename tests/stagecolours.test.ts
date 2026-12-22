/**
 * The status pill on a Positions card and on the position's header (D24): one colour per stage, the tile's colour.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { BOARD_STAGES } from "@/lib/positionMetrics";
import { STAGE_PILL } from "@/lib/stageColours";

test("every stage has its word and its own tile colour", () => {
  for (const k of BOARD_STAGES) assert.ok(STAGE_PILL[k].label && STAGE_PILL[k].dot && STAGE_PILL[k].wrap);
  assert.match(STAGE_PILL.priority.wrap, /warn/);
  assert.match(STAGE_PILL.active.wrap, /brand/);
  assert.match(STAGE_PILL.fence.wrap, /info/);
  assert.match(STAGE_PILL.lost.wrap, /danger/);
  assert.doesNotMatch(STAGE_PILL.hold.wrap, /danger/);
});
