import assert from "node:assert/strict";
import test from "node:test";

import { shortlistCounts } from "@/lib/shortlistCounts";

const cand = (id: string, level: string) => ({ id, level });

test("internal passes and sent sets are counted once each", () => {
  const n = shortlistCounts({
    candidates: [cand("a", "internal"), cand("b", "external"), cand("c", "out")],
    sets: [
      { state: "sent", candidates: [{ applicationTaId: "b" }] },
      { state: "ready", candidates: [{ applicationTaId: "c", internalInterview: { outcome: "pass" } }] },
    ],
    interviews: [{ round: 1 }, { round: 2 }, { round: 3 }],
  });
  assert.deepEqual(n, { internal: 2, external: 1, externalSets: 1, interviews: 3, finals: 1 });
});

test("nothing yet is all zeros", () => {
  assert.deepEqual(shortlistCounts({ candidates: [], sets: [], interviews: [] }), {
    internal: 0,
    external: 0,
    externalSets: 0,
    interviews: 0,
    finals: 0,
  });
});
