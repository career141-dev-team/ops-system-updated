import Link from "next/link";

import { saveHiringInterviewStatus } from "@/app/actions";
import { Card, EmptyState, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { clockOf, dayWord } from "@/lib/calendarBoard";
import {
  INTERVIEW_ATTENDANCE_LABEL,
  INTERVIEW_STATUS_LABEL,
  type InterviewAttendance,
  type InterviewStatus,
  type VacancyInterviewRow,
} from "@/lib/hiring";
import { panelHref } from "@/lib/panel";

function statusTone(s: InterviewStatus): string {
  if (s === "completed") return "bg-brand-soft text-brand";
  if (s === "rescheduled") return "bg-warn-soft text-warn";
  if (s === "withdrawn" || s === "cancelled" || s === "not_attended") return "bg-danger-soft text-danger";
  return "bg-info-soft text-info";
}

function attendanceTone(a: InterviewAttendance): string {
  if (a === "yes") return "bg-brand-soft text-brand";
  if (a === "no") return "bg-danger-soft text-danger";
  return "bg-sunk text-ink-2";
}

/**
 * Per-vacancy Interviews tab (28 Dec).
 * Exact team-feedback columns: Name, Contact, Email, Schedule time, Status, Attended / Not, Reschedule / Withdrawal.
 */
export default function VacancyInterviewsTab({
  vacancyId,
  rows,
  coming,
  path,
  sp,
  mayManage,
}: {
  vacancyId: string;
  rows: VacancyInterviewRow[];
  coming: { at: number; name: string; line: string }[];
  path: string;
  sp: Record<string, string | string[] | undefined>;
  mayManage: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      {coming.length > 0 && (
        <section className="flex flex-col gap-2.5 rounded-[22px] bg-surface p-5 shadow-card-plain border border-rule">
          <p className="t-micro text-ink-3">UPCOMING ON THIS VACANCY</p>
          <div className="grid grid-cols-1 gap-2.5 pg-lg:grid-cols-2 pg-xl:grid-cols-3">
            {coming.map((s) => (
              <div key={s.at + s.name} className="flex items-start gap-3 rounded-[12px] bg-info-soft px-3 py-2.5">
                <span className="w-[3px] self-stretch rounded-sm bg-info" />
                <span className="t-small w-[92px] shrink-0 text-info">
                  {dayWord(s.at)} {clockOf(s.at)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="t-body-m truncate">{s.name}</span>
                  <span className="t-small truncate text-ink-3">{s.line}</span>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {rows.length === 0 ? (
        <Card>
          <EmptyState icon="calendar" title="No interviews scheduled yet">
            Call a candidate and mark them Scheduled, or drag them into Interview 1 on the Pipeline tab to book a slot.
          </EmptyState>
        </Card>
      ) : (
        <Card className="!p-0 overflow-hidden">
          <div className="overflow-x-auto px-3 py-2">
            <table className="w-full min-w-[1120px] border-collapse text-left">
              <thead>
                <tr className="border-b border-rule">
                  {[
                    "Name",
                    "Contact",
                    "Email",
                    "Schedule time",
                    "Status",
                    "Round 1",
                    "Round 2",
                    "Round 3",
                    "Reschedule / Withdrawal",
                    "Actions",
                  ].map((h) => (
                    <th key={h} className="t-micro whitespace-nowrap px-3 py-2.5 font-medium text-ink-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {rows.map((r) => (
                  <tr key={r.id} className="align-top hover:bg-sunk/60">
                    <td className="whitespace-nowrap px-3 py-3">
                      <Link href={panelHref(path, sp, "details", r.id)} scroll={false} className="t-body-m hover:text-brand hover:underline">
                        {r.name}
                      </Link>
                      <p className="t-micro text-ink-3">Round {r.round}</p>
                    </td>
                    <td className="t-small whitespace-nowrap px-3 py-3 text-ink-2">{r.phone || "—"}</td>
                    <td className="t-small whitespace-nowrap px-3 py-3 text-ink-2">{r.email || "—"}</td>
                    <td className="t-small whitespace-nowrap px-3 py-3 text-ink-2">
                      {r.interviewAt ? (
                        <div>
                          <p className="font-medium text-ink">
                            {dayWord(r.interviewAt)} · {clockOf(r.interviewAt)}
                          </p>
                          {(r.interviewer || r.place) && (
                            <p className="t-micro text-ink-3">{[r.interviewer, r.place].filter(Boolean).join(" · ")}</p>
                          )}
                        </div>
                      ) : (
                        "Not booked"
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      {r.stage === "interview" && !r.interviewAt ? (
                        <span className="t-label inline-flex rounded-full bg-warn-soft px-2.5 py-0.5 text-warn">
                          Book Round {r.round}
                        </span>
                      ) : (
                        <span className={"t-label inline-flex rounded-full px-2.5 py-0.5 " + statusTone(r.status)}>
                          {INTERVIEW_STATUS_LABEL[r.status]}
                        </span>
                      )}
                    </td>
                    {([1, 2, 3] as const).map((rd) => {
                      const val = r.roundAttendance[rd];
                      return (
                        <td key={rd} className="whitespace-nowrap px-3 py-3">
                          {val ? (
                            <span className={"t-label inline-flex rounded-full px-2.5 py-0.5 " + attendanceTone(val)}>
                              {INTERVIEW_ATTENDANCE_LABEL[val]}
                            </span>
                          ) : (
                            <span className="t-small text-ink-3">—</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="t-small max-w-[240px] px-3 py-3 text-ink-2">
                      {r.note ? r.note : <span className="text-ink-3">—</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {mayManage && (
                          <Link
                            href={panelHref(path, sp, "book-interview", r.id)}
                            scroll={false}
                            className={
                              r.stage === "interview" && !r.interviewAt
                                ? "t-micro rounded-full bg-brand px-2.5 py-1 text-white hover:bg-brand-strong"
                                : "t-micro rounded-full border border-rule bg-surface px-2.5 py-1 text-ink hover:bg-sunk"
                            }
                          >
                            {r.stage === "interview" && !r.interviewAt ? `Book interview ${r.round}` : "Book / Move"}
                          </Link>
                        )}
                        {r.stage === "interview" && mayManage && (
                          <Link href={panelHref(path, sp, "add-result", r.id)} scroll={false} className="t-micro rounded-full bg-ink px-2.5 py-1 text-ink-inverse hover:opacity-90">
                            Result
                          </Link>
                        )}
                        {mayManage && (
                          <details className="relative">
                            <summary className="t-micro cursor-pointer list-none rounded-full border border-rule bg-surface px-2.5 py-1 text-ink hover:bg-sunk [&::-webkit-details-marker]:hidden">
                              Update
                            </summary>
                            <form
                              action={saveHiringInterviewStatus}
                              className="absolute right-0 z-20 mt-1 flex w-[260px] flex-col gap-2.5 rounded-[16px] border border-rule bg-surface p-3.5 shadow-float"
                            >
                              <input type="hidden" name="vacancyId" value={vacancyId} />
                              <input type="hidden" name="applicantId" value={r.id} />
                              <input type="hidden" name="back" value={`${path}?view=interviews`} />
                              <label className="flex flex-col gap-1">
                                <span className="t-micro text-ink-3">Status</span>
                                <select name="interviewStatus" defaultValue={r.status} className="rounded-[10px] border border-rule bg-surface px-2.5 py-1.5 text-[13px]">
                                  <option value="scheduled">Scheduled</option>
                                  <option value="completed">Completed</option>
                                  <option value="rescheduled">Rescheduled</option>
                                  <option value="withdrawn">Withdrawn</option>
                                  <option value="cancelled">Cancelled</option>
                                </select>
                              </label>
                              <label className="flex flex-col gap-1">
                                <span className="t-micro text-ink-3">Attended</span>
                                <select name="interviewAttended" defaultValue={r.attended} className="rounded-[10px] border border-rule bg-surface px-2.5 py-1.5 text-[13px]">
                                  <option value="pending">Pending</option>
                                  <option value="yes">Attended</option>
                                  <option value="no">Not attended</option>
                                </select>
                              </label>
                              <label className="flex flex-col gap-1">
                                <span className="t-micro text-ink-3">Reschedule / Withdrawal note</span>
                                <textarea
                                  name="interviewNote"
                                  rows={2}
                                  defaultValue={r.note ?? ""}
                                  placeholder="Required if rescheduled or withdrawn"
                                  className="rounded-[10px] border border-rule bg-surface px-2.5 py-1.5 text-[13px]"
                                />
                              </label>
                              <div className="flex items-center gap-2">
                                <button type="submit" className={pillPrimary + " !px-3 !py-1.5 !text-[12px]"}>
                                  Save
                                </button>
                                <span className={pillSecondary + " hidden"}>Cancel</span>
                              </div>
                            </form>
                          </details>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
