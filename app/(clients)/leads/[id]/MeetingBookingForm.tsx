"use client";

import { useState } from "react";

import { figmaLabel, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { KeepFields } from "@/app/ui/KeepFields";
import { DEFAULT_LENGTH, MEETING_LENGTHS } from "@/lib/teams";

const field = "rounded-[10px] bg-surface px-3 py-2 text-[14px] text-ink outline-none";

/**
 * One booking form for the intro call and the requirement meeting (17 Nov).
 *
 * It asks for what a real meeting needs: when, how long, whose calendar it goes
 * in, which TA lead joins, and the client emails the Teams link is sent to.
 * Three client rows are shown; a blank row is ignored, so there is no "add"
 * button and no script. A pasted link is the way out when Teams is off.
 */
export function MeetingBookingForm({
  action,
  leadId,
  submitLabel,
  primary = false,
  hidden = {},
  ...fields
}: {
  action: (formData: FormData) => Promise<void>;
  leadId: string;
  submitLabel: string;
  primary?: boolean;
  /** Extra hidden fields, e.g. the client a call is booked from. */
  hidden?: Record<string, string>;
} & MeetingFieldsProps) {
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="leadId" value={leadId} />
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <KeepFields id={"meeting:" + submitLabel} />
      <MeetingFields {...fields} />
      <button type="submit" className={(primary ? pillPrimary : pillSecondary) + " self-start"}>
        {submitLabel}
      </button>
    </form>
  );
}

type MeetingFieldsProps = {
  contact: { name: string; email: string };
  /** Every saved contact of the client (1 Dec): all who have an email start in the list. */
  contacts?: { name: string; email: string }[];
  taPeople: { id: string; fullName: string }[];
  /** A requirement call: the position's TA, picked to start with. */
  taLeadId?: string;
  members: { id: string; name: string; active?: boolean; role?: string }[];
  organiserId: string;
  teamsOn: boolean;
  /** Intro call only: tick it when the same meeting settles the requirement too. */
  offerAlsoRequirement?: boolean;
  /** "Add a client" books the call only when a time is given. */
  timeOptional?: boolean;
};

/** Name and email rows for the people a meeting link goes to, posted as `attendeeName` / `attendeeEmail`. */
export function AttendeeRows({
  legend,
  start = [],
  keepFirst = false,
  addLabel,
  placeholder,
  emailType = "email",
}: {
  legend: string;
  start?: { name: string; email: string }[];
  /** The first row cannot be removed while it is the only one. */
  keepFirst?: boolean;
  addLabel: string;
  placeholder: string;
  /** "text" where the rows can be hidden: a hidden field the browser refuses would block the save silently. */
  emailType?: "email" | "text";
}) {
  const [attendees, setAttendees] = useState(() => start.map((c, key) => ({ key, name: c.name, email: c.email })));
  const [nextKey, setNextKey] = useState(() => attendees.length + 1);

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className={figmaLabel}>{legend}</legend>
      {attendees.map((row, idx) => (
        <div key={row.key} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input name="attendeeName" placeholder="Name" defaultValue={row.name} className={field} />
          <input type={emailType} inputMode="email" name="attendeeEmail" placeholder={placeholder} defaultValue={row.email} className={field} />
          {(attendees.length > 1 || !(idx === 0 && keepFirst)) && (
            <button
              type="button"
              onClick={() => setAttendees((prev) => prev.filter((item) => item.key !== row.key))}
              aria-label="Remove member"
              className="rounded-[10px] border border-rule bg-surface px-3 py-2 text-[13px] text-ink-soft hover:text-ink"
            >
              Remove
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={() => {
          const key = nextKey;
          setNextKey((k) => k + 1);
          setAttendees((prev) => [...prev, { key, name: "", email: "" }]);
        }}
        className={pillSecondary + " self-start"}
      >
        {addLabel}
      </button>
    </fieldset>
  );
}

/** The fields of a booking, without the form around them, so "Add a client" can carry them too (23 Nov). */
export function MeetingFields({
  contact,
  contacts = [],
  taPeople,
  taLeadId,
  members,
  organiserId,
  teamsOn,
  offerAlsoRequirement = false,
  timeOptional = false,
}: MeetingFieldsProps) {
  const saved = contacts.filter((c) => c.email);

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className={figmaLabel}>When (Colombo time)</span>
          <input type="datetime-local" name="at" required={!timeOptional} className={field} />
        </label>
        <label className="flex flex-col gap-1">
          <span className={figmaLabel}>How long</span>
          <select name="lengthMin" defaultValue={DEFAULT_LENGTH} className={field}>
            {MEETING_LENGTHS.map((m) => (
              <option key={m} value={m}>
                {m} minutes
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className={figmaLabel}>In whose calendar</span>
          <select name="organiserId" defaultValue={organiserId} className={field}>
            {members
              .filter((m) => (m.active !== false && (!m.role || m.role === "ops_owner" || m.role === "ops_lead")) || m.id === organiserId)
              .map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className={figmaLabel}>Which TA lead is joining</span>
          {taPeople.length > 0 ? (
            <select name="taLeadId" defaultValue={taLeadId} className={field}>
              {taPeople.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName}
                </option>
              ))}
            </select>
          ) : (
            <input name="taLeadId" defaultValue={taLeadId} placeholder="TA lead name" className={field} />
          )}
        </label>
      </div>

      {/* On "Add a client" the contact typed above is always invited, so these are the extra people. */}
      <AttendeeRows
        legend={timeOptional ? "Anyone else from the client to invite" : "Who from the client gets the link"}
        start={saved.length ? saved : contact.name || contact.email ? [contact] : []}
        keepFirst={Boolean(contact.name || contact.email)}
        addLabel="Add member"
        placeholder="email@client.com"
      />

      {/* No tick box (2 Dec): an empty link always means "make the Teams meeting", so a call never goes out without one. */}
      <p className="text-[13px] text-ink-soft">
        {teamsOn
          ? "Leave the link empty and a Teams meeting is made in that calendar, with the link in the invite. Paste a link or an address to use that instead."
          : "Teams is switched off in Settings, so paste a meeting link or address. Without one, the client's email waits in Drafts."}
      </p>
      <label className="flex flex-col gap-1">
        <span className={figmaLabel}>{teamsOn ? "Meeting link or address (optional)" : "Meeting link or address"}</span>
        <input name="link" placeholder="https://teams.microsoft.com/..." className={field} />
      </label>

      <label className="flex items-center gap-2 text-[13px] text-ink">
        <input type="checkbox" name="sendNow" defaultChecked />
        <span>Send the invite to them now</span>
      </label>

      {offerAlsoRequirement && (
        <label className="flex items-center gap-2 text-[13px] text-ink">
          <input type="checkbox" name="alsoRequirement" />
          <span>This meeting is also the requirement meeting (we will take the requirement down in it)</span>
        </label>
      )}
    </>
  );
}
