/**
 * Who may do what, for all eight roles at once (2 Dec, access audit).
 *
 * `roles.test.ts` checks the rules one at a time. This one writes the whole table down, so a change to the matrix
 * is a change to this file too, and checks that every server action asks for some power before it writes.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { NAV } from "@/lib/nav";
import { can, ROLES, type Capability } from "@/lib/roles";
import type { OpsRole } from "@/data/types";

const CAPS: Capability[] = ["inbox.read", "task.do", "task.assign", "task.reassign", "plan.review", "message.approve", "client.manage", "money.manage", "refund.decide", "settings.manage", "template.edit", "file.keep", "advert.manage", "report.read"];

// Each role: the capabilities it has. Anything not listed is refused.
const TABLE: Record<OpsRole, Capability[]> = {
  admin: CAPS,
  ops_lead: CAPS.filter((c) => c !== "refund.decide"),
  ops_owner: ["inbox.read", "task.do", "message.approve", "client.manage", "advert.manage", "file.keep", "report.read"],
  accounts: ["inbox.read", "task.do", "message.approve", "money.manage", "file.keep", "report.read"],
  director_ops: ["inbox.read", "task.do", "money.manage", "refund.decide", "file.keep", "report.read"],
  marketing: ["inbox.read", "task.do", "advert.manage", "file.keep"],
  director_ro: ["report.read"],
  ta_lead_ro: ["report.read"],
};

test("every role has exactly the powers written down here", () => {
  assert.deepEqual([...ROLES].sort(), Object.keys(TABLE).sort());
  for (const role of ROLES) {
    for (const cap of CAPS) {
      assert.equal(can({ role, active: true }, cap), TABLE[role].includes(cap), role + " / " + cap);
    }
  }
});

test("the bar shows Accounts and Settings only to the roles that may use them", () => {
  const shown = (role: OpsRole) => NAV[0].pages.filter((p) => !p.needs || can({ role, active: true }, p.needs)).map((p) => p.what);
  assert.ok(shown("ops_owner").includes("Clients") && !shown("ops_owner").includes("Accounts") && !shown("ops_owner").includes("Settings"));
  assert.ok(shown("ops_lead").includes("Accounts") && shown("ops_lead").includes("Settings"));
  assert.ok(shown("accounts").includes("Accounts") && !shown("accounts").includes("Settings"));
  assert.ok(shown("director_ro").every((w) => w !== "Accounts" && w !== "Settings"));
});

// Open to every signed-in person on purpose, or guarded by a helper the check below cannot see into.
const OPEN_OR_BY_HELPER = new Set([
  // a person's own screen and settings
  "signOutAction", "setTheme", "toggleChat", "newChat", "openChat", "renameChat", "deleteChat", "updateMyProfile", "explainFirst",
  // the helper holds the check: setFromForm and groupDoor ask for client.manage and settings.manage
  "uploadSetCvs", "renameSetCandidate", "addToSet", "attachSetCv", "recordSetNationality",
  "createCvGroup", "chooseCvGroup", "refreshCvGroupLink", "answerCvJoinRequest",
  // changeableCall asks for task.do, and lets only the writer or task.reassign through
  "editCallLog", "deleteCallLog",
  // they call bookIntro / the refund actions, which ask for client.manage / refund.decide
  "bookIntroCall", "bookRequirementMeeting", "decideRefundWithAnswer",
  // hiring: isHiringCaller keeps leadership out; development tools refuse unless the machine is a development one
  "claimApplicant", "devTaCreateOpening", "devTaSendSet", "devTaInterviewEvent", "devTaPlace", "devTaJoined", "devLoadOpeningsSample",
  "devRemoveOpeningsSample", "devMoveClock", "devTaStage", "devTaOpening", "devTaPushQueue", "pretendMailArrives",
]);

test("every server action asks for a power before it writes", () => {
  const source = [
    "app/actions.ts",
    "app/(money)/invoices/panelActions.ts",
    "app/actions/tasks.ts",
    "app/actions/dailyPlans.ts",
    "app/actions/notifications.ts",
    "app/actions/positions.ts",
    "app/actions/whatsappImports.ts",
    "app/actions/mailboxes.ts",
    "app/actions/submissions.ts",
    "app/actions/interviews.ts",
    "app/actions/interviewBooking.ts",
    "app/actions/setWorkflow.ts",
  ].map((f) => readFileSync(f, "utf8")).join("\n");
  const bare: string[] = [];
  for (const chunk of source.split(/\n(?=export async function )/).slice(1)) {
    const name = /^export async function (\w+)/.exec(chunk)![1];
    const body = chunk.split(/\n}\n/)[0];
    if (!/\bcan\(|\bneeds\(|isHiringCaller\(/.test(body) && !OPEN_OR_BY_HELPER.has(name)) bare.push(name);
  }
  assert.deepEqual(bare, [], "these actions write for anyone signed in: " + bare.join(", "));
});
