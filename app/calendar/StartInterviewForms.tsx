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

const compactInput =
  "w-full rounded-[12px] border border-card-line bg-sunk/60 px-3.5 py-2.5 text-[13.5px] leading-5 text-ink placeholder:text-ink-faint outline-none focus:border-ink focus:bg-surface focus:ring-2 focus:ring-brand/25";

function Buttons({ label, close }: { label: string; close: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5 pt-2">
      <button type="submit" className="inline-flex cursor-pointer items-center justify-center rounded-full bg-brand px-5 py-2.5 text-[13px] font-medium text-white transition hover:bg-brand-strong">
        {label}
      </button>
      <Link href={close} scroll={false} className="inline-flex items-center justify-center rounded-full bg-sunk px-5 py-2.5 text-[13px] font-medium text-ink-2 transition hover:bg-rule hover:text-ink">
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
    <form action={startInterview} onInput={(e) => setClientId(field(e.currentTarget, "clientId")?.value ?? "")} className="group flex flex-col gap-4 border-t border-rule pt-4">
      <PanelBack id="start-interview" />
      <div className="grid gap-3.5 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-medium text-ink">Client</span>
          <select
            name="clientId"
            required
            defaultValue=""
            onChange={(e) => {
              setClientId(e.target.value);
              put(e.target.form, "openingTaId", "");
              put(e.target.form, "interviewers", clients.find((c) => c.id === e.target.value)?.emails ?? "");
            }}
            className={compactInput}
          >
            <option value="">Choose a client…</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-medium text-ink">Position</span>
          <select name="openingTaId" required defaultValue="" className={compactInput}>
            <option value="">{client ? "Choose a role…" : "Choose the client first"}</option>
            {clients.flatMap((c) =>
              c.roles.map((r) => (
                <option key={r.openingTaId} value={r.openingTaId} hidden={c.id !== clientId} disabled={c.id !== clientId}>
                  {r.title}
                </option>
              )),
            )}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-medium text-ink">Candidate (External Shortlist)</span>
          <input name="candidateName" required placeholder="Full name as TA has it" className={compactInput} />
        </label>
        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-medium text-ink">Round</span>
            <input name="round" type="number" min={1} defaultValue={1} className={compactInput} />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-medium text-ink">Mode</span>
            <select name="format" defaultValue="online" className={compactInput}>
              <option value="online">Online (Teams)</option>
              <option value="onsite">Client office</option>
              <option value="phone">Phone</option>
            </select>
          </label>
        </div>
        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <span className="text-[12.5px] font-medium text-ink">Schedule Date &amp; Time (Colombo)</span>
          <input type="datetime-local" name="at" className={compactInput} />
        </label>
      </div>

      <details className="rounded-[14px] border border-card-line bg-sunk/40 px-4 py-3">
        <summary className="cursor-pointer text-[12.5px] font-medium text-ink-2">
          More options · TA Application ID, scheduler &amp; client attendees
        </summary>
        <div className="mt-3 flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="t-small text-ink-3">TA Application ID</span>
              <input name="applicationTaId" required defaultValue="app_104" placeholder="e.g. app_104" className={compactInput} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="t-small text-ink-3">Address or link (optional)</span>
              <input name="whereOrLink" placeholder="Auto-created for Teams" className={compactInput} />
            </label>
          </div>
          <PanelField label="Who agrees the time?">
            <ChoiceGroup
              name="scheduler"
              label="Who agrees the time"
              value="us"
              options={[
                { value: "us", label: "We schedule it" },
                { value: "client", label: "Client books directly" },
              ]}
            />
          </PanelField>
          <PanelField label="Client attendees' emails" hint="One a line or separated by commas.">
            <textarea name="interviewers" rows={2} className={compactInput} />
          </PanelField>
          <label className="t-small flex items-center gap-2 text-ink-2">
            <input type="checkbox" name="makeTeams" defaultChecked /> Make a Teams meeting in my calendar
          </label>
        </div>
      </details>

      <Buttons label="Create Teams Meeting & Send Invite" close={close} />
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
