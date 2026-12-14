import "server-only";

import { convexMutation, convexQuery, usingConvex } from "@/data/convexClient";
import { repo } from "@/data/store";
import type { Id, JobStatus, OpsJob } from "@/data/types";

function missingFn(err: unknown): boolean {
  return err instanceof Error && /Could not find (public )?function/i.test(err.message);
}

export async function getJob(jobId: Id): Promise<OpsJob | null> {
  if (usingConvex()) {
    try {
      return await convexQuery<OpsJob | null>("ops/data:jobById", { jobId });
    } catch (err) {
      if (missingFn(err)) return repo.jobById(jobId);
      throw err;
    }
  }
  return repo.jobById(jobId);
}

export async function listJobsFor(createdBy: Id, limit = 30): Promise<OpsJob[]> {
  if (usingConvex()) {
    try {
      return await convexQuery<OpsJob[]>("ops/data:jobsByCreator", { createdBy, limit });
    } catch (err) {
      if (missingFn(err)) return repo.jobsByCreator(createdBy, limit);
      throw err;
    }
  }
  return repo.jobsByCreator(createdBy, limit);
}

export async function createBackgroundJob(input: {
  kind: string;
  payload: unknown;
  createdBy: Id;
  progressTotal?: number;
}): Promise<OpsJob> {
  const doc = {
    kind: input.kind,
    status: "uploaded" as JobStatus,
    progressDone: 0,
    progressTotal: input.progressTotal ?? 0,
    cancelRequested: false,
    payload: JSON.stringify(input.payload),
    result: null,
    error: null,
    createdBy: input.createdBy,
  };
  if (usingConvex()) {
    return convexMutation<OpsJob>("ops/data:createJob", { job: doc });
  }
  return repo.createJob(doc);
}

export async function updateBackgroundJob(jobId: Id, patch: Partial<OpsJob>): Promise<OpsJob | null> {
  if (usingConvex()) {
    return convexMutation<OpsJob | null>("ops/data:patchJob", { jobId, patch });
  }
  return repo.patchJob(jobId, patch);
}

export async function requestJobCancel(jobId: Id): Promise<OpsJob | null> {
  return updateBackgroundJob(jobId, { cancelRequested: true, status: "cancelled" });
}
