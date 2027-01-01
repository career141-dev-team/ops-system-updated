/**
 * Pure rules for multi-select bulk actions on the Position Sets & CV Submissions table (1 Jan 2027):
 * - Put selected candidates (including ungrouped TA Director Shortlist CVs) into a new or existing set.
 * - Move selected candidates to another open position.
 * - Remove/hide selected candidates from a position (without ever mutating the TA System).
 */

import type { OpsClientSet, OpsPosition } from "@/data/types";
import { canChangeSet } from "@/lib/setMembers";

export type SetCandidate = OpsClientSet["candidates"][number];

/** Filters out TA Director-shortlist candidates explicitly hidden/removed on this position in Ops. */
export function filterHiddenTaShortlist<T extends { id: string }>(
  taShortlist: readonly T[],
  hiddenIds?: readonly string[] | null,
): T[] {
  if (!hiddenIds || hiddenIds.length === 0) return [...taShortlist];
  const hidden = new Set(hiddenIds);
  return taShortlist.filter((s) => !hidden.has(s.id));
}

export function mergeUniqueIds(existing: readonly string[] | undefined, added: readonly string[]): string[] {
  return [...new Set([...(existing ?? []), ...added.filter(Boolean)])];
}

export type BulkSetPlan =
  | {
      ok: true;
      mode: "new";
      nextSetNumber: number;
      toAdd: SetCandidate[];
      skippedCount: number;
    }
  | {
      ok: true;
      mode: "existing";
      targetSet: OpsClientSet;
      toAdd: SetCandidate[];
      skippedCount: number;
    }
  | { ok: false; problem: string };

/**
 * Plans adding `selectedIds` into either a brand-new set (`targetSet === "new"`) or an existing
 * editable set (`targetSet === set.id`), deduplicating candidates already in the target set.
 */
export function planBulkSetAssignment(
  selectedIds: readonly string[],
  resolveCandidate: (applicationTaId: string) => SetCandidate | null,
  positionSets: readonly OpsClientSet[],
  targetSet: string,
): BulkSetPlan {
  const uniqueIds = [...new Set(selectedIds.map((id) => id.trim()).filter(Boolean))];
  if (uniqueIds.length === 0) return { ok: false, problem: "Tick at least one candidate first." };

  const resolved: SetCandidate[] = [];
  for (const id of uniqueIds) {
    const c = resolveCandidate(id);
    if (c) resolved.push(c);
  }
  if (resolved.length === 0) return { ok: false, problem: "None of the selected candidates could be found." };

  if (targetSet === "new") {
    const nextSetNumber = Math.max(0, ...positionSets.map((s) => s.setNumber)) + 1;
    return { ok: true, mode: "new", nextSetNumber, toAdd: resolved, skippedCount: 0 };
  }

  const found = positionSets.find((s) => s.id === targetSet);
  if (!found) return { ok: false, problem: "Pick a valid set, or choose New Set." };
  if (!canChangeSet(found.state)) {
    return { ok: false, problem: `Set ${found.setNumber} is already ${found.state} and cannot be edited. Pick an open set or create a new one.` };
  }

  const already = new Set(found.candidates.map((c) => c.applicationTaId));
  const toAdd = resolved.filter((c) => !already.has(c.applicationTaId));
  const skippedCount = resolved.length - toAdd.length;
  if (toAdd.length === 0) {
    return { ok: false, problem: `All selected candidates are already in Set ${found.setNumber}.` };
  }
  return { ok: true, mode: "existing", targetSet: found, toAdd, skippedCount };
}

/** Validates a bulk move of candidates from one position to another. */
export function problemWithBulkMove(
  sourcePositionId: string,
  targetPosition: Pick<OpsPosition, "id" | "stage"> | null | undefined,
  selectedIds: readonly string[],
): string | null {
  if (selectedIds.filter(Boolean).length === 0) return "Tick at least one candidate to move.";
  if (!targetPosition) return "Pick a target job/position to move the candidates into.";
  if (targetPosition.id === sourcePositionId) return "Pick a different job/position.";
  if (targetPosition.stage === "closed") return "That target position is closed. Pick an open position.";
  return null;
}
