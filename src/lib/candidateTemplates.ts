/**
 * Pure Phase 6 rules: Candidate email templates M1–M6, single-owner dispatch gate (F3),
 * and client-safe screenshot Interview Schedule (14 Dec, P6 / F3 / F7 Part 1).
 *
 * Nothing here touches a database or sends anything.
 */
import { COLOMBO_OFFSET_MS } from "./calendar";
import { slotWords } from "./roleInterviews";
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

/**
 * The owner's wording, refreshed 1 Jan 2027. A line whose value is empty is left out when the email is written:
 * "Link" only for an online interview, "Contact point" only for one in person, the preparation line only when there is one.
 */
const DETAILS = `Date: {{date}}
Time: {{time}}
Venue: {{venue}}`;
const MODE = `Interview Mode: {{mode}}
Link: {{link}}

Contact point: {{contactPoint}}`;

export const CANDIDATE_TEMPLATES: Record<CandidateTemplateKey, CandidateTemplateSpec> = {
  "candidate.stage1_invite": {
    code: "M1",
    key: "candidate.stage1_invite",
    version: 3,
    name: "M1 · Stage 1 interview invite",
    requiresJd: true,
    attendedOnly: false,
    requiresLeadApproval: false,
    allowBatchApprove: false,
    subject: "INTERVIEW INVITATION - {{role}} AT {{client}}",
    body: `INTERVIEW - STAGE 1

Dear {{candidate}},

We are pleased to invite you for the first interview with {{client}} for the position of {{role}}. Please find the details below:

${DETAILS}
Company Website: {{website}}
Panel: {{panel}}

${MODE}

{{preparation}}

Interview Process Overview:
1. Interview 1 (Virtual)
2. Personality Test (Online)
3. IQ Test (Online)
4. Skill Assessment Test (Online)
5. Final Interview (Onsite / Online)
6. Document Submission - Service Letter from your most recent employment and certified pay slips for the last 2 months
7. Reference Check

We encourage you to be prepared for each stage, as it helps us better understand your strengths, skills, and suitability for the role.

Please confirm your availability for the first interview by accepting the meeting invite. Should you require any assistance or further details, feel free to reach out to me.

Looking forward to your confirmation and wishing you the best for this stage!

Thank You
Best Regards,
{{opsPerson}}
Career 141`,
  },
  "candidate.stage2_invite": {
    code: "M2",
    key: "candidate.stage2_invite",
    version: 3,
    name: "M2 · Stage 2 interview invite",
    requiresJd: false,
    attendedOnly: false,
    requiresLeadApproval: false,
    allowBatchApprove: false,
    subject: "INTERVIEW INVITATION - {{role}} AT {{client}}",
    body: `INTERVIEW - STAGE 2

Dear {{candidate}},

Congratulations on progressing to the second interview for the role of {{role}} at {{client}}! Here are the details for your next meeting:

${DETAILS}
Panel: {{panel}}

${MODE}

{{preparation}}

Please confirm your availability. Should you have any questions or need any guidance before the interview, I am happy to assist.

Wishing you all the best for this stage of the process!

Thank You
Best Regards,
{{opsPerson}}
Career 141`,
  },
  "candidate.final_invite": {
    code: "M3",
    key: "candidate.final_invite",
    version: 2,
    name: "M3 · Final interview invite",
    requiresJd: false,
    attendedOnly: false,
    requiresLeadApproval: false,
    allowBatchApprove: false,
    subject: "Final Interview with {{client}} - {{role}}",
    body: `Dear {{candidate}},

I'm pleased to inform you that you have been shortlisted for the final round of interviews for the {{role}} role with {{client}}.

Congratulations! 🎉 The client was impressed with your profile and interview discussion and are delighted to invite you for the final interview. Please find the details below:

${DETAILS}
Panel: {{panel}}

${MODE}
{{preparation}}

Kindly confirm your attendance and please let us know if you have any upcoming schedule constraints so that we can plan accordingly. Looking forward to assisting you through the next step of the process.

We wish you the very best and look forward to seeing you at the final stage!

Best regards,
{{opsPerson}}
Career 141`,
  },
  "candidate.thank_you": {
    code: "M4",
    key: "candidate.thank_you",
    version: 2,
    name: "M4 · Post-interview email (appreciation of participation)",
    requiresJd: false,
    attendedOnly: true,
    requiresLeadApproval: false,
    allowBatchApprove: true,
    subject: "Update on Your Interview with {{client}} - Appreciation of participation",
    body: `Dear {{candidate}},

We want to thank you once again for taking the time to attend the interview with {{client}} for the {{role}} role. The client is currently reviewing all interviews and we expect an update from them soon.

We'll be sure to keep you informed as soon as we receive feedback. Please feel free to reach out if you have any questions in the meantime.

Kind regards,
{{opsPerson}}
Career 141`,
  },
  "candidate.non_selection": {
    code: "M5",
    key: "candidate.non_selection",
    version: 2,
    name: "M5 · Rejection / not selected (Ops Lead approval required)",
    requiresJd: false,
    attendedOnly: false,
    requiresLeadApproval: true,
    allowBatchApprove: false,
    subject: "Update on Your Application – {{role}} at {{client}}",
    body: `Dear {{candidate}},

Thank you for your interest in the {{role}} role at {{client}} and for taking the time to attend the interview.

After careful consideration, the client has decided to move forward with another candidate for this position. However, we truly appreciate your time and effort, and we will keep your profile in our active database for any future opportunities that align with your skills and experience.

We wish you the very best in your career journey and look forward to staying in touch.

Kind regards,
{{opsPerson}}
Career 141`,
  },
  "candidate.offer_issued": {
    code: "M6",
    key: "candidate.offer_issued",
    version: 2,
    name: "M6 · Offer acceptance confirmation",
    requiresJd: false,
    attendedOnly: false,
    requiresLeadApproval: false,
    allowBatchApprove: false,
    subject: "Offer for the {{role}} position at {{client}}",
    body: `Dear {{candidate}},

Congratulations once again!

We're glad to share that {{client}} has extended an offer for the {{role}} position. Please review the offer details and confirm your acceptance at your earliest convenience, so we can proceed with the onboarding arrangements.

If you have any questions or need further clarification regarding the offer, feel free to reach out.

Looking forward to your confirmation.

Best regards,
{{opsPerson}}
Career 141`,
  },
};

/**
 * Fills a template: each {{name}} becomes its value. A line left as only a label ("Panel:") is dropped, and so is a
 * line that was only an empty value, so an email never shows a blank field or an instruction meant for Ops.
 */
export function fillTemplate(tpl: string, vars: Record<string, string>): string {
  const lines = tpl.split("\n").flatMap((line) => {
    if (!/\{\{\w+\}\}/.test(line)) return [line];
    const filled = line.replace(/\{\{(\w+)\}\}/g, (_, k: string) => (vars[k] ?? "").trim());
    // A field with nothing in it: the whole line goes, never "Panel:" on its own.
    return filled.trim() === "" || /^[^:]{1,40}:\s*$/.test(filled) ? [] : [filled];
  });
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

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

/** The words of a template as a person last set them on the Templates screen, or the owner's own. */
export type TemplateWords = { subject: string; body: string };

/**
 * A stored candidate template nobody has edited carries the owner's current wording (16 Dec): the stored copy was
 * seeded with older words and would otherwise show them. One a person edited keeps their words, and they are used.
 */
export function currentWording<T extends { key: string; subject: string; body: string; updatedBy: string | null }>(t: T): T {
  const code = CANDIDATE_TEMPLATES[t.key as CandidateTemplateKey];
  return code && !t.updatedBy ? { ...t, subject: code.subject, body: code.body } : t;
}

/** Renders an M1–M6 template with plain variable substitution, in the words given (the stored template) or the owner's. */
export function renderCandidateTemplate(
  key: CandidateTemplateKey,
  vars: Record<string, string>,
  words?: TemplateWords | null,
): { subject: string; body: string; spec: CandidateTemplateSpec } {
  const spec = CANDIDATE_TEMPLATES[key];
  const w = words ?? spec;
  return { subject: fillTemplate(w.subject, vars), body: fillTemplate(w.body, vars), spec };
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
  clientName: string;
  candidateName: string;
  contactEmail: string;
  /** "Tue 22 Dec" and "10:00", Colombo time (17 Dec: the ops team's table has them in two columns). */
  date: string;
  time: string;
  /** "Online", "Physical" or "Phone". */
  modeShort: string;
  roleTitle: string;
  round: number;
  roundLabel: string;
  dateIso: string;
  dateTimeColombo: string;
  modeLabel: string;
  confirmationStatus: string;
}

/** Physical, Online or Phone. The sample desk also has older free-text values ("Teams", "in person"). */
function modeShort(format: string): string {
  const f = format.toLowerCase();
  if (f === "onsite" || f.includes("person") || f.includes("office")) return "Physical";
  if (f === "online" || f.includes("teams") || f.includes("video")) return "Online";
  if (f === "phone") return "Phone";
  return format;
}

function colomboIsoDate(at: number): string {
  return new Date(at + COLOMBO_OFFSET_MS).toISOString().slice(0, 10);
}

function colomboDateTime(at: number): string {
  const iso = new Date(at + COLOMBO_OFFSET_MS).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} IST`;
}

/**
 * The interview schedule the ops team screenshots into their plan group (17 Dec, Ops lead): one row per interview, so a
 * candidate in the 1st and 2nd round has two rows. It carries the candidate's email because the team uses it, so it is
 * for the team, not for the client. No internal remarks, fees or salaries are in it.
 */
export function buildClientInterviewSchedule(
  interviews: {
    id: string;
    candidateName: string;
    round: number;
    at: number | null;
    format: string;
    state: string;
    /** The candidate's address, when known. */
    email?: string;
  }[],
  roleTitle: string,
  clientName: string,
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
      clientName,
      candidateName: iv.candidateName,
      contactEmail: iv.email ?? "",
      date: iv.at ? slotWords(iv.at).split(",")[0] : "TBC",
      time: iv.at ? slotWords(iv.at).split(", ")[1] : "TBC",
      modeShort: modeShort(iv.format),
      roleTitle,
      round: iv.round,
      roundLabel: iv.round === 1 ? "Stage 1" : iv.round === 2 ? "Stage 2" : `Round ${iv.round}`,
      dateIso: iv.at ? colomboIsoDate(iv.at) : "",
      dateTimeColombo: iv.at ? colomboDateTime(iv.at) : "TBC",
      modeLabel: FORMAT_MEANINGS[iv.format as InterviewFormat] ?? iv.format,
      confirmationStatus: statusMap[iv.state] ?? iv.state,
    }));
}
