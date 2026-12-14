/**
 * Pure Outlook intake, classification, partial-reply & freshness rules (14 Dec, Phase 3 — P4a / F4).
 *
 * Classifies incoming mail BEFORE blanket exclusions so delivery bounces, calendar replies,
 * and authorised internal Director/TA shortlists are routed cleanly instead of silently dropped.
 */
import type { OpsMember } from "@/data/types";
import { can } from "@/lib/roles";
import { isOurs, stripReplyPrefixes } from "./mailMatch";

export type MailboxPurpose =
  | "ops_owner"
  | "shared_ops"
  | "job_orders"
  | "cv_intake"
  | "director_shortlist"
  | "interviews"
  | "sent_items";

export interface MailboxRegistration {
  id: string;
  address: string;
  purpose: MailboxPurpose;
  ownerId: string | null;
  enabled: boolean;
}

export interface SelectableMailbox {
  address: string;
  label: string;
  kind: "own" | "shared" | "tracked";
  purpose: MailboxPurpose;
  ownerHint?: string;
}

/**
 * Shared & functional Career 141 mailboxes every Ops person may monitor and switch to in Inbox (14 Dec, Phase 3).
 * Individual Ops members can also add extra tracked addresses on their own member record.
 */
export const SHARED_OPS_MAILBOXES: readonly Omit<SelectableMailbox, "kind">[] = [
  { address: "opsteam@career141.com", label: "Ops Team", purpose: "shared_ops" },
  { address: "interviews@career141.com", label: "Interviews", purpose: "interviews" },
  { address: "esa@career141.com", label: "ESA · Jesmeen", purpose: "shared_ops", ownerHint: "Jesmeen" },
  { address: "job@career141.com", label: "Talent Pulse · Rakshana", purpose: "job_orders", ownerHint: "Rakshana" },
];

/** Trims, lowercases and validates a mailbox email address. */
export function normaliseMailboxAddress(raw: string): string | null {
  const clean = (raw ?? "").trim().toLowerCase();
  if (!clean || clean.length > 254) return null;
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(clean)) return null;
  return clean;
}

/**
 * Ordered, deduplicated list of mailboxes selectable by a signed-in Ops member in Inbox:
 * their own mailbox first, then the shared functional mailboxes, then their personal tracked mailboxes,
 * then any additional env-configured mailboxes.
 */
export function availableMailboxesFor(
  ownBox: string,
  memberTracked: string[] = [],
  envBoxes: string[] = [],
): SelectableMailbox[] {
  const out: SelectableMailbox[] = [];
  const seen = new Set<string>();
  const add = (entry: SelectableMailbox) => {
    const key = normaliseMailboxAddress(entry.address);
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push({ ...entry, address: key });
  };

  add({ address: ownBox, label: "My mailbox", kind: "own", purpose: "ops_owner" });
  for (const shared of SHARED_OPS_MAILBOXES) {
    add({ ...shared, kind: "shared" });
  }
  for (const raw of memberTracked ?? []) {
    const clean = normaliseMailboxAddress(raw);
    if (clean) add({ address: clean, label: clean, kind: "tracked", purpose: "ops_owner" });
  }
  for (const raw of envBoxes ?? []) {
    const clean = normaliseMailboxAddress(raw);
    if (clean) add({ address: clean, label: clean, kind: "shared", purpose: "shared_ops" });
  }
  return out;
}

/** Another mailbox is somebody's private mail: only a person who manages settings may track one. */
export function extraMailboxesOf(member: Pick<OpsMember, "role" | "active" | "trackedMailboxes">): string[] {
  return can(member, "settings.manage") ? (member.trackedMailboxes ?? []) : [];
}

/**
 * Every mailbox the Outlook reader should poll: all active members' own emails,
 * all shared functional Ops mailboxes, and every active member's tracked mailboxes.
 */
export function allTrackedMailboxes(
  members: (Pick<OpsMember, "role" | "active" | "email" | "trackedMailboxes">)[],
): string[] {
  const seen = new Set<string>();
  const push = (raw: string) => {
    const clean = normaliseMailboxAddress(raw);
    if (clean) seen.add(clean);
  };
  for (const shared of SHARED_OPS_MAILBOXES) push(shared.address);
  for (const m of members) {
    if (!m.active) continue;
    push(m.email);
    for (const extra of extraMailboxesOf(m)) push(extra);
  }
  return [...seen];
}

export type InboundClassification =
  | "bounce"
  | "calendar_reply"
  | "internal_shortlist"
  | "auto_ignore"
  | "client_or_candidate";

export interface RawMailLike {
  from: string;
  subject: string;
  body?: string;
  headers?: { name: string; value: string }[];
  sent?: boolean;
}

/** Recognises "COMPANY > ROLE > CONSOLIDATED MAIL" (Section 8 & 10). */
export function parseConsolidatedSubject(subject: string): { client: string; position: string; consolidated: true } | null {
  const clean = stripReplyPrefixes(subject).replace(/\[C141-[A-Z]+-[A-Za-z0-9]{1,16}\]/g, "").trim();
  const m = /^(.+?)\s*>\s*(.+?)\s*>\s*CONSOLIDATED\s+MAIL\b/i.exec(clean);
  if (!m) return null;
  const client = m[1].trim();
  const position = m[2].trim();
  if (!client || !position) return null;
  return { client, position, consolidated: true };
}

/** True when a subject matches ordinary SET n, REVISED SET, or CONSOLIDATED MAIL. */
export function isShortlistSubject(subject: string): boolean {
  if (parseConsolidatedSubject(subject)) return true;
  const clean = stripReplyPrefixes(subject);
  return />\s*SET\s+\d+\b/i.test(clean) || /^SET\s+\d+\s*[-–—]/i.test(clean);
}

/**
 * Classify an inbound email BEFORE blanket domain or machine-mail exclusions (F4 fix).
 * - Delivery bounces -> "bounce" (routed to exception queue; never cancels a chase).
 * - Calendar responses -> "calendar_reply" (routed to interview scheduling).
 * - Internal Director/TA shortlists -> "internal_shortlist" (corroborates TA rounds & CVs).
 * - Newsletters / OOO / unrelated internal chatter -> "auto_ignore".
 * - External client/candidate mail -> "client_or_candidate".
 */
export function classifyInboundMail(msg: RawMailLike, ourDomains: string[]): InboundClassification {
  const from = (msg.from ?? "").trim().toLowerCase();
  const subject = (msg.subject ?? "").trim();
  const headers = msg.headers ?? [];
  const headerVal = (name: string) => headers.find((h) => h.name.toLowerCase() === name)?.value?.toLowerCase() ?? "";

  // 1. Delivery failures / DSN bounces (never drop silently, never count as client reply).
  const isBounceSender = /^(mailer-daemon|postmaster|mail-daemon)@/.test(from);
  const isBounceSubject = /^(undeliverable|delivery status notification|returned mail|mail delivery failed|failure notice)\b/i.test(subject);
  const contentType = headerVal("content-type");
  if (isBounceSender || isBounceSubject || contentType.includes("delivery-status")) {
    return "bounce";
  }

  // 2. Calendar meeting responses (Accepted / Declined / Tentative / Canceled).
  if (/^(accepted|declined|tentative|canceled|cancelled)\s*:/i.test(subject) || contentType.includes("text/calendar")) {
    return "calendar_reply";
  }

  // 3. Internal mail from our own domain: keep authorised shortlist / consolidated mail, ignore unrelated chatter.
  if (isOurs(from, ourDomains)) {
    if (isShortlistSubject(subject)) return "internal_shortlist";
    return "auto_ignore";
  }

  // 4. Out-of-office / bulk newsletters / automated system mail.
  const autoSub = headerVal("auto-submitted");
  const prec = headerVal("precedence");
  if (
    (autoSub && autoSub !== "no") ||
    prec === "bulk" ||
    prec === "list" ||
    Boolean(headerVal("list-unsubscribe")) ||
    /^(automatic reply|out of office|auto-reply)\s*:/i.test(subject) ||
    /^(no-?reply|noreply|donotreply|notifications?)@/i.test(from)
  ) {
    return "auto_ignore";
  }

  return "client_or_candidate";
}

/** Stale reader guard (Section 8): blocks automated follow-ups after >3 missed 5-min passes (>15 min). */
export const READER_STALE_MS = 15 * 60_000;

export function problemWithReaderFreshness(
  readerOn: boolean,
  lastOkAt: number | null,
  now = Date.now(),
  staleMs = READER_STALE_MS,
): string | null {
  if (!readerOn) return null;
  if (!lastOkAt) return "Automated follow-ups paused: the Outlook mail reader has not completed a healthy pass yet.";
  const age = now - lastOkAt;
  if (age > staleMs) {
    const mins = Math.round(age / 60_000);
    return `Automated follow-ups paused: Outlook mail reader is stale (${mins} minutes since last healthy pass).`;
  }
  return null;
}

/**
 * Partial reply evaluator (Section 8):
 * When a client replies about SOME candidates in a CV set, only those candidates are marked answered;
 * unanswered candidates remain open and the set's follow-up chase is only cancelled when nobody is left unanswered.
 */
export function evaluatePartialReply(
  unansweredCandidates: { applicationTaId: string; name: string }[],
  replyText: string,
): { answeredIds: string[]; stillPendingIds: string[]; cancelWholeChase: boolean } {
  const lower = (replyText ?? "").toLowerCase();
  const answeredIds: string[] = [];
  const stillPendingIds: string[] = [];
  for (const c of unansweredCandidates) {
    const full = c.name.trim().toLowerCase();
    const first = full.split(/\s+/)[0] ?? "";
    const mentioned = (full.length >= 3 && lower.includes(full)) || (first.length >= 4 && new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lower));
    if (mentioned) answeredIds.push(c.applicationTaId);
    else stillPendingIds.push(c.applicationTaId);
  }
  return {
    answeredIds,
    stillPendingIds,
    cancelWholeChase: unansweredCandidates.length > 0 && stillPendingIds.length === 0,
  };
}

export interface MailActionProposal {
  classification: InboundClassification;
  actionType: "delivery_exception" | "interview_schedule" | "shortlist_corroboration" | "client_reply_review" | "none";
  summary: string;
  requiresReview: boolean;
  canAutoCancelChase: boolean;
}

/** Maps a classified inbound email into a reviewable My Work action proposal. */
export function proposeMailAction(
  classification: InboundClassification,
  subject: string,
  from: string,
): MailActionProposal {
  switch (classification) {
    case "bounce":
      return {
        classification,
        actionType: "delivery_exception",
        summary: `Delivery failure for "${subject}" — verify recipient address before retrying.`,
        requiresReview: true,
        canAutoCancelChase: false,
      };
    case "calendar_reply":
      return {
        classification,
        actionType: "interview_schedule",
        summary: `Calendar response from ${from}: "${subject}". Check interview confirmation without sending a duplicate invite.`,
        requiresReview: true,
        canAutoCancelChase: false,
      };
    case "internal_shortlist":
      return {
        classification,
        actionType: "shortlist_corroboration",
        summary: `Internal shortlist email "${subject}" — corroborate against TA opening and verify CV attachments.`,
        requiresReview: true,
        canAutoCancelChase: false,
      };
    case "client_or_candidate":
      return {
        classification,
        actionType: "client_reply_review",
        summary: `Reply from ${from}: "${subject}" — review decision or next step.`,
        requiresReview: true,
        canAutoCancelChase: true,
      };
    default:
      return {
        classification,
        actionType: "none",
        summary: "",
        requiresReview: false,
        canAutoCancelChase: false,
      };
  }
}
