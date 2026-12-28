/**
 * Internal Hiring Overview & Rank 1-5 validation tests (28 Dec).
 */
import assert from "node:assert/strict";
import test from "node:test";

import { DAY } from "@/lib/calendar";
import { problemWithAge, problemWithApplicantDetails, problemWithRank, type Applicant, type HiringView, type Vacancy } from "@/lib/hiring";
import { activeVacancyRows, isFollowUpDue, isOverdue, overviewFunnel, overviewKpis, todaysFocus, vacancyMetrics } from "@/lib/hiringOverview";

const NOW = Date.parse("2026-12-28T06:00:00Z");

const person = (id: string, stage: Applicant["stage"], since: number, extra: Partial<Applicant> = {}): Applicant => ({
  id,
  name: "Person " + id,
  source: "LinkedIn",
  phone: "07755501" + id,
  stage,
  since,
  detail: "",
  ...extra,
});

const vac = (id: string, title: string, status: Vacancy["status"], applicants: Applicant[], extra: Partial<Vacancy> = {}): Vacancy => ({
  id,
  title,
  places: 1,
  filled: 0,
  postedAt: NOW - 10 * DAY,
  status,
  checks: [],
  applicants,
  ...extra,
});

const view: HiringView = {
  vacancies: [
    vac(
      "v1",
      "Recruitment Consultant",
      "open",
      [
        person("1", "new", NOW - 3 * DAY),
        person("2", "call", NOW - 1 * DAY, { tries: 1 }),
        person("3", "fits", NOW - 1 * DAY),
        person("4", "interview", NOW - 1 * DAY),
        person("5", "shortlisted", NOW - 1 * DAY),
        person("6", "offered", NOW - 1 * DAY),
        person("7", "hired", NOW - 1 * DAY),
      ],
      { ownerId: "m1", department: "TA" },
    ),
    vac("v2", "Marketing Executive", "on_hold", [person("8", "call", NOW - 5 * DAY, { followUpAt: NOW + 2 * DAY })], { ownerId: "m2", department: "Marketing" }),
  ],
  slots: [],
  hiredThisMonth: [{ title: "Recruitment Consultant", at: NOW - 1 * DAY }],
};

test("rank validation enforces whole numbers 1 to 5 or empty", () => {
  assert.deepEqual(problemWithRank(""), { value: null, error: null });
  assert.deepEqual(problemWithRank("  "), { value: null, error: null });
  for (const r of ["1", "2", "3", "4", "5"]) {
    assert.deepEqual(problemWithRank(r), { value: Number(r), error: null });
  }
  for (const bad of ["0", "6", "-1", "A", "B+", "2.5", "10"]) {
    assert.ok(problemWithRank(bad).error, `expected error for rank ${bad}`);
  }
});

test("age and applicant details validation", () => {
  assert.deepEqual(problemWithAge(""), { value: null, error: null });
  assert.deepEqual(problemWithAge("27"), { value: 27, error: null });
  assert.ok(problemWithAge("15").error);
  assert.ok(problemWithAge("81").error);
  assert.ok(problemWithAge("abc").error);
  assert.equal(problemWithApplicantDetails({ email: "", nic: "", phone: "", laptop: "", rank: "4", age: "26", workMode: "Hybrid" }), null);
  assert.match(problemWithApplicantDetails({ email: "", nic: "", phone: "", laptop: "", rank: "A" }) ?? "", /between 1 and 5/);
  assert.match(problemWithApplicantDetails({ email: "", nic: "", phone: "", laptop: "", workMode: "Moon" }) ?? "", /Work mode/);
});

test("follow-up due and overdue respect explicit followUpAt and fallback age", () => {
  assert.equal(isFollowUpDue({ stage: "new", since: NOW - 3 * DAY }, NOW), true);
  assert.equal(isOverdue({ stage: "new", since: NOW - 3 * DAY }, NOW), true);
  assert.equal(isFollowUpDue({ stage: "call", since: NOW - 5 * DAY, followUpAt: NOW + 2 * DAY }, NOW), false);
  assert.equal(isOverdue({ stage: "call", since: NOW - 5 * DAY, followUpAt: NOW + 2 * DAY }, NOW), false);
  assert.equal(isFollowUpDue({ stage: "hired", since: NOW - 10 * DAY }, NOW), false);
});

test("overview KPIs, funnel, active vacancy rows, and today's focus", () => {
  const k = overviewKpis(view, NOW);
  assert.equal(k.openVacancies, 1);
  assert.equal(k.totalCandidates, 8);
  assert.equal(k.hiresThisYear, 1);
  assert.equal(k.overdue, 1);

  const f = overviewFunnel(view);
  assert.deepEqual(
    f.map((x) => [x.label, x.count]),
    [
      ["Sourced", 8],
      ["Screening", 7],
      ["Interview", 4],
      ["Shortlisted", 3],
      ["Offer", 2],
      ["Hired", 1],
    ],
  );

  const rows = activeVacancyRows(view, [
    { id: "m1", name: "Asma" },
    { id: "m2", name: "Jesmeen" },
  ]);
  assert.equal(rows[0]!.ownerName, "Asma");
  assert.equal(rows[1]!.nextAction, "On hold");

  const m = vacancyMetrics(view.vacancies[0]!);
  assert.equal(m.applicants, 7);
  assert.equal(m.hired, 1);

  const focus = todaysFocus(view, NOW);
  assert.ok(focus.length >= 2);
});
