import "server-only";

import { convexMutation, convexQuery, usingConvex } from "@/data/convexClient";
import { repo } from "@/data/store";
import type { Id, OpsSubmissionRevision } from "@/data/types";

function missingFn(err: unknown): boolean {
  return err instanceof Error && /Could not find (public )?function/i.test(err.message);
}

export async function listSubmissionRevisions(positionId: Id, limit = 30): Promise<OpsSubmissionRevision[]> {
  if (usingConvex()) {
    try {
      return await convexQuery<OpsSubmissionRevision[]>("ops/data:submissionRevisionsByPosition", { positionId, limit });
    } catch (err) {
      if (missingFn(err)) return repo.submissionRevisionsByPosition(positionId, limit);
      throw err;
    }
  }
  return repo.submissionRevisionsByPosition(positionId, limit);
}

export async function recordSubmissionRevision(
  item: Omit<OpsSubmissionRevision, "id" | "createdAt">,
  by: Id,
): Promise<OpsSubmissionRevision> {
  if (usingConvex()) {
    return await convexMutation<OpsSubmissionRevision>("ops/data:createSubmissionRevision", { item, by });
  }
  return repo.createSubmissionRevision(item, by);
}
