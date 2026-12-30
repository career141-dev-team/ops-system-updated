#!/usr/bin/env node
/**
 * Clients-only reconciliation from MongoDB capacity planner export into Ops production (30 Dec 2026).
 *
 * Reads clients.json (and optional positions.json solely to classify active vs dormant stage;
 * imports ZERO positions). Runs from .github/workflows/import-mongo-clients.yml over the SSH
 * tunnel to 127.0.0.1:3330. Prints counts only — zero real client names in logs.
 *
 *   MONGO_EXPORT_DIR=/tmp/mongo node scripts/import-mongo-clients.mjs dry-run
 *   MONGO_EXPORT_DIR=/tmp/mongo node scripts/import-mongo-clients.mjs apply
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const allowLocal = args.includes("--local");
const positional = args.filter((a) => a !== "--local");
const mode = positional[0] || "dry-run";
if (mode !== "dry-run" && mode !== "apply") {
  console.error("Usage: import-mongo-clients.mjs dry-run|apply [--local]");
  process.exit(1);
}

const url = (process.env.CONVEX_SELF_HOSTED_URL || (allowLocal ? "http://127.0.0.1:3310" : "http://127.0.0.1:3330")).replace(/\/$/, "");
const key = process.env.CONVEX_SELF_HOSTED_ADMIN_KEY || "";

if (allowLocal) {
  if (url !== "http://127.0.0.1:3310" || !key || key.startsWith("ops-prod|")) {
    console.error("Refusing: --local requires http://127.0.0.1:3310 and a non-production admin key.");
    process.exit(1);
  }
} else {
  if (url !== "http://127.0.0.1:3330") {
    console.error("Refusing: production backend must be the SSH tunnel http://127.0.0.1:3330, got " + url);
    process.exit(1);
  }
  if (!key.startsWith("ops-prod|")) {
    console.error("Refusing: CONVEX_SELF_HOSTED_ADMIN_KEY must start with 'ops-prod|'.");
    process.exit(1);
  }
}

const dir = process.env.MONGO_EXPORT_DIR || ".local/mongo";
const clientsFile = path.join(dir, "clients.json");
const positionsFile = path.join(dir, "positions.json");
if (!fs.existsSync(clientsFile)) {
  console.error("Missing clients.json at " + clientsFile);
  process.exit(1);
}

const mongoClients = JSON.parse(fs.readFileSync(clientsFile, "utf8"));
const mongoPositions = fs.existsSync(positionsFile) ? JSON.parse(fs.readFileSync(positionsFile, "utf8")) : [];

/** Matches src/lib/leads.ts nameKey() verbatim so duplicate detection matches the app 1:1. */
function nameKey(name) {
  return String(name ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

const CLOSED_STATUSES = new Set(["Placed", "Lost"]);
const openClientIds = new Set(
  mongoPositions
    .filter((p) => !CLOSED_STATUSES.has(p?.status ?? ""))
    .map((p) => p?.client?.$oid)
    .filter(Boolean),
);

async function call(kind, fnPath, fnArgs = {}) {
  const r = await fetch(`${url}/api/${kind}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Convex " + key },
    body: JSON.stringify({ path: fnPath, args: fnArgs, format: "json" }),
  });
  const b = await r.json();
  if (b.status !== "success") throw new Error(fnPath + ": " + (b.errorMessage || r.status));
  return b.value;
}

const dryRun = mode !== "apply";
const ownerId = await call("query", "ops/maintenance:defaultOwnerId");
if (!ownerId) {
  console.error("Refusing: no active ops_lead or ops_owner found in opsMembers to own imported clients.");
  process.exit(1);
}

const existing = await call("query", "ops/maintenance:clientSyncIndex");
const existingByKey = new Map(existing.map((c) => [c.nameKey, c]));
const stamp = new Date().toISOString().slice(0, 10);

const seen = new Set();
const stats = { read: mongoClients.length, added: 0, updated: 0, unchanged: 0, duplicatesSkipped: 0, active: 0, dormant: 0 };

for (const c of mongoClients) {
  const cleanName = String(c?.clientName ?? "").trim();
  if (!cleanName) continue;
  const keyStr = nameKey(cleanName);
  if (!keyStr || seen.has(keyStr)) {
    stats.duplicatesSkipped++;
    continue;
  }
  seen.add(keyStr);

  const stage = c?.isEngaged || openClientIds.has(c?._id?.$oid) ? "active" : "dormant";
  if (stage === "active") stats.active++;
  else stats.dormant++;

  const notes = `Carried over from the capacity planner (${c?.clientId ?? cleanName}) on ${stamp}. Contacts and billing details were not in it.`;
  const cur = existingByKey.get(keyStr);
  if (cur && cur.stage === stage && cur.hasNotes) {
    stats.unchanged++;
    continue;
  }

  const res = await call("mutation", "ops/maintenance:upsertClientFromMongo", {
    dryRun,
    name: cleanName,
    nameKey: keyStr,
    stage,
    notes,
    ownerId,
  });
  if (res.outcome === "added") stats.added++;
  else if (res.outcome === "updated") stats.updated++;
  else stats.unchanged++;
}

if (!dryRun) {
  await call("mutation", "ops/maintenance:recordMaintenanceAudit", {
    action: "production.import_mongo_clients",
    summary: JSON.stringify(stats),
    actorId: ownerId,
  });
}

console.log(`=== MongoDB Clients-Only Sync (${dryRun ? "DRY RUN" : "APPLY"}) ===`);
console.log(JSON.stringify(stats, null, 2));
if (dryRun) console.log("Dry run complete: 0 rows written. Re-run with 'apply' to commit.");
