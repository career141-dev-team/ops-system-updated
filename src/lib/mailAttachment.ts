/**
 * Opening a file an email carried (21 Dec, Asma: "the attachments, the issue" - the Inbox showed a CV's
 * name and nothing else). The bytes stay in the mailbox; they are fetched from Microsoft only when somebody
 * clicks, through `app/api/mail/[id]/attachment`. These are the rules that door applies, kept pure so each
 * refusal is tested: the URL carries only our own record's id and a file name, and both are checked against
 * what we stored - the mailbox address is never taken from the URL.
 */

import { sameAddress } from "./mailbox";

/** Where the reading pane links an attachment name. */
export function mailAttachmentHref(inboundId: string, name: string): string {
  return "/api/mail/" + encodeURIComponent(inboundId) + "/attachment?name=" + encodeURIComponent(name);
}

/** The one refusal that is about the person, not the email: answered 403, the rest 404. */
export const NOT_YOUR_MAILBOX = "That email is in a mailbox you do not read.";

/** Why this person may not fetch this file from this email, or null when they may. */
export function mailAttachmentProblem(
  mail: { channel: string; mailbox: string; providerId: string; attachments?: string[]; removedAt?: number } | null | undefined,
  name: string,
  /** The mailboxes this person may read in the Inbox: the same list the Inbox page offers them. */
  boxes: string[],
): string | null {
  if (!mail || mail.channel !== "email" || mail.removedAt) return "There is no such email.";
  if (!boxes.some((b) => sameAddress(b, mail.mailbox))) return NOT_YOUR_MAILBOX;
  if (!name || !(mail.attachments ?? []).includes(name)) return "That email has no file by that name.";
  if (!mail.providerId) return "We do not know where that email is kept, so the file cannot be fetched.";
  return null;
}

/**
 * How to send the file back. Only a PDF or a plain picture opens in the browser; everything else is a
 * download as raw bytes, whatever type the sender's mail program claimed - a client's ".html" must never
 * run as a page on our own address.
 */
export function serveAs(name: string): { mime: string; inline: boolean } {
  const ext = (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? "").toLowerCase();
  if (ext === "pdf") return { mime: "application/pdf", inline: true };
  if (ext === "png") return { mime: "image/png", inline: true };
  if (ext === "jpg" || ext === "jpeg") return { mime: "image/jpeg", inline: true };
  if (ext === "webp") return { mime: "image/webp", inline: true };
  return { mime: "application/octet-stream", inline: false };
}

/**
 * A Content-Disposition header that cannot be broken by the name: quotes, slashes and control characters
 * are taken out of the plain `filename`, and the real name rides in `filename*` (RFC 5987).
 */
export function contentDisposition(name: string, inline: boolean): string {
  const plain = name.replace(/[^\x20-\x7e]|["\\/;]/g, "_").trim().slice(0, 150) || "attachment";
  return (inline ? "inline" : "attachment") + '; filename="' + plain + '"; filename*=UTF-8\'\'' + encodeURIComponent(name.slice(0, 200)).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}
