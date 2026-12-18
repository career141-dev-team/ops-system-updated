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
export type Rescheduled = { interviewId: string; candidateName: string; stage: string; to: number; reason: string; confirmed: boolean };
export type RoundBucket<T extends Iv = Iv> = { interviews: T[]; reschedules: Rescheduled[]; withdrawals: Withdrawal[] };

/** 1, 2, or 3 for a final. */
export const roundKey = (round: number): 1 | 2 | 3 => (round >= 3 ? 3 : round === 2 ? 2 : 1);

/** "Stage 1", "Stage 2" or "Final": how the ops team names a round (17 Dec). */
export const stageLabel = (round: number): string => (round >= 3 ? "Final" : "Stage " + roundKey(round));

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
    if (last) b.reschedules.push({ interviewId: iv.id, candidateName: iv.candidateName, stage: stageLabel(iv.round), to: last.to, reason: last.reason ?? "", confirmed: iv.state === "booked" || iv.state === "reconfirmed" });
    const ask = pending.find((p) => p.interviewId === iv.id);
    if (ask) b.withdrawals.push({ interviewId: iv.id, candidateName: iv.candidateName, requestedAt: ask.requestedAt, reason: ask.reason ?? "", approval: "Pending" });
    else if (iv.state === "withdrew") b.withdrawals.push({ interviewId: iv.id, candidateName: iv.candidateName, requestedAt: iv.updatedAt, reason: iv.reason ?? "", approval: "Approved" });
  }
  return out;
}

type RoundIv = { applicationTaId: string; candidateName: string; round: number; state: string; decision?: string | null; id: string };
const OFF = new Set(["cancelled", "withdrew"]);

/**
 * The round to book next for a candidate (owner, 16 Dec): Stage 1 at first; one round on after the client asks for
 * another; never past the Final, which is round 3. An interview that was called off is booked again in its round.
 */
export function nextRoundFor(interviews: RoundIv[], applicationTaId: string): number {
  const theirs = interviews.filter((iv) => iv.applicationTaId === applicationTaId && !OFF.has(iv.state));
  if (theirs.length === 0) return 1;
  const last = theirs.reduce((a, b) => (b.round > a.round ? b : a));
  return last.decision === "next" ? Math.min(3, last.round + 1) : Math.min(3, last.round);
}

/** Who the client wants in a round but has no interview in it yet: shown at the top of that round's table. */
export function waitingForRound(interviews: RoundIv[], round: 2 | 3): { applicationTaId: string; candidateName: string; afterInterviewId: string }[] {
  const out: { applicationTaId: string; candidateName: string; afterInterviewId: string }[] = [];
  for (const id of new Set(interviews.map((iv) => iv.applicationTaId))) {
    const theirs = interviews.filter((iv) => iv.applicationTaId === id && !OFF.has(iv.state));
    if (!theirs.length) continue;
    const last = theirs.reduce((a, b) => (b.round > a.round ? b : a));
    if (last.decision === "next" && Math.min(3, last.round + 1) === round && roundKey(last.round) < round) {
      out.push({ applicationTaId: id, candidateName: last.candidateName, afterInterviewId: last.id });
    }
  }
  return out;
}
