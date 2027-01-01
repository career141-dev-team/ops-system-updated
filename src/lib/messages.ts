/**
 * The gate every outgoing message passes (15, Phase 1 step 16).
 *
 * Outgoing messages need approval, respect test mode and do-not-contact, and
 * stay within the daily cap for each client, except interview calendar invites.
 * All of that is decided here, before a sender is ever called.
 */

import type { MessageState, OpsMessage } from "@/data/types";
import { colomboDate } from "./calendar";

export interface SendContext {
  /** False in development and on the preview. Nothing real goes out. */
  outreachLive: boolean;
  /** Where a blocked message is shown as going instead. */
  testRecipient: string | null;
  /** Addresses or numbers never to be written to. */
  doNotContact: string[];
  /** How many messages already went to this client (or unlinked recipient) today. */
  dailyMessagesSent: number;
  dailyMessageLimit: number;
  dailyLimitScope: "client" | "recipient";
  /** Interview calendar invites bypass the automated outreach daily cap. */
  skipDailyCap?: boolean;
}

export type GateResult =
  | { ok: true; to: string[]; cc?: string[]; note: string | null }
  | { ok: false; state: Extract<MessageState, "blocked" | "failed">; note: string };

/** Nothing is sent that a person has not approved. */
export function needsApproval(message: Pick<OpsMessage, "state" | "channel">): boolean {
  if (message.channel === "internal") return false;
  return message.state === "draft";
}

/**
 * Holes nobody filled: `{{opsPerson}}` and the like, still in the words.
 *
 * `fillTemplate` has always said a hole stops the send, and the gate never
 * checked - so a drop-out notice sat in the mailbox signed "{{opsPerson}}"
 * until somebody read the whole conversation on one screen (5 Nov).
 */
export function unfilledHoles(text: string): string[] {
  return [...(text ?? "").matchAll(/\{\{([^}]{1,60})\}\}/g)].map((match) => match[1].trim());
}

/**
 * Addresses never to be written to (16 Nov, plan B3): the contact of every lead
 * marked do-not-invite, which is how "never invited back" is recorded. Until
 * 16 Nov `approveOne` passed an empty list, so the gate's rule never blocked.
 */
export function doNotContactFrom(leads: { contactEmail: string; doNotInvite: boolean }[]): string[] {
  return leads
    .filter((l) => l.doNotInvite)
    .flatMap((l) => l.contactEmail.split(/[\n,;]+/))
    .map((a) => a.trim().toLowerCase())
    .filter((a) => a.includes("@"));
}

/**
 * How many messages already went to any of these recipients today, Colombo time.
 * Counts what was really sent, not drafts or blocked ones.
 */
export function sentToday(
  messages: Pick<OpsMessage, "to" | "cc" | "state" | "sentAt" | "channel">[],
  recipients: string[],
  now = Date.now(),
): number {
  const wanted = new Set(recipients.map((r) => r.trim().toLowerCase()));
  const today = colomboDate(now);
  return messages.filter(
    (m) =>
      m.state === "sent" &&
      m.sentAt !== null &&
      colomboDate(m.sentAt) === today &&
      (m.channel === "email" || m.channel === "whatsapp") &&
      [...m.to, ...(m.cc ?? [])].some((t) => wanted.has(t.trim().toLowerCase())),
  ).length;
}

export function gate(
  message: Pick<OpsMessage, "to" | "channel" | "state"> & { cc?: string[]; subject?: string; body?: string },
  ctx: SendContext,
): GateResult {
  if (message.channel === "internal") return { ok: true, to: message.to, cc: [], note: null };

  if (message.state !== "approved") {
    return { ok: false, state: "blocked", note: "Nobody has approved this message yet." };
  }

  const holes = [...unfilledHoles(message.subject ?? ""), ...unfilledHoles(message.body ?? "")];
  if (holes.length) {
    return {
      ok: false,
      state: "blocked",
      note:
        "It still has " +
        holes.map((hole) => "{{" + hole + "}}") .join(", ") +
        " in it: a template hole nobody filled. Write the words in, then approve it again.",
    };
  }

  const recipients = message.to.map((t) => t.trim()).filter(Boolean);

  // A group post has no address and nothing sends it: a person posts it from
  // their phone. Approving it must not be a failure because the group has no
  // name yet - which is exactly what it looked like in the browser (3 Nov).
  if (message.channel === "group_post") {
    return {
      ok: true,
      to: recipients,
      cc: [],
      note: recipients.length
        ? "Yours to post in " + recipients.join(", ") + "."
        : "Yours to post. The group's name is not written down yet.",
    };
  }

  if (!recipients.length) {
    return { ok: false, state: "failed", note: "There is nobody to send this to." };
  }

  // A copy reaches a person as surely as the To line, so every rule below reads both (2 Dec).
  const copies = (message.cc ?? []).map((t) => t.trim()).filter(Boolean);
  const stop = [...recipients, ...copies].find((r) => ctx.doNotContact.some((d) => d.toLowerCase() === r.toLowerCase()));
  if (stop) {
    return { ok: false, state: "blocked", note: stop + " is on the do-not-contact list." };
  }

  if (!ctx.skipDailyCap && ctx.dailyMessagesSent >= ctx.dailyMessageLimit) {
    return {
      ok: false,
      state: "blocked",
      note:
        "Daily limit reached: " +
        (ctx.dailyLimitScope === "client"
          ? `this client has received ${ctx.dailyMessageLimit} sent messages today across its positions and contacts. Candidate-only emails do not count.`
          : `this recipient has received ${ctx.dailyMessageLimit} sent messages today.`) +
        " Drafts and blocked messages do not count. This draft is saved; try again after midnight Colombo time.",
    };
  }

  if (!ctx.outreachLive) {
    if (!ctx.testRecipient) {
      return { ok: false, state: "blocked", note: "Test mode, and no test address is set." };
    }
    return {
      ok: true,
      to: [ctx.testRecipient],
      cc: [],
      note: "Test mode: sent to " + ctx.testRecipient + " instead of " + recipients.join(", ") + (copies.length ? " (copy to " + copies.join(", ") + ")" : "") + ".",
    };
  }

  return { ok: true, to: recipients, cc: copies, note: null };
}

/** Only a daily-cap block is safe to retry without editing the message first. */
export function canRetryDailyCap(message: Pick<OpsMessage, "state" | "note">): boolean {
  return message.state === "blocked" && (message.note ?? "").startsWith("Daily limit reached:");
}

/** How long a send may take before we stop believing it is still running. Every sender gives up well inside this. */
export const SENDING_LIMIT_MS = 10 * 60_000;

/** What a draft says when its send started and nobody ever heard how it ended. */
export const SEND_UNKNOWN_NOTE =
  "A send was started and never confirmed, so it may have gone. Check Sent Items in Outlook before you write it again.";

/**
 * May this message be sent now? Asked inside the store's own write, so of two people approving the same draft
 * only one gets "ok" (1 Jan 2027: a double click, or two approvers, sent the client the same email twice).
 * "unknown" is a send that started and never reported back: sending it again could be the second copy.
 */
export function claimVerdict(
  message: Pick<OpsMessage, "state" | "note" | "sendingAt">,
  now: number,
): "ok" | "busy" | "unknown" | "settled" {
  if (message.state !== "draft" && !canRetryDailyCap(message)) return "settled";
  if (!message.sendingAt) return "ok";
  return now - message.sendingAt < SENDING_LIMIT_MS ? "busy" : "unknown";
}

/** Fills a template's holes. A hole left unfilled stops the send. */
export function fillTemplate(body: string, values: Record<string, string>): { text: string; missing: string[] } {
  const missing: string[] = [];
  const text = body.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    const value = values[key];
    if (value === undefined || value.trim() === "") {
      missing.push(key);
      return "{{" + key + "}}";
    }
    return value;
  });
  return { text, missing };
}

/**
 * Who a message is for, in words a reader understands.
 *
 * A group post has no subject and no address - no system can post to a
 * WhatsApp group - so the lists were showing "group_post to " and nothing
 * else (found in the browser, 3 Nov). This says what it really is.
 */
export function messageInWords(message: { channel: string; to: string[]; cc?: string[] }): string {
  const who = message.to.filter((t) => t.trim()).join(", ");
  const copy = (message.cc ?? []).join(", ");
  if (message.channel === "email") return "Email to " + (who || "nobody yet") + (copy ? ", copy " + copy : "");
  if (message.channel === "whatsapp") return "WhatsApp to " + (who || "nobody yet");
  if (message.channel === "group_post") {
    return who
      ? "To post by hand in the WhatsApp group " + who
      : "To post by hand in the client's WhatsApp group, which is not made yet";
  }
  if (message.channel === "internal") return "A notice to our own people" + (who ? ": " + who : "");
  return message.channel + (who ? " to " + who : "");
}

/** The line a list shows for a message: its subject, or its opening words. */
export function messageTitle(message: { subject: string; body: string }): string {
  const subject = message.subject.trim();
  if (subject) return subject;
  const first = message.body.split("\n").find((line) => line.trim()) ?? "";
  return first.trim() || "No subject";
}

/**
 * The four tiles on To approve (Figma 138:2, 24 Nov): what a draft is, from what it is attached to.
 * A chase is any reminder to a client (its template key says "chase"); a message to a candidate is
 * about an interview, a placement or a reference. Anything else written to a client counts with chases.
 */
export type DraftKind = "chases" | "candidates" | "agreements" | "invoices";
export const DRAFT_KINDS: { key: DraftKind; what: string; tag: string; caption: string }[] = [
  { key: "chases", what: "Follow-ups", tag: "Follow-up", caption: "to clients" },
  { key: "candidates", what: "Messages to candidates", tag: "Message", caption: "WhatsApp and email" },
  { key: "agreements", what: "Agreements", tag: "Agreement", caption: "to send" },
  { key: "invoices", what: "Invoices", tag: "Invoice", caption: "to send" },
];
export function draftKind(message: { subjectType: string | null; templateKey?: string | null }): DraftKind {
  if (message.templateKey?.includes("chase")) return "chases";
  if (message.subjectType === "esa") return "agreements";
  if (message.subjectType === "invoice") return "invoices";
  if (message.subjectType === "applicant") return "candidates";
  if (
    (message.subjectType === "interview" || message.subjectType === "placement" || message.subjectType === "reference") &&
    message.templateKey !== "interview.client_feedback"
  ) {
    return "candidates";
  }
  return "chases";
}

/**
 * Is this draft a routine notice (7 Nov, UX order 2)?
 *
 * The owner's rule, in the type already: a template a person approved once
 * (`approvedForAuto`) may go without anybody reading it, and only for
 * notices - never for anything written to a client about one position. So
 * "approve all routine notices" is exactly the drafts whose template carries
 * that flag, and nothing else: not a hand-written draft, not a template no
 * one approved, not a key that no longer names a template.
 *
 * Pure, so the button and the test agree on what "routine" means.
 */
export function isRoutine(
  message: { templateKey: string | null; state: string },
  template: { approvedForAuto: boolean } | null,
): boolean {
  if (message.state !== "draft") return false;
  if (!message.templateKey) return false;
  return Boolean(template?.approvedForAuto);
}
