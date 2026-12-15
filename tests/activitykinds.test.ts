import assert from "node:assert/strict";
import test from "node:test";

import { ACTIVITY, activityOfTask, DRAFT_ACTIVITY } from "../src/lib/activityKinds";

test("a task's type decides its colour, and no type borrows the needs-you amber", () => {
  const t = (kind: "call" | "remind" | "check", title = "x", subjectType: string | null = null) => activityOfTask({ kind, title, subjectType });
  assert.equal(t("call"), "call");
  assert.equal(t("remind"), "followup");
  assert.equal(t("check", "Chase the client"), "followup");
  assert.equal(t("check", "x", "esa"), "agreement");
  assert.equal(t("check"), "task");
  assert.equal(DRAFT_ACTIVITY.chases, "followup");
  for (const a of Object.values(ACTIVITY)) assert.ok(!a.chip.includes("warn"), a.label);
});
