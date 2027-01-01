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

export type OrderIv = {
  id: string;
  applicationTaId: string;
  round: number;
  state: string;
  decision?: string | null;
  at: number | null;
};

export type RoundAvailability = {
  allowed: boolean;
  reason: string | null;
  /** The previous round's scheduled time, when the next round must come after it. */
  afterAt: number | null;
};

/**
 * The active interview for one round (ignoring cancelled/withdrawn). If a round was
 * re-booked after a no-show and later held, prefer the held row (and one with decision "next").
 */
function pickInRound(theirs: OrderIv[], r: 1 | 2 | 3): OrderIv | null {
  const inR = theirs.filter((iv) => roundKey(iv.round) === r);
  if (!inR.length) return null;
  const nextAttended = [...inR].reverse().find((iv) => iv.state === "attended" && iv.decision === "next");
  if (nextAttended) return nextAttended;
  const attended = [...inR].reverse().find((iv) => iv.state === "attended");
  if (attended) return attended;
  return inR[inR.length - 1];
}

/**
 * Pure rule (1 Jan 2027): why a candidate cannot be booked for `targetRound` (and optionally at `at`),
 * or null when allowed.
 *
 * - Stage 2 requires Stage 1 to be held ("attended") with client feedback "next" (Another round).
 * - Final (round 3) requires Stage 2 to be held ("attended") with client feedback "next" (Another round).
 * - A later round must be scheduled after the previous round's date & time.
 * - A round that is already held cannot be booked again.
 */
export function problemWithRoundOrder(input: {
  interviews: OrderIv[];
  applicationTaId: string;
  targetRound: number;
  at?: number | null;
  /** Ignore this interview id when editing or rescheduling an existing row. */
  ignoreInterviewId?: string | null;
  /** Format a timestamp for the refusal sentence (e.g. Colombo words). */
  formatWhen?: (at: number) => string;
}): string | null {
  if (!Number.isInteger(input.targetRound) || input.targetRound < 1 || input.targetRound > 3) {
    return "Choose Stage 1, Stage 2 or the Final: a position has at most three interview rounds.";
  }
  const target = roundKey(input.targetRound);
  const theirs = input.interviews.filter(
    (iv) => iv.applicationTaId === input.applicationTaId && !OFF.has(iv.state) && iv.id !== input.ignoreInterviewId,
  );

  const same = pickInRound(theirs, target);
  if (same && same.state === "attended") {
    if (!same.decision) {
      return `${stageLabel(target)} is already completed. Record the client's feedback first.`;
    }
    if (same.decision === "next" && target < 3) {
      return `${stageLabel(target)} is already completed. Book ${stageLabel(target + 1)} instead.`;
    }
    if (same.decision === "selected") {
      return `The client has already selected this candidate in ${stageLabel(target)}.`;
    }
    if (same.decision === "rejected") {
      return `The client has already rejected this candidate after ${stageLabel(target)}.`;
    }
    return `${stageLabel(target)} is already completed.`;
  }

  if (target > 1) {
    const prevRound = (target - 1) as 1 | 2;
    const prev = pickInRound(theirs, prevRound);
    if (!prev) {
      return `Cannot book ${stageLabel(target)} yet. Complete ${stageLabel(prevRound)} and record the client's feedback first.`;
    }
    if (prev.state !== "attended") {
      if (prev.state === "no_show") {
        return `Cannot book ${stageLabel(target)} yet. ${stageLabel(prevRound)} was a no-show — re-book and complete ${stageLabel(prevRound)} with client feedback first.`;
      }
      return `Cannot book ${stageLabel(target)} yet. ${stageLabel(prevRound)} has not happened yet — complete it and record the client's feedback first.`;
    }
    if (!prev.decision) {
      return `Cannot book ${stageLabel(target)} yet. Record the client's feedback for ${stageLabel(prevRound)} first.`;
    }
    if (prev.decision === "rejected") {
      return `Cannot book ${stageLabel(target)}. The client rejected this candidate after ${stageLabel(prevRound)}.`;
    }
    if (prev.decision === "selected") {
      return `Cannot book ${stageLabel(target)}. The client has already selected this candidate after ${stageLabel(prevRound)}.`;
    }
    if (prev.decision !== "next") {
      return `Cannot book ${stageLabel(target)} yet. Client feedback for ${stageLabel(prevRound)} must move the candidate to the next round.`;
    }
    if (input.at != null && Number.isFinite(input.at) && prev.at !== null && input.at <= prev.at) {
      const when = input.formatWhen ? input.formatWhen(prev.at) : new Date(prev.at).toISOString();
      return `${stageLabel(target)} must be scheduled after ${stageLabel(prevRound)} (${when}).`;
    }
  }

  return null;
}

/** Per-round lock state and previous-round time for the booking modal. */
export function roundAvailabilityMap(
  interviews: OrderIv[],
  applicationTaId: string,
  ignoreInterviewId?: string | null,
): Record<1 | 2 | 3, RoundAvailability> {
  const theirs = interviews.filter(
    (iv) => iv.applicationTaId === applicationTaId && !OFF.has(iv.state) && iv.id !== ignoreInterviewId,
  );
  const forRound = (r: 1 | 2 | 3): RoundAvailability => {
    const reason = problemWithRoundOrder({
      interviews,
      applicationTaId,
      targetRound: r,
      ignoreInterviewId,
    });
    const prev = r > 1 ? pickInRound(theirs, (r - 1) as 1 | 2) : null;
    return {
      allowed: reason === null,
      reason,
      afterAt: prev?.at ?? null,
    };
  };
  return {
    1: forRound(1),
    2: forRound(2),
    3: forRound(3),
  };
}
