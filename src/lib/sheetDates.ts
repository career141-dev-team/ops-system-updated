/**
 * Dates from the job order workbook's HOLD, PLACED, LOST and ACTIVE tabs onto positions already in Ops (16 Dec).
 * Pure: it only says what to fill. It never changes a stage and never writes over a date somebody typed.
 */
import { nameKey } from "@/lib/leads";

export type SheetRow = { client: string; title: string; tab: "active" | "hold" | "placed" | "lost"; start: number | null; end: number | null };
type Position = { id: string; clientId: string | null; title: string; stage: string; receivedAt?: number | null; boardStageAt?: number | null };
type Patch = { id: string; receivedAt?: number; boardStageAt?: number };

const titleKey = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");

export function planSheetDates(rows: SheetRow[], positions: Position[], clients: { id: string; name: string }[]) {
  const clientKey = new Map(clients.map((c) => [c.id, nameKey(c.name)]));
  const byKey = new Map<string, SheetRow[]>();
  for (const r of rows) {
    const key = nameKey(r.client) + "|" + titleKey(r.title);
    byKey.set(key, [...(byKey.get(key) ?? []), r]);
  }
  const patches: Patch[] = [];
  let matched = 0;
  let closedButSheetSaysPlaced = 0;
  for (const p of positions) {
    const mine = byKey.get((clientKey.get(p.clientId ?? "") ?? "") + "|" + titleKey(p.title));
    if (!mine) continue;
    matched++;
    // Latest event wins.
    const last = [...mine].sort((a, b) => (b.end ?? b.start ?? 0) - (a.end ?? a.start ?? 0))[0];
    const patch: Patch = { id: p.id };
    const start = last.start ?? mine.find((r) => r.start !== null)?.start ?? null;
    if (!p.receivedAt && start !== null) patch.receivedAt = start;
    // The end date only where the sheet and Ops agree on what happened.
    const agrees = (last.tab === "hold" && p.stage === "on_hold") || ((last.tab === "placed" || last.tab === "lost") && p.stage === "closed");
    if (!p.boardStageAt && last.end !== null && agrees) patch.boardStageAt = last.end;
    if (last.tab === "placed" && p.stage === "closed") closedButSheetSaysPlaced++;
    if (patch.receivedAt || patch.boardStageAt) patches.push(patch);
  }
  return { patches, matched, closedButSheetSaysPlaced };
}
