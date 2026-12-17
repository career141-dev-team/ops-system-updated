#!/usr/bin/env node
/**
 * Adds (or removes) invented demo data on Ops PRODUCTION, so every ops person, ops lead and
 * TA lead can see how positions, sets, candidates, interviews and tasks look (17 Dec 2026).
 *
 * Not for a laptop: it runs from .github/workflows/seed-dummy.yml, through the SSH tunnel to
 * the backend, after the owner approves the run (AGENTS.md rules 3 and 7).
 *
 *   node scripts/seed-dummy-live.mjs dry-run   # prints what would be added; writes nothing
 *   node scripts/seed-dummy-live.mjs apply     # adds it; a second run adds nothing
 *   node scripts/seed-dummy-live.mjs remove    # deletes every DUMMY client and what hangs off it
 *
 * Needs CONVEX_SELF_HOSTED_ADMIN_KEY (starts "ops-prod|") and the tunnel on 127.0.0.1:3330.
 * Writes only through the ops/data internal mutations; never touches the TA System.
 */
import { DUMMY_REF_PREFIX, OPS_OPENING, OPS_ROUND, buildPlan, isDummyClient, isDummyTask, problemWithTarget, removalTargets } from "./dummy-seed-data.mjs";

const mode = process.argv[2];
if (!["dry-run", "apply", "remove"].includes(mode)) {
  console.error("Usage: seed-dummy-live.mjs dry-run|apply|remove");
  process.exit(1);
}
const url = (process.env.CONVEX_SELF_HOSTED_URL || "http://127.0.0.1:3330").replace(/\/$/, "");
const key = process.env.CONVEX_SELF_HOSTED_ADMIN_KEY || "";
const refused = problemWithTarget(url, key);
if (refused) {
  console.error(refused);
  process.exit(1);
}

async function call(kind, path, args = {}) {
  const r = await fetch(`${url}/api/${kind}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Convex " + key },
    body: JSON.stringify({ path, args, format: "json" }),
  });
  const b = await r.json();
  if (b.status !== "success") throw new Error(path + ": " + (b.errorMessage || r.status));
  return b.value;
}

const snap = await call("query", "ops/data:snapshot");
const write = mode === "apply";

if (mode === "remove") {
  const { clientIds } = removalTargets(snap);
  const strays = snap.tasks.filter(isDummyTask).length;
  console.log(`Found ${clientIds.length} DUMMY clients (their positions, sets, interviews and tasks go with them). Tagged tasks now: ${strays}.`);
  const actor = (snap.members.find((m) => m.role === "ops_lead" && m.active) || snap.members[0]).id;
  for (const id of clientIds) {
    const done = await call("mutation", "ops/data:deleteClient", { clientId: id, actorId: actor });
    console.log("  deleted client " + id + ": " + JSON.stringify(done));
  }
  process.exit(0);
}

const now = Date.now();
const plan = buildPlan(snap.members, now);
const who = new Map(snap.members.map((m) => [m.id, m.name + " (" + m.role + ")"]));

const clientId = new Map();
for (const c of plan.clients) {
  const found = snap.clients.find((x) => isDummyClient(x) && x.name === c.args.name);
  if (found) clientId.set(c.key, found.id);
  console.log(`${found ? "have" : "add "} client   ${c.args.name}`);
  if (!found && write) clientId.set(c.key, (await call("mutation", "ops/data:addClient", c.args)).id);
}

const positionId = new Map();
for (const p of plan.positions) {
  const found = snap.positions.find((x) => x.sourceRef === DUMMY_REF_PREFIX + p.key);
  if (found) positionId.set(p.key, found.id);
  console.log(`${found ? "have" : "add "} position ${p.args.title}  owner ${who.get(p.args.ownerId)}`);
  if (!found && write) {
    const row = await call("mutation", "ops/data:addPosition", { ...p.args, clientId: clientId.get(p.client) });
    positionId.set(p.key, row.id);
  }
}

const ownerOf = new Map(plan.positions.map((p) => [p.key, p.args.ownerId]));
const titleOf = new Map(plan.positions.map((p) => [p.key, p.args.title]));
const clientOf = new Map(plan.positions.map((p) => [p.key, p.client]));
const clientName = new Map(plan.clients.map((c) => [c.key, c.args.name]));

for (const s of plan.sets) {
  const pid = positionId.get(s.position);
  const opening = pid ? OPS_OPENING + pid : null;
  const found = opening && snap.clientSets.find((x) => x.openingTaId === opening && x.setNumber === s.setNumber);
  const name = `${clientName.get(clientOf.get(s.position))} - ${titleOf.get(s.position)} - set ${s.setNumber}`;
  console.log(`${found ? "have" : "add "} set      ${name} (${s.state}, ${s.candidates.length} candidates)`);
  if (!found && write) {
    await call("mutation", "ops/data:addClientSet", {
      taRoundId: OPS_ROUND + pid + ":" + s.setNumber,
      openingTaId: opening,
      setNumber: s.setNumber,
      clientId: clientId.get(clientOf.get(s.position)),
      clientTaId: "dummy_" + clientOf.get(s.position),
      name,
      role: titleOf.get(s.position),
      state: s.state,
      candidates: s.candidates,
      dueAt: null,
      sentAt: null,
      sentMessageId: null,
      sentTo: [],
      receivedAt: null,
      reason: null,
      ownerId: ownerOf.get(s.position),
    });
  }
}

for (const i of plan.interviews) {
  const pid = positionId.get(i.position);
  const opening = pid ? OPS_OPENING + pid : null;
  const found = opening && snap.interviews.find((x) => x.openingTaId === opening && x.applicationTaId === i.args.applicationTaId && x.round === i.args.round);
  console.log(`${found ? "have" : "add "} interview ${i.args.candidateName}, round ${i.args.round} (${i.args.state})`);
  if (!found && write) {
    await call("mutation", "ops/data:addInterview", { ...i.args, openingTaId: opening, positionId: pid, clientId: clientId.get(clientOf.get(i.position)) });
  }
}

const have = new Set(snap.tasks.filter(isDummyTask).map((t) => t.assigneeId + "::" + t.title));
for (const t of plan.tasks) {
  const dup = have.has(t.args.assigneeId + "::" + t.args.title);
  console.log(`${dup ? "have" : "add "} task     ${who.get(t.args.assigneeId)}: ${t.args.title}`);
  const pid = positionId.get(t.subject);
  if (!dup && write && pid) {
    await call("mutation", "ops/data:addManagedTask", {
      task: { ...t.args, subjectType: "position", subjectId: pid, link: "/positions/" + pid },
      by: t.args.createdBy,
    });
  }
}

console.log(write ? "Done." : "Dry run: nothing was written. Run again with 'apply' to add it.");
