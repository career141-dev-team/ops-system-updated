/**
 * Opening an email's file from the Inbox (21 Dec): the door checks the email, the mailbox and the name
 * against our own record, and never lets a file run as a page on our address.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { contentDisposition, mailAttachmentHref, mailAttachmentProblem, NOT_YOUR_MAILBOX, serveAs } from "@/lib/mailAttachment";
import { CHAT_KINDS, chatKindLabel, chatKindOf, TEXT_ONLY_LINE } from "@/lib/whatsappChatKind";

const mail = { channel: "email", mailbox: "Ops@Sample.test", providerId: "AAMk1", attachments: ["CV - A Person.pdf", "notes.docx"] };
const boxes = ["ops@sample.test", "me@sample.test"];

test("a file on an email in a box you read may be fetched", () => {
  assert.equal(mailAttachmentProblem(mail, "CV - A Person.pdf", boxes), null);
});

test("every other case is refused, and only the mailbox one is about the person", () => {
  assert.equal(mailAttachmentProblem(undefined, "x.pdf", boxes), "There is no such email.");
  assert.equal(mailAttachmentProblem({ ...mail, channel: "whatsapp" }, "notes.docx", boxes), "There is no such email.");
  assert.equal(mailAttachmentProblem({ ...mail, removedAt: 1 }, "notes.docx", boxes), "There is no such email.");
  assert.equal(mailAttachmentProblem(mail, "notes.docx", ["someone@else.test"]), NOT_YOUR_MAILBOX);
  assert.equal(mailAttachmentProblem(mail, "../other.pdf", boxes), "That email has no file by that name.");
  assert.equal(mailAttachmentProblem(mail, "", boxes), "That email has no file by that name.");
  assert.match(mailAttachmentProblem({ ...mail, providerId: "" }, "notes.docx", boxes) ?? "", /cannot be fetched/);
});

test("the link carries only our id and the name, both encoded", () => {
  assert.equal(mailAttachmentHref("in/1", "CV & co.pdf"), "/api/mail/in%2F1/attachment?name=CV%20%26%20co.pdf");
});

test("only a PDF or a plain picture opens in the page; the rest downloads as bytes", () => {
  assert.deepEqual(serveAs("cv.PDF"), { mime: "application/pdf", inline: true });
  assert.deepEqual(serveAs("photo.jpeg"), { mime: "image/jpeg", inline: true });
  assert.deepEqual(serveAs("page.html"), { mime: "application/octet-stream", inline: false });
  assert.deepEqual(serveAs("drawing.svg"), { mime: "application/octet-stream", inline: false });
  assert.deepEqual(serveAs("cv.docx"), { mime: "application/octet-stream", inline: false });
});

test("a name cannot break the header", () => {
  const h = contentDisposition('evil"\r\nX-Bad: 1; a/b.pdf', false);
  assert.ok(!/[\r\n]/.test(h));
  assert.match(h, /^attachment; filename="evil___X-Bad: 1_ a_b\.pdf"; filename\*=UTF-8''/);
  assert.match(contentDisposition("it's.pdf", false), /filename\*=UTF-8''it%27s\.pdf$/);
  assert.match(contentDisposition("Résumé.pdf", true), /^inline; filename="R_sum_\.pdf"; filename\*=UTF-8''R%C3%A9sum%C3%A9\.pdf$/);
});

test("a WhatsApp upload is internal or client, never guessed", () => {
  assert.deepEqual(CHAT_KINDS.map((k) => k.title), ["Internal group updates", "Client group updates"]);
  assert.equal(chatKindOf("internal"), "internal");
  assert.equal(chatKindOf("client"), "client");
  assert.equal(chatKindOf(""), null);
  assert.equal(chatKindOf(null), null);
  assert.equal(chatKindLabel("client"), "Client group");
  assert.equal(chatKindLabel(undefined), "Group not marked");
  assert.equal(TEXT_ONLY_LINE, "WhatsApp exports text only: images and files in the chat do not come through.");
});
