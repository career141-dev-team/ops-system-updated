import "server-only";

import { convexMutation, usingConvex } from "@/data/convexClient";
import { repo } from "@/data/store";
import type { Id, OpsTask } from "@/data/types";

export type NewManagedTask = Omit<OpsTask, "id" | "createdAt"> & { createdAt?: number };

export async function createManagedTask(input: NewManagedTask, by: Id): Promise<OpsTask> {
  const doc = { ...input, createdAt: input.createdAt ?? Date.now() };
  if (usingConvex()) {
    return convexMutation<OpsTask>("ops/data:addManagedTask", { task: doc, by });
  }
  return repo.addManagedTask(doc, by);
}

export async function updateManagedTask(
  taskId: Id,
  patch: Partial<OpsTask>,
  by: Id,
  action: string,
  reason: string | null = null,
): Promise<OpsTask | null> {
  if (usingConvex()) {
    return convexMutation<OpsTask | null>("ops/data:patchTask", { taskId, patch, by, action, reason });
  }
  return repo.patchTask(taskId, patch, by, action, reason);
}
