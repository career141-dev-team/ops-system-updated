/**
 * Soft pastel client card colors (1 Jan 2027).
 */
import assert from "node:assert/strict";
import test from "node:test";

import { CLIENT_CARD_COLORS, clientColorFor, normalizeClientCardColor } from "@/lib/clientColors";

test("every client card color uses a light pastel (-50/) surface in light mode", () => {
  assert.ok(CLIENT_CARD_COLORS.length >= 10);
  for (const c of CLIENT_CARD_COLORS) {
    assert.match(c.card, /bg-[a-z]+-50\//, `${c.key} must use a light -50 pastel`);
    assert.ok(c.counterBar.includes("bg-white/"), `${c.key} counter bar must stay crisp`);
  }
});

test("clientColorFor is deterministic per client name and honors explicit overrides", () => {
  const first = clientColorFor("Q Collection (SL)");
  assert.equal(clientColorFor("q collection (sl)").key, first.key);
  assert.equal(clientColorFor("Q Collection (SL)", "mint").key, "mint");
  assert.equal(clientColorFor("Q Collection (SL)", "invalid-color").key, first.key);
  assert.equal(normalizeClientCardColor("SKY"), "sky");
  assert.equal(normalizeClientCardColor("nope"), null);
});
