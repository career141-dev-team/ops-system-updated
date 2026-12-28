import assert from "node:assert/strict";
import test from "node:test";

import { DAY, HOUR } from "@/lib/calendar";
import { hiringSample } from "@/lib/hiringSample";
import {
  HIRING_TABS,
  deriveInterviewStatus,
  filterHiringInterviews,
  formatInterviewDateTime,
  hiringFollowUps,
  hiringInterviewRows,
  problemWithInterviewStatusUpdate,
  resolveHiringTab,
} from "@/lib/hiringInterviews";

// Monday 28 Dec 2026, 09:00 Colombo (03:30 UTC)
const now = Date.UTC(2026, 11, 28, 3, 30);

test("HIRING_TABS has all 8 subtabs and resolveHiringTab preserves legacy views", () => {
  assert.equal(HIRING_TABS.length, 8);
  assert.deepEqual(
    HIRING_TABS.map((t) => t.label),
    ["Overview", "Vacancies", "Candidates", "Pipeline", "Interviews", "Offers & Hires", "Sourcing", "Reports"],
  );
  assert.equal(resolveHiringTab(undefined), "vacancies");
  assert.equal(resolveHiringTab("table"), "candidates");
  assert.equal(resolveHiringTab("scoops"), "sourcing");
  assert.equal(resolveHiringTab("interviews"), "interviews");
  assert.equal(resolveHiringTab("unknown"), "vacancies");
});

test("hiringInterviewRows derives statuses, attendance, and sorts scheduled before withdrawn", () => {
  const view = hiringSample(now);
  const rows = hiringInterviewRows(view);
  assert.equal(rows.length, 5);

  const buddhika = rows.find((r) => r.name === "Buddhika Samarasinghe")!;
  assert.equal(buddhika.status, "completed");
  assert.equal(buddhika.attended, "attended");

  const thamashi = rows.find((r) => r.name === "Thamashi Perera")!;
  assert.equal(thamashi.status, "not_attended");
  assert.equal(thamashi.attended, "not_attended");

  const lakmal = rows.find((r) => r.name === "Lakmal Gamage")!;
  assert.equal(lakmal.status, "scheduled");
  assert.equal(lakmal.attended, null);

  const nadeesha = rows.find((r) => r.name === "Nadeesha Fernando")!;
  assert.equal(nadeesha.status, "withdrawn");
  assert.equal(nadeesha.attended, null);
  assert.equal(nadeesha.interviewAt, null);
  assert.equal(rows.at(-1)?.id, nadeesha.id);
});

test("deriveInterviewStatus falls back cleanly for legacy applicants without interviewStatus", () => {
  assert.equal(
    deriveInterviewStatus({ id: "1", name: "A", source: "X", phone: null, stage: "interview", since: now, detail: "" }),
    "scheduled",
  );
  assert.equal(
    deriveInterviewStatus({
      id: "2",
      name: "B",
      source: "X",
      phone: null,
      stage: "shortlisted",
      since: now,
      detail: "",
      draft: { interviewAt: now + DAY },
    }),
    "completed",
  );
  assert.equal(
    deriveInterviewStatus({
      id: "3",
      name: "C",
      source: "X",
      phone: null,
      stage: "declined",
      since: now,
      detail: "",
      rejectedAtStage: "interview",
      rejectReason: "Withdrawn by candidate",
    }),
    "withdrawn",
  );
  assert.equal(
    deriveInterviewStatus({ id: "4", name: "D", source: "X", phone: null, stage: "new", since: now, detail: "" }),
    null,
  );
});

test("filterHiringInterviews filters by search, date window, vacancy, and status", () => {
  const view = hiringSample(now);
  const rows = hiringInterviewRows(view);

  assert.equal(filterHiringInterviews(rows, { date: "this_week" }, now).length, 5);
  assert.equal(filterHiringInterviews(rows, { status: "not_attended", date: "all" }, now).length, 1);
  assert.equal(filterHiringInterviews(rows, { vacancyId: "vac_ops", date: "all" }, now).length, 3);
  assert.equal(filterHiringInterviews(rows, { q: "buddhika", date: "all" }, now).length, 1);
  assert.equal(filterHiringInterviews(rows, { q: "thamashi", date: "today" }, now).length, 0);
  assert.equal(filterHiringInterviews(rows, { date: "this_week" }, now + 10 * DAY).length, 0);
});

test("formatInterviewDateTime formats Colombo timestamps cleanly", () => {
  // 29 Dec 2026, 10:00 AM Colombo = 04:30 UTC
  const ts = Date.UTC(2026, 11, 29, 4, 30);
  assert.equal(formatInterviewDateTime(ts), "29 Dec 2026, 10:00 AM");
  assert.equal(formatInterviewDateTime(null), "—");
});

test("hiringFollowUps counts due and overdue items across open vacancies", () => {
  const view = hiringSample(now);
  const f = hiringFollowUps(view, now);
  assert.ok(f.due > 0);
  assert.ok(f.overdue > 0);
  assert.equal(problemWithInterviewStatusUpdate("completed"), null);
  assert.ok(problemWithInterviewStatusUpdate("bogus") !== null);
});
