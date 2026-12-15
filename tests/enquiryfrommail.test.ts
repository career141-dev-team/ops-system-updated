import assert from "node:assert/strict";
import test from "node:test";

import type { OpsInbound } from "@/data/types";
import { enquiryDraftFrom, looksLikeEnquiry } from "@/lib/enquiryFromMail";

const mail = (over: Partial<OpsInbound> = {}) =>
  ({ channel: "email", direction: "in", mailbox: "opsteam@career141.com", from: "nimal@cargills.lk", fromName: "Nimal Perera", subject: "We need a finance manager", body: "Call me on 077 123 4567.", matchedBy: "none", subjectId: null, ...over }) as OpsInbound;
const ours = ["career141.com"];

test("a stranger writing to a shared box looks like an enquiry", () => {
  assert.equal(looksLikeEnquiry(mail(), ours), true);
});

test("known senders, our own people, machines, private boxes and turned-down mail never do", () => {
  assert.equal(looksLikeEnquiry(mail({ matchedBy: "domain", subjectId: "c1" }), ours), false);
  assert.equal(looksLikeEnquiry(mail({ from: "x@career141.com" }), ours), false);
  assert.equal(looksLikeEnquiry(mail({ from: "mailer-daemon@x.com" }), ours), false);
  assert.equal(looksLikeEnquiry(mail({ subject: "Automatic reply: away" }), ours), false);
  assert.equal(looksLikeEnquiry(mail({ mailbox: "someone@career141.com" }), ours), false);
  assert.equal(looksLikeEnquiry(mail({ notEnquiry: "A supplier" }), ours), false);
  assert.equal(looksLikeEnquiry(mail({ direction: "out" }), ours), false);
});

test("the draft takes the company from the address, but not from a free one", () => {
  const draft = enquiryDraftFrom(mail());
  assert.equal(draft.company, "Cargills");
  assert.equal(draft.contactPhone, "077 123 4567");
  assert.equal(enquiryDraftFrom(mail({ from: "n@gmail.com" })).company, "");
});
