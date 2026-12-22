import { test } from "node:test";
import assert from "node:assert/strict";

import type { OpsDatabase } from "@/data/types";
import { contactFace } from "@/lib/contacts";
import { clientCards } from "@/lib/clientsView";

/* Task 8 (21 Dec): a client's contacts on the face of the profile, no LinkedIn. */

test("the four things Asma asked for, each read from the contact", () => {
  assert.deepEqual(contactFace({ name: " Sample HR Lead ", designation: "HR Manager", phone: "+94 77 000 0011", email: "hr@x.example.test", role: "hr" }), {
    name: "Sample HR Lead",
    designation: "HR Manager",
    sends: "Gets the CV sets",
    phone: "+94 77 000 0011",
    email: "hr@x.example.test",
  });
});

test("an empty line is left out, never a dash", () => {
  const face = contactFace({ name: "Sample Finance Head", email: "f@x.example.test", phone: "  ", role: "finance" });
  assert.equal(face.designation, null);
  assert.equal(face.phone, null);
  assert.equal(face.sends, null, "only an hr contact gets the CV sets");
});

test("no name falls back to the email, then to a sentence", () => {
  assert.equal(contactFace({ email: "a@x.example.test" }).name, "a@x.example.test");
  assert.equal(contactFace({}).name, "No name written down");
});

test("a saved LinkedIn link is kept in the data but never shown", () => {
  const face = contactFace({ name: "A", email: "a@x.example.test", linkedinUrl: "https://www.linkedin.com/in/a" } as never);
  assert.ok(!Object.values(face).some((v) => typeof v === "string" && v.includes("linkedin")));
});

/* The colour on a client card is its status chip's tone (21 Dec). */
const NOW = Date.UTC(2026, 11, 21, 4);
const DAY = 86_400_000;
const db = (extra: Record<string, unknown>) =>
  ({ members: [{ id: "m1", name: "Sample Owner" }], settings: [], calls: [], inbound: [], messages: [], templates: [], positions: [], placements: [], meetings: [], agreements: [], leads: [], clients: [], ...extra }) as unknown as OpsDatabase;
const client = { id: "c1", leadId: "l1", taClientId: "", name: "Sample Tiles", nameKey: "sample tiles", stage: "onboarding", ownerId: "m1", createdAt: NOW - 30 * DAY, contacts: [] };
const esa = (state: string) => ({ id: "e1", leadId: "l1", state, version: 1, fields: {}, sentAt: NOW - DAY, chaseStep: 0, countersignedAt: state === "countersigned" ? NOW - DAY : null, reason: null, createdAt: NOW - 2 * DAY, updatedAt: NOW - DAY });

test("a client card's colour follows where it stands", () => {
  const tone = (state: string | null) => clientCards(db({ clients: [client], agreements: state ? [esa(state)] : [] }), NOW)[0].chip.tone;
  assert.equal(tone("countersigned"), "brand", "signed is green");
  assert.equal(tone("negotiating"), "warn", "changes wanted is amber");
  assert.equal(tone("signed"), "info", "waiting for the Director is blue");
});
