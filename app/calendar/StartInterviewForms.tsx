"use client";

import Link from "next/link";
import { useState } from "react";

import { AttendeeRows } from "@/app/(clients)/leads/[id]/MeetingBookingForm";
import { bookHiringInterview, startInterview } from "@/app/actions";
import { ChoiceGroup, PanelField, panelInput, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { PanelSection } from "@/app/ui/Panel";
import { PanelBack } from "@/app/ui/PanelBack";

export type ClientChoice = { id: string; name: string; emails: string; roles: { openingTaId: string; title: string }[] };
export type VacancyChoice = { id: string; title: string; applicants: { id: string; name: string; email: string }[] };

function Buttons({ label, close }: { label: string; close: string }) {
  return (
    <div className="flex gap-2.5">
      <button type="submit" className={pillPrimary}>
        {label}
      </button>
      <Link href={close} scroll={false} className={pillSecondary}>
        Cancel
      </Link>
    </div>
  );
}

const field = (form: HTMLFormElement | null, name: string) => form?.elements.namedItem(name) as HTMLInputElement | null;
const put = (form: HTMLFormElement | null, name: string, value: string) => {
  const el = field(form, name);
  if (el) el.value = value;
};

// Both forms keep every role (and applicant) in the list, the others hidden: after a refused save KeepFields puts
// the DOM values back and fires `input`, and a list built only from state would have nothing to put them into.

/** A client's interview: client, then one of its roles. With a time given, it is booked at once, Teams meeting included. */
export function ExternalInterviewForm({ clients, close }: { clients: ClientChoice[]; close: string }) {
  const [clientId, setClientId] = useState("");
  const client = clients.find((c) => c.id === clientId);
  return (
    <form action={startInterview} onInput={(e) => setClientId(field(e.currentTarget, "clientId")?.value ?? "")} className="group flex flex-col">
      <PanelBack id="start-interview" />
      <PanelSection title="Who and which role">
        <PanelField label="Client" hint={clients.length ? undefined : "No client has an open role in the TA System yet."}>
          <select
            name="clientId"
            required
            defaultValue=""
            onChange={(e) => {
              setClientId(e.target.value);
              put(e.target.form, "openingTaId", "");
              put(e.target.form, "interviewers", clients.find((c) => c.id === e.target.value)?.emails ?? "");
            }}
            className={panelInput}
          >
            <option value="">Choose a client…</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </PanelField>
        <PanelField label="Role">
          <select name="openingTaId" required defaultValue="" className={panelInput}>
            <option value="">{client ? "Choose a role…" : "Choose the client first"}</option>
            {clients.flatMap((c) =>
              c.roles.map((r) => (
                <option key={r.openingTaId} value={r.openingTaId} hidden={c.id !== clientId} disabled={c.id !== clientId}>
                  {r.title}
                </option>
              )),
            )}
          </select>
        </PanelField>
        <PanelField label="Candidate name">
          <input name="candidateName" required placeholder="Full name as TA has it" className={panelInput} />
        </PanelField>
        <PanelField label="TA Application ID">
          <input name="applicationTaId" required placeholder="e.g. app_104" className={panelInput} />
        </PanelField>
        <PanelField label="Round">
          <input name="round" type="number" min={1} defaultValue={1} className={panelInput + " w-[120px]"} />
        </PanelField>
      </PanelSection>
      <PanelSection title="Who agrees the time?">
        <ChoiceGroup
          name="scheduler"
          label="Who agrees the time"
          value="us"
          options={[
            { value: "us", label: "We schedule it" },
            { value: "client", label: "Client books directly" },
          ]}
        />
      </PanelSection>
      <div className="hidden group-has-[input[value=us]:checked]:block">
        <PanelSection title="Time and Teams">
          <PanelField label="Date and time (Colombo)" hint="Leave empty if the time is not agreed yet.">
            <input type="datetime-local" name="at" className={panelInput} />
          </PanelField>
          <PanelField label="Place">
            <ChoiceGroup
              name="format"
              label="Place"
              value="online"
              options={[
                { value: "online", label: "Online (Teams)" },
                { value: "onsite", label: "At the client's office" },
                { value: "phone", label: "On the phone" },
              ]}
            />
          </PanelField>
          <PanelField label="Address or link" hint="Leave empty for Teams to make the link.">
            <input name="whereOrLink" className={panelInput} />
          </PanelField>
          <PanelField label="Client attendees' emails" hint="The client's people: one a line or separated by commas.">
            <textarea name="interviewers" rows={2} className={panelInput} />
          </PanelField>
          <label className="t-small flex items-center gap-2 text-ink-2">
            <input type="checkbox" name="makeTeams" defaultChecked /> Make a Teams meeting in my calendar
          </label>
        </PanelSection>
      </div>
      <PanelSection title="What happens next">
        <p className="t-body text-ink-2">With a time: the discussion is booked, the invite is drafted for your approval and the TA System is told. Without one: it opens on the role so you can collect times.</p>
        <Buttons label="Start discussion" close={close} />
      </PanelSection>
    </form>
  );
}

/** Career141's own hiring: the same fields, and the same action, as Book interview on the vacancy. */
export function InternalInterviewForm({ vacancies, interviewers, defaultAt, close }: { vacancies: VacancyChoice[]; interviewers: string[]; defaultAt: string; close: string }) {
  const [vacancyId, setVacancyId] = useState("");
  const vacancy = vacancies.find((v) => v.id === vacancyId);
  return (
    <form action={bookHiringInterview} onInput={(e) => setVacancyId(field(e.currentTarget, "vacancyId")?.value ?? "")} className="group flex flex-col">
      <PanelBack id="start-internal-interview" done={close} />
      <PanelSection title="Who and which vacancy">
        <PanelField label="Vacancy" hint={vacancies.length ? undefined : "Nobody is ready to book. Log their call as Scheduled in Internal Hiring first."}>
          <select
            name="vacancyId"
            required
            defaultValue=""
            onChange={(e) => {
              setVacancyId(e.target.value);
              for (const name of ["applicantId", "candidateName", "candidateEmail"]) put(e.target.form, name, "");
            }}
            className={panelInput}
          >
            <option value="">Choose a vacancy…</option>
            {vacancies.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
              </option>
            ))}
          </select>
        </PanelField>
        <PanelField label="Applicant">
          <select
            name="applicantId"
            required
            defaultValue=""
            onChange={(e) => {
              const picked = vacancy?.applicants.find((a) => a.id === e.target.value);
              put(e.target.form, "candidateName", picked?.name ?? "");
              put(e.target.form, "candidateEmail", picked?.email ?? "");
            }}
            className={panelInput}
          >
            <option value="">{vacancy ? "Choose an applicant…" : "Choose the vacancy first"}</option>
            {vacancies.flatMap((v) =>
              v.applicants.map((a) => (
                <option key={a.id} value={a.id} hidden={v.id !== vacancyId} disabled={v.id !== vacancyId}>
                  {a.name}
                </option>
              )),
            )}
          </select>
        </PanelField>
      </PanelSection>
      <PanelSection title="Time and place">
        <PanelField label="Date and time (Colombo)">
          <input type="datetime-local" name="interviewAt" defaultValue={defaultAt} required className={panelInput} />
        </PanelField>
        <PanelField label="Leadership attendee">
          {interviewers.length ? (
            <select name="interviewer" defaultValue={interviewers[0]} className={panelInput}>
              {interviewers.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          ) : (
            <input name="interviewer" placeholder="Who is attending?" className={panelInput} />
          )}
        </PanelField>
        <PanelField label="Place">
          <ChoiceGroup name="place" label="Place" required options={["Office", "Teams"]} value="Teams" />
        </PanelField>
      </PanelSection>
      <div className="hidden group-has-[input[value=Teams]:checked]:block">
        <PanelSection title="Who gets the Teams link">
          <PanelField label="Candidate name">
            <input name="candidateName" className={panelInput} />
          </PanelField>
          <PanelField label="Candidate email">
            <input name="candidateEmail" inputMode="email" className={panelInput} />
          </PanelField>
          <AttendeeRows legend="Anyone else to invite" addLabel="Add person" placeholder="email@example.com" emailType="text" />
          <p className="t-small text-ink-3">Booking with Teams makes the meeting in your calendar and emails the link to everyone here. Check the addresses first.</p>
        </PanelSection>
      </div>
      <PanelSection title="What happens next">
        <p className="t-body text-ink-2">The time goes on the Calendar under Internal interviews and the applicant moves to Interview.</p>
        <Buttons label="Book discussion" close={close} />
      </PanelSection>
    </form>
  );
}
