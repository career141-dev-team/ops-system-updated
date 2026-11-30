/**
 * Who of ours gets the email when a client is added (30 Nov), and that email.
 *
 * Kept as one setting, a JSON list. A desk that has never touched it has the owner's first row; a list emptied on
 * purpose stays empty.
 */

export interface EmailRecipient {
  name: string;
  designation: string;
  email: string;
}

export const RECIPIENTS_KEY = "email.recipients";

export const FIRST_RECIPIENTS: EmailRecipient[] = [{ name: "Shamra", designation: "Ops Lead", email: "Shamra@career141.com" }];

const EMAIL = /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The saved list; nothing saved yet, or a value that cannot be read, is the first row. */
export function readRecipients(value: unknown): EmailRecipient[] {
  if (typeof value !== "string") return FIRST_RECIPIENTS;
  try {
    const list: unknown = JSON.parse(value);
    if (!Array.isArray(list)) return FIRST_RECIPIENTS;
    return list.filter((r): r is EmailRecipient => typeof r?.name === "string" && typeof r?.designation === "string" && typeof r?.email === "string");
  } catch {
    return FIRST_RECIPIENTS;
  }
}

/** `others` are the rows this one must not repeat. */
export function problemWithRecipient(r: EmailRecipient, others: EmailRecipient[]): string | null {
  if (!r.name.trim()) return "Write the person's name.";
  if (!r.designation.trim()) return "Write their designation.";
  if (!EMAIL.test(r.email.trim())) return "The email address does not look like one.";
  if (others.some((o) => same(o.email, r.email))) return "That email address is already on the list.";
  return null;
}

/**
 * The list after one change, or why not. `was` is the address of the row being changed, "" for a new row;
 * `next` is null to remove it.
 */
export function changeRecipients(list: EmailRecipient[], was: string, next: EmailRecipient | null): { list: EmailRecipient[] } | { problem: string } {
  const at = list.findIndex((r) => same(r.email, was));
  if (was && at < 0) return { problem: "That recipient is no longer on the list." };
  const others = list.filter((_, i) => i !== at);
  if (!next) return { list: others };
  const row = { name: next.name.trim(), designation: next.designation.trim(), email: next.email.trim() };
  const problem = problemWithRecipient(row, others);
  if (problem) return { problem };
  return { list: at < 0 ? [...list, row] : list.map((r, i) => (i === at ? row : r)) };
}

/** The contact first, then whoever added the client, then the list; each address once. */
export function welcomeRecipients(contactEmail: string, senderEmail: string, list: EmailRecipient[]): string[] {
  const all = [contactEmail, senderEmail, ...list.map((r) => r.email)].map((a) => a.trim()).filter(Boolean);
  return all.filter((a, i) => all.findIndex((b) => same(a, b)) === i);
}

/** `callWhen` is the booked intro call in words, or null. No meeting link is promised: the booking's invite carries that. */
export function welcomeEmail(input: { company: string; contactName: string; senderName: string; callWhen: string | null }): { subject: string; body: string } {
  return {
    subject: "Welcome to Career 141, " + input.company,
    body: [
      "Dear " + (input.contactName.trim() || "all") + ",",
      "Thank you for choosing Career 141. " + input.company + " is now set up with us, and " + input.senderName + " is looking after you.",
      input.callWhen ? "Our introductory call is on " + input.callWhen + "." : "We will be in touch to arrange our introductory call.",
      "Kind regards\n" + input.senderName,
    ].join("\n\n"),
  };
}
