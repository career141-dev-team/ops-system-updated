/**
 * Pure parser and matcher for approved CV set emails arriving in opsteam@career141.com (16 Dec).
 *
 * Rules from docs/36-SET-MAILS-TO-SETS.md & the 16 Dec Ops meeting:
 * 1. Only emails arriving in the configured set-mail box (default: opsteam@career141.com) are processed.
 * 2. Only replies from an authorised approver (default: joborders@career141.com, shamra@career141.com)
 *    approve a set. A TA's mail with no such reply, or a reply from anyone else, does NOT create a set.
 * 3. Counts are checked, never trusted: table rows win, and any discrepancy produces a clear warning.
 * 4. Position matching never guesses silently: ambiguous subjects or multiple matching positions go to
 *    "Set mails to file" for one-click human confirmation.
 */
import { parseSetSubject, sameName, type ParsedSetSubject } from "./mailMatch";

export const DEFAULT_SET_MAILBOX = "opsteam@career141.com";
export const DEFAULT_SET_APPROVERS = ["joborders@career141.com", "shamra@career141.com"];

/** Graph truncates stored email bodies at 20,000 characters (src/lib/graphMail.ts). */
export const GRAPH_BODY_LIMIT = 20_000;

export interface ParsedSetCandidate {
  no: number;
  name: string;
  age: string;
  notice: string;
  notes: string;
  currentCompany: string;
  currentDesignation: string;
  currentRemuneration: string;
  expectedRemuneration: string;
  attachmentName: string | null;
}

export type SetApprovalDecision =
  | { kind: "approved_all"; approver: string; line: string }
  | { kind: "partial_suggestion"; approver: string; line: string; suggestedNumbers: number[]; droppedNumbers: number[] }
  | { kind: "not_approved"; approver: string; line: string }
  | { kind: "waiting"; reason: string };

export interface ParsedSetMail {
  subject: ParsedSetSubject | null;
  topReplyText: string;
  quotedBody: string;
  sentByTa: string | null;
  approval: SetApprovalDecision;
  candidates: ParsedSetCandidate[];
  trackerRow: Record<string, string> | null;
  incomplete: boolean;
  warnings: string[];
}

export function parseCsvAddresses(raw: string | undefined | null, fallback: string[]): string[] {
  const list = (raw ?? "")
    .split(/[,;\n]/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return list.length > 0 ? list : fallback;
}

/** True only when the email arrived in the configured opsteam@ mailbox. */
export function isSetMailBox(mailbox: string | undefined | null, configuredBox = DEFAULT_SET_MAILBOX): boolean {
  const target = configuredBox.trim().toLowerCase();
  if (!target) return false;
  return (mailbox ?? "").trim().toLowerCase() === target;
}

/** Decode basic HTML entities and collapse whitespace. */
function decodeHtml(s: string): string {
  return s
    // Outlook sends its stylesheet with every mail; its rules are not words.
    .replace(/<(style|head|script)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Split an email body (HTML or plain text) into the top reply and the quoted original TA email. */
export function splitReplyThread(body: string): { topText: string; quotedHtmlOrText: string; quotedFrom: string | null } {
  const raw = body ?? "";
  // Common Outlook / Gmail thread separators in both HTML and plain text.
  const sepPatterns = [
    /(?:\r?\n|^)\s*On\s+[^\n]{6,120}\s+wrote\s*:/i,
    /(?:\r?\n|^)\s*From\s*:\s*[^\n]+(?:\r?\n\s*(?:Sent|Date)\s*:)/i,
    /<div[^>]+id=["']?appendonsend["']?[^>]*>/i,
    /<hr[^>]*>\s*(?:<[^>]+>\s*)*From\s*:/i,
  ];
  let splitAt = -1;
  let quotedFrom: string | null = null;
  for (const re of sepPatterns) {
    const m = re.exec(raw);
    if (m && (splitAt === -1 || m.index < splitAt)) {
      splitAt = m.index;
    }
  }
  const topRaw = splitAt >= 0 ? raw.slice(0, splitAt) : raw;
  const quotedRaw = splitAt >= 0 ? raw.slice(splitAt) : raw;

  // Try extracting TA sender name from quoted header: "On ..., Nadeesha Perera <nadeesha@...> wrote:" or "From: Nadeesha <...>"
  const onWrote = /On\s+[^,\n]+,[^<\n]*?([A-Za-z][A-Za-z .'-]{1,60})\s*<([^>@\s]+@[^>]+)>/i.exec(quotedRaw);
  const fromHdr = /From\s*:\s*([^<\n\r]{2,60}?)\s*(?:<([^>@\s]+@[^>]+)>|\n|$)/i.exec(decodeHtml(quotedRaw));
  if (onWrote) quotedFrom = onWrote[1].trim();
  else if (fromHdr) quotedFrom = fromHdr[1].trim();

  // In HTML the "On … wrote:" line sits inside a tag, so it is looked for again in the words.
  let topText = decodeHtml(topRaw);
  for (const re of sepPatterns.slice(0, 2)) {
    const hit = re.exec(topText);
    if (hit) topText = topText.slice(0, hit.index).trim();
  }

  return {
    topText,
    quotedHtmlOrText: quotedRaw,
    quotedFrom,
  };
}

/** Interpret the top reply from an approver (or mark waiting if sender is not an approver). */
export function parseApprovalDecision(
  fromAddress: string,
  topText: string,
  approvers: string[] = DEFAULT_SET_APPROVERS,
): SetApprovalDecision {
  const sender = (fromAddress ?? "").trim().toLowerCase();
  const allowed = approvers.map((a) => a.trim().toLowerCase()).filter(Boolean);
  if (!allowed.includes(sender)) {
    return { kind: "waiting", reason: `Sender ${sender || "unknown"} is not an authorised set approver.` };
  }

  // Strip greeting and signature lines to find the meaningful decision line(s).
  const lines = topText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^(dear|hi|hello|thank|thanks|regards|best|kind regards|br,|sent from)/i.test(l));
  const decisionText = lines.slice(0, 4).join(" ").trim();
  const lower = decisionText.toLowerCase();

  if (!decisionText) {
    return { kind: "not_approved", approver: sender, line: "Empty reply from approver." };
  }

  // Explicit "All Shortlisted" / "All approved" / "Shortlisted all" (without exclusions like "except" / "drop").
  if (
    /\b(all\s+(?:are\s+)?(?:shortlisted|approved|ok|okay|good)|shortlisted\s+all|approved\s+all)\b/i.test(lower) &&
    !/\b(except|drop|reject|hold|not\s+suitable|only)\b/i.test(lower)
  ) {
    return { kind: "approved_all", approver: sender, line: decisionText };
  }

  // Partial picks: "1 and 3 only", "Shortlisted: 1, 3", "Drop 2", "Approved 1,2,4"
  const dropMatch = /\b(?:drop|reject|exclude|remove|not)\s+(?:no\.?\s*)?([\d,\s&and]+)/i.exec(lower);
  const pickMatch = /\b(?:shortlist(?:ed)?|approve(?:d)?|only|select(?:ed)?)\s*:?\s*(?:no\.?\s*)?([\d,\s&and]+)/i.exec(lower);
  const leadingNums = /^([\d,\s&and]+)\s*(?:only|shortlisted|approved)\b/i.exec(lower);

  const extractNums = (s: string) =>
    [...new Set((s.match(/\b\d{1,2}\b/g) ?? []).map(Number).filter((n) => n >= 1 && n <= 50))];

  if (dropMatch || pickMatch || leadingNums) {
    const droppedNumbers = dropMatch ? extractNums(dropMatch[1]) : [];
    const suggestedNumbers = pickMatch
      ? extractNums(pickMatch[1])
      : leadingNums
        ? extractNums(leadingNums[1])
        : [];
    if (suggestedNumbers.length > 0 || droppedNumbers.length > 0) {
      return {
        kind: "partial_suggestion",
        approver: sender,
        line: decisionText,
        suggestedNumbers,
        droppedNumbers,
      };
    }
  }

  // Hold / Not suitable / anything else unreadable
  return { kind: "not_approved", approver: sender, line: decisionText };
}

/** Extract HTML <table> blocks into 2D string grids. */
function extractHtmlTables(html: string): string[][][] {
  const tables: string[][][] = [];
  const tableRe = /<table\b[^>]*>([\s\S]*?)<\/table>/gi;
  let tm: RegExpExecArray | null;
  while ((tm = tableRe.exec(html)) !== null) {
    const rows: string[][] = [];
    const rowRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    let rm: RegExpExecArray | null;
    while ((rm = rowRe.exec(tm[1])) !== null) {
      const cells: string[] = [];
      const cellRe = /<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi;
      let cm: RegExpExecArray | null;
      while ((cm = cellRe.exec(rm[1])) !== null) {
        cells.push(decodeHtml(cm[1]).replace(/\n+/g, " ").trim());
      }
      if (cells.some((c) => c.length > 0)) rows.push(cells);
    }
    if (rows.length >= 2) tables.push(rows);
  }
  return tables;
}

/** Plain-text pipe-separated table fallback (e.g. "NO | NAME | AGE | ..."). */
function extractPipeTables(text: string): string[][][] {
  const tables: string[][][] = [];
  const lines = text.split(/\r?\n/);
  let current: string[][] = [];
  for (const line of lines) {
    if (line.includes("|")) {
      const cells = line.split("|").map((c) => c.trim());
      if (cells.length >= 3 && !cells.every((c) => /^[-:= ]*$/.test(c))) {
        current.push(cells);
        continue;
      }
    }
    if (current.length >= 2) tables.push(current);
    current = [];
  }
  if (current.length >= 2) tables.push(current);
  return tables;
}

function normHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function findCol(headers: string[], ...needles: string[]): number {
  const normed = headers.map(normHeader);
  for (const needle of needles) {
    const exact = normed.findIndex((h) => h === needle);
    if (exact >= 0) return exact;
  }
  for (const needle of needles) {
    const partial = normed.findIndex((h) => h.includes(needle));
    if (partial >= 0) return partial;
  }
  return -1;
}

/** Match an attachment filename to a candidate's full name (never guesses when ambiguous). */
export function matchAttachmentToCandidate(candidateName: string, attachments: string[]): string | null {
  const tokens = candidateName
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0 || attachments.length === 0) return null;

  // Prefer files whose name contains all tokens of the candidate's name.
  const fullHits = attachments.filter((a) => {
    const norm = a.toLowerCase().replace(/[^a-z0-9]+/g, " ");
    return tokens.every((t) => norm.includes(t));
  });
  if (fullHits.length === 1) return fullHits[0];

  // Fallback: first + last token match if at least 2 tokens exist.
  if (tokens.length >= 2) {
    const flHits = attachments.filter((a) => {
      const norm = a.toLowerCase().replace(/[^a-z0-9]+/g, " ");
      return norm.includes(tokens[0]) && norm.includes(tokens[tokens.length - 1]);
    });
    if (flHits.length === 1) return flHits[0];
  }
  return null;
}

/** Parse one inbound set-mail thread completely (pure). */
export function parseSetMailThread(
  mail: { from: string; subject: string; body: string; attachments?: string[] },
  approvers: string[] = DEFAULT_SET_APPROVERS,
  /** The TA's own mail: the table and the CVs are read from it, not from the reply that approves them. */
  original?: { body: string; attachments?: string[]; fromName?: string; whole: boolean },
): ParsedSetMail {
  const warnings: string[] = [];
  const rawBody = mail.body ?? "";
  const tableBody = original?.body ?? rawBody;
  const incomplete = !original?.whole && tableBody.length >= GRAPH_BODY_LIMIT;
  if (incomplete) {
    warnings.push("Email body reached the 20,000-character limit and may be incomplete — verify rows before sending.");
  }

  const subject = parseSetSubject(mail.subject);
  if (subject?.ambiguous) {
    warnings.push("The subject has extra dashes between role and location — please confirm the position.");
  }

  const { topText, quotedHtmlOrText, quotedFrom } = splitReplyThread(rawBody);
  const approval = parseApprovalDecision(mail.from, topText, approvers);

  // Extract tables from full body (HTML first, plain-text pipe fallback).
  const htmlTables = extractHtmlTables(tableBody);
  const tables = htmlTables.length > 0 ? htmlTables : extractPipeTables(decodeHtml(tableBody));

  let candidates: ParsedSetCandidate[] = [];
  let trackerRow: Record<string, string> | null = null;
  const attachments = original?.attachments ?? mail.attachments ?? [];

  for (const table of tables) {
    const header = table[0];
    const nameCol = findCol(header, "name", "candidate name", "candidate");
    const assigneeCol = findCol(header, "assignee", "sets", "no of l effort", "l effort", "scoop");

    if (nameCol >= 0 && candidates.length === 0) {
      const noCol = findCol(header, "no", "no.", "#");
      const ageCol = findCol(header, "age");
      const noticeCol = findCol(header, "notice", "notice period");
      const notesCol = findCol(header, "notes", "remarks", "experience", "profile");
      const companyCol = findCol(header, "current company", "company");
      const desigCol = findCol(header, "current designation", "designation", "current role");
      const curRemCol = findCol(header, "current remuneration", "current salary", "current package");
      const expRemCol = findCol(header, "expected remuneration", "expected salary", "expected package");

      candidates = table
        .slice(1)
        .map((row, idx) => {
          const name = (row[nameCol] ?? "").trim();
          const noRaw = noCol >= 0 ? Number((row[noCol] ?? "").replace(/[^0-9]/g, "")) : idx + 1;
          return {
            no: Number.isFinite(noRaw) && noRaw > 0 ? noRaw : idx + 1,
            name,
            age: ageCol >= 0 ? (row[ageCol] ?? "").trim() : "",
            notice: noticeCol >= 0 ? (row[noticeCol] ?? "").trim() : "",
            notes: notesCol >= 0 ? (row[notesCol] ?? "").trim() : "",
            currentCompany: companyCol >= 0 ? (row[companyCol] ?? "").trim() : "",
            currentDesignation: desigCol >= 0 ? (row[desigCol] ?? "").trim() : "",
            currentRemuneration: curRemCol >= 0 ? (row[curRemCol] ?? "").trim() : "",
            expectedRemuneration: expRemCol >= 0 ? (row[expRemCol] ?? "").trim() : "",
            attachmentName: matchAttachmentToCandidate(name, attachments),
          };
        })
        .filter((c) => c.name.length >= 2);
    } else if (assigneeCol >= 0 && !trackerRow && table.length >= 2) {
      const row = table[1];
      const map: Record<string, string> = {};
      header.forEach((h, i) => {
        if (h.trim()) map[h.trim()] = (row[i] ?? "").trim();
      });
      trackerRow = map;
    }
  }

  // Count cross-checks (table rows always win, discrepancies become warnings).
  if (subject?.claimedCount != null && candidates.length > 0 && subject.claimedCount !== candidates.length) {
    warnings.push(`The subject says ${subject.claimedCount} CVs, but the table has ${candidates.length} rows.`);
  }
  if (trackerRow) {
    const setsCell = Object.entries(trackerRow).find(([k]) => normHeader(k) === "sets")?.[1] ?? "";
    const trackerCvs = /(\d+)\s*cvs?/i.exec(setsCell);
    if (trackerCvs && candidates.length > 0 && Number(trackerCvs[1]) !== candidates.length) {
      warnings.push(`Tracker row says ${trackerCvs[1]} CVs, but the table has ${candidates.length}.`);
    }
  }
  const cvFiles = attachments.filter((a) => /\.(pdf|docx?)$/i.test(a));
  if (cvFiles.length > 0 && candidates.length > 0 && cvFiles.length !== candidates.length) {
    warnings.push(`${cvFiles.length} CV file(s) attached, but the table has ${candidates.length} candidates.`);
  }

  const sentByTa =
    (trackerRow ? Object.entries(trackerRow).find(([k]) => normHeader(k) === "assignee")?.[1] : null) ||
    quotedFrom ||
    original?.fromName ||
    null;

  return {
    subject,
    topReplyText: topText,
    quotedBody: quotedHtmlOrText,
    sentByTa: sentByTa?.trim() || null,
    approval,
    candidates,
    trackerRow,
    incomplete,
    warnings,
  };
}

export interface PositionMatchResult {
  matched: boolean;
  positionId: string | null;
  clientId: string | null;
  reason: string;
}

/**
 * Match a parsed set subject to exactly one open Ops position.
 * Order:
 *  1) existing thread already filed on a set
 *  2) client (name or shortCodes) + role (sameName) + location
 *  3) client + role when only one open position matches
 * Never guesses when 0 or 2+ positions match.
 */
export function matchSetPosition(input: {
  subject: ParsedSetSubject | null;
  threadPositionId?: string | null;
  clients: { id: string; name: string; shortCodes?: string[] }[];
  positions: { id: string; clientId: string | null; title: string; stage: string; requirementId: string | null }[];
  requirements: { id: string; fields: Record<string, string> }[];
}): PositionMatchResult {
  if (input.threadPositionId) {
    const pos = input.positions.find((p) => p.id === input.threadPositionId);
    if (pos) {
      return { matched: true, positionId: pos.id, clientId: pos.clientId, reason: "Matched to the thread's existing position." };
    }
  }

  const sub = input.subject;
  if (!sub) {
    return { matched: false, positionId: null, clientId: null, reason: "Subject does not follow SET n - CLIENT - ROLE format." };
  }
  if (sub.ambiguous) {
    return { matched: false, positionId: null, clientId: null, reason: "Subject has extra dashes between role and location — please file it." };
  }

  const matchingClients = input.clients.filter(
    (c) => sameName(c.name, sub.client) || (c.shortCodes ?? []).some((code) => sameName(code, sub.client)),
  );
  if (matchingClients.length === 0) {
    return { matched: false, positionId: null, clientId: null, reason: `Unknown client or short code "${sub.client}".` };
  }
  if (matchingClients.length > 1) {
    return { matched: false, positionId: null, clientId: null, reason: `More than one client matches "${sub.client}".` };
  }
  const client = matchingClients[0];

  const openForClient = input.positions.filter((p) => p.clientId === client.id && p.stage !== "closed");
  const byRole = openForClient.filter((p) => sameName(p.title, sub.position));

  if (byRole.length === 0) {
    return { matched: false, positionId: null, clientId: client.id, reason: `No open "${sub.position}" position found for ${client.name}.` };
  }
  if (byRole.length === 1) {
    return { matched: true, positionId: byRole[0].id, clientId: client.id, reason: `Matched ${client.name} · ${byRole[0].title}.` };
  }

  // Multiple open positions with same title → disambiguate using location against requirement.fields.locations.
  if (sub.location) {
    const locNorm = sub.location.toLowerCase();
    const byLoc = byRole.filter((p) => {
      const req = p.requirementId ? input.requirements.find((r) => r.id === p.requirementId) : null;
      const locs = (req?.fields.locations ?? req?.fields.location ?? "").toLowerCase();
      return locs.includes(locNorm);
    });
    if (byLoc.length === 1) {
      return { matched: true, positionId: byLoc[0].id, clientId: client.id, reason: `Matched ${client.name} · ${byLoc[0].title} (${sub.location}).` };
    }
  }

  return {
    matched: false,
    positionId: null,
    clientId: client.id,
    reason: `Multiple open "${sub.position}" positions exist for ${client.name} — please pick which one.`,
  };
}
