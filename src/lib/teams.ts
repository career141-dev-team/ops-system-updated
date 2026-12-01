/**
 * A Teams meeting for an intro call or a requirement meeting (17 Nov).
 *
 * Pure: this only builds what Microsoft is sent and reads what comes back, so
 * every case is testable with nothing sent. `graphCalendar.ts` does the talking.
 *
 * One rule shapes it: Exchange emails everyone on an event the moment it is
 * made, so putting a client on it is sending them a message. For an intro call
 * (1 Dec, owner) the client contacts go on it only through `clientInvitees`:
 * a person ticked "send now", sending is on, and the outbound gate and lock
 * pass. Otherwise the event holds our own side only, and the client gets the
 * join link in our email.
 */

import type { GateResult } from "./messages";

export const MEETING_LENGTHS = [30, 45, 60] as const;
export const DEFAULT_LENGTH = 30;
export const MAX_ATTENDEES = 10;

export interface Attendee {
  name: string;
  email: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The client rows off the form: names and emails side by side, blank rows dropped. */
export function attendeesFrom(names: string[], emails: string[]): Attendee[] {
  const rows: Attendee[] = [];
  emails.forEach((raw, i) => {
    const email = raw.trim().toLowerCase();
    if (email) rows.push({ name: (names[i] ?? "").trim(), email });
  });
  return rows;
}

/** Why these client attendees cannot be used, or nothing when they can. */
export function problemWithAttendees(rows: Attendee[]): string | null {
  if (rows.length === 0) return "Add at least one email for the client: that is where the Teams link is sent.";
  if (rows.length > MAX_ATTENDEES) return "That is more than " + MAX_ATTENDEES + " people. Keep the list to who really joins.";
  const seen = new Set<string>();
  for (const row of rows) {
    if (!EMAIL.test(row.email)) return row.email + " is not an email address.";
    if (seen.has(row.email)) return row.email + " is in the list twice.";
    seen.add(row.email);
  }
  return null;
}

/** Several lists of people as one: blanks dropped, each address once, the first spelling of a name kept (1 Dec). */
export function everyoneOnce(...lists: Attendee[][]): Attendee[] {
  const rows = lists.flat();
  const all = attendeesFrom(rows.map((r) => r.name), rows.map((r) => r.email));
  return all.filter((a, i) => all.findIndex((b) => b.email === a.email) === i);
}

/**
 * Who of the client's goes on the Outlook event, which is who Exchange emails.
 * In test mode the gate's test address stands in for them. Nobody, with the
 * reason, whenever our own email to them would not have gone.
 */
export function clientInvitees(input: {
  client: Attendee[];
  sendNow: boolean;
  sending: boolean;
  /** A stand-in meeting calls nobody, so nobody can be said to be invited. */
  fake: boolean;
  verdict: GateResult;
  allowed: (to: string[]) => boolean;
}): { to: Attendee[]; note: string | null } {
  const no = (note: string | null) => ({ to: [], note });
  if (!input.sendNow || !input.client.length || input.fake || !input.sending) return no(null);
  if (!input.verdict.ok) return no(input.verdict.note);
  if (!input.allowed(input.verdict.to)) return no(null);
  const to = input.verdict.to.map((email) => ({
    name: input.client.find((c) => c.email === email.toLowerCase())?.name ?? "",
    email,
  }));
  return { to, note: input.verdict.note };
}

/** What the client reads in the invite for an intro call. Microsoft adds the join block, date and length. */
export function introInviteBody(input: {
  company: string;
  contactName: string;
  organiserName: string;
  taLeadName?: string;
  client: Attendee[];
  /** True when the client is being added now, so the welcome words come with it. */
  welcome: boolean;
}): string {
  const dear = input.client.length > 1 ? "all" : input.client[0]?.name || input.contactName.trim() || "all";
  return [
    "Dear " + dear + ",",
    input.welcome
      ? "Thank you for choosing Career 141. " + input.company + " is now set up with us, and " + input.organiserName + " is looking after you."
      : "",
    "This is our introductory call, to get to know " + input.company + " and take down what you are hiring for.",
    "From Career 141: " + [input.organiserName, input.taLeadName].filter(Boolean).join(", ") +
      "\nFrom " + input.company + ": " + input.client.map((c) => c.name || c.email).join(", "),
    "Kind regards\n" + input.organiserName,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function problemWithLength(lengthMin: number): string | null {
  return Number.isInteger(lengthMin) && lengthMin >= 15 && lengthMin <= 120
    ? null
    : "A meeting is between 15 and 120 minutes long.";
}

/** Colombo wall-clock time, the way Graph wants it beside a time-zone name. */
function colomboLocal(at: number): string {
  return new Date(at + 5.5 * 3_600_000).toISOString().slice(0, 19);
}

export interface EventInput {
  company: string;
  kind: string;
  at: number;
  lengthMin: number;
  /** Replaces the usual "Career 141 and <company>: <what>" title. */
  subject?: string;
  /** False for an interview at their office: a plain calendar event with an address. Default true. */
  online?: boolean;
  location?: string;
  /** Our own people. */
  internalAttendees: Attendee[];
  /** The client's, only ever what `clientInvitees` returned. */
  clientAttendees?: Attendee[];
  /** The words of the invite, as plain text. */
  body?: string;
}

/** The body of `POST /users/{organiser}/events`. */
export function eventFor(input: EventInput) {
  const what = input.kind === "intro" ? "Intro call" : "Requirement meeting";
  const online = input.online !== false;
  return {
    subject: input.subject ?? "Career 141 and " + input.company + ": " + what,
    start: { dateTime: colomboLocal(input.at), timeZone: "Sri Lanka Standard Time" },
    end: { dateTime: colomboLocal(input.at + input.lengthMin * 60_000), timeZone: "Sri Lanka Standard Time" },
    isOnlineMeeting: online,
    ...(online ? { onlineMeetingProvider: "teamsForBusiness" } : {}),
    ...(input.location ? { location: { displayName: input.location } } : {}),
    ...(input.body ? { body: { contentType: "Text", content: input.body } } : {}),
    // Everyone listed is emailed by Microsoft.
    attendees: [...input.internalAttendees, ...(input.clientAttendees ?? [])].map((a) => ({
      emailAddress: { address: a.email, name: a.name || a.email },
      type: "required",
    })),
  };
}

/**
 * The event id and the join link out of Graph's answer, or nothing. An event
 * that is not online has no link, so `needLink` is false for it.
 */
export function readEvent(json: unknown, needLink = true): { eventId: string; joinUrl: string } | null {
  const body = json as { id?: unknown; onlineMeeting?: { joinUrl?: unknown } | null } | null;
  const eventId = typeof body?.id === "string" ? body.id : "";
  const joinUrl = typeof body?.onlineMeeting?.joinUrl === "string" ? body.onlineMeeting.joinUrl : "";
  return eventId && (joinUrl || !needLink) ? { eventId, joinUrl } : null;
}

/** What went wrong, in a sentence a person can act on. */
export function sayGraphFailure(status: number, organiserEmail: string): string {
  if (status === 401 || status === 403) {
    return "Microsoft refused: the calendar permission (Calendars.ReadWrite) is not granted to the app, or the app is not allowed to reach " + organiserEmail + ".";
  }
  if (status === 404) return "Microsoft has no mailbox called " + organiserEmail + ". Check that email on the team list.";
  if (status === 429) return "Microsoft asked us to slow down. Try again in a minute.";
  return "Microsoft could not make the meeting (" + status + ").";
}

/** True when the link is the fake stand-in made by `OPS_TEAMS_FAKE=on`. */
export function isStandInTeamsLink(link: string): boolean {
  return /^https?:\/\/teams\.example(\/|$)/i.test(link.trim());
}

export interface AutoSendCheck {
  hasLink: boolean;
  linkIsStandIn: boolean;
  recipients: string[];
  sendNow: boolean;
  outreachLive: boolean;
}

/**
 * Whether a meeting invite may be sent automatically on booking (17 Nov).
 *
 * Deliberate exception to "a person approves every client message": when a
 * meeting is booked with a join link and the booker leaves "send now" ticked,
 * the invite goes straight through the outbound gate with no extra click.
 * A stand-in link (`teams.example`) is never sent to a real client.
 */
export function canAutoSendInvite(input: AutoSendCheck): { ok: true } | { ok: false; reason: string } {
  if (!input.sendNow) {
    return { ok: false, reason: "You unticked sending now, so the invite is waiting in To approve." };
  }
  if (!input.hasLink) {
    return { ok: false, reason: "There is no meeting link yet, so the invite is waiting in To approve." };
  }
  if (input.recipients.length === 0) {
    return { ok: false, reason: "There is no client email to send the invite to." };
  }
  if (input.linkIsStandIn && input.outreachLive) {
    return { ok: false, reason: "A stand-in Teams link (teams.example) cannot be sent to a real client." };
  }
  return { ok: true };
}
