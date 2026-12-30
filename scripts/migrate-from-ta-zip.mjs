#!/usr/bin/env node
/**
 * Clears operational Ops System tables (preserving staff, settings, templates,
 * holidays, and baseline) and imports Clients, Positions (with `openingTaId`),
 * and TA roster from a TA System scoped export ZIP (30 Dec 2026).
 *
 * Production usage (runs ONLY from .github/workflows/migrate-from-ta-zip.yml
 * over the SSH tunnel on 127.0.0.1:3330 with an `ops-prod|` admin key):
 *
 *   node --experimental-strip-types --import ./tests/alias.mjs \
 *     scripts/migrate-from-ta-zip.mjs --zip=/path/to/ta-to-ops-export.zip --mode=dry-run
 *
 * Local Docker rehearsal (127.0.0.1:3310):
 *
 *   CONVEX_SELF_HOSTED_URL=http://127.0.0.1:3310 CONVEX_SELF_HOSTED_ADMIN_KEY=... \
 *     node --experimental-strip-types --import ./tests/alias.mjs \
 *     scripts/migrate-from-ta-zip.mjs --local --zip=... --mode=clear-and-import
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import JSZip from "jszip";

import {
  OPS_INTERNAL_HIRING_TABLES,
  OPS_OPERATIONAL_TABLES,
  OPS_PRESERVED_TABLES,
  planTaZipImport,
  problemWithOpsTarget,
  validateExportBundle,
} from "@/lib/taZipImport";

const VALID_MODES = new Set(["dry-run", "clear-only", "import-only", "clear-and-import"]);
const BATCH_SIZE = 50;

function argValue(prefix) {
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : null;
}

const mode = argValue("--mode=") || "dry-run";
const zipArg = argValue("--zip=");
const allowLocal = process.argv.includes("--local");
const includeInternalHiring = process.argv.includes("--include-internal-hiring");

if (!VALID_MODES.has(mode)) {
  console.error("Invalid --mode. Expected one of: dry-run, clear-only, import-only, clear-and-import");
  process.exit(1);
}
if (!zipArg && (mode === "import-only" || mode === "clear-and-import")) {
  console.error("Missing --zip=/path/to/ta-to-ops-export.zip");
  process.exit(1);
}

const url = (process.env.CONVEX_SELF_HOSTED_URL || "http://127.0.0.1:3330").replace(/\/$/, "");
const key = process.env.CONVEX_SELF_HOSTED_ADMIN_KEY || "";
const refused = problemWithOpsTarget(url, key, allowLocal);
if (refused) {
  console.error(refused);
  process.exit(1);
}

async function callConvex(kind, fnPath, args = {}) {
  const res = await fetch(`${url}/api/${kind}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Convex " + key },
    body: JSON.stringify({ path: fnPath, args, format: "json" }),
  });
  const body = await res.json();
  if (body.status !== "success") {
    throw new Error(`${fnPath}: ${body.errorMessage || res.status}`);
  }
  return body.value;
}

async function readZipBundle(zipFilePath) {
  const raw = readFileSync(path.resolve(zipFilePath));
  const zip = await JSZip.loadAsync(raw);

  const readJson = async (name) => {
    const entry = zip.file(name);
    if (!entry) throw new Error(`ZIP is missing required file: ${name}`);
    const bytes = await entry.async("nodebuffer");
    return { bytes, parsed: JSON.parse(bytes.toString("utf8")) };
  };

  const manifestEntry = await readJson("manifest.json");
  const clientsEntry = await readJson("clients.json");
  const positionsEntry = await readJson("positions.json");
  const usersEntry = await readJson("users.json");
  const jobPostsEntry = await readJson("jobPosts.json");

  // Verify SHA-256 checksums if present in manifest
  const checksums = manifestEntry.parsed.checksums ?? {};
  for (const [name, entry] of [
    ["clients.json", clientsEntry],
    ["positions.json", positionsEntry],
    ["users.json", usersEntry],
    ["jobPosts.json", jobPostsEntry],
  ]) {
    if (checksums[name]) {
      const actual = createHash("sha256").update(entry.bytes).digest("hex");
      if (actual !== checksums[name]) {
        throw new Error(`Checksum mismatch for ${name}: expected ${checksums[name]}, got ${actual}`);
      }
    }
  }

  const bundle = {
    manifest: manifestEntry.parsed,
    clients: clientsEntry.parsed,
    positions: positionsEntry.parsed,
    users: usersEntry.parsed,
    jobPosts: jobPostsEntry.parsed,
  };

  const problem = validateExportBundle(bundle);
  if (problem) throw new Error(problem);
  return bundle;
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function main() {
  const tablesToClear = includeInternalHiring
    ? [...OPS_OPERATIONAL_TABLES, ...OPS_INTERNAL_HIRING_TABLES]
    : [...OPS_OPERATIONAL_TABLES];

  console.log(`Target:    ${url} (${allowLocal ? "local" : "production tunnel"})`);
  console.log(`Mode:      ${mode}`);
  console.log(`Preserved: ${OPS_PRESERVED_TABLES.join(", ")}${includeInternalHiring ? "" : ", " + OPS_INTERNAL_HIRING_TABLES.join(", ")}`);

  const [members, currentCounts] = await Promise.all([
    callConvex("query", "ops/migration:listMembers"),
    callConvex("query", "ops/migration:tableCounts", { tables: tablesToClear }),
  ]);

  const nonEmptyTables = Object.entries(currentCounts).filter(([, count]) => count > 0);
  const totalExistingRows = nonEmptyTables.reduce((sum, [, c]) => sum + c, 0);
  console.log(`\nCurrent Ops operational rows across ${tablesToClear.length} tables: ${totalExistingRows}`);
  for (const [table, count] of nonEmptyTables) {
    console.log(`  - ${table}: ${count}`);
  }

  let plan = null;
  if (zipArg) {
    const bundle = await readZipBundle(zipArg);
    plan = planTaZipImport(bundle, members, Date.now());
    console.log(`\nZIP Export (${bundle.manifest.exportedAt}):`);
    console.log(`  Clients to import:   ${plan.summary.clientsTotal} ${JSON.stringify(plan.summary.clientsByStage)} (synthesized for legacy jobs: ${plan.summary.synthesizedClients})`);
    console.log(`  Positions to import: ${plan.summary.positionsTotal} ${JSON.stringify(plan.summary.positionsByTile)}`);
    console.log(`  With LinkedIn URL:   ${plan.summary.positionsWithLinkedIn}`);
    console.log(`  Without client:      ${plan.summary.positionsWithoutClient}`);
    console.log(`  TA roster entries:   ${plan.summary.taRosterCount} (Ops members linked by email: ${plan.summary.memberTaLinksCount})`);
  }

  if (mode === "dry-run") {
    console.log("\nDRY RUN complete — nothing was modified.");
    return;
  }

  const actor = members.find((m) => m.active && m.role === "ops_lead") ?? members.find((m) => m.active) ?? members[0];
  if (!actor) throw new Error("No Ops member available to attribute migration audit entries.");

  if (mode === "clear-only" || mode === "clear-and-import") {
    console.log("\nClearing operational tables...");
    let totalDeleted = 0;
    for (const table of tablesToClear) {
      if ((currentCounts[table] ?? 0) === 0) continue;
      let tableDeleted = 0;
      while (true) {
        const res = await callConvex("mutation", "ops/migration:clearTableBatch", {
          table,
          dryRun: false,
          batchSize: 300,
        });
        tableDeleted += res.count;
        if (res.done) break;
      }
      totalDeleted += tableDeleted;
      console.log(`  cleared ${table}: ${tableDeleted} rows`);
    }
    console.log(`Clear complete: ${totalDeleted} rows deleted.`);
  }

  if ((mode === "import-only" || mode === "clear-and-import") && plan) {
    console.log("\nImporting clients...");
    const clientIdMap = {};
    let clientsInserted = 0;
    let clientsSkipped = 0;
    for (const batch of chunk(plan.clients, BATCH_SIZE)) {
      const res = await callConvex("mutation", "ops/migration:importClientsBatch", {
        actorId: actor.id,
        clients: batch,
      });
      Object.assign(clientIdMap, res.idMap);
      clientsInserted += res.inserted;
      clientsSkipped += res.skipped;
    }
    console.log(`  Clients: ${clientsInserted} inserted, ${clientsSkipped} skipped.`);

    console.log("\nImporting positions (with openingTaId)...");
    let positionsInserted = 0;
    let positionsSkipped = 0;
    for (const batch of chunk(plan.positions, BATCH_SIZE)) {
      const resolved = batch.map(({ clientImportKey, ...pos }) => ({
        ...pos,
        clientId: clientImportKey ? (clientIdMap[clientImportKey] ?? null) : null,
      }));
      const res = await callConvex("mutation", "ops/migration:importPositionsBatch", {
        actorId: actor.id,
        positions: resolved,
      });
      positionsInserted += res.inserted;
      positionsSkipped += res.skipped;
    }
    console.log(`  Positions: ${positionsInserted} inserted, ${positionsSkipped} skipped.`);

    console.log("\nSyncing TA roster & Ops member TA IDs...");
    const rosterRes = await callConvex("mutation", "ops/migration:syncTaRosterFromImport", {
      actorId: actor.id,
      rosterJson: JSON.stringify(plan.taRoster),
      memberLinks: plan.memberTaLinks,
    });
    console.log(`  TA roster updated (${plan.taRoster.length} active TAs), ${rosterRes.membersLinked} Ops members linked.`);
  }

  console.log("\nMigration complete.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
