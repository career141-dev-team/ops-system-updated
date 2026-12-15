/**
 * The four numbers at the head of a position (Pic 03): internal shortlist,
 * external shortlist (and how many sets), interviews, finals. One rule here so the
 * header, the Overview and the Sets tab cannot disagree (15 Dec).
 */
type Cand = { id: string; level: string };
type SetLike = { state: string; candidates: { applicationTaId: string; internalInterview?: { outcome?: string } | null }[] };
type IvLike = { round: number; state?: string };

const EXTERNAL_LEVELS = ["external", "interview", "joining", "guarantee"];

/** Round 1 and 2 are the first and second interview; from round 3 it is a final. */
export const FINAL_ROUND = 3;

export function shortlistCounts(i: { candidates: Cand[]; sets: SetLike[]; interviews: IvLike[] }) {
  const passed = new Set(
    i.sets.flatMap((s) => s.candidates.filter((c) => c.internalInterview?.outcome === "pass").map((c) => c.applicationTaId)),
  );
  const sentSets = i.sets.filter((s) => s.state === "sent");
  const sent = new Set(sentSets.flatMap((s) => s.candidates.map((c) => c.applicationTaId)));
  const internal = i.candidates.filter((c) => passed.has(c.id) || c.level === "internal").length;
  const external = i.candidates.filter((c) => sent.has(c.id) || EXTERNAL_LEVELS.includes(c.level)).length;
  return {
    internal,
    external,
    externalSets: sentSets.length,
    interviews: i.interviews.length,
    finals: i.interviews.filter((iv) => iv.round >= FINAL_ROUND).length,
  };
}
