#!/usr/bin/env node
/**
 * Phase 8 additive data-hygiene migration with mandatory dryRun mode (Hard Rule 7).
 *
 * Inspects an Ops JSON store (or Convex snapshot JSON) and reports:
 *   1. Positions missing `receivedAt` (backfill candidate from `createdAt`)
 *   2. Legacy CV sets marked `sent` without a confirmed `sentMessageId` or `sentAt`
 *   3. Future legacy 7-day `doj.remind.week` timers eligible for 14-day `doj.remind.fortnight`
 *   4. File records with missing storage keys
 *
 * Usage:
 *   node scripts/ops-readiness-migration.mjs --dry-run
 */
import fs from "node:fs";
import path from "node:path";

export function analyseMigration(db, now = Date.now()) {
  const positionsMissingReceivedAt = (db.positions ?? []).filter((p) => !p.receivedAt).map((p) => p.id);
  const legacySentSets = (db.clientSets ?? [])
    .filter((s) => s.state === "sent" && (!s.sentAt || !s.sentMessageId))
    .map((s) => s.id);
  const legacyWeekJoinClocks = (db.timers ?? [])
    .filter((t) => t.kind === "doj.remind.week" && t.state === "running" && t.dueAt > now)
    .map((t) => t.id);
  const orphanedFiles = (db.files ?? []).filter((f) => !f.key || !f.name).map((f) => f.id);

  return {
    dryRun: true,
    checkedAt: new Date(now).toISOString(),
    counts: {
      positionsMissingReceivedAt: positionsMissingReceivedAt.length,
      legacySentSets: legacySentSets.length,
      legacyWeekJoinClocks: legacyWeekJoinClocks.length,
      orphanedFiles: orphanedFiles.length,
    },
    ids: {
      positionsMissingReceivedAt,
      legacySentSets,
      legacyWeekJoinClocks,
      orphanedFiles,
    },
  };
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, "/")}`) {
  const dataPath = process.argv.find((a) => a.startsWith("--file="))?.slice(7) || path.join(process.cwd(), ".data-ui", "ops.json");
  if (!fs.existsSync(dataPath)) {
    console.log(JSON.stringify({ dryRun: true, status: "no_local_file", path: dataPath }, null, 2));
    process.exit(0);
  }
  const db = JSON.parse(fs.readFileSync(dataPath, "utf8"));
  const report = analyseMigration(db);
  console.log(JSON.stringify(report, null, 2));
}
