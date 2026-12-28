import assert from "node:assert/strict";
import test from "node:test";

import { fileSizeWords, filterSubmissions, sharedDay, submissionRows } from "@/lib/setSubmissions";

const cand = (id: string, name: string, decision: string | null) => ({ applicationTaId: id, name, fileId: "f_" + id, decision, decisionReason: decision === "rejected" ? "Not a fit" : null });
const sets = [
  { id: "s1", setNumber: 1, state: "sent", sentAt: 1, candidates: [cand("a", "Test A", "shortlisted"), cand("b", "Test B", "rejected")] },
  { id: "s2", setNumber: 2, state: "ready", sentAt: null, candidates: [cand("c", "Test C", null)] },
  { id: "s3", setNumber: 3, state: "withdrawn", sentAt: null, candidates: [cand("d", "Test D", null)] },
];

test("every CV of a set that was not pulled back is a row, with External only for client-shortlisted candidates", () => {
  const rows = submissionRows(sets);
  assert.deepEqual(rows.map((r) => [r.name, r.status, r.external]), [["Test A", "Shortlisted", true], ["Test B", "Rejected", false], ["Test C", "Shared", false]]);
  assert.equal(rows[1].remarks, "Not a fit");
});

test("the filters narrow the rows", () => {
  const rows = submissionRows(sets);
  assert.equal(filterSubmissions(rows, { kind: "external" }).length, 1);
  assert.equal(filterSubmissions(rows, { kind: "internal" }).length, 2);
  assert.deepEqual(filterSubmissions(rows, { status: "Rejected" }).map((r) => r.name), ["Test B"]);
  assert.deepEqual(filterSubmissions(rows, { fs: "2" }).map((r) => r.name), ["Test C"]);
  assert.deepEqual(filterSubmissions(rows, { q: " test a " }).map((r) => r.name), ["Test A"]);
});

// 17 Dec (owner): the person TA's Director shortlisted is on the Sets & CV Submissions card before any set exists.
const ta = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  candidateId: "cand_" + id,
  candidateName: "Sanduni Fernando",
  candidateEmail: "candidate8@example.test",
  candidatePhone: null,
  candidateTitle: "Finance Manager",
  candidateExperience: 9,
  currentSalary: null,
  expectedSalary: 400000,
  noticePeriodDays: null,
  noticePeriodText: "1 month",
  shortlistedAt: 1_700_000_000_000,
  hasCv: true,
  cvPath: "/integrations/v1/applications/" + id + "/cv",
  ...over,
});

test("a Director-shortlisted person not in a set is an Internal row with no set, and their TA CV opens through our server", () => {
  const rows = submissionRows(sets, [ta("t1")], "pos_1");
  const row = rows.find((r) => r.applicationTaId === "t1")!;
  assert.equal(row.name, "Sanduni Fernando");
  assert.equal(row.setId, null);
  assert.equal(row.setNumber, null);
  assert.equal(row.external, false, "Director approval makes them internal");
  assert.equal(row.fromTa, true);
  assert.equal(row.cvHref, "/api/positions/pos_1/ta-cv/t1");
  assert.equal(row.fileId, null);
  assert.equal(row.notice, "1 month", "the notice as said when no day count was recorded");
  assert.equal(row.expectedRemuneration, "400000");
  assert.equal(row.currentDesignation, "Finance Manager");
  assert.equal(rows.length, 4, "the three set rows stay and one is added");
});

test("the filters treat the set-less rows sensibly", () => {
  const rows = submissionRows(sets, [ta("t1")], "pos_1");
  assert.equal(filterSubmissions(rows, { kind: "internal" }).length, 3, "Internal includes them");
  assert.equal(filterSubmissions(rows, { kind: "external" }).length, 1, "External does not");
  assert.deepEqual(filterSubmissions(rows, { fs: "2" }).map((r) => r.name), ["Test C"], "a set's own tab never lists them");
  assert.deepEqual(filterSubmissions(rows, { q: "sanduni" }).map((r) => r.applicationTaId), ["t1"]);
});

test("somebody already in a set keeps that row and is not listed twice; a withdrawn set does not hide them", () => {
  const inSet = submissionRows(sets, [ta("a")], "pos_1");
  assert.equal(inSet.filter((r) => r.applicationTaId === "a").length, 1);
  assert.equal(inSet.find((r) => r.applicationTaId === "a")!.fromTa, undefined);
  const wasInWithdrawn = submissionRows(sets, [ta("d")], "pos_1");
  assert.equal(wasInWithdrawn.filter((r) => r.applicationTaId === "d").length, 1, "Test D is only in the withdrawn set, so TA's row stands");
  assert.equal(wasInWithdrawn.find((r) => r.applicationTaId === "d")!.fromTa, true);
});

test("no name and no CV in TA show plainly, never blank", () => {
  const row = submissionRows([], [ta("t2", { candidateName: "  ", hasCv: false, cvPath: null, noticePeriodDays: 14 })], "pos_1")[0];
  assert.equal(row.name, "Name not on record");
  assert.equal(row.cvHref, null);
  assert.equal(row.notice, "2 weeks");
});

// 21 Dec (Asma, D1-D5): Date shared on every row, Ops' own remarks, a TA filter, the CV's size.
test("every row has a date shared, sent or not: TA's approval mail, else the day the set was made", () => {
  const rows = submissionRows([
    { id: "s1", setNumber: 1, state: "sent", sentAt: 900, approvedAtMail: 500, createdAt: 400, candidates: [cand("a", "Test A", null)] },
    { id: "s2", setNumber: 2, state: "ready", sentAt: null, createdAt: 700, candidates: [cand("b", "Test B", null)] },
  ], [ta("t1")], "pos_1");
  assert.deepEqual(rows.map((r) => r.sharedAt), [500, 700, 1_700_000_000_000]);
  assert.equal(rows[0].at, 900, "the day it went to the client is kept apart");
});

test("Ops' remarks win over the client's reason, and clearing them brings the reason back", () => {
  const rows = submissionRows([
    { id: "s1", setNumber: 1, state: "sent", sentAt: 1, candidates: [{ ...cand("a", "Test A", "rejected"), remarks: " Keep for future roles " }, { ...cand("b", "Test B", "rejected"), remarks: "  " }] },
  ]);
  assert.deepEqual(rows.map((r) => r.remarks), ["Keep for future roles", "Not a fit"]);
});

test("the TA filter keeps only that TA's rows", () => {
  const rows = submissionRows([
    { id: "s1", setNumber: 1, state: "sent", sentAt: 1, sentByTa: "Sample TA", candidates: [cand("a", "Test A", null), { ...cand("b", "Test B", null), taName: "Sample 2" }] },
  ]);
  assert.deepEqual(filterSubmissions(rows, { ta: "Sample 2" }).map((r) => r.name), ["Test B"]);
  assert.deepEqual(filterSubmissions(rows, { ta: "Sample TA" }).map((r) => r.name), ["Test A"]);
  assert.equal(filterSubmissions(rows, { ta: "" }).length, 2);
});

test("a CV's size and the day are written the way the table shows them", () => {
  assert.equal(fileSizeWords(1_258_291), "1.2 MB");
  assert.equal(fileSizeWords(348_160), "340 KB");
  assert.equal(fileSizeWords(200), "1 KB");
  assert.equal(fileSizeWords(0), "");
  assert.equal(fileSizeWords(undefined), "");
  assert.equal(sharedDay(Date.UTC(2026, 11, 9, 20, 0)), "10 Dec 2026", "Colombo is already on the 10th");
});
