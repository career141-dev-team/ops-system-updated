/** Several backups on a position, and who leads the TAs (1 Dec). */
import assert from "node:assert/strict";
import test from "node:test";

import { backupPatch, backupsOf, changeBackups, teamAfterAdding, teamWithNewPrimary } from "@/lib/positionPeople";

const members = ["main", "a", "b"].map((id) => ({ id, active: true, role: "ops_owner" }));

test("an older position's one backup is read, and a saved list wins over it", () => {
  assert.deepEqual(backupsOf({ backupOwnerId: "a" }), ["a"]);
  assert.deepEqual(backupsOf({ backupOwnerId: "" }), []);
  assert.deepEqual(backupsOf({ backupOwnerId: "a", backupOwnerIds: [] }), []);
  assert.deepEqual(backupPatch(["b", "a"]), { backupOwnerIds: ["b", "a"], backupOwnerId: "b" });
  assert.deepEqual(backupPatch([]), { backupOwnerIds: [], backupOwnerId: "" });
});

test("backups are added one at a time, never the main person, never twice, and removed", () => {
  assert.deepEqual(changeBackups(["a"], "add", "b", "main", members), { list: ["a", "b"] });
  assert.ok("problem" in changeBackups([], "add", "main", "main", members));
  assert.ok("problem" in changeBackups(["a"], "add", "a", "main", members));
  assert.ok("problem" in changeBackups([], "add", "nobody", "main", members));
  assert.deepEqual(changeBackups(["a", "b"], "remove", "a", "main", members), { list: ["b"] });
  assert.ok("problem" in changeBackups([], "remove", "a", "main", members));
});

test("the first TA added leads; later ones join; a new lead swaps with the old", () => {
  assert.deepEqual(teamAfterAdding(null, [], ["t1", "t2"]), { primary: "t1", team: ["t2"] });
  assert.deepEqual(teamAfterAdding("t1", ["t2"], ["t3", "t1", "t2"]), { primary: "t1", team: ["t2", "t3"] });
  assert.deepEqual(teamWithNewPrimary(["t2", "t3"], "t2", "t1"), ["t3", "t1"]);
  assert.deepEqual(teamWithNewPrimary(["t2"], "t4", null), ["t2"]);
});
