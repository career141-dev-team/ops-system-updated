import assert from "node:assert/strict";
import test from "node:test";

import { comingUp, howFar } from "@/lib/comingUp";
import type { OpsDatabase, OpsPosition } from "@/data/types";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 30, 6);
const position = { id: "p1", openingTaId: "o1", requirementId: null } as unknown as OpsPosition;
const iv = (id: string, state: string, at: number | null, positionId = "p1") => ({ id, positionId, openingTaId: "o1", candidateName: id, round: 1, state, at, decision: null, scheduler: "us", format: "online", whereOrLink: "", interviewers: [] });
const empty = { interviews: [], meetings: [], requirements: [], placements: [], timers: [], tasks: [], clientSets: [], holds: [], guarantees: [], ads: [], closeChecklists: [], invoices: [] };

test("coming up: late first, then the nearest, then no time; far dates stay, other roles and finished ones do not", () => {
  const db = {
    ...empty,
    interviews: [iv("untimed", "slots", null), iv("far", "booked", NOW + 31 * DAY), iv("passed", "booked", NOW - DAY), iv("off", "cancelled", NOW), iv("other", "booked", NOW + DAY, "p2")],
    meetings: [{ id: "m1", positionId: "p1", leadId: "l1", kind: "requirement", state: "booked", at: NOW + 2 * DAY, taLeadId: "ta", attendees: [{ name: "Roshan", email: "r@x.test" }] }],
    timers: [
      { id: "t1", subjectId: "far", kind: "interview.reconfirm", state: "running", dueAt: NOW, payload: {} },
      { id: "t2", subjectId: "p1", kind: "esa.chase", state: "running", dueAt: NOW - 2 * DAY, payload: {} },
    ],
    tasks: [{ id: "k1", subjectId: "p1", state: "done", title: "Old", dueAt: NOW, link: null }],
  } as unknown as OpsDatabase;
  const items = comingUp(db, position, NOW);
  // The reminder about a listed interview is the interview's own row.
  assert.deepEqual(items.map((i) => i.key), ["tt2", "ivpassed", "mm1", "ivfar", "ivuntimed"]);
  assert.deepEqual(items.map((i) => i.late), [true, true, false, false, false]);
  assert.match(items[2].detail, /with Roshan/);
  assert.equal(howFar(NOW + 31 * DAY, NOW), "in 31 days");
  assert.equal(howFar(NOW - 3 * DAY, NOW), "3 days ago");
  assert.deepEqual(comingUp(empty as unknown as OpsDatabase, position, NOW), []);
});
