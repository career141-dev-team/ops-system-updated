"use client";

import { useState } from "react";
import { bookHiringInterview } from "@/app/actions";
import { ChoiceGroup, PanelField, panelInput, pillPrimary } from "@/app/ui/figma";
import { PanelSection } from "@/app/ui/Panel";
import { PanelBack } from "@/app/ui/PanelBack";

export interface BookableApplicantOption {
  id: string;
  vacancyId: string;
  name: string;
  vacancyTitle: string;
  email: string | null;
  stageLabel: string;
}

export default function ScheduleInterviewForm({
  options,
  interviewers,
  defaultInterviewAt,
  doneHref,
}: {
  options: BookableApplicantOption[];
  interviewers: string[];
  defaultInterviewAt: string;
  doneHref: string;
}) {
  const [selectedId, setSelectedId] = useState(options[0]?.id ?? "");
  const chosen = options.find((o) => o.id === selectedId) ?? options[0];

  if (options.length === 0) {
    return (
      <PanelSection title="No candidates ready">
        <p className="t-body text-ink-2">
          Log a candidate&apos;s screening call as Scheduled / Fits first, and they will appear here ready to book.
        </p>
      </PanelSection>
    );
  }

  return (
    <form action={bookHiringInterview} className="group">
      <input type="hidden" name="vacancyId" value={chosen?.vacancyId ?? ""} />
      <PanelBack id="hiring-schedule-interview" done={doneHref} />
      <PanelSection title="Candidate & time">
        <PanelField label="Candidate">
          <select
            name="applicantId"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            required
            className={panelInput}
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} — {o.vacancyTitle} ({o.stageLabel})
              </option>
            ))}
          </select>
        </PanelField>
        <PanelField label="Date and time (Colombo)">
          <input type="datetime-local" name="interviewAt" defaultValue={defaultInterviewAt} required className={panelInput} />
        </PanelField>
        <PanelField label="Interviewer (leadership)">
          {interviewers.length > 0 ? (
            <select name="interviewer" defaultValue={interviewers[0]} className={panelInput}>
              {interviewers.map((person) => (
                <option key={person} value={person}>
                  {person}
                </option>
              ))}
            </select>
          ) : (
            <input name="interviewer" defaultValue="" placeholder="Who is interviewing?" className={panelInput} />
          )}
        </PanelField>
        <PanelField label="Place">
          <ChoiceGroup name="place" label="Place" required options={["Office", "Teams"]} value="Office" />
        </PanelField>
      </PanelSection>
      <div className="hidden group-has-[input[value=Teams]:checked]:block">
        <PanelSection title="Who gets the Teams link">
          <PanelField label="Candidate name">
            <input name="candidateName" defaultValue={chosen?.name ?? ""} key={chosen?.id + "-name"} className={panelInput} />
          </PanelField>
          <PanelField label="Candidate email">
            <input
              name="candidateEmail"
              inputMode="email"
              defaultValue={chosen?.email ?? ""}
              key={chosen?.id + "-email"}
              placeholder="None on file: type it here"
              className={panelInput}
            />
          </PanelField>
          <p className="t-small text-ink-3">
            Booking with Teams creates the Outlook meeting and emails the link to the candidate when sending is on.
          </p>
        </PanelSection>
      </div>
      <PanelSection title="What happens next">
        <p className="t-body text-ink-2">
          The interview is added to the Calendar and appears in the Interviews table.
        </p>
        <div>
          <button type="submit" className={pillPrimary}>
            Schedule Interview
          </button>
        </div>
      </PanelSection>
    </form>
  );
}
