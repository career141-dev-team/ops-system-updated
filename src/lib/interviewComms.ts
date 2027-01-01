/**
 * Pure formatters for the three WhatsApp groups Ops updates around every interview (16 Dec).
 * Replaces manual Excel screenshots and repetitive group message typing.
 */
import { slotWords } from "./roleInterviews";

export interface ScheduleRowInput {
  candidateName: string;
  round: number;
  at: number | null;
  format?: string;
  whereOrLink?: string;
  callStatus?: string;
}

export function roundWord(round: number): string {
  if (round <= 1) return "1st Interview";
  if (round === 2) return "2nd Interview";
  return "Final Interview";
}

/** What a "confirmed" schedule may list (2 Jan 2027): an interview whose invite went. Before that nobody outside was told. */
export const confirmedOnly = <T extends { state: string }>(interviews: T[]): T[] =>
  interviews.filter((iv) => ["booked", "reconfirmed", "attended"].includes(iv.state));

/** Clean confirmed schedule text for the Client WhatsApp group (or email). */
export function buildClientGroupScheduleText(input: {
  clientName: string;
  positionTitle: string;
  rows: ScheduleRowInput[];
}): string {
  const lines = [
    `*${input.clientName.toUpperCase()} — ${input.positionTitle}*`,
    "Confirmed Interview Schedule (Sri Lanka time):",
    "",
  ];
  if (input.rows.length === 0) {
    lines.push("No confirmed interviews yet.");
  } else {
    input.rows.forEach((r, i) => {
      const when = r.at ? slotWords(r.at) : "Time TBC";
      const where = r.whereOrLink ? ` · ${r.whereOrLink}` : r.format ? ` · ${r.format}` : "";
      lines.push(`${i + 1}. ${r.candidateName} — ${roundWord(r.round)} · ${when}${where}`);
    });
  }
  return lines.join("\n");
}

/** Internal Interview group post: bold client + position heading, TA tagged by name, confirmed schedule. */
export function buildInterviewGroupPostText(input: {
  clientName: string;
  positionTitle: string;
  taName: string | null;
  rows: ScheduleRowInput[];
}): string {
  const tag = input.taName ? `@${input.taName}` : "@TA";
  const lines = [
    `*${input.clientName.toUpperCase()} — ${input.positionTitle}*`,
    tag,
    "",
  ];
  input.rows.forEach((r, i) => {
    const when = r.at ? slotWords(r.at) : "Time TBC";
    lines.push(`${i + 1}. ${r.candidateName} (${roundWord(r.round)}) — ${when}`);
  });
  if (input.rows.length === 0) lines.push("No confirmed interviews yet.");
  else lines.push("", "Above is the confirmed schedule.");
  return lines.join("\n");
}

/** Internal Feedback group post when the client shortlists candidates for a round. */
export function buildFeedbackGroupShortlistText(input: {
  clientName: string;
  positionTitle: string;
  round: number;
  candidateNames: string[];
}): string {
  const lines = [`*${input.clientName.toUpperCase()} — ${input.positionTitle}*`, ""];
  input.candidateNames.forEach((n, i) => lines.push(`${i + 1}. ${n}`));
  lines.push("", `Above are the shortlisted profiles for ${roundWord(input.round)}.`);
  return lines.join("\n");
}
