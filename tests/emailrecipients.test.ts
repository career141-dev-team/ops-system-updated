/** Who of ours is emailed when a client is added, and what the email says (30 Nov). */
import assert from "node:assert/strict";
import test from "node:test";

import { FIRST_RECIPIENTS, addRecipient, readRecipients, removeRecipient, welcomeEmail, welcomeLink, welcomeRecipients } from "@/lib/emailRecipients";

const amal = { name: "Amal", designation: "Ops", email: "amal@example.test" };

test("a desk that never saved the list has the first row, and an emptied list stays empty", () => {
  assert.deepEqual(readRecipients(undefined), FIRST_RECIPIENTS);
  assert.deepEqual(readRecipients("not json"), FIRST_RECIPIENTS);
  assert.deepEqual(readRecipients("[]"), []);
  assert.equal(FIRST_RECIPIENTS[0].email, "Shamra@career141.com");
});

test("a row is added and removed", () => {
  const added = addRecipient(FIRST_RECIPIENTS, { ...amal, name: " Amal " });
  assert.ok("list" in added);
  assert.deepEqual(added.list[1], amal);
  assert.deepEqual(removeRecipient(added.list, "AMAL@example.test"), { list: FIRST_RECIPIENTS });
  assert.deepEqual(removeRecipient(FIRST_RECIPIENTS, FIRST_RECIPIENTS[0].email), { list: [] });
});

test("a half row, a bad address, a repeat and a row that is gone are refused", () => {
  const bad = (row: typeof amal) => "problem" in addRecipient(FIRST_RECIPIENTS, row);
  assert.ok(bad({ ...amal, name: " " }));
  assert.ok(bad({ ...amal, designation: "" }));
  assert.ok(bad({ ...amal, email: "amal@example" }));
  assert.ok(bad({ ...amal, email: "a@example.test,b@example.test" }));
  assert.ok(bad({ ...amal, email: "shamra@career141.com" }));
  assert.ok("problem" in removeRecipient(FIRST_RECIPIENTS, "gone@example.test"));
});

test("the contact, the sender and the list are each written to once", () => {
  assert.deepEqual(welcomeRecipients(["c@x.test", "d@x.test"], "me@x.test", [amal, { ...amal, email: "ME@x.test" }]), ["c@x.test", "d@x.test", "me@x.test", amal.email]);
  // No client on it: Outlook already invited them, so only our side is written to (1 Dec).
  assert.deepEqual(welcomeRecipients([], "me@x.test", []), ["me@x.test"]);
});

test("the welcome says when the call is, only when one is booked", () => {
  const base = { company: "Ceylon Cold Stores", contactName: "Roshan", senderName: "Amal" };
  assert.match(welcomeEmail({ ...base, callWhen: "2 December 2026, 10:00 (Colombo)" }).body, /call is on 2 December 2026/);
  const linked = welcomeEmail({ ...base, callWhen: "2 December 2026", link: "https://teams.example/abc" });
  assert.match(linked.body, /Join on Microsoft Teams:\nhttps:\/\/teams\.example\/abc/);
  const none = welcomeEmail({ ...base, callWhen: null, link: "https://teams.example/abc" });
  assert.doesNotMatch(none.body, /Teams/);
  assert.match(none.body, /arrange our introductory call/);
  assert.match(none.subject, /Ceylon Cold Stores/);
});

test("a real Teams link is always carried; a stand-in never reaches real clients", () => {
  const real = "https://teams.microsoft.com/l/meetup-join/19%3ameeting_x/0";
  const fake = "https://teams.example/fake/1";
  assert.equal(welcomeLink(real, true), real);
  assert.equal(welcomeLink(real, false), real);
  assert.equal(welcomeLink(fake, false), fake);
  assert.equal(welcomeLink(fake, true), "");
  assert.equal(welcomeLink(null, true), "");
});
