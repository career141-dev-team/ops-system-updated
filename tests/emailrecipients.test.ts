/** Who of ours is emailed when a client is added, and what the email says (30 Nov). */
import assert from "node:assert/strict";
import test from "node:test";

import { FIRST_RECIPIENTS, changeRecipients, readRecipients, welcomeEmail, welcomeRecipients } from "@/lib/emailRecipients";

const amal = { name: "Amal", designation: "Ops", email: "amal@example.test" };

test("a desk that never saved the list has the first row, and an emptied list stays empty", () => {
  assert.deepEqual(readRecipients(undefined), FIRST_RECIPIENTS);
  assert.deepEqual(readRecipients("not json"), FIRST_RECIPIENTS);
  assert.deepEqual(readRecipients("[]"), []);
  assert.equal(FIRST_RECIPIENTS[0].email, "Shamra@career141.com");
});

test("a row is added, changed and removed", () => {
  const added = changeRecipients(FIRST_RECIPIENTS, "", amal);
  assert.ok("list" in added);
  assert.equal(added.list.length, 2);
  const changed = changeRecipients(added.list, "AMAL@example.test", { ...amal, designation: "Lead" });
  assert.ok("list" in changed);
  assert.equal(changed.list[1].designation, "Lead");
  assert.deepEqual(changeRecipients(changed.list, amal.email, null), { list: FIRST_RECIPIENTS });
});

test("a half row, a bad address, a repeat and a row that is gone are refused", () => {
  const bad = (was: string, row: typeof amal) => "problem" in changeRecipients(FIRST_RECIPIENTS, was, row);
  assert.ok(bad("", { ...amal, name: " " }));
  assert.ok(bad("", { ...amal, designation: "" }));
  assert.ok(bad("", { ...amal, email: "amal@example" }));
  assert.ok(bad("", { ...amal, email: "a@example.test,b@example.test" }));
  assert.ok(bad("", { ...amal, email: "shamra@career141.com" }));
  assert.ok(bad("gone@example.test", amal));
});

test("the contact, the sender and the list are each written to once", () => {
  assert.deepEqual(welcomeRecipients("c@x.test", "me@x.test", [amal, { ...amal, email: "ME@x.test" }]), ["c@x.test", "me@x.test", amal.email]);
  assert.deepEqual(welcomeRecipients("", "me@x.test", []), ["me@x.test"]);
});

test("the welcome says when the call is, only when one is booked", () => {
  const base = { company: "Ceylon Cold Stores", contactName: "Roshan", senderName: "Amal" };
  assert.match(welcomeEmail({ ...base, callWhen: "2 December 2026, 10:00 (Colombo)" }).body, /call is on 2 December 2026/);
  const none = welcomeEmail({ ...base, callWhen: null });
  assert.match(none.body, /arrange our introductory call/);
  assert.match(none.subject, /Ceylon Cold Stores/);
});
