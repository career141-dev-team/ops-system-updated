/**
 * Internal hiring across vacancies (23 Nov): the board's columns, the table's filters and its paging.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { applicantRows, applicantsToCsv, filterApplicants, filterVacancies, groupApplicantsByVacancy, pageOf, pipelineBoard } from "@/lib/hiringTable";
import { needsBooking, pipelineColumns, problemWithInterviewAttendance, problemWithNextRound, vacancyInterviewRows } from "@/lib/hiring";
import type { Applicant, HiringView, Vacancy } from "@/lib/hiring";

const person = (id: string, stage: Applicant["stage"], since: number, extra: Partial<Applicant> = {}): Applicant => ({ id, name: "Person " + id, source: "Scoop", phone: "077" + id, stage, since, detail: "", ...extra });
const vac = (id: string, title: string, applicants: Applicant[]): Vacancy => ({ id, title, places: 1, filled: 0, postedAt: 0, status: "open", source: "scoop", sourceDetail: "Scoop 1", applicants, checks: [] });

const view: HiringView = {
  vacancies: [
    vac("v1", "Recruiter", [person("1", "new", 5), person("2", "call", 3), person("3", "fits", 4), person("4", "rejected", 9, { cvFileId: "f1" })]),
    vac("v2", "Designer", [person("5", "call", 1), person("6", "interview", 2), person("7", "hired", 8)]),
  ],
  slots: [],
  hiredThisMonth: [],
};

test("everyone is a row, the longest-waiting first, with the vacancy's name", () => {
  const rows = applicantRows(view);
  assert.equal(rows.length, 7);
  assert.deepEqual(rows.slice(0, 3).map((r) => r.id), ["5", "6", "2"]);
  assert.equal(rows.find((r) => r.id === "5")!.vacancy, "Designer");
  assert.equal(rows.find((r) => r.id === "5")!.vacancySource, "Scoop 1");
  assert.equal(rows.find((r) => r.id === "4")!.hasCv, true);
  assert.equal(rows.find((r) => r.id === "1")!.hasCv, false);
});

test("the filters narrow by vacancy, stage and every word, and To call holds the new CVs", () => {
  const rows = applicantRows(view);
  assert.deepEqual(filterApplicants(rows, { vacancyId: "v2" }).map((r) => r.id).sort(), ["5", "6", "7"]);
  assert.deepEqual(filterApplicants(rows, { stage: "call" }).map((r) => r.id).sort(), ["1", "2", "5"]);
  assert.deepEqual(filterApplicants(rows, { q: "designer person 6" }).map((r) => r.id), ["6"]);
  assert.deepEqual(filterApplicants(rows, { q: "0775" }).map((r) => r.id), ["5"]);
  assert.equal(filterApplicants(rows, {}).length, 7);
});

test("a long list is paged, and a page out of range lands on a real one", () => {
  const many = Array.from({ length: 120 }, (_, i) => i);
  assert.deepEqual([pageOf(many, 1).items.length, pageOf(many, 1).pages], [50, 3]);
  assert.equal(pageOf(many, 3).items.length, 20);
  assert.equal(pageOf(many, 99).page, 3);
  assert.equal(pageOf(many, -4).page, 1);
  assert.equal(pageOf([], 1).pages, 1);
});

test("the vacancy pipeline is Call, three interview rounds, Shortlisted and Offered", () => {
  const people = [
    { stage: "new" as const }, { stage: "fits" as const },
    { stage: "interview" as const }, { stage: "interview" as const, interviewRound: 3 },
    { stage: "decision" as const }, { stage: "offered" as const }, { stage: "hired" as const },
  ];
  const cols = pipelineColumns(people);
  assert.deepEqual(cols.map((c) => c.label), ["Call", "Interview 1", "Interview 2", "Interview 3", "Shortlisted", "Offered"]);
  assert.deepEqual(cols.map((c) => c.items.length), [2, 1, 0, 1, 1, 1]);
});

test("the next round: only from interview, never twice from one form, never past the third", () => {
  assert.equal(problemWithNextRound({ stage: "interview" }, 1), null);
  assert.match(problemWithNextRound({ stage: "interview", interviewRound: 2 }, 1) ?? "", /already/);
  assert.match(problemWithNextRound({ stage: "interview", interviewRound: 3 }, 3) ?? "", /last/);
  assert.match(problemWithNextRound({ stage: "call" }, 1) ?? "", /interview round/);
  assert.equal(needsBooking({ stage: "interview", interviewRound: 2 }), true);
  assert.equal(needsBooking({ stage: "interview", interviewRound: 2, draft: { interviewer: "A" } }), false);
  assert.equal(needsBooking({ stage: "interview" }), false, "round 1 is booked on the way in");
});

test("candidates are grouped by vacancy and CSV escapes formulas", () => {
  const rows = applicantRows(view);
  const groups = groupApplicantsByVacancy(rows, view.vacancies);
  assert.deepEqual(groups.map((g) => [g.vacancy.id, g.rows.length]), [["v1", 4], ["v2", 3]]);

  const board = pipelineBoard(rows);
  assert.equal(board.length, 7);
  assert.deepEqual(board.map((c) => c.label), ["New / Sourced", "Screening", "To Call", "Interview", "Shortlisted", "Offer", "Hired"]);

  const csv = applicantsToCsv([{ ...rows[0]!, name: "=HYPERLINK(\"x\")", rank: 4 }]);
  assert.match(csv, /"'=HYPERLINK/);
  assert.match(csv, /,4,/);
});

test("filterVacancies narrows by search, status, owner, and department", () => {
  const vs: Vacancy[] = [
    { ...vac("v1", "Recruiter", []), status: "open", ownerId: "m1", department: "TA" },
    { ...vac("v2", "Marketing", []), status: "on_hold", ownerId: "m2", department: "Marketing" },
  ];
  assert.deepEqual(filterVacancies(vs, { status: "on_hold" }, []).map((v) => v.id), ["v2"]);
  assert.deepEqual(filterVacancies(vs, { department: "TA" }, []).map((v) => v.id), ["v1"]);
  assert.deepEqual(filterVacancies(vs, { q: "asma" }, [{ id: "m1", name: "Asma" }]).map((v) => v.id), ["v1"]);
});

test("vacancyInterviewRows includes current and past interviewed candidates and sorts by schedule time", () => {
  const v: Vacancy = vac("v1", "Recruiter", [
    person("1", "new", 1),
    person("2", "interview", 2, { email: "a@example.test", draft: { interviewAt: 5000, interviewer: "Rushda", place: "Teams" } }),
    person("3", "shortlisted", 3, { email: "b@example.test", draft: { interviewAt: 2000, interviewer: "Rushda", place: "Office" } }),
    person("4", "interview", 4, { interviewStatus: "rescheduled", interviewAttended: "pending", interviewNote: "Moved to Friday" }),
  ]);
  const rows = vacancyInterviewRows(v);
  assert.deepEqual(rows.map((r) => r.id), ["3", "2", "4"]);
  assert.equal(rows[0]!.status, "completed");
  assert.equal(rows[0]!.attended, "yes");
  assert.equal(rows[1]!.status, "scheduled");
  assert.equal(rows[1]!.attended, "pending");
  assert.equal(rows[2]!.note, "Moved to Friday");
});

test("problemWithInterviewAttendance requires reason for rescheduled or withdrawn", () => {
  assert.equal(problemWithInterviewAttendance("scheduled", "pending", ""), null);
  assert.equal(problemWithInterviewAttendance("completed", "yes", ""), null);
  assert.match(problemWithInterviewAttendance("rescheduled", "pending", "") ?? "", /reason/);
  assert.match(problemWithInterviewAttendance("withdrawn", "no", " ") ?? "", /reason/);
  assert.equal(problemWithInterviewAttendance("rescheduled", "pending", "Moved to Tuesday"), null);
  assert.match(problemWithInterviewAttendance("bogus", "yes", "") ?? "", /valid/);
});

test("focus filter matches follow-up due, overdue, and reach-out KPI definitions", () => {
  const rows = applicantRows(view);
  assert.deepEqual(
    filterApplicants(rows, { focus: "reachout" }).map((r) => r.id).sort(),
    ["2", "3", "5"],
  );
  const flagged = rows.map((r) => ({ ...r, isFollowUpDue: r.id === "1", isOverdue: r.id === "2" }));
  assert.deepEqual(filterApplicants(flagged, { focus: "followup" }).map((r) => r.id), ["1"]);
  assert.deepEqual(filterApplicants(flagged, { focus: "overdue" }).map((r) => r.id), ["2"]);
});
