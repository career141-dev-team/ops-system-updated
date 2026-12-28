import Link from "next/link";

import { updateHiringInterviewStatus } from "@/app/actions";
import Icon from "@/app/Icon";
import { Card, EmptyState } from "@/app/ui/figma";
import {
  INTERVIEW_STATUS_LABEL,
  formatInterviewDateTime,
  type HiringInterviewRow,
  type HiringInterviewStatus,
} from "@/lib/hiringInterviews";
import { panelHref } from "@/lib/panel";
import InterviewFilterBar from "./InterviewFilterBar";

const STATUS_BADGE: Record<HiringInterviewStatus, string> = {
  scheduled: "bg-info-soft text-info",
  completed: "bg-bg-ok text-success",
  not_attended: "bg-bg-danger text-danger",
  withdrawn: "bg-sunk text-ink-2",
};

function AttendanceCell({ attended }: { attended: HiringInterviewRow["attended"] }) {
  if (attended === "attended") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink">
        <span className="inline-flex size-4 items-center justify-center rounded-full bg-bg-ok text-success">
          <Icon name="check" size={11} />
        </span>
        Attended
      </span>
    );
  }
  if (attended === "not_attended") {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink">
        <span className="inline-flex size-4 items-center justify-center rounded-full bg-bg-danger text-danger">
          <Icon name="x" size={11} />
        </span>
        Not Attended
      </span>
    );
  }
  return <span className="text-ink-3">—</span>;
}

export default function InterviewsTab({
  rows,
  vacancies,
  filters,
  sp,
  mayManage,
}: {
  rows: HiringInterviewRow[];
  vacancies: { id: string; title: string }[];
  filters: { q: string; date: string; vacancyId: string; status: string };
  sp: Record<string, string | string[] | undefined>;
  mayManage: boolean;
}) {
  const basePath = "/hiring";
  const doneBack = `/hiring?view=interviews${filters.date ? `&date=${encodeURIComponent(filters.date)}` : ""}${filters.vacancyId ? `&vacancy=${encodeURIComponent(filters.vacancyId)}` : ""}${filters.status ? `&status=${encodeURIComponent(filters.status)}` : ""}${filters.q ? `&q=${encodeURIComponent(filters.q)}` : ""}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <InterviewFilterBar
          q={filters.q}
          date={filters.date}
          vacancyId={filters.vacancyId}
          status={filters.status}
          vacancies={vacancies}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          {mayManage && (
            <Link
              href={panelHref(basePath, sp, "schedule-interview")}
              scroll={false}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-medium text-ink-inverse transition-colors hover:bg-brand-strong"
            >
              <Icon name="plus" size={15} />
              Schedule Interview
            </Link>
          )}
          <Link
            href={panelHref(basePath, sp, "outlook-sync")}
            scroll={false}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-rule bg-surface px-4 text-[13px] font-medium text-ink transition-colors hover:bg-sunk"
          >
            <Icon name="calendar" size={15} className="text-info" />
            Sync with Outlook
          </Link>
        </div>
      </div>

      <Card className="!p-0 overflow-visible">
        {rows.length === 0 ? (
          <div className="p-6">
            <EmptyState icon="calendar" title="No interviews match these filters">
              Try switching the Date filter to All, clearing the search, or click &ldquo;Schedule Interview&rdquo; to book one.
            </EmptyState>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-rule bg-sunk/60 text-[12px] font-medium text-ink-2">
                  <th scope="col" className="py-3 pl-5 pr-3 w-12">No.</th>
                  <th scope="col" className="px-3 py-3">Name</th>
                  <th scope="col" className="px-3 py-3">Contact</th>
                  <th scope="col" className="px-3 py-3">Email</th>
                  <th scope="col" className="px-3 py-3">Schedule Time</th>
                  <th scope="col" className="px-3 py-3">Status</th>
                  <th scope="col" className="px-3 py-3">Attended</th>
                  <th scope="col" className="py-3 pl-3 pr-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule text-[13px]">
                {rows.map((row, idx) => {
                  const isReschedule = row.status === "scheduled" || row.status === "not_attended";
                  return (
                    <tr key={row.id} className="transition-colors hover:bg-sunk/40">
                      <td className="py-3.5 pl-5 pr-3 text-ink-2">{idx + 1}</td>
                      <td className="px-3 py-3.5">
                        <Link
                          href={panelHref(basePath, sp, "details", row.id)}
                          scroll={false}
                          className="font-medium text-ink hover:underline"
                        >
                          {row.name}
                        </Link>
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap text-ink-2">
                        {row.phone ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Icon name="phone" size={13} className="text-ink-3" />
                            {row.phone}
                          </span>
                        ) : (
                          <span className="text-ink-3">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-ink-2">
                        {row.email || <span className="text-ink-3">—</span>}
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap text-ink">
                        {formatInterviewDateTime(row.interviewAt)}
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <span
                          className={
                            "inline-flex items-center rounded-full px-3 py-1 text-[12px] font-medium " +
                            STATUS_BADGE[row.status]
                          }
                        >
                          {INTERVIEW_STATUS_LABEL[row.status]}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <AttendanceCell attended={row.attended} />
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <details className="relative inline-block text-left">
                            <summary className="inline-flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-full border border-rule bg-surface px-3 text-[12px] font-medium text-ink hover:bg-sunk [&::-webkit-details-marker]:hidden">
                              {isReschedule ? "Reschedule" : "View"}
                              <Icon name="chevron-down" size={13} className="text-ink-3" />
                            </summary>
                            <div className="absolute right-0 z-30 mt-1 flex w-44 flex-col rounded-[14px] border border-rule bg-surface p-1 shadow-float">
                              {isReschedule && mayManage ? (
                                <>
                                  <Link
                                    href={panelHref(basePath, sp, "reschedule", row.id)}
                                    scroll={false}
                                    className="t-small rounded-[10px] px-3 py-2 text-left hover:bg-sunk"
                                  >
                                    Reschedule time
                                  </Link>
                                  <form action={updateHiringInterviewStatus}>
                                    <input type="hidden" name="applicantId" value={row.id} />
                                    <input type="hidden" name="vacancyId" value={row.vacancyId} />
                                    <input type="hidden" name="status" value="completed" />
                                    <input type="hidden" name="done" value={doneBack} />
                                    <button type="submit" className="t-small w-full rounded-[10px] px-3 py-2 text-left text-success hover:bg-sunk">
                                      Mark Attended
                                    </button>
                                  </form>
                                  <form action={updateHiringInterviewStatus}>
                                    <input type="hidden" name="applicantId" value={row.id} />
                                    <input type="hidden" name="vacancyId" value={row.vacancyId} />
                                    <input type="hidden" name="status" value="not_attended" />
                                    <input type="hidden" name="done" value={doneBack} />
                                    <button type="submit" className="t-small w-full rounded-[10px] px-3 py-2 text-left text-danger hover:bg-sunk">
                                      Mark Not Attended
                                    </button>
                                  </form>
                                </>
                              ) : (
                                <>
                                  <Link
                                    href={panelHref(basePath, sp, "details", row.id)}
                                    scroll={false}
                                    className="t-small rounded-[10px] px-3 py-2 text-left hover:bg-sunk"
                                  >
                                    View details
                                  </Link>
                                  {row.stage === "interview" && mayManage && (
                                    <Link
                                      href={panelHref(basePath, sp, "add-result", row.id)}
                                      scroll={false}
                                      className="t-small rounded-[10px] px-3 py-2 text-left hover:bg-sunk"
                                    >
                                      Add interview result
                                    </Link>
                                  )}
                                  <Link
                                    href={`/hiring/${row.vacancyId}`}
                                    className="t-small rounded-[10px] px-3 py-2 text-left hover:bg-sunk"
                                  >
                                    Open vacancy
                                  </Link>
                                </>
                              )}
                            </div>
                          </details>

                          <details className="relative inline-block text-left">
                            <summary
                              aria-label={`More actions for ${row.name}`}
                              className="inline-flex size-8 cursor-pointer list-none items-center justify-center rounded-full text-ink-3 hover:bg-sunk [&::-webkit-details-marker]:hidden"
                            >
                              <Icon name="more" size={16} />
                            </summary>
                            <div className="absolute right-0 z-30 mt-1 flex w-44 flex-col rounded-[14px] border border-rule bg-surface p-1 shadow-float">
                              <Link
                                href={panelHref(basePath, sp, "details", row.id)}
                                scroll={false}
                                className="t-small rounded-[10px] px-3 py-2 text-left hover:bg-sunk"
                              >
                                Details
                              </Link>
                              {mayManage && row.stage === "interview" && (
                                <Link
                                  href={panelHref(basePath, sp, "add-result", row.id)}
                                  scroll={false}
                                  className="t-small rounded-[10px] px-3 py-2 text-left hover:bg-sunk"
                                >
                                  Add result
                                </Link>
                              )}
                              {mayManage && row.status !== "withdrawn" && (
                                <form action={updateHiringInterviewStatus}>
                                  <input type="hidden" name="applicantId" value={row.id} />
                                  <input type="hidden" name="vacancyId" value={row.vacancyId} />
                                  <input type="hidden" name="status" value="withdrawn" />
                                  <input type="hidden" name="done" value={doneBack} />
                                  <button type="submit" className="t-small w-full rounded-[10px] px-3 py-2 text-left text-danger hover:bg-sunk">
                                    Mark Withdrawn
                                  </button>
                                </form>
                              )}
                              <Link
                                href={`/hiring/${row.vacancyId}`}
                                className="t-small rounded-[10px] px-3 py-2 text-left hover:bg-sunk"
                              >
                                Open vacancy
                              </Link>
                            </div>
                          </details>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
