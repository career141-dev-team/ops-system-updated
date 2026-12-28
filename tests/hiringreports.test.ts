import assert from "node:assert/strict";
import test from "node:test";

import { DAY } from "@/lib/calendar";
import type { Applicant, HiringView } from "@/lib/hiring";
import {
  buildHiringReport,
  hiringReportCsv,
  resolveHiringReportPeriod,
} from "@/lib/hiringReports";

const NOW = Date.UTC(2026, 11, 28, 6);
const applicant = (id: string, extra: Partial<Applicant> = {}): Applicant => ({
  id,
  name: "Candidate " + id,
  source: "LinkedIn",
  phone: null,
  stage: "new",
  since: NOW - DAY,
  createdAt: NOW - DAY,
  detail: "",
  ...extra,
});

const view: HiringView = {
  vacancies: [
    {
      id: "v1", title: "Recruitment Consultant", places: 1, filled: 0, postedAt: NOW - 30 * DAY,
      status: "open", checks: [],
      applicants: [
        applicant("a1", { stage: "hired", interviewStatus: "completed", draft: { interviewAt: NOW - 5 * DAY }, since: NOW - 2 * DAY }),
        applicant("a2", { source: "Referral", stage: "offered", draft: { interviewAt: NOW - 4 * DAY } }),
      ],
    },
    {
      id: "v2", title: "Ops Executive", places: 1, filled: 0, postedAt: NOW - 30 * DAY,
      status: "open", checks: [],
      applicants: [
        applicant("a3", { source: "Jobs site", stage: "interview", interviewStatus: "scheduled", draft: { interviewAt: NOW - 3 * DAY } }),
        applicant("a4", { source: "Other source", createdAt: NOW - 100 * DAY, since: NOW - 100 * DAY }),
      ],
    },
  ],
  slots: [],
  hiredThisMonth: [],
};

test("hiring reports calculate period cohort metrics, sources, vacancy progress, and monthly hires", () => {
  const report = buildHiringReport(view, NOW, "3m");

  assert.deepEqual(report.metrics, {
    candidates: 3,
    interviews: 3,
    shortlisted: 2,
    offers: 2,
    hires: 1,
    conversion: 33,
  });
  assert.deepEqual(report.sources.map((source) => [source.label, source.count]), [
    ["LinkedIn", 1],
    ["Referral", 1],
    ["Jobs site", 1],
    ["Others", 0],
  ]);
  assert.deepEqual(report.vacancies.map((vacancy) => vacancy.percentage), [100, 0]);
  assert.deepEqual(report.trend.map((month) => month.label), ["Oct", "Nov", "Dec"]);
  assert.deepEqual(report.trend.map((month) => month.hires), [0, 0, 1]);
});

test("period selection defaults safely and CSV exports formula-safe report rows", () => {
  assert.equal(resolveHiringReportPeriod("6m"), "6m");
  assert.equal(resolveHiringReportPeriod("other"), "3m");
  const dangerous = buildHiringReport({
    ...view,
    vacancies: [{ ...view.vacancies[0], title: "=SUM(A1)" }],
  }, NOW, "3m");
  assert.match(hiringReportCsv(dangerous), /"'=SUM\(A1\)"/);
});
