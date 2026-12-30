#!/usr/bin/env node
/**
 * Imports a TA-to-Ops export bundle (clients.json, positions.json, users.json, jobPosts.json)
 * into Ops production over the SSH tunnel (30 Dec 2026).
 *
 * Runs strictly from .github/workflows/import-ta-export.yml (AGENTS.md Hard Rules 1, 2, 3, 5, 7).
 * Prints counts only — zero real client, staff, or candidate names in public logs.
 *
 *   TA_EXPORT_DIR=/tmp/ops-ta-export node scripts/import-ta-export.mjs dry-run
 *   TA_EXPORT_DIR=/tmp/ops-ta-export node scripts/import-ta-export.mjs apply
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const allowLocal = args.includes("--local");
const positional = args.filter((a) => a !== "--local");
const mode = positional[0] || "dry-run";
if (mode !== "dry-run" && mode !== "apply") {
  console.error("Usage: import-ta-export.mjs dry-run|apply [--local]");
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

const dir = process.env.TA_EXPORT_DIR || "/tmp/ops-ta-export";
const readRaw = (name) => fs.readFileSync(path.join(dir, name), "utf8");
const readJson = (name) => JSON.parse(readRaw(name));

const manifestPath = path.join(dir, "manifest.json");
if (fs.existsSync(manifestPath)) {
  const manifest = readJson("manifest.json");
  for (const [file, expectedHash] of Object.entries(manifest.checksums || {})) {
    const actual = crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, file))).digest("hex");
    if (actual !== expectedHash) {
      console.error(`Checksum mismatch for ${file}: expected ${expectedHash}, got ${actual}`);
      process.exit(1);
    }
  }
  console.log(`Manifest verified (schema v${manifest.schemaVersion}, exportedAt ${manifest.exportedAt}).`);
}

const clients = readJson("clients.json");
const positions = readJson("positions.json");
const users = fs.existsSync(path.join(dir, "users.json")) ? readJson("users.json") : [];
const jobPosts = fs.existsSync(path.join(dir, "jobPosts.json")) ? readJson("jobPosts.json") : [];

function nameKey(name) {
  return String(name ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

const VALID_PRIORITIES = new Set(["P1", "P2", "P3", "P4", "P5"]);
function mapStatus(p) {
  const st = String(p.positionStatus || p.status || "").toLowerCase();
  if (st === "hold" || st === "on_hold") return { stage: "on_hold", boardStage: "hold" };
  if (st === "filled") return { stage: "closed", boardStage: "placed" };
  if (st === "lost" || st === "cancelled") return { stage: "closed", boardStage: "lost" };
  return { stage: "searching", boardStage: null };
}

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
const fallbackOwnerId = await call("query", "ops/maintenance:defaultOwnerId");
if (!fallbackOwnerId) {
  console.error("Refusing: no active ops_lead or ops_owner found in opsMembers.");
  process.exit(1);
}

// 1. Link opsMembers.taUserId from users.json
const userPairs = users.filter((u) => u?.id && u?.email).map((u) => ({ id: String(u.id), email: String(u.email) }));
const memberLink = await call("mutation", "ops/maintenance:linkMemberTaUserIds", { dryRun, users: userPairs });

// 2. Upsert clients
const clientStats = { read: clients.length, added: 0, updated: 0 };
const opsClientByTaId = new Map(); // taClientId -> { id, ownerId }

for (const c of clients) {
  const cleanName = String(c.name || "").trim();
  if (!cleanName || !c.id) continue;
  const contacts = (Array.isArray(c.contacts) ? c.contacts : [])
    .filter((ct) => ct && (ct.name || ct.email))
    .map((ct) => ({
      name: String(ct.name || "").trim() || "Contact",
      email: String(ct.email || "").trim(),
      phone: String(ct.phone || "").trim(),
      role: ct.isPrimary ? "hr" : "other",
      ...(ct.title ? { designation: String(ct.title).trim() } : {}),
    }));
  const primaryContact = contacts.find((ct) => ct.role === "hr" && ct.email) ?? contacts.find((ct) => ct.email);
  const res = await call("mutation", "ops/maintenance:upsertClientFromTaExport", {
    dryRun,
    taClientId: String(c.id),
    name: cleanName,
    nameKey: c.nameKey ? String(c.nameKey) : nameKey(cleanName),
    stage: c.status === "inactive" ? "dormant" : "active",
    ...(c.industry ? { industry: String(c.industry).trim() } : {}),
    billingEmail: primaryContact?.email ?? "",
    contacts,
    notes: String(c.researchNotes || "").trim(),
    opsOwnerEmail: c.opsOwnerEmail ? String(c.opsOwnerEmail) : null,
    fallbackOwnerId,
    ...(typeof c.createdAt === "number" ? { createdAt: c.createdAt } : {}),
  });
  if (res.outcome === "added") clientStats.added++;
  else clientStats.updated++;
  opsClientByTaId.set(String(c.id), { id: res.id, ownerId: res.ownerId });
}

// 3. Index LinkedIn posts by openingId (newest postedAt wins)
const linkedInByOpening = new Map();
for (const jp of jobPosts) {
  if (String(jp.channel || "").toLowerCase() !== "linkedin" || !jp.openingId) continue;
  const postUrl = jp.externalUrl || jp.publicUrl || null;
  if (!postUrl) continue;
  const postedAt = typeof jp.postedAt === "number" ? jp.postedAt : typeof jp.createdAt === "number" ? jp.createdAt : null;
  const prev = linkedInByOpening.get(jp.openingId);
  if (!prev || (postedAt ?? 0) >= (prev.postedAt ?? 0)) {
    linkedInByOpening.set(jp.openingId, { url: String(postUrl), postedAt });
  }
}

// 4. Upsert positions
const now = Date.now();
const posStats = { read: positions.length, added: 0, updated: 0, byBoardStage: {} };
for (const p of positions) {
  if (!p.id || !p.title) continue;
  const { stage, boardStage } = mapStatus(p);
  const bucket = boardStage || "active";
  posStats.byBoardStage[bucket] = (posStats.byBoardStage[bucket] || 0) + 1;

  const clientLink = opsClientByTaId.get(String(p.clientId)) ?? { id: null, ownerId: fallbackOwnerId };
  const primaryTaId = p.primaryRecruiterId ? String(p.primaryRecruiterId) : null;
  const team = (Array.isArray(p.assignedTaIds) ? p.assignedTaIds : [])
    .map(String)
    .filter((tid) => tid && tid !== primaryTaId)
    .map((taId) => ({ taId, addedBy: clientLink.ownerId, addedAt: typeof p.assignedAt === "number" ? p.assignedAt : now }));
  const priority = VALID_PRIORITIES.has(p.priorityTier) ? p.priorityTier : undefined;
  const salaryMonthly =
    typeof p.salaryMax === "number" ? p.salaryMax : typeof p.salaryMin === "number" ? p.salaryMin : undefined;
  const li = linkedInByOpening.get(String(p.id)) ?? null;
  const noteParts = [
    p.jobOrderNumber ? `Job order: ${p.jobOrderNumber}` : "",
    p.positionCode ? `Code: ${p.positionCode}` : "",
    p.location ? `Location: ${p.location}` : "",
    p.packageNotes ? `Package: ${p.packageNotes}` : "",
  ].filter(Boolean);

  const res = await call("mutation", "ops/maintenance:upsertPositionFromTaExport", {
    dryRun,
    openingTaId: String(p.id),
    clientTaId: String(p.clientId || ""),
    clientId: clientLink.id,
    title: String(p.title).trim(),
    stage,
    boardStage,
    taStatus: p.positionStatus ? String(p.positionStatus) : null,
    primaryTaId,
    team,
    ...(priority ? { priority } : {}),
    ...(salaryMonthly !== undefined ? { salaryMonthly } : {}),
    ...(p.salaryCurrency ? { salaryCurrency: String(p.salaryCurrency) } : {}),
    jdApprovedAt: typeof p.jdApprovedAt === "number" ? p.jdApprovedAt : null,
    linkedInUrl: li?.url ?? null,
    linkedInPostedAt: li?.postedAt ?? null,
    receivedAt: typeof p.requirementReceivedAt === "number" ? p.requirementReceivedAt : null,
    handedOverAt: typeof p.assignedAt === "number" ? p.assignedAt : typeof p.createdAt === "number" ? p.createdAt : now,
    closedAt: typeof p.closedAt === "number" ? p.closedAt : typeof p.filledAt === "number" ? p.filledAt : null,
    ownerId: clientLink.ownerId,
    sourceRef: "ta-export:" + String(p.id),
    ...(noteParts.length ? { importNote: noteParts.join("\n") } : {}),
    createdAt: typeof p.createdAt === "number" ? p.createdAt : now,
  });
  if (res.outcome === "added") posStats.added++;
  else posStats.updated++;
}

const summary = { members: memberLink, clients: clientStats, positions: posStats };
if (!dryRun) {
  await call("mutation", "ops/maintenance:recordMaintenanceAudit", {
    action: "production.import_ta_export",
    summary: JSON.stringify(summary),
    actorId: fallbackOwnerId,
  });
}

console.log(`=== TA-to-Ops Export Import (${dryRun ? "DRY RUN" : "APPLY"}) ===`);
console.log(JSON.stringify(summary, null, 2));
if (dryRun) console.log("Dry run complete: 0 rows written. Re-run with 'apply' to commit.");
