/**
 * An email that may be a new enquiry (review item 21): what qualifies, and the draft a person checks.
 * Pure: nothing is saved here, and nothing becomes an enquiry until somebody presses the button.
 */
import type { OpsInbound } from "@/data/types";

import { classifyInboundMail } from "./outlookIntake";

/** Where new business writes to: the Ops team box, job orders and general enquiries. */
export const ENQUIRY_MAILBOXES = ["opsteam@career141.com", "job@career141.com", "joborders@career141.com", "hello@career141.com"];

const FREE_MAIL = /^(gmail|googlemail|yahoo|hotmail|outlook|live|icloud|aol|proton|protonmail|sltnet)\./i;

export function looksLikeEnquiry(mail: OpsInbound, ourDomains: string[]): boolean {
  if (mail.channel !== "email" || mail.direction === "out" || mail.notEnquiry) return false;
  // Anything already matched belongs to somebody we know.
  if (mail.matchedBy !== "none" || mail.subjectId) return false;
  if (!ENQUIRY_MAILBOXES.includes(mail.mailbox.trim().toLowerCase())) return false;
  return classifyInboundMail({ from: mail.from, subject: mail.subject, body: mail.body }, ourDomains) === "client_or_candidate";
}

export function enquiryDraftFrom(mail: Pick<OpsInbound, "from" | "fromName" | "subject" | "body">) {
  const domain = mail.from.split("@")[1] ?? "";
  // A free mail address says nothing about the company, so the person types it.
  const name = domain && !FREE_MAIL.test(domain) ? domain.split(".")[0] : "";
  return {
    company: name.charAt(0).toUpperCase() + name.slice(1),
    contactName: mail.fromName.trim(),
    contactEmail: mail.from.trim(),
    contactPhone: mail.body.match(/(?:\+94|\b0)[\s-]?\d{2}[\s-]?\d{3}[\s-]?\d{4}\b/)?.[0] ?? "",
    notes: [mail.subject.trim(), mail.body.trim().slice(0, 300)].filter(Boolean).join("\n"),
  };
}
