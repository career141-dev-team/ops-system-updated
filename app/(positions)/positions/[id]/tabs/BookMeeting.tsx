import Link from "next/link";

import { MeetingBookingForm } from "@/app/(clients)/leads/[id]/MeetingBookingForm";
import { bookClientCall, editCallLog, recordCall, startCandidateMeeting } from "@/app/actions";
import { PanelField, panelInput, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { KeepFields } from "@/app/ui/KeepFields";
import Panel, { PanelSection } from "@/app/ui/Panel";
import { switchedOn } from "@/data/desk";
import { canChangeCall } from "@/lib/calls";
import { contactsFor } from "@/lib/contacts";
import { teamsFake } from "@/lib/graphCalendar";
import { requirementOrganiser } from "@/lib/meetings";
import { closeHref, panelHref } from "@/lib/panel";
import { can } from "@/lib/roles";
import { slotWords } from "@/lib/roleInterviews";

import type { TabProps } from "./ctx";
import DeleteCall from "./DeleteCall";
import { BookItForm } from "./interviews/panels";
import { Person } from "./interviews/parts";
import { positionPeople, type PositionPerson } from "./people";

const WITH = [
  { key: "client", label: "Client" },
  { key: "candidate", label: "Candidate" },
] as const;
const HOW = [
  { key: "teams", label: "Teams meeting" },
  { key: "phone", label: "Phone call" },
] as const;

const when = (at: number) => new Date(at + 5.5 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");

/** One point on the line down the left: where you are, what is behind you, and what is still to come. */
function Step({ n, title, state, last, children }: { n: number; title: string; state: "done" | "now" | "later"; last: boolean; children?: React.ReactNode }) {
  const dot = { done: "bg-brand text-ink-inverse", now: "bg-ink text-ink-inverse", later: "border border-rule bg-surface text-ink-3" }[state];
  return (
    <li aria-current={state === "now" ? "step" : undefined} className="flex gap-4">
      <div className="flex flex-col items-center">
        <span className={"flex size-7 shrink-0 items-center justify-center rounded-full text-[12px] font-medium " + dot}>
          {state === "done" ? "✓" : n}
          {state === "done" && <span className="sr-only"> done</span>}
        </span>
        {!last && <span aria-hidden="true" className={"w-0.5 flex-1 " + (state === "done" ? "bg-brand" : "bg-rule")} />}
      </div>
      <div className={"flex min-w-0 flex-1 flex-col gap-3 " + (last ? "pb-2" : "pb-7")}>
        <h3 className={"t-body-m leading-7 " + (state === "later" ? "text-ink-3" : "text-ink")}>{title}</h3>
        {children}
      </div>
    </li>
  );
}

/** Book a meeting (30 Nov, owner): who it is with, then how, then that one form. The steps are in the address. */
export default function BookMeeting({ c, sp }: TabProps) {
  const path = `/positions/${c.position.id}`;
  const close = closeHref(path, sp);
  const who = WITH.find((x) => x.key === sp.meet)?.key;
  const how = HOW.find((x) => x.key === sp.by)?.key;
  const step = (extra: Record<string, string | undefined>) => {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries({ meet: who, by: how, ...extra })) if (v) query.set(k, v);
    return panelHref(path, sp, "book") + "&" + query;
  };
  const choice = (options: readonly { key: string; label: string }[], name: "meet" | "by", chosen?: string) => (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <Link key={o.key} scroll={false} replace href={step({ [name]: o.key })} aria-current={chosen === o.key ? "true" : undefined} className={chosen === o.key ? pillPrimary : pillSecondary}>
          {o.label}
        </Link>
      ))}
    </div>
  );

  const contacts = contactsFor({ position: c.position.contacts, client: c.client?.contacts });
  const people = positionPeople(c).filter((p) => p.level !== "out");
  // A first interview is only for somebody the client has shortlisted; the save refuses anyone else.
  const bookable = people.filter((p) => !p.manual && (c.itsInterviews.some((iv) => iv.applicationTaId === p.applicationTaId) || p.level === "external"));
  const calls = c.db.calls
    .filter((x) => x.subjectType === "position" && x.subjectId === c.position.id)
    .sort((a, b) => b.at - a.at)
    .slice(0, 5);

  /* A phone call is rung from your own phone and written down here. */
  const callForm = (purpose: "client" | "candidate", name: string, phone: string) => (
    <form action={recordCall} className="flex flex-col gap-3">
      <input type="hidden" name="subjectType" value="position" />
      <input type="hidden" name="subjectId" value={c.position.id} />
      <input type="hidden" name="purpose" value="other" />
      <input type="hidden" name="toName" value={name} />
      <input type="hidden" name="back" value={step({ meet: purpose, by: "phone" })} />
      <PanelField label="Number rung">
        <input name="to" required defaultValue={phone} placeholder="077 123 4567" className={panelInput} />
      </PanelField>
      <PanelField label="Who you spoke to">
        <input name="spokeTo" required defaultValue={name} className={panelInput} />
      </PanelField>
      <PanelField label="What was said">
        <textarea name="outcome" required minLength={4} rows={3} className={panelInput} />
      </PanelField>
      <div>
        <button className={pillPrimary}>Log the call</button>
      </div>
    </form>
  );

  const personRow = (p: PositionPerson, body: React.ReactNode) => (
    <details key={p.applicationTaId} name="book-person" className="rounded-[14px] border border-rule">
      <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
        <span className="t-body-m">{p.name}</span>
        <span className="t-small text-ink-3">{p.line}</span>
      </summary>
      <div className="flex flex-col gap-3 border-t border-rule px-4 py-3">{body}</div>
    </details>
  );

  const nobody = <p className="t-body text-ink-3">No candidate is on this position yet. They appear once TA sends them or they are put in a CV set.</p>;

  // The interview whose time was just agreed (step 3), waiting to be booked (step 4).
  const agreed = who === "candidate" && how === "teams" ? (c.itsInterviews.find((x) => x.id === sp.on && x.state === "agreed" && x.at !== null) ?? null) : null;
  // The last step is done when the save said so; both actions answer on this drawer.
  const finished = how === "phone" ? !!sp.msg?.startsWith("Written down") : how === "teams" && who === "client" && !!sp.msg?.startsWith("Booked");
  const at = finished ? 5 : agreed ? 4 : how && who ? 3 : who ? 2 : 1;
  const titles = [
    "Who is it with?",
    "How?",
    how === "phone" ? "Phone call" : who === "candidate" ? "Candidate and time" : how === "teams" ? "Teams meeting details" : "Meeting details",
    how === "phone" ? "Log the call" : who === "candidate" ? "Book the interview" : "Book the client meeting",
  ];
  const point = (n: number, body?: React.ReactNode) => (
    <Step n={n} title={titles[n - 1]} state={n < at ? "done" : n === at ? "now" : "later"} last={n === titles.length}>
      {body}
    </Step>
  );

  let details: React.ReactNode = null;
  if (who === "client" && how === "teams") {
    // Once booked the form goes, so a second press cannot book a second meeting.
    details = finished ? (
      <Link scroll={false} replace href={step({})} className="t-small text-brand hover:underline">
        Book another client meeting
      </Link>
    ) : !c.client ? (
      <p className="t-body text-ink-3">This position has no client record, so a client meeting cannot be booked from here.</p>
    ) : !c.mayManage ? (
      <p className="t-body text-ink-3">You cannot book client meetings.</p>
    ) : (
      <>
        <p className="t-small text-ink-3">It is booked as this position&apos;s requirement call, with the invite and reminders that go with one.</p>
        <MeetingBookingForm
          action={bookClientCall}
          leadId=""
          hidden={{ clientId: c.client.id, positionId: c.position.id, back: step({}) }}
          contact={{ name: contacts[0]?.name ?? "", email: contacts[0]?.email ?? "" }}
          taPeople={c.taPeopleList}
          taLeadId={c.position.primaryTaId ?? undefined}
          members={c.db.members}
          organiserId={requirementOrganiser(c.position, c.db.members) || c.client.ownerId}
          teamsOn={teamsFake() || switchedOn(c.db, "switch.teamsEnabled")}
          submitLabel="Book the client meeting"
          primary
        />
      </>
    );
  } else if (who === "client" && how === "phone") {
    details = (
      <>
        {contacts.length === 0 && <p className="t-small text-ink-3">No contact is saved for this client yet. Type the number.</p>}
        {(contacts.length ? contacts : [{ name: c.clientName, phone: "", role: "", email: "" }]).map((x, i) => (
          <details key={x.email || x.name} open={i === 0 && !finished} className="rounded-[14px] border border-rule">
            <summary className="t-body-m cursor-pointer px-4 py-3">{x.name}</summary>
            <div className="flex flex-col gap-3 border-t border-rule px-4 py-3">
              <Person name={x.name} line={[x.role, x.phone].filter(Boolean).join(" · ") || c.clientName} phone={x.phone} />
              {callForm("client", x.name, x.phone)}
            </div>
          </details>
        ))}
      </>
    );
  } else if (who === "candidate" && how === "teams") {
    details = agreed ? (
      <p className="t-body text-ink-2">
        {agreed.candidateName} · {slotWords(agreed.at as number)} ·{" "}
        <Link scroll={false} replace href={step({})} className="text-brand hover:underline">
          Change
        </Link>
      </p>
    ) : !c.position.openingTaId ? (
      <p className="t-body text-ink-3">The TA System has not confirmed this opening yet, so an interview cannot be booked on it.</p>
    ) : bookable.length === 0 ? (
      <p className="t-body text-ink-3">The client has not shortlisted anybody on this position yet.</p>
    ) : (
      <>
        <p className="t-small text-ink-3">Choose the candidate and the agreed time.</p>
        {bookable.map((p) =>
          personRow(
            p,
            <form action={startCandidateMeeting} className="flex flex-col gap-3">
              <input type="hidden" name="positionId" value={c.position.id} />
              <input type="hidden" name="applicationTaId" value={p.applicationTaId} />
              <input type="hidden" name="back" value={step({})} />
              <PanelField label="Agreed day and time (Colombo)">
                <input type="datetime-local" name="at" required className={panelInput} />
              </PanelField>
              <div>
                <button className={pillPrimary}>Save and continue</button>
              </div>
            </form>,
          ),
        )}
      </>
    );
  } else if (who === "candidate" && how === "phone") {
    details =
      people.length === 0
        ? nobody
        : people.map((p) =>
            personRow(
              p,
              <>
                <Person name={p.name} line={p.phone || "The number is in the TA System"} phone={p.phone} />
                {callForm("candidate", p.name, p.phone)}
              </>,
            ),
          );
  }

  const ending = agreed ? (
    <BookItForm
      iv={agreed}
      hidden={
        <>
          <input type="hidden" name="interviewId" value={agreed.id} />
          <input type="hidden" name="back" value={step({}) + "&on=" + agreed.id} />
        </>
      }
    />
  ) : (
    <p className="t-small text-ink-3">
      {how === "phone"
        ? finished
          ? "The call is written down."
          : "Press Log the call once you have spoken."
        : who === "candidate"
          ? "Teams link and interviewers. The client's invite is drafted for you to approve, and the TA invites the candidate."
          : who === "client"
            ? finished
              ? "The meeting is booked."
              : "Press Book the client meeting at the end of the details."
            : "The last step, once the details are in."}
    </p>
  );

  return (
    <Panel kicker="Book a meeting" title="Book a meeting" sub={`${c.clientName} > ${c.position.title}`} closeHref={close}>
      {sp.msg && <p className="t-small mb-3 rounded-[12px] bg-sunk px-3.5 py-2.5">{sp.msg}</p>}
      <ol className="mt-1 flex flex-col">
        {point(1, choice(WITH, "meet", who))}
        {point(2, who && choice(HOW, "by", how))}
        {point(3, details)}
        {point(4, ending)}
      </ol>

      {how === "phone" && calls.length > 0 && (
        <PanelSection title="Calls logged on this position">
          <ul className="flex flex-col divide-y divide-rule">
            {calls.map((x) => (
              <li key={x.id} className="flex flex-col gap-1 py-2">
                <span className="t-body-m">{x.spokeTo}</span>
                <span className="t-small text-ink-3">
                  {when(x.at)} · {x.to} · {x.outcome}
                </span>
                {canChangeCall(x, c.me.id, can(c.me, "task.reassign")) && (
                  <div className="flex flex-wrap items-start gap-3">
                    {/* The key shuts the form once the call has changed. */}
                    <details key={x.to + x.spokeTo + x.outcome} className="min-w-0 open:w-full">
                      <summary className="t-small cursor-pointer text-brand hover:underline">Edit</summary>
                      <form action={editCallLog} className="flex flex-col gap-3 pt-2">
                        <input type="hidden" name="callId" value={x.id} />
                        <input type="hidden" name="back" value={step({ meet: who, by: "phone" })} />
                        <KeepFields id={"call-edit-" + x.id} />
                        <PanelField label="Number rung">
                          <input name="to" required defaultValue={x.to} className={panelInput} />
                        </PanelField>
                        <PanelField label="Who you spoke to">
                          <input name="spokeTo" required defaultValue={x.spokeTo} className={panelInput} />
                        </PanelField>
                        <PanelField label="What was said">
                          <textarea name="outcome" required minLength={4} rows={3} defaultValue={x.outcome} className={panelInput} />
                        </PanelField>
                        <div>
                          <button className={pillSecondary}>Save changes</button>
                        </div>
                      </form>
                    </details>
                    <DeleteCall callId={x.id} who={x.spokeTo} when={when(x.at)} back={step({ meet: who, by: "phone" })} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </PanelSection>
      )}
    </Panel>
  );
}
