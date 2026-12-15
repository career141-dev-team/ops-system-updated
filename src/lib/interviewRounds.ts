/**
 * The Interviews tab of a position, round by round (Pic 05, 15 Dec): each round's interviews, the ones that moved,
 * and the candidates who asked to withdraw. Round 3 and later are the finals. Pure, so the strip and the tables agree.
 */
type Iv = {
  id: string;
  round: number;
  state: string;
  at: number | null;
  candidateName: string;
  reason?: string | null;
  updatedAt: number;
  reschedules?: { from: number; to: number; at: number; reason: string }[];
};
type Pending = { interviewId: string; requestedAt: number; reason: string | null };

export type Withdrawal = { interviewId: string; candidateName: string; requestedAt: number; reason: string; approval: "Pending" | "Approved" };
export type Rescheduled = { interviewId: string; candidateName: string; to: number; confirmed: boolean };
export type RoundBucket<T extends Iv = Iv> = { interviews: T[]; reschedules: Rescheduled[]; withdrawals: Withdrawal[] };

/** 1, 2, or 3 for a final. */
export const roundKey = (round: number): 1 | 2 | 3 => (round >= 3 ? 3 : round === 2 ? 2 : 1);

export function interviewRounds<T extends Iv>(interviews: T[], pending: Pending[]): Record<1 | 2 | 3, RoundBucket<T>> {
  const out: Record<1 | 2 | 3, RoundBucket<T>> = {
    1: { interviews: [], reschedules: [], withdrawals: [] },
    2: { interviews: [], reschedules: [], withdrawals: [] },
    3: { interviews: [], reschedules: [], withdrawals: [] },
  };
  for (const iv of interviews) {
    const b = out[roundKey(iv.round)];
    b.interviews.push(iv);
    const last = iv.reschedules?.length ? iv.reschedules[iv.reschedules.length - 1] : null;
    if (last) b.reschedules.push({ interviewId: iv.id, candidateName: iv.candidateName, to: last.to, confirmed: iv.state === "booked" || iv.state === "reconfirmed" });
    const ask = pending.find((p) => p.interviewId === iv.id);
    if (ask) b.withdrawals.push({ interviewId: iv.id, candidateName: iv.candidateName, requestedAt: ask.requestedAt, reason: ask.reason ?? "", approval: "Pending" });
    else if (iv.state === "withdrew") b.withdrawals.push({ interviewId: iv.id, candidateName: iv.candidateName, requestedAt: iv.updatedAt, reason: iv.reason ?? "", approval: "Approved" });
  }
  return out;
}
