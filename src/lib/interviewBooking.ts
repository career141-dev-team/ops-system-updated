/**
 * Pure rules & email builders for the unified "Assign Interview & Teams Meeting" popup (16 Dec).
 *
 * Generates both the Client Interview Email and the Candidate Interview Email (M1/M2/M3),
 * supports live preview with a Teams link placeholder before Graph creates the meeting,
 * and validates all inputs BEFORE calling Microsoft Graph so failed validations never leave orphan events.
 */
import { COLOMBO_OFFSET_MS, colomboDateInWords } from "./calendar";
import type { CandidateTemplateKey } from "./candidateTemplates";
import type { InterviewFormat } from "./interviews";

export const TEAMS_LINK_PLACEHOLDER = "{{teamsLink}}";

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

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
  whenText: string;
  durationMin: number;
  format: InterviewFormat;
  whereOrLink: string;
  opsPersonName: string;
  candidateRoleSummary?: string;
}

export interface BuiltInterviewEmails {
  clientSubject: string;
  clientBody: string;
  candidateTemplateKey: CandidateTemplateKey;
  candidateSubject: string;
  candidateBody: string;
}

/** Builds default editable subject & body for both Client and Candidate interview emails. */
export function buildInterviewEmails(input: AssignInterviewEmailInput): BuiltInterviewEmails {
  const rLabel = roundLabel(input.round);
  const locationLine =
    input.format === "online"
      ? input.whereOrLink.trim() || TEAMS_LINK_PLACEHOLDER
      : input.whereOrLink.trim() || (input.format === "phone" ? "Phone call" : "Client office (TBC)");

  const clientSubject = `${rLabel} Interview — ${input.candidateName} for ${input.positionTitle}`;
  const clientBody = [
    "Dear all,",
    "",
    `Please find the confirmed ${rLabel.toLowerCase()} interview details for ${input.candidateName} (${input.positionTitle}):`,
    "",
    `Candidate: ${input.candidateName}${input.candidateRoleSummary ? ` (${input.candidateRoleSummary})` : ""}`,
    `Date & Time: ${input.whenText}`,
    `Duration: ${input.durationMin} minutes`,
    `Format / Link: ${locationLine}`,
    "",
    "A calendar invitation is attached for your convenience. Please let us know if any changes are needed.",
    "",
    "Kind regards,",
    input.opsPersonName,
    "Career 141",
  ].join("\n");

  const candidateTemplateKey = candidateTemplateKeyForRound(input.round);
  const candidateSubject = `${rLabel} Interview Invitation — ${input.positionTitle} at ${input.clientName}`;
  const candidateBody = [
    `Dear ${input.candidateName},`,
    "",
    `You have been invited to a ${rLabel} interview for the ${input.positionTitle} position at ${input.clientName}.`,
    "",
    `Date & Time: ${input.whenText}`,
    `Duration: ${input.durationMin} minutes`,
    `Format / Link: ${locationLine}`,
    "",
    "Please reply to confirm your attendance and ensure you join 5 minutes before the scheduled time.",
    "",
    "Kind regards,",
    input.opsPersonName,
    "Career 141",
  ].join("\n");

  return {
    clientSubject,
    clientBody,
    candidateTemplateKey,
    candidateSubject,
    candidateBody,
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
  if (!Number.isInteger(input.round) || input.round < 1 || input.round > 5) {
    return "Round must be between 1 (Stage 1) and 5.";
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
