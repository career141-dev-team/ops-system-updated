/**
 * The demo (11 Dec, the owner on a position's empty tabs: "put dummy data here", then "not filled yet").
 *
 * The staged sample filled only a few positions, so most position pages showed empty Interviews, Offer and joining
 * and Guarantee tabs with zero counters. For the demo every sample position gets a full story:
 * - no interviews yet: two attended rounds (the last one "selected" when somebody was hired);
 * - no placement yet: the selected candidate placed and joined three weeks ago, a running 90-day guarantee, and a
 *   backup candidate booked for an interview next week (so the live counters read).
 *
 * Pure: returns new rows only, touches nothing.
 */
type Row = Record<string, unknown>;

const PEOPLE = ["Ishara Fernando", "Ruwan Jayasinghe", "Dilani Perera", "Kasun Wickrama", "Nimesha Silva", "Amal Gunawardena"];
const BACKUP = ["Tharindu Bandara", "Sachini Rathnayake", "Nuwan Herath", "Malsha Dias"];
const DAY = 86_400_000;

function interview(p: Row, i: number, r: number, name: string, app: string, at: number, done: boolean, selected: boolean): Row {
  return {
    id: `smp_ivf_${i}_${r}`, applicationTaId: app, openingTaId: p.openingTaId, positionId: p.id, clientId: p.clientId,
    candidateName: name, scheduler: "us", state: done ? "attended" : "booked", round: r, slots: [at], slotLoops: 0, at,
    format: r === 1 ? "Teams" : "In person", interviewers: [], whereOrLink: r === 1 ? "Link in the invite" : "Client's office",
    interviewTaId: null, inviteMessageId: null, attendedAt: done ? at : null,
    decision: done ? (selected ? "selected" : "next") : null,
    decisionReason: done ? (selected ? "Strong on the role; they want to make an offer." : "Good first round; they want a second look.") : null,
    decidedAt: done ? at + DAY : null, candidateFeedback: done ? "Liked the team and the role." : null, reason: null,
    ownerId: p.ownerId, createdAt: at - 3 * DAY, updatedAt: done ? at + DAY : at - 3 * DAY,
  };
}

export function fillSamplePositions(positions: Row[], interviews: Row[], placements: Row[], now: number) {
  const out = { interviews: [] as Row[], placements: [] as Row[], guarantees: [] as Row[] };
  positions.forEach((p, i) => {
    let hire = placements.find((pl) => pl.positionId === p.id);
    const name = (hire?.candidateName as string | undefined) ?? PEOPLE[i % PEOPLE.length];
    const app = (hire?.applicationTaId as string | undefined) ?? `ta_smp_fill_${i}`;
    if (!interviews.some((iv) => iv.positionId === p.id)) {
      out.interviews.push(interview(p, i, 1, name, app, now - 40 * DAY, true, false));
      out.interviews.push(interview(p, i, 2, name, app, now - 33 * DAY, true, true));
    }
    if (hire) return;
    const joined = now - 21 * DAY;
    hire = {
      id: `smp_plf_${i}`, placementTaId: `ta_smp_plf_${i}`, applicationTaId: app, openingTaId: p.openingTaId, positionId: p.id,
      clientId: p.clientId, candidateName: name, state: "joined", monthlySalary: 350000, basicSalary: 280000, allowances: 70000,
      package: "LKR 350,000 a month, gross", currency: "LKR", offerLetterFileRef: `ta_smp_offer_f${i}`, joinDate: joined,
      joinedAt: joined, dojHistory: [], feeMonths: 1, feeBasis: "gross", isReplacementOf: null, invoiceId: null, reason: null,
      noShowChoice: null, ownerId: p.ownerId, createdAt: now - 30 * DAY, updatedAt: joined,
    };
    out.placements.push(hire);
    out.guarantees.push({
      id: `smp_gf_${i}`, placementId: hire.id, openingTaId: p.openingTaId, clientId: p.clientId, candidateName: name,
      state: "running", startsAt: joined, endsAt: joined + 90 * DAY, feePaidAt: joined + 5 * DAY, leftAt: null, reason: null,
      deadlineAt: null, replacedByPlacementId: null, refundPct: null, refundAmount: null, decidedBy: null, decidedAt: null,
      ownerId: p.ownerId, createdAt: joined, updatedAt: joined,
    });
    const backup = BACKUP[i % BACKUP.length];
    out.interviews.push({ ...interview(p, i, 3, backup, `ta_smp_fillb_${i}`, now + (2 + (i % 5)) * DAY, false, false), round: 1, format: "Teams", whereOrLink: "Link in the invite" });
  });
  return out;
}
