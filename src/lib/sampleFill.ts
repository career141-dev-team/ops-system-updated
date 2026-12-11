/**
 * The demo (11 Dec, the owner on a position's empty Interviews tab: "is it possible to put dummy data here?").
 *
 * The staged sample put interviews on a few positions only, so most position pages showed "Nobody has been
 * interviewed yet". This gives every sample position that has none an interview history: a placed role gets the
 * hire's own two rounds (the last one "selected"), any other role gets one candidate through to round two.
 * Guarantees are left alone: one starts only when the hire joins, and the sample already has one for every join.
 *
 * Pure: returns new interview rows, touches nothing.
 */
type Row = Record<string, unknown>;

const PEOPLE = ["Ishara Fernando", "Ruwan Jayasinghe", "Dilani Perera", "Kasun Wickrama", "Nimesha Silva", "Amal Gunawardena"];
const DAY = 86_400_000;

export function fillSampleInterviews(positions: Row[], interviews: Row[], placements: Row[], now: number): Row[] {
  const out: Row[] = [];
  positions.forEach((p, i) => {
    if (interviews.some((iv) => iv.positionId === p.id)) return;
    const hire = placements.find((pl) => pl.positionId === p.id);
    const name = (hire?.candidateName as string | undefined) ?? PEOPLE[i % PEOPLE.length];
    const app = (hire?.applicationTaId as string | undefined) ?? `ta_smp_fill_${i}`;
    const rounds = hire ? 2 : 1;
    for (let r = 1; r <= rounds; r++) {
      const at = now - (rounds - r + 2) * 5 * DAY;
      out.push({
        id: `smp_ivf_${i}_${r}`, applicationTaId: app, openingTaId: p.openingTaId, positionId: p.id, clientId: p.clientId,
        candidateName: name, scheduler: "us", state: "attended", round: r, slots: [at], slotLoops: 0, at,
        format: r === 1 ? "Teams" : "In person", interviewers: [], whereOrLink: r === 1 ? "Link in the invite" : "Client's office",
        interviewTaId: null, inviteMessageId: null, attendedAt: at,
        decision: r === rounds && hire ? "selected" : "next",
        decisionReason: r === rounds && hire ? "Strong on the role; they want to make an offer." : "Good first round; they want a second look.",
        decidedAt: at + DAY, candidateFeedback: "Liked the team and the role.", reason: null,
        ownerId: p.ownerId, createdAt: at - 3 * DAY, updatedAt: at + DAY,
      });
    }
  });
  return out;
}
