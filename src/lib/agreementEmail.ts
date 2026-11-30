import type { OpsDatabase, OpsEsa } from "@/data/types";
import { coverDraft, coverEmail } from "@/lib/esa";

/**
 * What saving an edit to that email does: change the cover that will go, change the draft waiting for approval, or
 * keep the words as a new draft that a person approves. A sent email is never rewritten.
 */
export type EmailSave = { kind: "cover"; edited: boolean } | { kind: "draft"; messageId: string } | { kind: "new" };

export type AgreementEmail = { heading: string; to: string; subject: string; body: string; save: EmailSave };

/**
 * The email on a client's Agreement tab, always one that can be edited. While the agreement can still change, the
 * cover email that will go. Afterwards the newest email written about it, or the template when none is kept or the
 * person asks for it (`fromTemplate`). A template with a hole nothing fills is shown as written, to fill or remove.
 */
export function agreementEmail(
  db: Pick<OpsDatabase, "messages">,
  esa: OpsEsa,
  wording: { subject: string | null; body: string | null } | null,
  fromTemplate = false,
): AgreementEmail {
  const editable = esa.state === "draft" || esa.state === "negotiating";
  const awaiting = esa.state === "sent" || esa.state === "chasing";
  const latest = db.messages
    .filter((m) => m.subjectType === "esa" && m.subjectId === esa.id && m.channel === "email")
    .sort((a, b) => b.createdAt - a.createdAt)[0];
  const save: EmailSave = editable
    ? { kind: "cover", edited: !!(esa.fields.coverSubject && esa.fields.coverBody) }
    : latest?.state === "draft"
      ? { kind: "draft", messageId: latest.id }
      : { kind: "new" };
  if (!editable && latest && !fromTemplate) {
    return {
      heading: latest.state === "draft" ? "The email waiting for approval" : latest.state === "sent" ? "The latest email we sent" : "The latest email (not sent)",
      to: latest.to.join(", "),
      subject: latest.subject,
      body: latest.body,
      save,
    };
  }
  const to = String(esa.fields.signatoryEmail ?? "");
  const filled = (fromTemplate ? coverDraft : coverEmail)(wording, esa.fields, esa.mode ?? "final");
  if ("problem" in filled) {
    return {
      heading: "The template · fill in or remove the {{…}} parts before saving",
      to,
      subject: wording?.subject ?? "",
      body: wording?.body ?? "",
      save,
    };
  }
  const heading = editable
    ? "The email we will send"
    : awaiting
      ? "The template email"
      : "The template email · it asks them to sign, so change it before saving";
  return { heading, to, ...filled, save };
}
