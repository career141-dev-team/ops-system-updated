import "server-only";

import { convexMutation, convexQuery, usingConvex } from "@/data/convexClient";
import { repo } from "@/data/store";
import type { Id, OpsApproval } from "@/data/types";

function missingFn(err: unknown): boolean {
  return err instanceof Error && /Could not find (public )?function/i.test(err.message);
}

export async function listPendingApprovals(reviewerId: Id | null = null): Promise<OpsApproval[]> {
  if (usingConvex()) {
    try {
      return await convexQuery<OpsApproval[]>("ops/data:approvalsPending", { reviewerId });
    } catch (err) {
      if (missingFn(err)) return repo.approvalsPending(reviewerId);
      throw err;
    }
  }
  return repo.approvalsPending(reviewerId);
}

export async function createApprovalRequest(
  input: Omit<OpsApproval, "id" | "createdAt">,
  by: Id,
): Promise<OpsApproval> {
  if (usingConvex()) {
    return convexMutation<OpsApproval>("ops/data:createApproval", {
      approval: { ...input, createdAt: Date.now() },
      by,
    });
  }
  return repo.createApproval(input, by);
}

export async function decideApprovalRequest(
  approvalId: Id,
  state: "approved" | "revision_required" | "rejected",
  reviewerId: Id,
  note: string | null = null,
): Promise<OpsApproval | null> {
  if (usingConvex()) {
    return convexMutation<OpsApproval | null>("ops/data:decideApproval", {
      approvalId,
      state,
      reviewerId,
      note,
    });
  }
  return repo.decideApproval(approvalId, state, reviewerId, note);
}
