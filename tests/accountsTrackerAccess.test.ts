/**
 * Phase 7 & 8 verification: Accounts Post-Placement Tracker access control,
 * /guarantees -> Accounts mapping & redirect, 14/1-day joinClocks, and dryRun migration report (14 Dec).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { joinClocks } from "@/lib/money";
import { pageAndSectionFor } from "@/lib/nav";
import { can } from "@/lib/roles";

const ROOT = path.resolve(import.meta.dirname, "..");

test("P7 /guarantees maps to Accounts in nav.ts and redirects to /invoices?view=tracker in next.config.ts", () => {
  assert.equal(pageAndSectionFor("/guarantees")?.page.href, "/invoices");
  assert.equal(pageAndSectionFor("/guarantees/g_123")?.page.href, "/invoices");

  const nextCfg = fs.readFileSync(path.join(ROOT, "next.config.ts"), "utf8");
  assert.match(nextCfg, /to\("\/guarantees",\s*"\/invoices\?view=tracker"\)/);
});

test("P7 Accounts /invoices and Post-Placement Tracker are restricted to money.manage roles", () => {
  const pageSrc = fs.readFileSync(path.join(ROOT, "app/(money)/invoices/page.tsx"), "utf8");
  assert.match(pageSrc, /if \(!can\(me,\s*"money\.manage"\)\)/);
  assert.match(pageSrc, /view === "tracker"/);

  assert.equal(can({ role: "accounts", active: true }, "money.manage"), true);
  assert.equal(can({ role: "ops_lead", active: true }, "money.manage"), true);
  assert.equal(can({ role: "admin", active: true }, "money.manage"), true);
  assert.equal(can({ role: "director_ops", active: true }, "money.manage"), true);
  assert.equal(can({ role: "ops_owner", active: true }, "money.manage"), false);
  assert.equal(can({ role: "marketing", active: true }, "money.manage"), false);
  assert.equal(can({ role: "director_ro", active: true }, "money.manage"), false);
});

test("P7 F7 part 2: joinClocks fires at -14 days, -1 day, and joining morning", () => {
  const now = Date.UTC(2026, 11, 1, 0, 0);
  const join = Date.UTC(2026, 11, 25, 0, 0);
  const clocks = joinClocks(join, now);
  assert.deepEqual(
    clocks.map((c) => c.kind),
    ["doj.remind.fortnight", "doj.remind.day", "doj.join"],
  );
  assert.equal(Math.round((clocks[2].dueAt - clocks[0].dueAt) / 86_400_000), 14);
  assert.equal(Math.round((clocks[2].dueAt - clocks[1].dueAt) / 86_400_000), 1);
});

test("P8 dryRun migration script inspects missing receivedAt, legacy sent sets, and 7-day join clocks without mutating", async () => {
  const mod = await import("../scripts/ops-readiness-migration.mjs");
  const now = Date.UTC(2026, 11, 14, 0, 0);
  const sample = {
    positions: [{ id: "p1", createdAt: now - 1000 }, { id: "p2", receivedAt: now - 500 }],
    clientSets: [{ id: "s1", state: "sent", sentAt: null, sentMessageId: null }],
    timers: [{ id: "t1", kind: "doj.remind.week", state: "running", dueAt: now + 86_400_000 }],
    files: [{ id: "f1", key: "", name: "broken.pdf" }],
  };
  const report = mod.analyseMigration(sample, now);
  assert.equal(report.dryRun, true);
  assert.deepEqual(report.counts, {
    positionsMissingReceivedAt: 1,
    legacySentSets: 1,
    legacyWeekJoinClocks: 1,
    orphanedFiles: 1,
  });
});
