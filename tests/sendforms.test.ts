/**
 * The send popups and the saves behind them (29 Nov, UI gap audit batch 1).
 *
 * The faults found by clicking: a popup posting a field the action does not read ("That agreement is gone"), a
 * bank account number the save never received, words typed in a preview thrown away, an invoice shown as sent
 * while its email was still a draft.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import type { OpsEsa, OpsMessage } from "@/data/types";
import { agreementEmail } from "@/lib/agreementEmail";
import { problemWithStageMove } from "@/lib/clients";
import { hrName } from "@/lib/contacts";
import { problemWithSendingCover } from "@/lib/money";
import { setCoverEmail, setHoles, typedOver } from "@/lib/sendDrafts";

const source = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("the forms post the names their saves read", () => {
  assert.match(source("app/(clients)/ClientSendModals.tsx"), /esaId: esa\?\.id/);
  assert.match(source("app/(settings)/settings/page.tsx"), /\["accountNo", "Account number", "bank\.accountNo"\]/);
});

test("the words typed in a preview are used only when they were edited", () => {
  const written = { subject: "Written", body: "As written" };
  const form = (rows: Record<string, string>) => new Map(Object.entries(rows));
  assert.deepEqual(typedOver(form({ subject: "Other", body: "Other" }), written), written, "not edited");
  assert.deepEqual(typedOver(form({ edited: "1", subject: "Mine", body: "My words" }), written), { subject: "Mine", body: "My words" });
  assert.deepEqual(typedOver(form({ edited: "1", subject: " ", body: "" }), written), written, "an emptied email is not sent");
});

test("a preview and its draft fill the same words, and an unknown hole stays visible", () => {
  const holes = setHoles({ client: "A", position: "B", setNumber: 2, cvCount: 5, contact: hrName([], [{ name: "Nimali", email: "n@example.test", phone: "", role: "hr" }]), opsPerson: "C" });
  assert.deepEqual(setCoverEmail({ subject: "{{client}} {{setNumber}}", body: "Dear {{contact}} {{nothing}}" }, holes), { subject: "A 2", body: "Dear Nimali {{nothing}}" });
});

test("only the email a draft invoice is waiting on may go", () => {
  assert.equal(problemWithSendingCover({ state: "draft", sentMessageId: "m1" }, "m1"), null);
  assert.match(problemWithSendingCover({ state: "draft", sentMessageId: "m2" }, "m1") ?? "", /changed/);
  assert.match(problemWithSendingCover({ state: "draft", sentMessageId: null }, "m1") ?? "", /changed/, "repriced");
  assert.equal(problemWithSendingCover({ state: "sent", sentMessageId: "m2" }, "m1"), null);
  assert.match(problemWithSendingCover(null, "m1") ?? "", /gone/);
});

test("the Agreement tab shows the email that will go, then the newest one written", () => {
  const wording = { subject: "Agreement for {{client}}", body: "Dear {{contact}}" };
  const esa = (state: string) => ({ id: "e1", state, mode: "final", fields: { companyName: "A", signatoryName: "N", signatoryEmail: "n@example.test" } }) as unknown as OpsEsa;
  const message = (id: string, state: string, createdAt: number) =>
    ({ id, state, createdAt, subjectType: "esa", subjectId: "e1", channel: "email", to: ["n@example.test"], subject: id, body: id }) as unknown as OpsMessage;
  const messages = [message("old", "sent", 1), message("chase", "draft", 2)];

  const draft = agreementEmail({ messages }, esa("draft"), wording);
  assert.equal(draft.subject, "Agreement for A", "while it can change: the cover that will go");
  assert.deepEqual(draft.save, { kind: "cover", edited: false });
  const sent = agreementEmail({ messages }, esa("chasing"), wording);
  assert.deepEqual([sent.subject, sent.save], ["chase", { kind: "draft", messageId: "chase" }]);
  const gone = agreementEmail({ messages: [message("old", "sent", 1)] }, esa("chasing"), wording);
  assert.deepEqual(gone.save, { kind: "new" }, "a sent email is not rewritten");
  const signed = agreementEmail({ messages: [] }, esa("countersigned"), wording);
  assert.deepEqual([signed.subject, signed.save], ["Agreement for A", { kind: "new" }], "the template, still editable");
  assert.match(signed.heading, /change it before saving/, "it asks a signed client to sign");
  const after = agreementEmail({ messages: [message("old", "sent", 1)] }, esa("signed"), wording);
  assert.deepEqual([after.subject, after.save], ["old", { kind: "new" }]);
  assert.equal(agreementEmail({ messages: [message("old", "sent", 1)] }, esa("signed"), wording, true).subject, "Agreement for A", "the template on request");
  const holed = agreementEmail({ messages: [] }, esa("draft"), { subject: "S", body: "Dear {{nobody}}" });
  assert.deepEqual([holed.body, holed.save.kind], ["Dear {{nobody}}", "cover"], "a hole is shown to fill or remove, not locked away");
});

test("a client with no agreement is not made active by hand without saying where it is", () => {
  assert.match(problemWithStageMove("lead", "active", "", { unsigned: true }) ?? "", /no signed agreement/i);
  assert.match(problemWithStageMove("onboarding", "active", "", { unsigned: true, onFile: true }) ?? "", /where/i);
  assert.equal(problemWithStageMove("lead", "active", "Signed 2024, in the drive", { unsigned: true, onFile: true }), null);
  assert.equal(problemWithStageMove("onboarding", "active", "", { unsigned: false }), null);
  assert.equal(problemWithStageMove("dormant", "active", "", { unsigned: true }), null, "they were active before");
});
