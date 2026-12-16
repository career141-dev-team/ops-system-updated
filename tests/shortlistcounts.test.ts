import assert from "node:assert/strict";
import test from "node:test";

import { shortlistCounts } from "@/lib/shortlistCounts";

const cand = (id: string, level: string) => ({ id, level });

test("sets, internal/external shortlist, interviews, offered and joined are counted consistently", () => {
  const n = shortlistCounts({
    candidates: [cand("a", "internal"), cand("b", "external"), cand("c", "out")],
    sets: [
      { state: "sent", candidates: [{ applicationTaId: "b" }] },
      { state: "ready", candidates: [{ applicationTaId: "c", internalInterview: { outcome: "pass" } }] },
      { state: "withdrawn", candidates: [{ applicationTaId: "d" }] },
    ],
    interviews: [
      { round: 1, state: "booked" },
      { round: 2, state: "attended" },
      { round: 3, state: "attended" },
      { round: 1, state: "cancelled" },
    ],
    placements: [
      { state: "placed", joinedAt: null },
      { state: "joined", joinedAt: 1_700_000_000_000 },
      { state: "cancelled", joinedAt: null },
    ],
  });
  assert.deepEqual(n, {
    sets: 2,
    internal: 2,
    external: 1,
    externalSets: 1,
    interviews: 3,
    scheduledInterviews: 1,
    finals: 1,
    offered: 2,
    joined: 1,
  });
});

test("nothing yet is all zeros", () => {
  assert.deepEqual(shortlistCounts({ candidates: [], sets: [], interviews: [] }), {
    sets: 0,
    internal: 0,
    external: 0,
    externalSets: 0,
    interviews: 0,
    scheduledInterviews: 0,
    finals: 0,
    offered: 0,
    joined: 0,
  });
});
