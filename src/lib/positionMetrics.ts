/**
 * Pure business rules for Phase 2: Job Orders & Positions (14 Dec, P2 — A4–A10, B1–B3).
 *
 * - 6 Positions landing tiles (Priority [overlapping], Active, Fence, Hold, Placed, Lost).
 * - Conversion rate (distinct placed / distinct externally submitted, "Unavailable" on 0).
 * - Order register counts (received orders vs activated positions vs total headcount).
 * - Formula-safe CSV export for Position History.
 */
import type { OpsClientSet, OpsPlacement, OpsPosition, OpsRequirement } from "@/data/types";
import { COLOMBO_OFFSET_MS } from "./calendar";

export type PositionTileKey = "priority" | "active" | "fence" | "hold" | "placed" | "lost";

export interface PositionTileInput {
  id: string;
  stage: string;
  closed: boolean;
  onHold: boolean;
  needsYou: boolean;
  priority: string;
  openingTaId?: string | null;
  agreementPending?: boolean;
  orderOutcome?: string;
  placedCount?: number;
  /** Roles to fill; unknown counts as one. */
  headcount?: number | null;
}

export interface PositionTileCounts {
  total: number;
  /** Overlapping attention / P1–P2 filter — never summed into total. */
  priority: number;
  active: number;
  /** Awaiting TA confirmation, draft, or unsigned client agreement. */
  fence: number;
  hold: number;
  placed: number;
  lost: number;
}

/** Classifies a position into its exclusive primary bucket (active | fence | hold | placed | lost). */
export function primaryTileOf(r: PositionTileInput): Exclude<PositionTileKey, "priority"> {
  if (r.orderOutcome === "impractical") return "lost";
  if ((r.placedCount ?? 0) > 0 && r.closed) return "placed";
  if (r.closed) return "lost";
  // Placed means the role is filled: 1 of 3 placed is still an active search (15 Dec).
  if ((r.placedCount ?? 0) > 0 && (r.placedCount ?? 0) >= (r.headcount || 1)) return "placed";
  if (r.onHold || r.orderOutcome === "paused") return "hold";
  if (r.stage === "draft" || !r.openingTaId || r.agreementPending) return "fence";
  return "active";
}

/** True when a row belongs to the overlapping Priority tile (open + P1/P2 or needs attention). */
export function isPriorityTileRow(r: PositionTileInput): boolean {
  if (r.closed || r.orderOutcome === "impractical") return false;
  return r.priority === "P1" || r.priority === "P2" || r.needsYou;
}

export function positionTileCounts(rows: PositionTileInput[]): PositionTileCounts {
  const counts: PositionTileCounts = {
    total: rows.length,
    priority: 0,
    active: 0,
    fence: 0,
    hold: 0,
    placed: 0,
    lost: 0,
  };
  for (const r of rows) {
    if (isPriorityTileRow(r)) counts.priority++;
    const bucket = primaryTileOf(r);
    counts[bucket]++;
  }
  return counts;
}

export interface ConversionMetric {
  placed: number;
  submitted: number;
  pct: number | null;
  label: string;
}

/**
 * Conversion rate (Section 6 Overview):
 * distinct placed applications divided by distinct externally submitted applications for this opening.
 * Returns "Unavailable" when denominator is 0.
 */
export function positionConversion(
  sentSets: Pick<OpsClientSet, "state" | "candidates">[],
  placements: Pick<OpsPlacement, "state" | "applicationTaId" | "candidateName">[],
): ConversionMetric {
  const submitted = new Set<string>();
  for (const s of sentSets) {
    if (s.state !== "sent") continue;
    for (const c of s.candidates) {
      if (c.applicationTaId) submitted.add(c.applicationTaId);
    }
  }
  const placed = new Set<string>();
  for (const p of placements) {
    if (p.state === "cancelled" || p.state === "no_show") continue;
    placed.add(p.applicationTaId || p.candidateName.toLowerCase());
  }
  if (submitted.size === 0) {
    return { placed: placed.size, submitted: 0, pct: null, label: "Unavailable" };
  }
  const pct = Math.round((placed.size / submitted.size) * 100);
  return { placed: placed.size, submitted: submitted.size, pct, label: `${pct}% (${placed.size}/${submitted.size})` };
}

/** Reports received orders separately from activated positions and total headcount (A8). */
export function orderRegisterSummary(
  positions: Pick<OpsPosition, "id" | "stage" | "orderOutcome" | "openingTaId" | "requirementId">[],
  requirements: Pick<OpsRequirement, "id" | "fields" | "practical">[],
): { received: number; activated: number; draft: number; impractical: number; headcount: number } {
  const reqById = new Map(requirements.map((r) => [r.id, r]));
  let activated = 0;
  let draft = 0;
  let impractical = 0;
  let headcount = 0;
  for (const p of positions) {
    const req = p.requirementId ? reqById.get(p.requirementId) : null;
    const hc = Number(req?.fields?.headcount ?? "1");
    headcount += Number.isFinite(hc) && hc > 0 ? hc : 1;
    if (p.orderOutcome === "impractical" || req?.practical === false) {
      impractical++;
    } else if (p.stage === "draft" && !p.openingTaId) {
      draft++;
    } else {
      activated++;
    }
  }
  return { received: positions.length, activated, draft, impractical, headcount };
}

export interface HistoryExportRow {
  at: number;
  kind: string;
  said: string;
  by: string;
  status: string;
}

/** Defuses spreadsheet formula injection (=, +, -, @, tab, CR) and quotes CSV cells safely. */
export function csvSafeCell(raw: string): string {
  const s = String(raw ?? "").replace(/\r?\n/g, " ");
  const defused = /^[=+\-@\t]/.test(s) ? "'" + s : s;
  return '"' + defused.replace(/"/g, '""') + '"';
}

export function historyCsv(rows: HistoryExportRow[]): string {
  const header = ["Date/Time (Colombo)", "Type", "Details", "Actor", "Status"].map(csvSafeCell).join(",");
  const lines = rows.map((r) => {
    const iso = new Date(r.at + COLOMBO_OFFSET_MS).toISOString().replace("T", " ").slice(0, 16);
    return [iso, r.kind, r.said, r.by, r.status].map(csvSafeCell).join(",");
  });
  return [header, ...lines].join("\r\n") + "\r\n";
}
