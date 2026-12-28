/**
 * The one place TA's raw pipeline stage names are read (17 Dec, Ops lead walkthrough).
 *
 * TA's `currentStage` names come from ta-system/convex/schema.ts. Ops used to guess
 * (`client_shortlist`, `internal_shortlist`, ...), so a linked position showed nobody as shortlisted.
 * The old guesses stay as aliases because the stand-in data and older rows still use them.
 */
export type TaStageGroup = "search" | "internal" | "external" | "interview" | "offer" | "placed" | "out" | "unknown";

const GROUPS: Record<Exclude<TaStageGroup, "unknown">, readonly string[]> = {
  search: ["new_cvs", "matched_candidates", "ta_shortlist", "ai_call"],
  internal: ["follow_up", "second_shortlist", "director_shortlist", "internal_shortlist", "shortlisted", "screened"],
  external: ["client_review", "client_shortlist"],
  interview: ["interview"],
  offer: ["offer"],
  placed: ["placed"],
  out: ["rejected", "unresponsive", "rejected_by_client"],
};

/** An unknown name is "unknown", never dropped silently: the caller decides what to show. */
export function taStageGroup(stage: string | null | undefined): TaStageGroup {
  const s = stage ?? "";
  for (const [group, names] of Object.entries(GROUPS)) if (names.includes(s)) return group as TaStageGroup;
  return "unknown";
}

/** Every name above, for the test that checks TA's list is covered. */
export const KNOWN_TA_STAGES: readonly string[] = Object.values(GROUPS).flat();
