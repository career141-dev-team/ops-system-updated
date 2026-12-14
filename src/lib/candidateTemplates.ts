/**
 * Pure Phase 6 rules: Candidate email templates M1–M6, single-owner dispatch gate (F3),
 * and client-safe screenshot Interview Schedule (14 Dec, P6 / F3 / F7 Part 1).
 *
 * Nothing here touches a database or sends anything.
 */
import { COLOMBO_OFFSET_MS } from "./calendar";
import { FORMAT_MEANINGS, type InterviewFormat, type InterviewState } from "./interviews";

export type CandidateTemplateKey =
  | "candidate.stage1_invite"
  | "candidate.stage2_invite"
  | "candidate.final_invite"
  | "candidate.thank_you"
  | "candidate.non_selection"
  | "candidate.offer_issued";

export interface CandidateTemplateSpec {
  code: "M1" | "M2" | "M3" | "M4" | "M5" | "M6";
  key: CandidateTemplateKey;
  version: number;
  name: string;
  requiresJd: boolean;
  attendedOnly: boolean;
  requiresLeadApproval: boolean;
  allowBatchApprove: boolean;
  subject: string;
  body: string;
}

export const CANDIDATE_TEMPLATES: Record<CandidateTemplateKey, CandidateTemplateSpec> = {
  "candidate.stage1_invite": {
    code: "M1",
    key: "candidate.stage1_invite",
    version: 1,
    name: "M1 · Stage 1 interview invite",
    requiresJd: true,
    attendedOnly: false,
    requiresLeadApproval: false,
    allowBatchApprove: false,
    subject: "Stage 1 Interview Invitation — {{role}} at {{client}}",
    body: `Dear {{candidate}},

You have been shortlisted for a Stage 1 interview for the {{role}} position at {{client}}.

Date & Time: {{when}} (Asia/Colombo)
Format / Location: {{whereOrLink}}
Job Description: {{jdSummary}}

Please reply to confirm your attendance.

Kind regards,
{{opsPerson}}
Career 141`,
  },
  "candidate.stage2_invite": {
    code: "M2",
    key: "candidate.stage2_invite",
    version: 1,
    name: "M2 · Stage 2 interview invite",
    requiresJd: false,
    attendedOnly: false,
    requiresLeadApproval: false,
    allowBatchApprove: false,
    subject: "Stage 2 Interview Invitation — {{role}} at {{client}}",
    body: `Dear {{candidate}},

Congratulations on progressing to Stage 2 for the {{role}} position at {{client}}.

Date & Time: {{when}} (Asia/Colombo)
Format / Location: {{whereOrLink}}

Please reply to confirm your attendance.

Kind regards,
{{opsPerson}}
Career 141`,
  },
  "candidate.final_invite": {
    code: "M3",
    key: "candidate.final_invite",
    version: 1,
    name: "M3 · Final interview invite",
    requiresJd: false,
    attendedOnly: false,
    requiresLeadApproval: false,
    allowBatchApprove: false,
    subject: "Final Interview Invitation — {{role}} at {{client}}",
    body: `Dear {{candidate}},

You have been invited to the Final Interview for the {{role}} position at {{client}}.

Date & Time: {{when}} (Asia/Colombo)
Format / Location: {{whereOrLink}}

Please reply to confirm your attendance.

Kind regards,
{{opsPerson}}
Career 141`,
  },
  "candidate.thank_you": {
    code: "M4",
    key: "candidate.thank_you",
    version: 1,
    name: "M4 · Post-interview thank-you acknowledgement",
    requiresJd: false,
    attendedOnly: true,
    requiresLeadApproval: false,
    allowBatchApprove: true,
    subject: "Thank you for attending your interview — {{role}}",
    body: `Dear {{candidate}},

Thank you for taking the time to attend your interview for the {{role}} position at {{client}}.

We are currently awaiting feedback from the hiring team and will update you as soon as we hear back.

Kind regards,
{{opsPerson}}
Career 141`,
  },
  "candidate.non_selection": {
    code: "M5",
    key: "candidate.non_selection",
    version: 1,
    name: "M5 · Non-selection notice (Ops Lead approval required)",
    requiresJd: false,
    attendedOnly: false,
    requiresLeadApproval: true,
    allowBatchApprove: false,
    subject: "Update on your application — {{role}} at {{client}}",
    body: `Dear {{candidate}},

Thank you for your time and interest in the {{role}} position at {{client}}.

After careful consideration, the client has decided not to move forward with your application for this role at this stage. With your permission, we will keep your profile in mind for other suitable openings.

Wishing you every success in your career.

Kind regards,
{{opsPerson}}
Career 141`,
  },
  "candidate.offer_issued": {
    code: "M6",
    key: "candidate.offer_issued",
    version: 1,
    name: "M6 · Offer issued & acceptance request",
    requiresJd: false,
    attendedOnly: false,
    requiresLeadApproval: false,
    allowBatchApprove: false,
    subject: "Offer of Employment — {{role}} at {{client}}",
    body: `Dear {{candidate}},

Congratulations! {{client}} is pleased to extend an offer for the {{role}} position.

Please review the offer details and reply to confirm your acceptance and earliest joining date so we can coordinate the next steps.

Kind regards,
{{opsPerson}}
Career 141`,
  },
};

export interface CandidateEmailGateContext {
  hasJd?: boolean;
  interviewState?: InterviewState | null;
  withdrawn?: boolean;
  toEmail?: string | null;
}

/** Validates template-specific safety gates for M1–M6 before a draft can be created. */
export function problemWithCandidateEmail(
  key: CandidateTemplateKey,
  ctx: CandidateEmailGateContext,
): string | null {
  const spec = CANDIDATE_TEMPLATES[key];
  if (!ctx.toEmail || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(ctx.toEmail.trim())) {
    return "A valid candidate email address is required before drafting " + spec.code + ".";
  }
  if (spec.requiresJd && !ctx.hasJd) {
    return "Cannot draft M1 (Stage 1 invite): the position has no approved Job Description (JD) on file.";
  }
  if (spec.attendedOnly && ctx.interviewState !== "attended") {
    return "M4 (thank-you acknowledgement) is only sent after an attended interview — skipped for cancelled, moved, withdrawn, or no-show interviews.";
  }
  if (key === "candidate.non_selection" && (ctx.withdrawn || ctx.interviewState === "withdrew")) {
    return "Never send M5 (non-selection) for a candidate who withdrew. Use the Lead-approved withdrawal workflow instead.";
  }
  return null;
}

/** Renders an M1–M6 template with plain variable substitution. */
export function renderCandidateTemplate(
  key: CandidateTemplateKey,
  vars: Record<string, string>,
): { subject: string; body: string; spec: CandidateTemplateSpec } {
  const spec = CANDIDATE_TEMPLATES[key];
  const fill = (tpl: string) =>
    tpl.replace(/\{\{(\w+)\}\}/g, (_, k: string) => (vars[k] ?? "").trim() || "TBC");
  return { subject: fill(spec.subject), body: fill(spec.body), spec };
}

/* ── Fix F3: Single-owner sender gate ───────────────────────────────────── */

export type DispatchOwner = "ops" | "ta" | "client";

/**
 * Enforces single-owner dispatch per event key (F3):
 * only the designated owner (`ops`) may dispatch from Ops. If TA or the client owns the
 * communication, or if a dispatch already exists for this event key, blocks and requests manual review.
 */
export function problemWithDispatchOwner(args: {
  designatedOwner: DispatchOwner | null | undefined;
  callerSide: DispatchOwner;
  existingDispatchState?: string | null;
}): string | null {
  if (!args.designatedOwner) {
    return "Disputed sender ownership: no single owner (ops, ta, or client) is designated for this event. Create a manual review task before sending.";
  }
  if (args.designatedOwner !== args.callerSide) {
    return `Blocked by single-owner rule (F3): "${args.designatedOwner.toUpperCase()}" owns this communication, not "${args.callerSide.toUpperCase()}". Create a manual review task instead of double-sending.`;
  }
  if (
    args.existingDispatchState &&
    ["pending_review", "dispatching", "sent", "delivered"].includes(args.existingDispatchState)
  ) {
    return `Duplicate dispatch blocked (F3): this event already has a "${args.existingDispatchState}" dispatch record.`;
  }
  return null;
}

/* ── Client-safe screenshot Interview Schedule ──────────────────────────── */

export interface ClientScheduleRow {
  interviewId: string;
  candidateName: string;
  roleTitle: string;
  round: number;
  roundLabel: string;
  dateIso: string;
  dateTimeColombo: string;
  modeLabel: string;
  confirmationStatus: string;
}

function colomboIsoDate(at: number): string {
  return new Date(at + COLOMBO_OFFSET_MS).toISOString().slice(0, 10);
}

function colomboDateTime(at: number): string {
  const iso = new Date(at + COLOMBO_OFFSET_MS).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} IST`;
}

/**
 * Builds a strictly client-safe interview schedule for clean screenshots (Phase 6):
 * includes ONLY candidate name, role, round, date/time/zone, format, and confirmation status.
 * Strips all internal remarks, fees, salaries, and private contact details.
 */
export function buildClientInterviewSchedule(
  interviews: {
    id: string;
    candidateName: string;
    round: number;
    at: number | null;
    format: string;
    state: string;
  }[],
  roleTitle: string,
  filters: { round?: number | null; date?: string | null } = {},
): ClientScheduleRow[] {
  const statusMap: Record<string, string> = {
    slots: "Scheduling",
    agreed: "Time agreed",
    booked: "Confirmed",
    reconfirmed: "Reconfirmed",
    attended: "Completed",
    no_show: "No show",
    cancelled: "Cancelled",
    withdrew: "Withdrawn",
  };

  return interviews
    .filter((iv) => iv.state !== "cancelled" && iv.state !== "withdrew")
    .filter((iv) => (filters.round ? iv.round === filters.round : true))
    .filter((iv) => {
      if (!filters.date) return true;
      return iv.at ? colomboIsoDate(iv.at) === filters.date : false;
    })
    .sort((a, b) => (a.at ?? Number.MAX_SAFE_INTEGER) - (b.at ?? Number.MAX_SAFE_INTEGER))
    .map((iv) => ({
      interviewId: iv.id,
      candidateName: iv.candidateName,
      roleTitle,
      round: iv.round,
      roundLabel: iv.round === 1 ? "Stage 1" : iv.round === 2 ? "Stage 2" : `Round ${iv.round}`,
      dateIso: iv.at ? colomboIsoDate(iv.at) : "",
      dateTimeColombo: iv.at ? colomboDateTime(iv.at) : "TBC",
      modeLabel: FORMAT_MEANINGS[iv.format as InterviewFormat] ?? iv.format,
      confirmationStatus: statusMap[iv.state] ?? iv.state,
    }));
}
