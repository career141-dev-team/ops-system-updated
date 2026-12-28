/**
 * The preview's invented working day (21 Dec): every Team plans group and plan state has something in it.
 */
import assert from "node:assert/strict";
import test from "node:test";

import type { OpsTask } from "@/data/types";
import { demoDay } from "@/lib/demoDay";
import { dayBounds } from "@/lib/myWorkView";
import { groupOf } from "@/lib/teamTasks";

const place = { role: "Plant Manager", client: "Sample client", positionId: "pos1", clientId: "c1" };

for (const hour of [0, 9, 18, 23]) {
  test(`a full day at ${hour}:00 Colombo`, () => {
    const now = Date.parse("2026-12-21T00:00:00Z") - 5.5 * 3_600_000 + hour * 3_600_000 + 60_000;
    const { start, end } = dayBounds(now);
    const { tasks, plans } = demoDay(now, "lead", ["a", "b", "c"], [place]);

    const groups = new Set(tasks.map((t) => groupOf({ ...t, id: t.key } as OpsTask, now, new Set(), new Set())));
    for (const g of ["today", "pending", "overdue", "waiting", "completed", "cancelled"]) assert.ok(groups.has(g as never), g);
    assert.ok(tasks.some((t) => t.transferredFromId && (t.transferredAt ?? 0) >= start && (t.transferredAt ?? 0) < end));
    assert.ok(tasks.every((t) => t.doneAt === null || (t.doneAt >= start && t.doneAt <= now)), "nothing finished in the future");

    const today = plans.filter((p) => p.date === "2026-12-21");
    assert.deepEqual(today.map((p) => p.state), ["submitted", "approved", "revision_required"]);
    assert.ok(plans.some((p) => p.eod && p.date === "2026-12-20"));
    const keys = new Set(tasks.map((t) => t.key));
    assert.ok(plans.every((p) => p.keys.every((k) => keys.has(k))), "a plan only holds tasks that exist");
  });
}
