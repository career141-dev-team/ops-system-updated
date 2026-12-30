import assert from "node:assert/strict";
import test from "node:test";

import { planClientSync } from "@/lib/mongoImport";
import {
  CLEAN_CONFIRM_PHRASE,
  PROTECTED_TABLES,
  WIPEABLE_TABLES,
  isWipeableTable,
  problemWithCleanConfirmation,
  problemWithMaintenanceTarget,
} from "@/lib/productionMaintenance";

test("protected config and staff tables can never be wiped", () => {
  for (const t of PROTECTED_TABLES) {
    assert.equal(isWipeableTable(t), false, `${t} must never be wipeable`);
  }
  assert.equal(isWipeableTable("unknownTable"), false);
  assert.equal(isWipeableTable("opsClients"), true);
  assert.equal(isWipeableTable("opsPositions"), true);
  assert.equal(isWipeableTable("opsDayPlans"), true);
  assert.equal(isWipeableTable("opsInbound"), true);
  const overlap = WIPEABLE_TABLES.filter((t) => (PROTECTED_TABLES as readonly string[]).includes(t));
  assert.deepEqual(overlap, []);
});

test("maintenance target guard enforces ops-prod tunnel and key prefix", () => {
  assert.equal(problemWithMaintenanceTarget("http://127.0.0.1:3330", "ops-prod|secret123"), null);
  assert.match(problemWithMaintenanceTarget("https://ta-system-api.career141.com", "ops-prod|secret123") ?? "", /Refusing/);
  assert.match(problemWithMaintenanceTarget("http://127.0.0.1:3330", "ta-prod|secret123") ?? "", /ops-prod\|/);
  assert.match(problemWithMaintenanceTarget("http://127.0.0.1:3310", "local-key", false) ?? "", /Refusing/);
  assert.equal(problemWithMaintenanceTarget("http://127.0.0.1:3310", "local-dev-key", true), null);
  assert.match(problemWithMaintenanceTarget("http://127.0.0.1:3310", "ops-prod|nope", true) ?? "", /production key/);
});

test("clean confirmation guard requires exact phrase for apply", () => {
  assert.equal(problemWithCleanConfirmation("dry-run", ""), null);
  assert.match(problemWithCleanConfirmation("apply", "") ?? "", /CLEAN-OPS-PROD/);
  assert.match(problemWithCleanConfirmation("apply", "clean-ops-prod") ?? "", /CLEAN-OPS-PROD/);
  assert.equal(problemWithCleanConfirmation("apply", CLEAN_CONFIRM_PHRASE), null);
});

test("planClientSync reconciles MongoDB clients only and is idempotent", () => {
  const now = Date.UTC(2026, 11, 30, 8, 0, 0);
  const mongo = {
    clients: [
      { _id: { $oid: "c1" }, clientName: "Apex Logistics", clientId: "CL-01", isEngaged: false },
      { _id: { $oid: "c2" }, clientName: "apex  logistics!", clientId: "CL-01-DUP", isEngaged: false },
      { _id: { $oid: "c3" }, clientName: "Dormant Corp", clientId: "CL-02", isEngaged: false },
      { _id: { $oid: "c4" }, clientName: "Engaged Co", clientId: "CL-03", isEngaged: true },
    ],
    positions: [
      { client: { $oid: "c1" }, status: "A&P" },
      { client: { $oid: "c3" }, status: "Placed" },
    ],
  };

  const first = planClientSync(mongo, [], now);
  assert.equal(first.add.length, 3);
  assert.equal(first.duplicatesSkipped, 1);
  assert.equal(first.add.find((c) => c.name.startsWith("Apex"))?.stage, "active");
  assert.equal(first.add.find((c) => c.name === "Dormant Corp")?.stage, "dormant");
  assert.equal(first.add.find((c) => c.name === "Engaged Co")?.stage, "active");

  // Second run with the same clients already in Ops produces zero additions and zero updates.
  const opsNow = first.add.map((c) => ({ nameKey: c.nameKey, stage: c.stage, hasNotes: true }));
  const second = planClientSync(mongo, opsNow, now);
  assert.equal(second.add.length, 0);
  assert.equal(second.update.length, 0);
  assert.equal(second.unchanged, 3);
});
