/** HTML email bodies: shown as laid out, previewed as text (2 Dec). */
import assert from "node:assert/strict";
import test from "node:test";

import { isHtmlMail, mailDocument, mailText } from "@/lib/mailHtml";

// Shortened from a real verification-code email that showed as code in the Inbox.
const CODE_MAIL = `<html><head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8"><style type="text/css">
<!--
.cl-card {border:1px solid #EEEEF0}
-->
</style></head><body style="margin:0px"><span style="color:transparent; display:none; height:0px">Your Ops System verification code</span> <table><tbody><tr><td><p style="font-size:18px">Ops System </p></td></tr></tbody></table><h1 class="h1">Verification code </h1><p>Enter the following verification code when prompted: </p><p><b>422659</b> </p><p>To protect your account, do not share this code. </p><table><tbody><tr><td>&nbsp;</td></tr><tr><td>© 2026 Ops System &amp; friends</td></tr></tbody></table></body></html>`;

test("an HTML email is told apart from a plain one", () => {
  assert.equal(isHtmlMail(CODE_MAIL), true);
  assert.equal(isHtmlMail("Hi Nimali,\nThe CVs look good.\nKasun"), false);
  assert.equal(isHtmlMail("Use a < b in the formula"), false);
});

test("the preview is the text a person reads, without styles, tags or the hidden line", () => {
  const text = mailText(CODE_MAIL);
  assert.equal(
    text,
    "Ops System\nVerification code\nEnter the following verification code when prompted:\n422659\nTo protect your account, do not share this code.\n© 2026 Ops System & friends",
  );
});

test("a plain email is left exactly as it was", () => {
  const plain = "Hi,\n\n  indented line\nThanks";
  assert.equal(mailText(plain), plain);
});

test("the frame's document blocks scripts and opens links in a new tab", () => {
  const doc = mailDocument(CODE_MAIL);
  assert.match(doc, /<head>\s*<meta http-equiv="Content-Security-Policy" content="default-src 'none'/);
  assert.match(doc, /<base target="_blank">/);
  assert.match(mailDocument("<p>hi</p>"), /^<!doctype html><html><head><meta http-equiv="Content-Security-Policy"[\s\S]*<body><p>hi<\/p><\/body>/);
});
