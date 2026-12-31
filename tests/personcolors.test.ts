/**
 * Per-person signature colors for Ops team identification (31 Dec 2026).
 */
import assert from "node:assert/strict";
import test from "node:test";

import { personColorFor } from "@/lib/personColors";

test("each named Ops team member gets their assigned signature color", () => {
  assert.equal(personColorFor("Rakshana").key, "purple");
  assert.equal(personColorFor("Rakshana Perera").key, "purple");
  assert.equal(personColorFor("Haifa").key, "pink");
  assert.equal(personColorFor("Jesmeen").key, "blue");
  assert.equal(personColorFor("Muneeba").key, "magenta");
  assert.equal(personColorFor("Asma").key, "turquoise");
});

test("other team members get deterministic distinct fallback colors", () => {
  const named = new Set(["purple", "pink", "blue", "magenta", "turquoise"]);
  const other = personColorFor("Nimal Fernando");
  assert.equal(named.has(other.key), false);
  assert.equal(personColorFor("Nimal Fernando").key, other.key);
  assert.ok(other.badge.length > 0 && other.dot.length > 0 && other.solid.length > 0);
});

test("explicit assigned color overrides defaults and invalid values fall back cleanly", () => {
  assert.equal(personColorFor("Nimal Fernando", "purple").key, "purple");
  assert.equal(personColorFor("Asma", "pink").key, "pink");
  assert.equal(personColorFor("Asma", "not-a-color").key, "turquoise");
});
