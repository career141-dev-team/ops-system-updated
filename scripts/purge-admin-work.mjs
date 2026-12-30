#!/usr/bin/env node
/**
 * Purges tasks, day plans, and related approvals/notifications assigned to any `admin`
 * member on Ops production, and reassigns any admin-owned clients/leads/positions to the
 * default active Ops Lead (30 Dec 2026).
 *
 * Runs strictly from .github/workflows/purge-admin-work.yml over the SSH tunnel to
 * 127.0.0.1:3330 (AGENTS.md Hard Rules 1, 2, 3, 7). Prints counts only — zero PII.
 *
 *   node scripts/purge-admin-work.mjs dry-run
 *   node scripts/purge-admin-work.mjs apply PURGE-ADMIN-WORK
 *   node scripts/purge-admin-work.mjs dry-run --local
 */
const args = process.argv.slice(2);
const allowLocal = args.includes("--local");
const positional = args.filter((a) => a !== "--local");
const mode = positional[0] || "dry-run";
const confirm = positional[1] || "";

if (mode !== "dry-run" && mode !== "apply") {
  console.error("Usage: purge-admin-work.mjs dry-run | apply PURGE-ADMIN-WORK [--local]");
  process.exit(1);
}
if (mode === "apply" && confirm !== "PURGE-ADMIN-WORK") {
  console.error("Refusing apply: pass exact confirmation phrase 'PURGE-ADMIN-WORK'.");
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

async function main() {
  const dryRun = mode !== "apply";
  console.log(`=== purge-admin-work (${mode}) ===`);
  const summary = await call("mutation", "ops/maintenance:purgeAdminWork", {
    dryRun,
    reassignOwnedRecords: true,
  });
  console.log(JSON.stringify(summary, null, 2));

  if (!dryRun) {
    await call("mutation", "ops/maintenance:recordMaintenanceAudit", {
      action: "maintenance.purgeAdminWork",
      summary: JSON.stringify(summary),
      actorId: null,
    });
    console.log("Audit record written.");
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
