/**
 * Invented internal-hiring data (19 Nov), used ONLY when OPS_DEV_SIGNIN is "on", so the layout can be
 * checked against the Figma frames while there is no hiring backend. Every name here is made up.
 * Production mode never reads this file.
 */
import { DAY, HOUR } from "@/lib/calendar";
import type { Applicant, HiringView, Vacancy } from "@/lib/hiring";

export function hiringSample(now: number): HiringView {
  const ago = (days: number) => now - days * DAY;
  const a = (id: string, name: string, source: string, stage: Applicant["stage"], since: number, detail: string, extra: Partial<Applicant> = {}): Applicant => ({
    id,
    name,
    source,
    phone: "+94 77 555 01" + String(40 + id.length * 3).slice(0, 2),
    stage,
    since,
    createdAt: Math.min(since, now),
    detail,
    ...extra,
  });
  const checks = ["Expected salary: LKR 90,000 to 110,000", "Can start within 30 days", "Lives near Colombo, reaches the head office daily", "1 year in sales or HR", "English and Sinhala, speaks and writes", "Degree or diploma, any subject"];
  const recruit: Vacancy = {
    id: "vac_recruit",
    title: "Recruitment Consultant",
    places: 2,
    filled: 0,
    postedAt: ago(16),
    status: "open",
    checks,
    freeTimes: [
      { who: "Rushda", round: "first interview", times: [now + 1 * DAY + 4 * HOUR, now + 1 * DAY + 7.5 * HOUR] },
      { who: "Mr Azeem", round: "second interview", times: [now + 5 * DAY + 3 * HOUR] },
    ],
    applicants: [
      a("a1", "Thilini Rathnayake", "LinkedIn", "new", ago(1), "CV came 18 Nov", { tries: 1, targetPosition: "Recruitment / TA" }),
      a("a2", "Chamika Fonseka", "Referral", "new", ago(1), "CV came 18 Nov", { targetPosition: "Operations" }),
      a("a3", "Sachini Peiris", "Jobs site", "call", ago(2), "No answer 17 Nov · try 2 of 3", { tries: 2, targetPosition: "Marketing" }),
      a("a4", "Isuru Madushanka", "Jobs site", "call", ago(4), "CV came 15 Nov"),
      a("a5", "Dilini Abeysekara", "LinkedIn", "fits", ago(2), "Fits · called 17 Nov", { draft: { interviewAt: now + 1 * DAY + 7.5 * HOUR, interviewer: "Rushda", place: "our Colombo office" } }),
      a("a6", "Nuwan Seneviratne", "Referral", "fits", ago(1), "Fits · called 18 Nov"),
      a("a7", "Lakmal Gamage", "Referral", "interview", now + 1 * DAY + 4 * HOUR, "Fri 20 Nov 11:00 with Rushda", {
        email: "lakmal.g@gmail.com",
        interviewStatus: "scheduled",
        draft: { interviewAt: now + 1 * DAY + 4 * HOUR, interviewer: "Rushda", place: "Office" },
      }),
      a("a8", "Buddhika Samarasinghe", "LinkedIn", "interview", now + 1 * DAY + 2 * HOUR, "Second interview Fri 20 Nov · Mr Azeem", {
        email: "buddhika.s@gmail.com",
        interviewStatus: "completed",
        draft: { interviewAt: now + 1 * DAY + 2 * HOUR, interviewer: "Mr Azeem", place: "Teams" },
      }),
      a("a9", "Tharaka Munasinghe", "LinkedIn", "decision", ago(1), "Passed both interviews", {
        draft: { startDate: "Tue 22 Dec", salary: "LKR 160,000 a month", replyBy: "Fri 27 Nov" },
      }),
      a("a10", "Madhavi Ekanayake", "Referral", "decision", ago(5), "On hold since 14 Nov"),
      a("o1", "Adeesha Silva", "LinkedIn", "offered", ago(8), "Offer sent", {
        email: "adeesha.s@gmail.com",
        draft: { salary: "180,000", startDate: "15 Jan 2027" },
      }),
      a("o3", "Mifrah Zareen", "Referral", "hired", ago(6), "Accepted", {
        email: "mifrah.z@gmail.com",
        draft: { salary: "170,000", startDate: "05 Jan 2027" },
      }),
      a("o5", "Dinesh Rajapaksha", "Jobs site", "declined", ago(4), "Declined: Got another offer", {
        email: "dinesh.r@gmail.com",
        rejectedAtStage: "offered",
        rejectReason: "Got another offer",
        draft: { salary: "155,000" },
      }),
    ],
  };
  const ops: Vacancy = {
    id: "vac_ops",
    title: "Ops Executive",
    places: 1,
    filled: 0,
    postedAt: ago(9),
    status: "open",
    checks,
    applicants: [
      a("b1", "Kasun Wijesekara", "Jobs site", "interview", now + 1 * DAY + 5 * HOUR, "Fri 20 Nov 15:00 with Rushda", {
        email: "kasun.w@gmail.com",
        interviewStatus: "scheduled",
        draft: { interviewAt: now + 1 * DAY + 5 * HOUR, interviewer: "Rushda", place: "Office" },
      }),
      a("b2", "Ruwan Perera", "LinkedIn", "new", ago(1), "CV came 18 Nov"),
      a("b3", "Thamashi Perera", "LinkedIn", "interview", now + 2 * DAY + 3 * HOUR, "Not attended", {
        email: "thamashi.p@gmail.com",
        interviewStatus: "not_attended",
        draft: { interviewAt: now + 2 * DAY + 3 * HOUR, interviewer: "Rushda", place: "Office" },
      }),
      a("b4", "Nadeesha Fernando", "Referral", "declined", ago(0), "Withdrawn", {
        email: "nadeesha.f@gmail.com",
        rejectedAtStage: "interview",
        rejectReason: "Withdrawn",
        interviewStatus: "withdrawn",
      }),
      a("o2", "Yasiru Bandara", "LinkedIn", "offered", ago(7), "Negotiation", {
        email: "yasiru.b@gmail.com",
        draft: { salary: "150,000" },
      }),
      a("o4", "Kavindi Jayasinghe", "Jobs site", "hired", ago(9), "Accepted", {
        email: "kavindi.j@gmail.com",
        draft: { salary: "140,000", startDate: "12 Jan 2027" },
      }),
    ],
  };
  const marketing: Vacancy = {
    id: "vac_marketing",
    title: "Marketing Executive",
    places: 1,
    filled: 0,
    postedAt: ago(30),
    status: "on_hold",
    hold: { since: ago(7), who: "Mr Azeem", keptCvs: 4 },
    checks,
    applicants: [],
  };
  return {
    vacancies: [recruit, ops, marketing],
    slots: [
      { at: now + 1 * DAY + 5 * HOUR, name: "Kasun Wijesekara", line: "Ops Executive · with Rushda" },
      { at: now + 2 * DAY + 1 * HOUR, name: "Lakmal Gamage", line: "Recruitment Consultant · with Rushda" },
    ],
    hiredThisMonth: [{ title: "Accounts Assistant", at: ago(15) }],
  };
}
