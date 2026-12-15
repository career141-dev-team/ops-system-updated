/**
 * The old enquiry page is gone (15 Dec): its address must land on the right board with the right small form.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { leadTarget } from "@/lib/leadTarget";

const db = (extra: Record<string, unknown> = {}, lead: Record<string, unknown> = {}) =>
  ({ leads: [{ id: "l1", state: "new", industryFlagged: false, industryConfirmedBy: null, ...lead }], agreements: [], meetings: [], clients: [], ...extra }) as never;
const intro = (state: string) => ({ leadId: "l1", kind: "intro", state });

test("after the intro call is held, the send-agreement form opens on the board", () => {
  assert.equal(leadTarget(db({ meetings: [intro("held")] }), "l1", { msg: "Saved." }), "/leads?msg=Saved.&panel=send-agreement&on=l1");
});

test("a booked call opens the intro-call form, a flagged firm the check", () => {
  assert.equal(leadTarget(db({ meetings: [intro("booked")] }), "l1", { step: "intro" }), "/leads?panel=intro-call&on=l1");
  assert.equal(leadTarget(db({}, { industryFlagged: true }), "l1", {}), "/leads?panel=check-enquiry&on=l1");
});

test("a sent agreement is worked on the Agreements board, or on the client once there is one", () => {
  const sent = { agreements: [{ leadId: "l1", version: 1, state: "sent" }] };
  assert.equal(leadTarget(db(sent), "l1", {}), "/clients/agreements?panel=lead-agreement&on=l1");
  assert.equal(leadTarget(db({ ...sent, clients: [{ id: "c1", leadId: "l1" }] }), "l1", { step: "agreement" }), "/clients/c1?view=agreement");
});

test("the steps with no small form open as a drawer", () => {
  assert.equal(leadTarget(db(), "l1", { step: "requirement", position: "p1" }), "/leads?position=p1&panel=lead-requirement&on=l1");
  assert.equal(leadTarget(db({}, { state: "closed_silent" }), "l1", {}), "/leads?panel=lead-record&on=l1");
});

test("a held call opens the side form even with a client record, and a booked one can still be marked", () => {
  const client = [{ id: "c1", leadId: "l1" }];
  assert.equal(leadTarget(db({ meetings: [intro("held")], clients: client }), "l1", {}), "/leads?panel=send-agreement&on=l1");
  const sent = { agreements: [{ leadId: "l1", version: 1, state: "sent" }], meetings: [intro("booked")] };
  assert.equal(leadTarget(db(sent), "l1", { step: "intro" }), "/leads?panel=intro-call&on=l1");
});

test("what was said on the call fills the blank requirement fields and overwrites nothing", async () => {
  const { requirementFromCall } = await import("@/lib/meetings");
  const notes = { brief: "They need a finance manager.", role: "Finance Manager", packageSaid: "LKR 300,000" };
  assert.deepEqual(requirementFromCall({}, notes), { title: "Finance Manager", salary: "LKR 300,000", jdNotes: "They need a finance manager." });
  assert.equal(requirementFromCall({ title: "CFO", salary: "x", jdNotes: "y" }, notes), null);
  assert.equal(requirementFromCall({}, { ...notes, jd: "Run the accounts." })?.insights, "They need a finance manager.");
});

test("correcting a call note corrects what it filled, but not words typed into the requirement", async () => {
  const { requirementFromCall } = await import("@/lib/meetings");
  const before = { brief: "They need a manager.", role: "Manager", packageSaid: "100" };
  const after = { ...before, role: "Senior Manager" };
  const filled = { title: "Manager", salary: "100", jdNotes: "They need a manager." };
  assert.equal(requirementFromCall(filled, after, before)?.title, "Senior Manager");
  assert.equal(requirementFromCall({ ...filled, title: "Head of Finance" }, after, before), null);
});
