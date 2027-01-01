/**
 * The words of an email that has a preview (29 Nov, UI gap audit). The popup and the action both ask here, so
 * what was looked at is what is drafted. Pure: no database, nothing sent.
 */

type Wording = { subject: string | null; body: string | null } | null | undefined;
export type Draft = { subject: string; body: string };

const fill = (text: string, holes: Record<string, string>) => text.replace(/\{\{(\w+)\}\}/g, (hole, key: string) => holes[key] ?? hole);

const draft = (wording: Wording, fallback: Draft, holes: Record<string, string>): Draft => ({
  subject: fill(wording?.subject ?? fallback.subject, holes),
  body: fill(wording?.body ?? fallback.body, holes),
});

/** The CV set's cover email, and the text a person posts in the client's group. */
export function setHoles(f: { client: string; position: string; setNumber: number; cvCount: number; contact: string; opsPerson: string }): Record<string, string> {
  return { ...f, setNumber: String(f.setNumber), cvCount: String(f.cvCount) };
}

export function setCoverEmail(wording: Wording, holes: Record<string, string>): Draft {
  return draft(wording, { subject: "{{client}} > {{position}} > SET {{setNumber}}", body: "Dear {{contact}},\n\n{{cvCount}} CVs are attached.\n\nKind regards\nCareer 141" }, holes);
}

export function setGroupPost(wording: Wording, holes: Record<string, string>): string {
  return fill(wording?.body ?? "{{client}} > {{position}} > SET {{setNumber}}\n\n{{cvCount}} CVs are in your email.", holes);
}

export function reportEmail(wording: Wording, weekOf: string, report: string, opsPerson: string): Draft {
  return draft(
    wording,
    { subject: "Career 141 - active positions, week of {{weekOf}}", body: "Dear Mr Azeem,\n\n{{report}}\n\nKind regards\n{{opsPerson}}" },
    { weekOf, report, opsPerson },
  );
}

const STANDARD_INTERVIEW_INVITE: Draft = {
  subject: "INTERVIEW CONFIRMATION - STAGE {{round}} - {{candidate}} ({{when}})",
  body: `INTERVIEW - STAGE {{round}}

Dear all,

Please find below the confirmed interview details for {{candidate}}.

Date & Time: {{when}}
Venue / Link: {{whereOrLink}}

A calendar invitation is attached. Kindly let us know if anything needs to change.

Best regards,
{{opsPerson}}
Career 141`,
};

export function interviewInviteEmail(wording: Wording, f: { candidate: string; when: string; round: number; whereOrLink: string; opsPerson: string }): Draft {
  // Existing databases seeded before 1 Jan 2027 still hold the outdated "The TA has invited the candidate." copy.
  const isLegacy = Boolean(wording?.body && /The TA has invited the candidate/i.test(wording.body));
  return draft(
    isLegacy ? null : wording,
    STANDARD_INTERVIEW_INVITE,
    { ...f, round: String(f.round) },
  );
}

/** Whether the words changed. A browser sends CRLF line ends, which is not an edit. */
export function reworded(before: string, after: string): boolean {
  return before.replace(/\r\n/g, "\n") !== after.replace(/\r\n/g, "\n");
}

/** What a send form's edit changes: the person's words when they edited the preview, else the draft as written. */
export function typedOver(form: { get(name: string): unknown }, written: Draft): Draft {
  if (form.get("edited") !== "1") return written;
  const subject = String(form.get("subject") ?? "").trim();
  const body = String(form.get("body") ?? "");
  return { subject: subject || written.subject, body: body.trim() ? body : written.body };
}
