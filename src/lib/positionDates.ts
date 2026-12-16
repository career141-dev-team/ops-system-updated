/**
 * When a position was created and placed, and how long it was open (16 Dec, from the team's job order sheets:
 * a date is typed when something happens). A carried-over row (it has a sourceRef) carries the import's own
 * times, which are never shown as real dates: only what somebody typed or the sheets gave counts.
 * Placed (owner, 16 Dec) is the day the client took the candidate and the candidate took the offer, not the joining day.
 */
const DAY = 86_400_000;

type Position = {
  sourceRef?: string;
  receivedAt?: number | null;
  handedOverAt: number;
  createdAt: number;
  closedAt?: number | null;
  stage: string;
  boardStage?: string | null;
  boardStageAt?: number | null;
};
type Placement = { state: string; createdAt: number };

export function positionDates(p: Position, placements: Placement[], isPlaced: boolean, now: number) {
  const real = !p.sourceRef;
  const created = p.receivedAt ?? (real ? (p.handedOverAt ?? p.createdAt) : null);
  // A placement row appears when the offer is taken, so its own day is the placed day.
  const taken = placements.filter((x) => x.state !== "cancelled" && x.state !== "no_show").map((x) => x.createdAt);
  const closed = real && p.stage === "closed" ? (p.closedAt ?? null) : null;
  const over = p.boardStage ? p.boardStage === "placed" || p.boardStage === "lost" : p.stage === "closed";
  const picked = over ? (p.boardStageAt ?? null) : null;
  const placed = isPlaced ? (picked ?? (taken.length ? Math.max(...taken) : null) ?? closed) : null;
  const ended = placed ?? picked ?? closed;
  // Over, but nobody knows which day: no count rather than one that keeps growing.
  const days = created === null || (over && ended === null) ? null : Math.max(0, Math.floor(((ended ?? now) - created) / DAY));
  return { created, placed, days };
}

/** "16 Nov 2026", Colombo time; a dash when the date is not known. */
export const dateWords = (at: number | null | undefined) =>
  at ? new Date(at + 5.5 * 3_600_000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "—";
