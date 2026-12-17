/**
 * The live dummy-data seed (17 Dec): it must stay invented, harmless and removable.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { DUMMY_MARK, buildPlan, isDummyTask, problemWithTarget, removalTargets } from "../scripts/dummy-seed-data.mjs";

const members = [
  { id: "m1", name: "Lead One", email: "l1@career141.com", role: "ops_lead", active: true },
  { id: "m2", name: "Owner One", email: "o1@career141.com", role: "ops_owner", active: true },
  { id: "m3", name: "Owner Two", email: "o2@career141.com", role: "ops_owner", active: true },
  { id: "m4", name: "Gone", email: "g@career141.com", role: "ops_owner", active: false },
  { id: "m5", name: "TA lead", email: "t@career141.com", role: "ta_lead_ro", active: true },
];
const now = 1_800_000_000_000;
const plan = buildPlan(members, now);

test("only the production tunnel and an ops-prod key are accepted", () => {
  assert.equal(problemWithTarget("http://127.0.0.1:3330", "ops-prod|abc"), null);
  assert.ok(problemWithTarget("http://127.0.0.1:3310", "ops-prod|abc"));
  assert.ok(problemWithTarget("https://api.career141.com", "ops-prod|abc"));
  assert.ok(problemWithTarget("http://127.0.0.1:3330", "ta-prod|abc"));
  assert.ok(problemWithTarget("http://127.0.0.1:3330", ""));
});

test("everything carries the hidden marker and every address is example.test", () => {
  for (const c of plan.clients) {
    assert.ok(c.args.notes.includes(DUMMY_MARK));
    assert.ok(!/dummy|demo|sample/i.test(c.args.name), "names read as real");
    for (const x of c.args.contacts) assert.match(x.email, /\.example\.test$/);
    assert.match(c.args.billingEmail, /\.example\.test$/);
  }
  for (const i of plan.interviews) for (const e of i.args.interviewers) assert.match(e, /\.example\.test$/);
  for (const t of plan.tasks) assert.ok(isDummyTask(t.args));
  for (const p of plan.positions) assert.ok(p.args.sourceRef.startsWith("dummy-seed:"));
});

test("nothing can be sent, chased or counted in money", () => {
  for (const p of plan.positions) assert.equal(p.args.openingTaId, null); // keyed ops:position:<id>, never TA
  for (const s of plan.sets) assert.notEqual(s.state, "sent");
  for (const s of plan.sets) for (const c of s.candidates as { fileId: null }[]) assert.equal(c.fileId, null);
  for (const t of plan.tasks) assert.ok(t.args.dueAt > now, "no overdue task to nudge");
  for (const i of plan.interviews) assert.equal(i.args.inviteMessageId, null);
});

test("every active ops person and lead gets tasks; inactive and TA leads do not own anything", () => {
  const assignees = new Set(plan.tasks.map((t) => t.args.assigneeId));
  assert.deepEqual([...assignees].sort(), ["m1", "m2", "m3"]);
  const owners = new Set(plan.positions.map((p) => p.args.ownerId));
  for (const o of owners) assert.ok(["m2", "m3"].includes(o));
});

test("every task hangs off a dummy position, so deleting the dummy clients removes it", () => {
  const keys = new Set(plan.positions.map((p) => p.key));
  for (const t of plan.tasks) assert.ok(keys.has(t.subject));
});

test("remove picks only DUMMY clients", () => {
  const snapshot = { clients: [{ id: "c1", name: "Real Client Ltd", notes: "Met in May" }, { id: "c2", name: "Ceylon Heritage Hotels", notes: DUMMY_MARK + " Invented" }, { id: "c3", name: "Lanka Freight Solutions", notes: "" }] };
  assert.deepEqual(removalTargets(snapshot).clientIds, ["c2"]);
});

test("no one to own the data is an error, not a silent empty seed", () => {
  assert.throws(() => buildPlan([members[3], members[4]], now));
});
