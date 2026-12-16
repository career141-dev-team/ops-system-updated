/**
 * The four numbers at the head of a position (Pic 03; updated 16 Dec Ops meeting):
 * internal shortlist (approved sets), external shortlist (client picked for interview), interviews, finals.
 * One rule here so the header, the Overview, the Sets tab, and the Interviews tab cannot disagree.
 */
import { isCandidateExternallyShortlisted } from "./setSubmissions";

type Cand = { id: string; level: string };
type SetLike = {
  state: string;
  candidates: {
    applicationTaId: string;
    internalInterview?: { outcome?: string } | null;
    shortlistStage?: "internal" | "external";
    decision?: string | null;
  }[];
};
type IvLike = { round: number; state?: string };

const EXTERNAL_LEVELS = ["external", "interview", "joining", "guarantee"];

/** Round 1 and 2 are the first and second interview; from round 3 it is a final. */
export const FINAL_ROUND = 3;

export function shortlistCounts(i: { candidates: Cand[]; sets: SetLike[]; interviews: IvLike[] }) {
  const activeSets = i.sets.filter((s) => s.state !== "withdrawn");
  const passed = new Set(
    activeSets.flatMap((s) =>
      s.candidates
        .filter((c) => c.internalInterview?.outcome === "pass" || c.shortlistStage === "internal")
        .map((c) => c.applicationTaId),
    ),
  );
  const externalFromSets = new Set(
    activeSets.flatMap((s) => s.candidates.filter((c) => isCandidateExternallyShortlisted(c)).map((c) => c.applicationTaId)),
  );
  const setsWithExternal = activeSets.filter((s) => s.candidates.some((c) => isCandidateExternallyShortlisted(c))).length;
  const sentSets = activeSets.filter((s) => s.state === "sent").length;
  const isExt = (c: Cand) => externalFromSets.has(c.id) || EXTERNAL_LEVELS.includes(c.level);
  const internal = i.candidates.filter((c) => !isExt(c) && (passed.has(c.id) || c.level === "internal")).length;
  const external = i.candidates.filter(isExt).length;
  return {
    internal,
    external,
    externalSets: setsWithExternal || sentSets,
    interviews: i.interviews.length,
    finals: i.interviews.filter((iv) => iv.round >= FINAL_ROUND).length,
  };
}
