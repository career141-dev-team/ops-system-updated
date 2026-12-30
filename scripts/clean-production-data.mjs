#!/usr/bin/env node
/**
 * Cleans all operational & dummy data from Ops production while preserving real Ops staff
 * (opsMembers), workspace rules/switches (opsSettings), message templates (opsTemplates),
 * and Sri Lanka holidays (opsHolidays) (30 Dec 2026).
 *
 * Runs strictly from .github/workflows/clean-production-data.yml over the SSH tunnel to
 * 127.0.0.1:3330 (AGENTS.md Hard Rules 1, 2, 3, 7). Prints counts only — zero PII.
 *
 *   node scripts/clean-production-data.mjs dry-run
 *   node scripts/clean-production-data.mjs apply CLEAN-OPS-PROD
 *   node scripts/clean-production-data.mjs dry-run --local   # local Docker Convex (127.0.0.1:3310)
 */
const args = process.argv.slice(2);
const allowLocal = args.includes("--local");
const positional = args.filter((a) => a !== "--local");
const mode = positional[0] || "dry-run";
const confirm = positional[1] || "";

if (mode !== "dry-run" && mode !== "apply") {
  console.error("Usage: clean-production-data.mjs dry-run | apply CLEAN-OPS-PROD [--local]");
  process.exit(1);
}
if (mode === "apply" && confirm !== "CLEAN-OPS-PROD") {
  console.error("Refusing apply: pass exact confirmation phrase 'CLEAN-OPS-PROD'.");
  process.exit(1);
}

const url = (process.env.CONVEX_SELF_HOSTED_URL || (allowLocal ? "http://127.0.0.1:3310" : "http://127.0.0.1:3330")).replace(/\/$/, "");
const key = process.env.CONVEX_SELF_HOSTED_ADMIN_KEY || "";

if (allowLocal) {
  if (url !== "http://127.0.0.1:3310") {
    console.error("Refusing: --local target must be http://127.0.0.1:3310, got " + url);
    process.exit(1);
  }
  if (!key || key.startsWith("ops-prod|")) {
    console.error("Refusing: --local requires a non-production local Convex admin key.");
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

async function call(kind, path, fnArgs = {}) {
  const r = await fetch(`${url}/api/${kind}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Convex " + key },
    body: JSON.stringify({ path, args: fnArgs, format: "json" }),
  });
  const b = await r.json();
  if (b.status !== "success") throw new Error(path + ": " + (b.errorMessage || r.status));
  return b.value;
}

const PROTECTED_TABLES = ["opsMembers", "opsSettings", "opsTemplates", "opsHolidays"];
const WIPEABLE_TABLES = [
  "opsClients", "opsLeads", "opsMeetings", "opsEsa", "opsRequirements", "opsPositions",
  "opsClientSets", "opsInterviews", "opsReferences", "opsHolds", "opsPlacements",
  "opsGuarantees", "opsInvoices", "opsCloseChecklists", "opsSubmissionRevisions",
  "opsTasks", "opsDayPlans", "opsApprovals", "opsTimers", "opsNotifications",
  "opsDispatches", "opsJobs", "opsMessages", "opsInbound", "opsCalls", "opsTeamNotes",
  "opsWhatsappImports", "opsVacancies", "opsApplicants", "opsAds", "opsTalentPulse",
  "opsReports", "opsChat", "opsChatThreads", "opsAiRuns", "opsFiles", "opsOutbox",
  "opsEvents", "opsTaCalls", "opsAudit", "opsBaseline",
];

async function countTable(table) {
  let total = 0;
  let cursor = null;
  let isDone = false;
  while (!isDone) {
    const res = await call("query", "ops/maintenance:countTablePage", { table, cursor, pageSize: 50 });
    total += res.count;
    isDone = res.isDone;
    cursor = res.continueCursor;
  }
  return total;
}

async function gatherCounts() {
  const protectedCounts = {};
  for (const t of PROTECTED_TABLES) protectedCounts[t] = await countTable(t);
  const wipeableCounts = {};
  let totalWipeable = 0;
  for (const t of WIPEABLE_TABLES) {
    const n = await countTable(t);
    wipeableCounts[t] = n;
    totalWipeable += n;
  }
  const members = await call("query", "ops/maintenance:membersSummary");
  return { protected: protectedCounts, wipeable: wipeableCounts, totalWipeable, members };
}

const dryRun = mode !== "apply";
const before = await gatherCounts();
console.log(`=== Ops Production Cleanup (${dryRun ? "DRY RUN" : "APPLY"}) ===`);
console.log("Protected tables (PRESERVED):", JSON.stringify(before.protected));
console.log("Members summary:", JSON.stringify(before.members));

const nonEmpty = Object.entries(before.wipeable).filter(([, n]) => n > 0);
console.log(`Operational tables to wipe: ${nonEmpty.length} non-empty (${before.totalWipeable} total rows)`);
for (const [table, count] of nonEmpty) {
  console.log(`  - ${table}: ${count} rows`);
}

if (dryRun) {
  const cursors = await call("mutation", "ops/maintenance:resetSyncCursors", { dryRun: true });
  console.log(`Sync cursors to reset: ${cursors.cleared} (${cursors.keys.join(", ") || "none"})`);
  console.log("Dry run complete: 0 rows modified. Re-run with 'apply CLEAN-OPS-PROD' to execute.");
  process.exit(0);
}

const totals = {};
let grandTotal = 0;
for (const [table] of nonEmpty) {
  let deleted = 0;
  let hasMore = true;
  while (hasMore) {
    const res = await call("mutation", "ops/maintenance:clearTableBatch", {
      table,
      batchSize: 50,
      dryRun: false,
    });
    deleted += res.deleted;
    hasMore = res.hasMore;
  }
  totals[table] = deleted;
  grandTotal += deleted;
  console.log(`  cleared ${table}: ${deleted} rows`);
}

const cursors = await call("mutation", "ops/maintenance:resetSyncCursors", { dryRun: false });
console.log(`Reset sync cursors: ${cursors.cleared}`);

const actorId = await call("query", "ops/maintenance:defaultOwnerId");
await call("mutation", "ops/maintenance:recordMaintenanceAudit", {
  action: "production.clean",
  summary: JSON.stringify({ grandTotal, tablesCleared: Object.keys(totals).length, cursorsReset: cursors.cleared }),
  actorId,
});

const after = await gatherCounts();
console.log("Post-clean protected tables:", JSON.stringify(after.protected));
console.log("Post-clean wipeable total (should be 1 audit row):", after.totalWipeable);
console.log(`Done. Removed ${grandTotal} operational rows across ${Object.keys(totals).length} tables.`);
