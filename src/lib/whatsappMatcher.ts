/**
 * Pure short-name matcher for WhatsApp chat uploads (16 Dec Ops meeting, Workstream 4).
 *
 * Clients in WhatsApp groups rarely write full names ("Kasun", "Mr. Silva", "Chaminda").
 * We match ONLY against candidates in the Internal Shortlist of the linked client's open positions:
 * - 1 unambiguous match -> "exact" (pre-selects with CV link & set number)
 * - 2+ matches          -> "ambiguous" (offers choices for human confirmation; never guesses)
 * - 0 matches           -> "unmatched" (lets Ops pick manually or skip)
 */
import type { Id, OpsDatabase } from "@/data/types";
import { isCandidateExternallyShortlisted } from "./setSubmissions";

export interface InternalCandidatePoolItem {
  positionId: Id;
  positionTitle: string;
  setId: Id;
  setNumber: number;
  applicationTaId: string;
  fullName: string;
  fileId: Id | null;
  phone: string | null;
  alreadyExternal: boolean;
}

export type ShortNameMatch =
  | { query: string; status: "exact"; match: InternalCandidatePoolItem }
  | { query: string; status: "ambiguous"; options: InternalCandidatePoolItem[] }
  | { query: string; status: "unmatched"; options: [] };

const HONORIFICS = /^(mr|mrs|ms|miss|dr|eng|prof)\.?\s+/i;

function cleanTokens(raw: string): string[] {
  return raw
    .trim()
    .replace(HONORIFICS, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

/** Match one short/partial name against the client's internal shortlist pool. */
export function matchOneShortName(query: string, pool: InternalCandidatePoolItem[]): ShortNameMatch {
  const qTokens = cleanTokens(query);
  if (qTokens.length === 0 || pool.length === 0) {
    return { query, status: "unmatched", options: [] };
  }

  // 1. Exact full-name match (case-insensitive, ignoring honorifics).
  const qJoined = qTokens.join(" ");
  const exactFull = pool.filter((p) => cleanTokens(p.fullName).join(" ") === qJoined);
  if (exactFull.length === 1) return { query, status: "exact", match: exactFull[0] };
  if (exactFull.length > 1) return { query, status: "ambiguous", options: exactFull };

  // 2. Every query token matches a whole word in the candidate's full name (e.g. "Mr. Silva" -> "Ruwan Silva").
  const wordHits = pool.filter((p) => {
    const pTokens = cleanTokens(p.fullName);
    return qTokens.every((qt) => pTokens.includes(qt));
  });
  if (wordHits.length === 1) return { query, status: "exact", match: wordHits[0] };
  if (wordHits.length > 1) return { query, status: "ambiguous", options: wordHits };

  // 3. Prefix match on tokens (min 3 chars) for nicknames/shortened names (e.g. "Chami" -> "Chaminda").
  if (qTokens.every((t) => t.length >= 3)) {
    const prefixHits = pool.filter((p) => {
      const pTokens = cleanTokens(p.fullName);
      return qTokens.every((qt) => pTokens.some((pt) => pt.startsWith(qt)));
    });
    if (prefixHits.length === 1) return { query, status: "exact", match: prefixHits[0] };
    if (prefixHits.length > 1) return { query, status: "ambiguous", options: prefixHits };
  }

  return { query, status: "unmatched", options: [] };
}

/** Match a list of extracted short names against the client's internal shortlist pool. */
export function matchShortNamesToInternalShortlist(
  extractedNames: string[],
  pool: InternalCandidatePoolItem[],
): ShortNameMatch[] {
  const seen = new Set<string>();
  const unique = extractedNames
    .map((n) => n.trim())
    .filter((n) => {
      const k = n.toLowerCase();
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  return unique.map((q) => matchOneShortName(q, pool));
}

/**
 * Build the Internal Shortlist candidate pool for a linked client and/or position (Workstream 4).
 * Scopes to the linked position if set, else the linked client's open positions, else all open positions.
 * Pulls phone numbers from `manualCandidates` when available so Ops can call directly from the match row.
 */
export function buildInternalCandidatePool(
  db: Pick<OpsDatabase, "positions" | "clientSets">,
  scope: { clientId?: Id | null; positionId?: Id | null },
): InternalCandidatePoolItem[] {
  const openPositions = db.positions.filter((p) => {
    if (p.stage === "closed" || p.stage === "lost" || p.stage === "not_practical") return false;
    if (scope.positionId) return p.id === scope.positionId;
    if (scope.clientId) return p.clientId === scope.clientId;
    return true;
  });

  const byKey = new Map<string, InternalCandidatePoolItem>();
  for (const pos of openPositions) {
    if (!pos.openingTaId) continue;
    const sets = db.clientSets
      .filter((s) => s.openingTaId === pos.openingTaId && s.state !== "withdrawn")
      .sort((a, b) => a.setNumber - b.setNumber);
    for (const set of sets) {
      for (const c of set.candidates) {
        if (c.decision === "rejected") continue;
        const manual = pos.manualCandidates?.find((m) => m.id === c.applicationTaId);
        const key = `${pos.id}|${c.applicationTaId}`;
        byKey.set(key, {
          positionId: pos.id,
          positionTitle: pos.title,
          setId: set.id,
          setNumber: set.setNumber,
          applicationTaId: c.applicationTaId,
          fullName: c.name,
          fileId: c.fileId ?? manual?.cvFileId ?? null,
          phone: manual?.phone ?? null,
          alreadyExternal: isCandidateExternallyShortlisted(c),
        });
      }
    }
  }
  return [...byKey.values()];
}
