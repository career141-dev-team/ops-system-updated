/**
 * The two role-page boards (v6 R4 and R5, 19 Nov): who is at which step from offer to joining, and who is
 * inside the guarantee. Pure: rows in, columns out, so every case is testable.
 */
import { WARN_DAY } from "@/lib/guarantee";
import { missingPlacementFields } from "@/lib/money";

const DAY = 86_400_000;

export interface PlacementRow {
  id: string;
  candidateName: string;
  state: string;
  joinDate: number | null;
  joinedAt: number | null;
  monthlySalary: number | null;
  offerLetterFileRef: string | null;
  /** The Ops lead's acceptance date (21 Dec): recorded by hand, it counts as accepted like the signed letter. */
  offerJoining?: { acceptedAt?: number | null } | null;
}

export type OfferColumn = "offer" | "missing" | "joining" | "joined" | "didNotJoin";

/** Which column a placement sits in. Cancelled ones are not on the board. */
export function offerColumn(p: PlacementRow, addressKnown: boolean): OfferColumn | null {
  if (p.state === "cancelled") return null;
  if (p.state === "joined") return "joined";
  if (p.state === "no_show") return "didNotJoin";
  if (!p.joinDate) return "offer";
  if (missingPlacementFields(p).length > 0 || !addressKnown) return "missing";
  return "joining";
}

/**
 * The step of Offered, Accepted, Details collection, Pre-joining follow-up, Joined (1 to 5) a placement is at now;
 * 0 for one that did not join or was cancelled (15 Dec). The signed offer letter back is what "accepted" means,
 * and so is an acceptance date recorded by hand (21 Dec).
 */
export function offerStage(p: PlacementRow, addressKnown: boolean): 0 | 1 | 2 | 3 | 4 | 5 {
  const col = offerColumn(p, addressKnown);
  const accepted = Boolean(p.offerLetterFileRef || p.offerJoining?.acceptedAt);
  if (col === "joined") return 5;
  if (col === "joining") return 4;
  if (col === "missing") return accepted ? 3 : 1;
  if (col === "offer") return accepted ? 2 : 1;
  return 0;
}

/** What is missing on a placed person, in words ("Invoice address missing"). */
export function missingInWords(p: PlacementRow, addressKnown: boolean): string[] {
  const out = missingPlacementFields(p).map((m) => m[0].toUpperCase() + m.slice(1) + " missing");
  if (!addressKnown) out.push("Invoice address missing");
  return out;
}

export interface GuaranteeRow {
  id: string;
  state: string;
  startsAt: number;
  endsAt: number;
}
export type GuaranteeColumn = "in" | "call" | "leaver" | "ended";

export function guaranteeDay(g: GuaranteeRow, now: number, total = 90): number {
  return Math.max(1, Math.min(total, Math.ceil((now - g.startsAt) / DAY)));
}

export function guaranteeColumn(g: GuaranteeRow, now: number): GuaranteeColumn {
  if (g.state === "replacing" || g.state === "refund_pending") return "leaver";
  if (["ended_clean", "replaced", "refunded", "void"].includes(g.state)) return "ended";
  const total = Math.max(1, Math.round((g.endsAt - g.startsAt) / DAY));
  return g.state === "warned" || guaranteeDay(g, now, total) >= WARN_DAY ? "call" : "in";
}

/** A placement an ops person added by hand (18 Dec): TA does not know it, so nothing about it is ever sent to TA. */
export const HAND_PREFIX = "hand:";
export const isHandPlacement = (placementTaId: string): boolean => placementTaId.startsWith(HAND_PREFIX);

type Placed = { placementTaId: string; positionId: string | null; candidateName: string; state: string };
const nameKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");
const ENDED = ["no_show", "cancelled", "fell_through"];

/** Somebody still on this position's Offer and Joining under the same name: a second hand entry is refused (21 Dec). */
export function liveOnOffer<P extends Placed>(placements: P[], positionId: string, name: string): P | null {
  return placements.find((p) => p.positionId === positionId && nameKey(p.candidateName) === nameKey(name) && !ENDED.includes(p.state)) ?? null;
}

/**
 * When TA later places somebody an ops person already added by hand, TA's placement takes over the hand one
 * instead of making a second (21 Dec): two placements for one person would draft two invoices.
 */
export function handTwin<P extends Placed>(placements: P[], positionId: string | null, name: string): P | null {
  if (!positionId) return null;
  return placements.find((p) => isHandPlacement(p.placementTaId) && p.positionId === positionId && nameKey(p.candidateName) === nameKey(name) && !ENDED.includes(p.state)) ?? null;
}

/** What the "Add to Offer and Joining" form needs: a name; a salary and a joining day only when typed. */
export function readNewOffer(input: { name: string; salary: string; joinDate: string }):
  | { offer: { name: string; salary: number | null; joinDate: string | null } }
  | { problem: string } {
  const name = input.name.trim();
  if (name.length < 2) return { problem: "Write the candidate's name." };
  const rawSalary = input.salary.replace(/[,\s]/g, "");
  const salary = rawSalary ? Number(rawSalary) : null;
  if (salary !== null && (!Number.isFinite(salary) || salary <= 0)) return { problem: "The monthly package must be a number, like 300000." };
  const joinDate = input.joinDate.trim();
  if (joinDate && !/^\d{4}-\d{2}-\d{2}$/.test(joinDate)) return { problem: "Pick the expected joining day from the calendar." };
  return { offer: { name, salary, joinDate: joinDate || null } };
}
