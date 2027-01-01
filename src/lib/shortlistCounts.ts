/**
 * The pipeline numbers at the head of a position and on its Overview (Pic 03; updated 16 Dec Ops meeting):
 * sets, internal shortlist, external shortlist (client picked for interview), interviews, finals, offered, joined.
 * One rule here so the position card, the header, the Overview, the Sets tab, and the Interviews tab cannot disagree.
 */
import { LIVE_INTERVIEW } from "./positionCounts";
import { isCandidateExternallyShortlisted, type SubmissionRow } from "./setSubmissions";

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
type PlacementLike = { state: string; joinedAt?: number | null };

const EXTERNAL_LEVELS = ["external", "interview", "joining", "guarantee"];

/** Round 1 and 2 are the first and second interview; from round 3 it is a final. */
export const FINAL_ROUND = 3;

export function shortlistCounts(i: {
  candidates: Cand[];
  sets: SetLike[];
  interviews: IvLike[];
  placements?: PlacementLike[];
  /** Unified submission rows (sets + visible Director shortlist): single source of truth across Header, Sets, and Interviews (1 Jan 2027). */
  submissionRows?: Pick<SubmissionRow, "external" | "status">[];
}) {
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
  const activeRows = i.submissionRows?.filter((r) => r.status !== "Rejected");
  const internal = activeRows
    ? activeRows.filter((r) => !r.external).length
    : i.candidates.filter((c) => !isExt(c) && (passed.has(c.id) || c.level === "internal")).length;
  const external = activeRows
    ? activeRows.filter((r) => r.external).length
    : i.candidates.filter(isExt).length;
  const activeInterviews = i.interviews.filter((iv) => iv.state !== "cancelled");
  const scheduledInterviews = activeInterviews.filter((iv) => LIVE_INTERVIEW.includes(iv.state ?? "")).length;
  const activePlacements = (i.placements ?? []).filter((pl) => pl.state !== "cancelled" && pl.state !== "no_show");
  const joined = activePlacements.filter((pl) => pl.state === "joined" || Boolean(pl.joinedAt)).length;
  return {
    sets: activeSets.length,
    internal,
    external,
    externalSets: setsWithExternal || sentSets,
    interviews: activeInterviews.length,
    scheduledInterviews,
    finals: activeInterviews.filter((iv) => iv.round >= FINAL_ROUND).length,
    offered: activePlacements.length,
    joined,
  };
}
