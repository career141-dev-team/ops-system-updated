/**
 * Pure rules & email builders for the unified "Assign Interview & Teams Meeting" popup (16 Dec).
 *
 * Generates both the Client Interview Email and the Candidate Interview Email (M1/M2/M3),
 * supports live preview with a Teams link placeholder before Graph creates the meeting,
 * and validates all inputs BEFORE calling Microsoft Graph so failed validations never leave orphan events.
 */
import { COLOMBO_OFFSET_MS, colomboDateInWords } from "./calendar";
import { fillTemplate, renderCandidateTemplate, type CandidateTemplateKey, type TemplateWords } from "./candidateTemplates";
import type { InterviewFormat } from "./interviews";

export const TEAMS_LINK_PLACEHOLDER = "{{teamsLink}}";

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

/** A position has at most three interview rounds: Stage 1, Stage 2 and the Final (owner, 16 Dec). */
export const MAX_ROUNDS = 3;

export function roundLabel(round: number): string {
  if (round <= 1) return "Stage 1";
  if (round === 2) return "Stage 2";
  return "Final";
}

export function candidateTemplateKeyForRound(round: number): CandidateTemplateKey {
  if (round <= 1) return "candidate.stage1_invite";
  if (round === 2) return "candidate.stage2_invite";
  return "candidate.final_invite";
}

/** Parses comma/semicolon/newline-separated email lists into deduplicated lowercase valid addresses. */
export function parseEmailList(raw: string | string[]): string[] {
  const parts = Array.isArray(raw) ? raw : String(raw ?? "").split(/[,;\n\r\s]+/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of parts) {
    const clean = p.trim().toLowerCase();
    if (!clean || !EMAIL_RE.test(clean) || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

/** Formats a Colombo epoch timestamp as "18 Dec 2026, 10:30 (Asia/Colombo)". */
export function formatColomboWhen(at: number): string {
  const hhmm = new Date(at + COLOMBO_OFFSET_MS).toISOString().slice(11, 16);
  return `${colomboDateInWords(at)}, ${hhmm} (Asia/Colombo)`;
}

/** Replaces `{{teamsLink}}` with the generated Graph join URL (or appends it if edited out). */
export function applyTeamsLink(body: string, joinUrl: string | null | undefined): string {
  const link = (joinUrl ?? "").trim();
  if (!link) return body;
  if (/\{\{\s*teamsLink\s*\}\}/i.test(body)) {
    return body.replace(/\{\{\s*teamsLink\s*\}\}/gi, link);
  }
  if (body.includes(link)) return body;
  return `${body.trimEnd()}\n\nTeams Meeting Link: ${link}`;
}

export interface AssignInterviewEmailInput {
  candidateName: string;
  clientName: string;
  positionTitle: string;
  round: number;
  /** The interview time; null while it is not chosen yet. */
  at: number | null;
  durationMin: number;
  format: InterviewFormat;
  whereOrLink: string;
  opsPersonName: string;
  candidateRoleSummary?: string;
  panel?: string;
  /** Who meets the candidate at the door, for an interview in person. */
  contactPoint?: string;
  website?: string;
  /** Any assessment or presentation to prepare (stage 2 and the final). */
  preparation?: string;
}

export interface BuiltInterviewEmails {
  clientSubject: string;
  clientBody: string;
  candidateTemplateKey: CandidateTemplateKey;
  candidateSubject: string;
  candidateBody: string;
}

/** "Thursday, 18 December 2026" and "10:30 AM", in Colombo. */
export function whenInWords(at: number): { date: string; time: string } {
  const d = new Date(at + COLOMBO_OFFSET_MS);
  const weekday = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getUTCDay()];
  const h = d.getUTCHours();
  const time = `${((h + 11) % 12) + 1}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  return { date: `${weekday}, ${colomboDateInWords(at)}`, time };
}

/** The values every interview email fills in, the same for the candidate and the client. */
export function interviewVars(input: AssignInterviewEmailInput): Record<string, string> {
  const when = input.at === null ? { date: "TBC", time: "TBC" } : whenInWords(input.at);
  const place = input.whereOrLink.trim();
  const online = input.format === "online";
  return {
    candidate: input.candidateName,
    client: input.clientName,
    role: input.positionTitle,
    date: when.date,
    time: `${when.time} (Sri Lanka time), ${input.durationMin} minutes`,
    venue: online ? "Online (Microsoft Teams)" : input.format === "phone" ? "Phone call" : place,
    mode: online ? "Online" : input.format === "phone" ? "Phone" : "In person",
    link: online ? place || TEAMS_LINK_PLACEHOLDER : "",
    contactPoint: input.format === "onsite" ? (input.contactPoint ?? "") : "",
    website: input.website ?? "",
    panel: input.panel ?? "",
    preparation: input.preparation ? "Please prepare: " + input.preparation.trim() : "",
    candidateSummary: input.candidateRoleSummary ? ` (${input.candidateRoleSummary})` : "",
    opsPerson: input.opsPersonName,
  };
}

/** The client's copy of each stage's interview, in the same shape as the candidate's (16 Dec). */
export const CLIENT_INTERVIEW_TEMPLATES: Record<1 | 2 | 3, { subject: string; body: string }> = {
  1: {
    subject: "INTERVIEW CONFIRMATION - STAGE 1 - {{candidate}} - {{role}}",
    body: `INTERVIEW - STAGE 1

Dear all,

Please find below the confirmed details of the first interview with {{candidate}}{{candidateSummary}} for the position of {{role}}.

Date: {{date}}
Time: {{time}}
Venue: {{venue}}
Panel: {{panel}}

Interview Mode: {{mode}}
Link: {{link}}

The candidate's CV and a calendar invitation are attached. Kindly let us know if anything needs to change.

Best regards,
{{opsPerson}}
Career 141`,
  },
  2: {
    subject: "INTERVIEW CONFIRMATION - STAGE 2 - {{candidate}} - {{role}}",
    body: `INTERVIEW - STAGE 2

Dear all,

Thank you for moving {{candidate}}{{candidateSummary}} forward. Please find below the confirmed details of the second interview for the position of {{role}}.

Date: {{date}}
Time: {{time}}
Venue: {{venue}}
Panel: {{panel}}

Interview Mode: {{mode}}
Link: {{link}}

{{preparation}}

A calendar invitation is attached. Kindly let us know if anything needs to change.

Warm regards,
{{opsPerson}}
Career 141`,
  },
  3: {
    subject: "Final Interview - {{candidate}} - {{role}}",
    body: `FINAL INTERVIEW

Dear all,

Please find below the confirmed details of the final interview with {{candidate}}{{candidateSummary}} for the position of {{role}}.

Date: {{date}}
Time: {{time}}
Venue: {{venue}}
Panel: {{panel}}

Interview Mode: {{mode}}
Link: {{link}}

{{preparation}}

A calendar invitation is attached. Kindly let us know if anything needs to change, and we look forward to your decision after the interview.

Best regards,
{{opsPerson}}
Career 141`,
  },
};

/** Both emails for one interview, from the owner's templates: the candidate's (M1, M2 or M3) and the client's. */
export function buildInterviewEmails(
  input: AssignInterviewEmailInput,
  /** The stored words of the candidate templates, as the Templates screen has them. */
  words?: Partial<Record<CandidateTemplateKey, TemplateWords>>,
): BuiltInterviewEmails {
  const vars = interviewVars(input);
  const stage = (input.round >= MAX_ROUNDS ? 3 : input.round <= 1 ? 1 : 2) as 1 | 2 | 3;
  const client = CLIENT_INTERVIEW_TEMPLATES[stage];
  const candidateTemplateKey = candidateTemplateKeyForRound(input.round);
  const candidate = renderCandidateTemplate(candidateTemplateKey, vars, words?.[candidateTemplateKey]);
  return {
    clientSubject: fillTemplate(client.subject, vars),
    clientBody: fillTemplate(client.body, vars),
    candidateTemplateKey,
    candidateSubject: candidate.subject,
    candidateBody: candidate.body,
  };
}

export interface AssignInterviewValidationInput {
  at: number;
  round: number;
  durationMin: number;
  format: string;
  makeTeams: boolean;
  teamsAvailable: boolean;
  whereOrLink: string;
  clientEmails: string[];
  sendCandidateEmail: boolean;
  candidateEmail: string;
  now?: number;
}

/** Validates all fields BEFORE calling Microsoft Graph so bad inputs never create orphan Teams meetings. */
export function problemWithAssignInterview(input: AssignInterviewValidationInput): string | null {
  const now = input.now ?? Date.now();
  if (!Number.isFinite(input.at)) return "Choose a valid interview date and time.";
  if (input.at < now - 15 * 60_000) return "The interview time is in the past. Pick a future date and time.";
  if (!Number.isInteger(input.round) || input.round < 1 || input.round > MAX_ROUNDS) {
    return "Choose Stage 1, Stage 2 or the Final: a position has at most three interview rounds.";
  }
  if (!Number.isFinite(input.durationMin) || input.durationMin < 15 || input.durationMin > 240) {
    return "Duration must be between 15 and 240 minutes.";
  }
  if (input.format !== "online" && input.format !== "onsite" && input.format !== "phone") {
    return "Choose Online (Teams), Onsite, or Phone.";
  }
  if (input.format === "online" && !input.makeTeams && !input.whereOrLink.trim()) {
    return "Either keep Teams meeting creation enabled or paste a meeting link.";
  }
  if (input.format === "online" && input.makeTeams && !input.whereOrLink.trim() && !input.teamsAvailable) {
    return "Teams meeting creation is switched off in Settings. Turn it on in Settings or paste a meeting link.";
  }
  if (input.format === "onsite" && !input.whereOrLink.trim()) {
    return "Enter the office address for an onsite interview.";
  }
  if (input.clientEmails.length === 0) {
    return "Select or enter at least one valid client email recipient.";
  }
  if (input.sendCandidateEmail && !EMAIL_RE.test(input.candidateEmail.trim())) {
    return "Enter a valid candidate email address (or uncheck 'Send email to candidate').";
  }
  return null;
}
