/**
 * Pure rules for multi-select bulk actions on Position Sets & CV Submissions (1 Jan 2027).
 */
import assert from "node:assert/strict";
import test from "node:test";

import type { OpsClientSet } from "@/data/types";
import {
  filterHiddenTaShortlist,
  mergeUniqueIds,
  planBulkSetAssignment,
  problemWithBulkMove,
  type SetCandidate,
} from "@/lib/setBulkActions";

const mkCand = (id: string, name: string): SetCandidate => ({
  applicationTaId: id,
  name,
  fileId: null,
  problem: null,
});

const mkSet = (id: string, setNumber: number, state: OpsClientSet["state"], ids: string[]): OpsClientSet =>
  ({
    id,
    setNumber,
    state,
    candidates: ids.map((x) => mkCand(x, "Cand " + x)),
  }) as unknown as OpsClientSet;

test("planBulkSetAssignment creates a new set with next setNumber for ungrouped TA candidates", () => {
  const existing = [mkSet("s1", 1, "sent", ["a1"]), mkSet("s2", 2, "ready", ["a2"])];
  const lookup = new Map([
    ["a3", mkCand("a3", "Neha")],
    ["a4", mkCand("a4", "Haifa")],
  ]);
  const plan = planBulkSetAssignment(["a3", "a4", "a3"], (id) => lookup.get(id) ?? null, existing, "new");
  assert.equal(plan.ok, true);
  if (plan.ok && plan.mode === "new") {
    assert.equal(plan.nextSetNumber, 3);
    assert.deepEqual(plan.toAdd.map((c) => c.applicationTaId), ["a3", "a4"]);
  }
});

test("planBulkSetAssignment appends to an existing editable set, deduplicates, and rejects sent sets", () => {
  const existing = [mkSet("s1", 1, "sent", ["a1"]), mkSet("s2", 2, "ready", ["a2"])];
  const lookup = new Map([
    ["a2", mkCand("a2", "Already In")],
    ["a3", mkCand("a3", "New Person")],
  ]);

  const okPlan = planBulkSetAssignment(["a2", "a3"], (id) => lookup.get(id) ?? null, existing, "s2");
  assert.equal(okPlan.ok, true);
  if (okPlan.ok && okPlan.mode === "existing") {
    assert.equal(okPlan.targetSet.id, "s2");
    assert.deepEqual(okPlan.toAdd.map((c) => c.applicationTaId), ["a3"]);
    assert.equal(okPlan.skippedCount, 1);
  }

  const sentPlan = planBulkSetAssignment(["a3"], (id) => lookup.get(id) ?? null, existing, "s1");
  assert.equal(sentPlan.ok, false);
  if (!sentPlan.ok) assert.match(sentPlan.problem, /cannot be edited/i);
});

test("problemWithBulkMove validates target position is open and different from source", () => {
  assert.match(problemWithBulkMove("p1", { id: "p2", stage: "active" }, []) ?? "", /at least one/i);
  assert.match(problemWithBulkMove("p1", { id: "p1", stage: "active" }, ["a1"]) ?? "", /different/i);
  assert.match(problemWithBulkMove("p1", { id: "p2", stage: "closed" }, ["a1"]) ?? "", /closed/i);
  assert.equal(problemWithBulkMove("p1", { id: "p2", stage: "active" }, ["a1"]), null);
});

test("filterHiddenTaShortlist removes dismissed TA IDs without mutating input", () => {
  const list = [{ id: "ta_1" }, { id: "ta_2" }, { id: "ta_3" }];
  assert.deepEqual(filterHiddenTaShortlist(list, ["ta_2"]).map((x) => x.id), ["ta_1", "ta_3"]);
  assert.deepEqual(mergeUniqueIds(["ta_1"], ["ta_1", "ta_2"]), ["ta_1", "ta_2"]);
});
