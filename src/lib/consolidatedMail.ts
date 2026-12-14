/**
 * Pure Share Consolidated Mail rules & escaped HTML summary table renderer (14 Dec, Phase 5 — P5 / T5).
 *
 * Consolidates candidates across multiple internal CV sets for one client/opening,
 * deduplicates by applicationTaId, validates agreement/minimums/internal interviews,
 * and renders both an HTML-escaped table and a plain-text fallback.
 */
import { MIN_CVS, problemWithSending, type SetCandidate } from "./clientSets";

export interface ConsolidatedCandidateRow {
  applicationTaId: string;
  name: string;
  noticePeriod: string;
  clientSafeNotes: string;
  currentCompany: string;
  currentDesignation: string;
  currentRemuneration: string;
  expectedRemuneration: string;
  cvFileId: string | null;
  cvSha256: string | null;
  sourceSetNumber: number;
}

/** Strict HTML entity escaping so candidate names, companies, or notes can never inject markup. */
export function escapeHtml(value: string): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Standard subject recognised by Outlook intake (`parseConsolidatedSubject`). */
export function consolidatedMailSubject(clientName: string, roleTitle: string): string {
  return `${clientName.trim().toUpperCase()} > ${roleTitle.trim().toUpperCase()} > CONSOLIDATED MAIL`;
}

/**
 * Merge and deduplicate candidates across one or more CV sets for a position.
 * Later set numbers take precedence when the same `applicationTaId` appears more than once.
 */
export function consolidateSetCandidates(
  sets: { setNumber: number; candidates: SetCandidate[] }[],
): { candidates: (SetCandidate & { sourceSetNumber: number })[]; duplicateCount: number } {
  const ordered = [...sets].sort((a, b) => a.setNumber - b.setNumber);
  const byApp = new Map<string, SetCandidate & { sourceSetNumber: number }>();
  let duplicates = 0;
  for (const s of ordered) {
    for (const c of s.candidates) {
      const key = c.applicationTaId.trim();
      if (!key) continue;
      if (byApp.has(key)) duplicates++;
      byApp.set(key, { ...c, sourceSetNumber: s.setNumber });
    }
  }
  return { candidates: [...byApp.values()], duplicateCount: duplicates };
}

const ROW_DETAILS = [
  ["noticePeriod", "notice period"],
  ["currentCompany", "current company"],
  ["currentDesignation", "current designation"],
  ["currentRemuneration", "current pay"],
  ["expectedRemuneration", "expected pay"],
] as const;

/** A client never gets a placeholder: every column but Notes has to be filled in. */
export function problemWithRowDetails(rows: ({ name: string } & Record<(typeof ROW_DETAILS)[number][0], string>)[]): string | null {
  for (const row of rows) {
    const missing = ROW_DETAILS.filter(([key]) => !row[key].trim()).map(([, words]) => words);
    if (missing.length) return "Fill in the " + missing.join(", ") + " for " + row.name + ".";
  }
  return null;
}

/** Validates whether a consolidated submission can be drafted for client approval. */
export function problemWithConsolidatedMail(args: {
  selectedSetCount: number;
  candidates: SetCandidate[];
  to: string[];
  minimum?: number;
  requireInternalInterview?: boolean;
  agreementSigned: boolean;
}): string | null {
  if (args.selectedSetCount < 1) return "Select at least one CV set to consolidate.";
  return problemWithSending(
    args.candidates,
    args.to,
    args.minimum ?? MIN_CVS,
    args.requireInternalInterview ?? false,
    args.agreementSigned,
  );
}

/**
 * Render an email-client-safe escaped HTML candidate summary table + plain-text alternative.
 */
export function renderConsolidatedHtmlTable(
  rows: ConsolidatedCandidateRow[],
  meta: {
    clientName: string;
    roleTitle: string;
    contactName: string;
    senderName: string;
    introText?: string;
  },
): { html: string; text: string } {
  const greeting = meta.contactName ? `Dear ${meta.contactName},` : "Hello,";
  const intro =
    meta.introText?.trim() ||
    `Please find attached our consolidated shortlist of ${rows.length} candidate${rows.length === 1 ? "" : "s"} for ${meta.roleTitle} at ${meta.clientName}.`;

  const thStyle =
    "border:1px solid #d5dbe1;background:#f4f6f8;padding:8px 10px;text-align:left;font-size:12px;font-weight:600;color:#111827;";
  const tdStyle =
    "border:1px solid #d5dbe1;padding:8px 10px;text-align:left;font-size:12px;color:#1f2937;vertical-align:top;";

  const htmlRows = rows
    .map((r, idx) => {
      const roleLine = [r.currentDesignation, r.currentCompany].filter(Boolean).join(" — ") || "—";
      const remLine =
        r.currentRemuneration || r.expectedRemuneration
          ? `Current: ${r.currentRemuneration || "—"} | Expected: ${r.expectedRemuneration || "—"}`
          : "—";
      return [
        "<tr>",
        `<td style="${tdStyle}">${idx + 1}</td>`,
        `<td style="${tdStyle}"><strong>${escapeHtml(r.name)}</strong></td>`,
        `<td style="${tdStyle}">${escapeHtml(roleLine)}</td>`,
        `<td style="${tdStyle}">${escapeHtml(remLine)}</td>`,
        `<td style="${tdStyle}">${escapeHtml(r.noticePeriod || "—")}</td>`,
        `<td style="${tdStyle}">${escapeHtml(r.clientSafeNotes || "—")}</td>`,
        "</tr>",
      ].join("");
    })
    .join("\n");

  const html = [
    `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;line-height:1.5;color:#111827;">`,
    `<p>${escapeHtml(greeting)}</p>`,
    `<p>${escapeHtml(intro)}</p>`,
    `<table style="border-collapse:collapse;width:100%;margin:14px 0;">`,
    `<thead><tr>`,
    `<th style="${thStyle}">#</th>`,
    `<th style="${thStyle}">Candidate</th>`,
    `<th style="${thStyle}">Current Role &amp; Company</th>`,
    `<th style="${thStyle}">Remuneration</th>`,
    `<th style="${thStyle}">Notice Period</th>`,
    `<th style="${thStyle}">Notes</th>`,
    `</tr></thead>`,
    `<tbody>`,
    htmlRows,
    `</tbody>`,
    `</table>`,
    `<p>Kindly review the attached CVs and let us know which candidates you would like to interview.</p>`,
    `<p>Best regards,<br/>${escapeHtml(meta.senderName)}<br/>Career 141</p>`,
    `</div>`,
  ].join("\n");

  const textRows = rows.map((r, idx) => {
    const roleLine = [r.currentDesignation, r.currentCompany].filter(Boolean).join(" — ") || "—";
    const remLine =
      r.currentRemuneration || r.expectedRemuneration
        ? `Current: ${r.currentRemuneration || "—"} / Expected: ${r.expectedRemuneration || "—"}`
        : "—";
    return `${idx + 1}. ${r.name} | ${roleLine} | ${remLine} | Notice: ${r.noticePeriod || "—"} | Notes: ${r.clientSafeNotes || "—"}`;
  });

  const text = [
    greeting,
    "",
    intro,
    "",
    ...textRows,
    "",
    "Kindly review the attached CVs and let us know which candidates you would like to interview.",
    "",
    "Best regards,",
    meta.senderName,
    "Career 141",
  ].join("\n");

  return { html, text };
}
