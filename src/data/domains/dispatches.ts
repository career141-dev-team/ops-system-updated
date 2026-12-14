import "server-only";

import { convexMutation, convexQuery, usingConvex } from "@/data/convexClient";
import { repo } from "@/data/store";
import type { Id, OpsDispatch } from "@/data/types";

function missingFn(err: unknown): boolean {
  return err instanceof Error && /Could not find (public )?function/i.test(err.message);
}

/** Stable idempotency key for an outbound event (F1/F3). */
export function dispatchEventKey(subjectType: string, subjectId: Id, version: number, audience: string): string {
  return [subjectType, subjectId, "v" + version, audience.trim().toLowerCase()].join(":");
}

export async function getDispatchByEventKey(eventKey: string): Promise<OpsDispatch | null> {
  if (usingConvex()) {
    try {
      return await convexQuery<OpsDispatch | null>("ops/data:dispatchByEventKey", { eventKey });
    } catch (err) {
      if (missingFn(err)) return repo.dispatchByEventKey(eventKey);
      throw err;
    }
  }
  return repo.dispatchByEventKey(eventKey);
}

export async function getDispatchByMessage(messageId: Id): Promise<OpsDispatch | null> {
  if (usingConvex()) {
    try {
      return await convexQuery<OpsDispatch | null>("ops/data:dispatchByMessage", { messageId });
    } catch (err) {
      if (missingFn(err)) return repo.dispatchByMessage(messageId);
      throw err;
    }
  }
  return repo.dispatchByMessage(messageId);
}

export async function claimDispatch(
  input: Omit<OpsDispatch, "id" | "createdAt" | "updatedAt">,
  by: Id,
): Promise<{ claimed: boolean; dispatch: OpsDispatch }> {
  if (usingConvex()) {
    return convexMutation<{ claimed: boolean; dispatch: OpsDispatch }>("ops/data:claimDispatch", {
      dispatch: input,
      by,
    });
  }
  return repo.claimDispatch(input, by);
}

export async function updateDispatch(
  dispatchId: Id,
  patch: Partial<OpsDispatch>,
  by: Id,
  action: string,
): Promise<OpsDispatch | null> {
  if (usingConvex()) {
    return convexMutation<OpsDispatch | null>("ops/data:patchDispatch", {
      dispatchId,
      patch,
      by,
      action,
    });
  }
  return repo.patchDispatch(dispatchId, patch, by, action);
}
