/** The green CAREER141 box a TA-prepared CV carries (16 Dec). Invented people only. */
import assert from "node:assert/strict";
import test from "node:test";

import { findIntlPhone, readCareer141Box, readHandCv } from "@/lib/cvParse";

const BODY = ["Kamal Test Perera", "Senior Accountant", "Email: kamal.test@example.com", "Mobile: +94 77 123 4567", "PROFESSIONAL SUMMARY", "Chartered accountant with twelve years in audit and reporting."];
const BOX = [
  "CAREER141 CANDIDATE",
  "CURRENT DESIGNATION - Senior Accountant",
  "CURRENT COMPANY - Example Holdings PLC",
  "CURRENT SALARY - LKR 450,000 per month plus",
  "fuel allowance and bonus",
  "EXPECTED SALARY - LKR 600,000",
  "NOTICE PERIOD - 30 Days",
  "AGE - 34",
  "NOTE:-",
  "- Open to travel to Colombo",
  "- Prefers hybrid work, two days at",
  "home",
];

test("every line of the box is read, wrapped values joined", () => {
  const got = readCareer141Box([...BODY, ...BOX].join("\n"));
  assert.deepEqual(got?.box, {
    designation: "Senior Accountant",
    company: "Example Holdings PLC",
    currentSalary: "LKR 450,000 per month plus fuel allowance and bonus",
    expectedSalary: "LKR 600,000",
    notice: "30 Days",
    age: "34",
    notes: ["Open to travel to Colombo", "Prefers hybrid work, two days at home"],
  });
});

test("lines left out of the box stay blank, and 'Not disclosed' is an answer", () => {
  const got = readCareer141Box(["CAREER141 CANDIDATE", "EXPECTED SALARY - Not disclosed"].join("\n"));
  assert.equal(got?.box.expectedSalary, "Not disclosed");
  assert.equal(got?.box.currentSalary, "");
  assert.deepEqual(got?.box.notes, []);
});

test("no box, nothing read", () => {
  assert.equal(readCareer141Box(BODY.join("\n")), null);
});

test("the next page, after a blank line, is not part of the box", () => {
  const got = readCareer141Box([...BOX.slice(0, 6), "", "Kamal Test Perera", "Education"].join("\n"));
  assert.equal(got?.box.expectedSalary, "LKR 600,000");
});

test("without a blank line, at most two lines of the CV can join the last value", () => {
  const got = readCareer141Box([...BOX.slice(0, 6), "Kamal Test Perera", "Page two of the CV", "More experience", "Education"].join("\n"));
  assert.equal(got?.box.expectedSalary, "LKR 600,000 Kamal Test Perera Page two of the CV");
  // Bounded at two wrapped lines: the rest of the CV never reaches it.
  assert.ok(!got?.box.expectedSalary.includes("Education"));
});

test("name, email and phone come from the body, details from the box", () => {
  const got = readHandCv([...BODY, ...BOX].join("\n"));
  assert.equal(got.name, "Kamal Test Perera");
  assert.equal(got.email, "kamal.test@example.com");
  assert.equal(got.phone, "077 123 4567");
  assert.equal(got.box?.age, "34");
});

test("a box at the top is not read as the person's name", () => {
  const got = readHandCv([...BOX, "", ...BODY].join("\n"));
  assert.equal(got.name, "Kamal Test Perera");
});

test("a foreign number is kept when there is no local one", () => {
  assert.equal(findIntlPhone("Mobile: +971 (50) 123-4567"), "+971 50 123 4567");
  assert.equal(readHandCv(["Asha Test Rao", "asha@example.com", "Phone: +971 50 123 4567", "Finance manager with ten years of experience."].join("\n")).phone, "+971 50 123 4567");
});

test("a set CV is kept in its position's folder, inside its set's folder", async () => {
  const { setCvKey } = await import("@/lib/files");
  assert.equal(setCvKey({ id: "p_7", title: "Senior Accountant / Finance" }, 2, "Kamal Perera - cv.pdf", 5), "positions/senior-accountant-finance-p_7/set-2/5-Kamal-Perera-cv.pdf");
  assert.equal(setCvKey({ id: "p_7", title: "" }, null, "x.pdf", 5), "positions/position-p_7/no-set/5-x.pdf");
});

test("a re-stamped CV: the newer box is read, the old one under it is not", () => {
  const old = ["CAREER141 CANDIDATE", "EXPECTED SALARY - LKR 500,000", "NOTE:-", "- Old note"];
  const text = [...BODY, ...old, ...BOX].join("\n");
  const got = readCareer141Box(text);
  assert.equal(got?.box.expectedSalary, "LKR 600,000");
  assert.deepEqual(got?.box.notes, ["Open to travel to Colombo", "Prefers hybrid work, two days at home"]);
  assert.equal(readHandCv([...old, ...BOX, "", ...BODY].join("\n")).name, "Kamal Test Perera");
});

test("the box's details land in the set row's own fields, blanks left out", async () => {
  const { boxToSetFields } = await import("@/lib/cvParse");
  assert.deepEqual(boxToSetFields(readCareer141Box(["CAREER141 CANDIDATE", "CURRENT SALARY - LKR 1", "AGE - 30", "NOTE:-", "- a", "- b"].join("\n"))!.box), {
    currentRemuneration: "LKR 1",
    age: "30",
    notes: "a; b",
  });
  assert.deepEqual(boxToSetFields(null), {});
});
