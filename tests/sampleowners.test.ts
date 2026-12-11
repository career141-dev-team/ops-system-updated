/** The demo desk goes to every ops owner and lead, one owner per client (10 Dec). */
import assert from "node:assert/strict";
import test from "node:test";

import type { OpsMember } from "@/data/types";
import { sampleDesk } from "@/data/sampleDesk";
import { sampleOpenings } from "@/data/sampleOpenings";
import { spreadSampleOwners } from "@/lib/sampleOwners";
import { fillSamplePositions } from "@/lib/sampleFill";

const person = (id: string, role: OpsMember["role"]): OpsMember => ({ id, name: id, email: id + "@example.test", role, active: true, taUserId: null });
const members = [person("me", "ops_owner"), person("o2", "ops_owner"), person("o3", "ops_owner"), person("lead", "ops_lead"), person("acc", "accounts"), person("dir", "director_ops"), person("adm", "admin"), person("mkt", "marketing"), person("ro", "director_ro")];

test("every ops owner and lead gets clients, a client's work stays with one owner, other roles keep theirs", () => {
  const now = Date.UTC(2026, 11, 10, 4);
  const { clockSetIds: _c, ...staged } = sampleDesk(now, "me");
  const openings = sampleOpenings(now, "me") as unknown as Record<string, Record<string, unknown>[]>;
  const tables: Record<string, Record<string, unknown>[]> = { ...openings };
  for (const [k, list] of Object.entries(staged)) tables[k] = [...(tables[k] ?? []), ...(list as unknown as Record<string, unknown>[])];
  const out = spreadSampleOwners(tables, "me", members);

  const owners = new Set(out.clients.map((c) => c.ownerId));
  for (const id of ["me", "o2", "o3", "lead"]) assert.ok(owners.has(id), id + " owns a client");
  assert.ok(!owners.has("ro") && !owners.has("acc"), "read-only and accounts own no clients");

  const clientOwner = new Map(out.clients.map((c) => [c.id, c.ownerId]));
  for (const p of out.positions) if (clientOwner.has(String(p.clientId))) assert.equal(p.ownerId, clientOwner.get(String(p.clientId)), "position follows its client");

  const ids = new Set(members.map((m) => m.id));
  for (const t of out.tasks) assert.ok(ids.has(String(t.assigneeId)), "task assigned to a real person: " + t.assigneeId);
  for (const id of ["acc", "dir", "adm", "mkt"]) assert.ok(out.tasks.filter((t) => t.assigneeId === id && t.state === "open").length >= 3, id + " has work of their own");
  assert.equal(tables.clients[0].ownerId, "me", "input untouched");
});

test("every position gets interviews, a placement and a guarantee (11 Dec)", () => {
  const positions = [{ id: "p1", clientId: "c", openingTaId: "o1", ownerId: "me" }, { id: "p2", clientId: "c", openingTaId: "o2", ownerId: "me" }];
  const fill = fillSamplePositions(positions, [], [{ positionId: "p2", candidateName: "Hire", applicationTaId: "a" }], 1e12);
  assert.equal(fill.placements.length, 1);
  assert.equal(fill.placements[0].positionId, "p1");
  assert.equal(fill.guarantees[0].placementId, fill.placements[0].id);
  assert.ok(fill.interviews.some((r) => r.positionId === "p1" && r.state === "booked" && (r.at as number) > 1e12));
  const hire = fill.interviews.filter((r) => r.positionId === "p2");
  assert.deepEqual(hire.map((r) => r.decision), ["next", "selected"]);
  assert.equal(hire[0].candidateName, "Hire");
});
