import Link from "next/link";

import { bookHiringInterview, recordHiringResult, updateHiringInterviewStatus } from "@/app/actions";
import Icon from "@/app/Icon";
import { Avatar, ChoiceGroup, PanelField, panelInput, pillPrimary } from "@/app/ui/figma";
import Panel, { PanelSection } from "@/app/ui/Panel";
import { PanelBack, PanelMsg } from "@/app/ui/PanelBack";
import { LAST_ROUND, colomboDateTimeInput, roundOf, type Applicant, type HiringView, type Vacancy } from "@/lib/hiring";
import {
  INTERVIEW_STATUS_LABEL,
  formatInterviewDateTime,
  type HiringFollowUpItem,
  type HiringInterviewRow,
} from "@/lib/hiringInterviews";
import ScheduleInterviewForm, { type BookableApplicantOption } from "./ScheduleInterviewForm";

export default function HiringInterviewsPanels({
  panel,
  view,
  interviewRows,
  selectedRow,
  selectedApplicant,
  selectedVacancy,
  followUps,
  interviewers,
  defaultInterviewAt,
  teamsEnabled,
  teamsStandIn,
  closeHref,
  mayManage,
}: {
  panel: string;
  view: HiringView;
  interviewRows: HiringInterviewRow[];
  selectedRow: HiringInterviewRow | null;
  selectedApplicant: Applicant | null;
  selectedVacancy: Vacancy | null;
  followUps: { due: number; overdue: number; items: HiringFollowUpItem[] };
  interviewers: string[];
  defaultInterviewAt: string;
  teamsEnabled: boolean;
  teamsStandIn: boolean;
  closeHref: string;
  mayManage: boolean;
}) {
  if (panel === "schedule-interview" && mayManage) {
    const options: BookableApplicantOption[] = view.vacancies.flatMap((v) =>
      v.applicants
        .filter((a) => a.stage === "fits" || a.stage === "interview")
        .map((a) => ({
          id: a.id,
          vacancyId: v.id,
          name: a.name,
          vacancyTitle: v.title,
          email: a.email ?? null,
          stageLabel: a.stage === "fits" ? "Ready to book" : `Interview ${roundOf(a)}`,
        })),
    );
    return (
      <Panel
        step
        kicker="Internal Hiring"
        title="Schedule Interview"
        sub="Book an internal interview and add it to the Calendar"
        closeHref={closeHref}
        boxed
      >
        <PanelMsg />
        <ScheduleInterviewForm
          options={options}
          interviewers={interviewers}
          defaultInterviewAt={defaultInterviewAt}
          doneHref={closeHref}
        />
      </Panel>
    );
  }

  if (panel === "reschedule" && mayManage && selectedRow && selectedApplicant && selectedVacancy) {
    const currentVal = selectedRow.interviewAt ? colomboDateTimeInput(selectedRow.interviewAt) : defaultInterviewAt;
    return (
      <Panel
        step
        kicker="Reschedule"
        title={`Reschedule ${selectedRow.name}`}
        sub={`Internal Hiring > ${selectedVacancy.title} > Interview ${selectedRow.round}`}
        closeHref={closeHref}
      >
        <PanelMsg />
        <form action={bookHiringInterview} className="group">
          <input type="hidden" name="vacancyId" value={selectedVacancy.id} />
          <input type="hidden" name="applicantId" value={selectedApplicant.id} />
          <PanelBack id={`hiring-reschedule-${selectedApplicant.id}`} done={closeHref} />
          <PanelSection title="New interview time">
            <PanelField label="Date and time (Colombo)">
              <input type="datetime-local" name="interviewAt" defaultValue={currentVal} required className={panelInput} />
            </PanelField>
            <PanelField label="Interviewer (leadership)">
              {interviewers.length > 0 ? (
                <select name="interviewer" defaultValue={selectedRow.interviewer ?? interviewers[0]} className={panelInput}>
                  {interviewers.map((person) => (
                    <option key={person} value={person}>
                      {person}
                    </option>
                  ))}
                </select>
              ) : (
                <input name="interviewer" defaultValue={selectedRow.interviewer ?? ""} placeholder="Who is interviewing?" className={panelInput} />
              )}
            </PanelField>
            <PanelField label="Place">
              <ChoiceGroup name="place" label="Place" required options={["Office", "Teams"]} value={selectedRow.place === "Teams" ? "Teams" : "Office"} />
            </PanelField>
          </PanelSection>
          <div className="hidden group-has-[input[value=Teams]:checked]:block">
            <PanelSection title="Who gets the Teams link">
              <PanelField label="Candidate name">
                <input name="candidateName" defaultValue={selectedRow.name} className={panelInput} />
              </PanelField>
              <PanelField label="Candidate email">
                <input name="candidateEmail" inputMode="email" defaultValue={selectedRow.email ?? ""} placeholder="None on file: type it here" className={panelInput} />
              </PanelField>
            </PanelSection>
          </div>
          <PanelSection title="What happens next">
            <p className="t-body text-ink-2">
              Updates the interview time on the Calendar and sets status back to Scheduled.
            </p>
            <div>
              <button type="submit" className={pillPrimary}>
                Save new time
              </button>
            </div>
          </PanelSection>
        </form>
      </Panel>
    );
  }

  if (panel === "add-result" && mayManage && selectedRow && selectedApplicant && selectedVacancy) {
    return (
      <Panel
        step
        kicker="Add the result"
        title={`Result for ${selectedRow.name}`}
        sub={`Internal Hiring > ${selectedVacancy.title} > Interview ${selectedRow.round}`}
        closeHref={closeHref}
      >
        <PanelMsg />
        <form action={recordHiringResult}>
          <input type="hidden" name="vacancyId" value={selectedVacancy.id} />
          <input type="hidden" name="applicantId" value={selectedApplicant.id} />
          <input type="hidden" name="round" value={selectedRow.round} />
          <PanelBack id={`hiring-iv-result-${selectedApplicant.id}`} done={closeHref} />
          <PanelSection title="Log it here">
            <PanelField label="Result">
              <ChoiceGroup
                name="result"
                label="Result"
                required
                options={selectedRow.round < LAST_ROUND ? ["Next round", "Pass", "Hold", "Fail"] : ["Pass", "Hold", "Fail"]}
              />
            </PanelField>
            <PanelField label="If fail, the reason">
              <textarea name="reason" className={panelInput + " min-h-[72px]"} placeholder="Required if Fail" />
            </PanelField>
            <PanelField label="Score out of 5">
              <ChoiceGroup name="score" label="Score" options={["1", "2", "3", "4", "5"]} />
            </PanelField>
            <PanelField label="Notes">
              <textarea name="notes" defaultValue={selectedRow.notes ?? ""} className={panelInput + " min-h-[72px]"} placeholder="Key observations from the interview" />
            </PanelField>
          </PanelSection>
          <PanelSection title="What happens next">
            <p className="t-body text-ink-2">
              Pass moves {selectedRow.name} to Shortlisted. Fail closes the applicant with the reason.
            </p>
            <div>
              <button type="submit" className={pillPrimary}>
                Save result
              </button>
            </div>
          </PanelSection>
        </form>
      </Panel>
    );
  }

  if (panel === "details" && selectedRow && selectedApplicant && selectedVacancy) {
    return (
      <Panel
        step
        kicker="Interview details"
        title={selectedRow.name}
        sub={`${selectedVacancy.title} · Interview ${selectedRow.round}`}
        closeHref={closeHref}
      >
        <PanelMsg />
        <PanelSection title="Candidate">
          <div className="flex items-center gap-3">
            <Avatar name={selectedRow.name} size="40" />
            <div className="min-w-0 flex-1">
              <p className="t-body-m">{selectedRow.name}</p>
              <p className="t-small text-ink-3">
                {selectedVacancy.title} · {INTERVIEW_STATUS_LABEL[selectedRow.status]}
              </p>
            </div>
            <Link href={`/hiring/${selectedVacancy.id}`} className="t-label rounded-full border border-rule bg-surface px-3 py-1.5 hover:bg-sunk">
              Open vacancy
            </Link>
          </div>
          <dl className="grid grid-cols-2 gap-3 pt-2 text-[13px]">
            <div>
              <dt className="t-small text-ink-3">Contact</dt>
              <dd className="text-ink">{selectedRow.phone || "—"}</dd>
            </div>
            <div>
              <dt className="t-small text-ink-3">Email</dt>
              <dd className="text-ink">{selectedRow.email || "—"}</dd>
            </div>
            <div>
              <dt className="t-small text-ink-3">Schedule Time</dt>
              <dd className="text-ink">{formatInterviewDateTime(selectedRow.interviewAt)}</dd>
            </div>
            <div>
              <dt className="t-small text-ink-3">Interviewer & Place</dt>
              <dd className="text-ink">
                {[selectedRow.interviewer, selectedRow.place].filter(Boolean).join(" · ") || "—"}
              </dd>
            </div>
          </dl>
          {selectedRow.joinUrl && (
            <div className="pt-2">
              <a href={selectedRow.joinUrl} target="_blank" rel="noreferrer" className="t-label text-brand hover:underline">
                Open Teams meeting link
              </a>
            </div>
          )}
        </PanelSection>
        {mayManage && selectedRow.status !== "withdrawn" && (
          <PanelSection title="Quick status">
            <div className="flex flex-wrap gap-2">
              <form action={updateHiringInterviewStatus}>
                <input type="hidden" name="applicantId" value={selectedRow.id} />
                <input type="hidden" name="vacancyId" value={selectedRow.vacancyId} />
                <input type="hidden" name="status" value="completed" />
                <input type="hidden" name="done" value={closeHref} />
                <button type="submit" className="t-label rounded-full bg-bg-ok px-3.5 py-2 text-success hover:opacity-90">
                  Mark Attended
                </button>
              </form>
              <form action={updateHiringInterviewStatus}>
                <input type="hidden" name="applicantId" value={selectedRow.id} />
                <input type="hidden" name="vacancyId" value={selectedRow.vacancyId} />
                <input type="hidden" name="status" value="not_attended" />
                <input type="hidden" name="done" value={closeHref} />
                <button type="submit" className="t-label rounded-full bg-bg-danger px-3.5 py-2 text-danger hover:opacity-90">
                  Mark Not Attended
                </button>
              </form>
              <form action={updateHiringInterviewStatus}>
                <input type="hidden" name="applicantId" value={selectedRow.id} />
                <input type="hidden" name="vacancyId" value={selectedRow.vacancyId} />
                <input type="hidden" name="status" value="withdrawn" />
                <input type="hidden" name="done" value={closeHref} />
                <button type="submit" className="t-label rounded-full border border-rule bg-surface px-3.5 py-2 text-ink-2 hover:bg-sunk">
                  Mark Withdrawn
                </button>
              </form>
            </div>
          </PanelSection>
        )}
      </Panel>
    );
  }

  if (panel === "outlook-sync") {
    const scheduled = interviewRows.filter((r) => r.status === "scheduled");
    return (
      <Panel
        step
        kicker="Outlook & Teams"
        title="Sync with Outlook"
        sub="Internal hiring interviews and Microsoft Outlook calendar status"
        closeHref={closeHref}
        boxed
      >
        <PanelSection title="Connection">
          <p className="t-body text-ink-2">
            {teamsStandIn
              ? "Running with the local stand-in calendar. On a live server with Microsoft Teams switched on, Teams interviews create and cancel Outlook events automatically."
              : teamsEnabled
                ? "Teams & Outlook calendar sync is switched on. Booking or rescheduling a Teams interview updates the Outlook calendar event automatically."
                : "Teams & Outlook calendar sync is currently switched off in Settings. Turn it on in Settings to sync Teams interviews with Outlook."}
          </p>
        </PanelSection>
        <PanelSection title={`Scheduled interviews (${scheduled.length})`}>
          {scheduled.length === 0 ? (
            <p className="t-small text-ink-3">No scheduled interviews right now.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {scheduled.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 rounded-[12px] border border-rule px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="t-body-m truncate">{r.name}</p>
                    <p className="t-small text-ink-3">
                      {formatInterviewDateTime(r.interviewAt)} · {r.place || "Office"}
                    </p>
                  </div>
                  <span className={"t-label shrink-0 rounded-full px-2.5 py-1 " + (r.graphEventId ? "bg-bg-ok text-success" : "bg-sunk text-ink-2")}>
                    {r.graphEventId ? "Synced" : "Local only"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </PanelSection>
      </Panel>
    );
  }

  if (panel === "followups") {
    return (
      <Panel
        step
        kicker="Internal Hiring"
        title="Follow-ups & Reminders"
        sub={`${followUps.due} due · ${followUps.overdue} overdue`}
        closeHref={closeHref}
        boxed
      >
        <PanelSection title="Action needed">
          {followUps.items.length === 0 ? (
            <p className="t-body text-ink-3">Nothing is waiting on internal hiring right now.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {followUps.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 rounded-[12px] border border-rule px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="t-body-m truncate">{item.name}</p>
                    <p className={"t-small " + (item.overdue ? "text-danger" : "text-ink-3")}>
                      {item.vacancyTitle} · {item.reason}
                    </p>
                  </div>
                  <Link href={`/hiring/${item.vacancyId}`} className="t-label shrink-0 rounded-full border border-rule px-3 py-1.5 hover:bg-sunk">
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </PanelSection>
      </Panel>
    );
  }

  return null;
}
