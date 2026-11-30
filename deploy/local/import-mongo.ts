/**
 * The old capacity planner's clients and positions into Ops (30 Nov, owner).
 *
 *   OPS_DATA_DIR=.local/real-data \
 *     node --experimental-strip-types --conditions=react-server --import ./tests/alias.mjs deploy/local/import-mongo.ts
 *
 * Reads the exported collections (clients.json, positions.json, tas.json) from
 * MONGO_EXPORT_DIR (default .local/mongo); it never connects to Mongo itself.
 * A dry run unless DRY_RUN=off. Prints counts only, never a client's name, so its
 * output is safe in a log. Runs again add nothing (see src/lib/mongoImport.ts).
 *
 * Writes through the desk, so the same command works on the JSON store or a Convex
 * backend (OPS_STORE=convex with CONVEX_SELF_HOSTED_URL and its admin key). Running
 * it against the live backend needs the owner's go-ahead, every time.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { addClient, addPosition, desk } from "@/data/desk";
import { nameKey } from "@/lib/leads";
import { planImport } from "@/lib/mongoImport";

const dir = process.env.MONGO_EXPORT_DIR || ".local/mongo";
const write = process.env.DRY_RUN === "off";
const read = (name: string) => JSON.parse(readFileSync(join(dir, name + ".json"), "utf8"));
const mongo = { clients: read("clients"), positions: read("positions"), tas: read("tas") };

let db = await desk();
const owner = db.members.find((m) => m.active && m.role === "ops_lead") ?? db.members.find((m) => m.active && m.role === "ops_owner");
if (!owner) throw new Error("No active ops lead or ops owner in this store to own the carried-over clients. Add the team first.");

const plan = planImport(mongo, db, owner.id, Date.now());
const stages: Record<string, number> = {};
for (const p of plan.positions.add) stages[p.stage] = (stages[p.stage] ?? 0) + 1;

console.log(write ? "WRITING" : "DRY RUN (nothing written; DRY_RUN=off to write)");
console.log("Store: " + (process.env.OPS_STORE === "convex" ? "Convex" : "JSON (" + (process.env.OPS_DATA_DIR ?? ".data") + ")"));
console.log("Read: " + mongo.clients.length + " clients, " + mongo.positions.length + " positions, " + mongo.tas.length + " TAs");
console.log("Clients: " + plan.clients.add.length + " to add (" + plan.clients.add.filter((c) => c.stage === "active").length + " active, " + plan.clients.add.filter((c) => c.stage === "dormant").length + " dormant), " + plan.clients.matched + " already in Ops");
console.log("Positions: " + plan.positions.add.length + " to add " + JSON.stringify(stages) + ", " + plan.positions.already + " already in Ops, " + plan.positions.noClient + " with no client");
console.log("Changed on the way: " + plan.adjusted.p6ToP5 + " P6 as P5, " + plan.adjusted.fenceAsSearching + " Fence as searching, " + plan.adjusted.unknownStatus + " unknown status as searching");
if (!write) process.exit(0);

for (const c of plan.clients.add) await addClient(c);
db = await desk();
const byKey = new Map(db.clients.map((c) => [c.nameKey, c]));
let added = 0;
for (const { clientMongoId, ...p } of plan.positions.add) {
  const mc = mongo.clients.find((c: { _id: { $oid: string } }) => c._id.$oid === clientMongoId);
  const client = mc ? byKey.get(nameKey(mc.clientName)) : undefined;
  if (!client) continue;
  await addPosition({ ...p, clientId: client.id, clientTaId: client.taClientId ?? "", ownerId: client.ownerId });
  added++;
}
console.log("Written: " + plan.clients.add.length + " clients, " + added + " positions.");
