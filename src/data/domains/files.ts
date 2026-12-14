import "server-only";

import { convexMutation, convexQuery, usingConvex } from "@/data/convexClient";
import { repo } from "@/data/store";
import type { Id, OpsAuditEntry, OpsFile } from "@/data/types";

const SENSITIVE_FILE_KINDS = new Set(["invoice", "director_signature", "whatsapp_export", "offer_letter"]);

export async function auditSensitiveFileAccess(file: Pick<OpsFile, "id" | "kind">, actorId: Id): Promise<void> {
  if (!SENSITIVE_FILE_KINDS.has(file.kind)) return;
  if (usingConvex()) {
    try {
      await convexMutation("ops/data:logFileAccess", { fileId: file.id, actorId, kind: file.kind });
    } catch {
      // Never block an authorised file download if audit write fails during a rolling deploy.
    }
    return;
  }
  repo.logFileAccess(file.id, actorId, file.kind);
}

function missingFn(err: unknown): boolean {
  return err instanceof Error && /Could not find (public )?function/i.test(err.message);
}

/** Direct file lookup by ID (fixes T1 200-file snapshot cap on Convex). */
export async function getFileById(fileId: Id): Promise<OpsFile | null> {
  if (usingConvex()) {
    try {
      return await convexQuery<OpsFile | null>("ops/data:fileById", { fileId });
    } catch (err) {
      if (missingFn(err)) return repo.fileById(fileId);
      throw err;
    }
  }
  return repo.fileById(fileId);
}

/** Direct audit history lookup for a subject (fixes T1 50-row snapshot cap on Convex). */
export async function getAuditBySubject(subjectType: string, subjectId: Id, limit = 200): Promise<OpsAuditEntry[]> {
  if (usingConvex()) {
    return convexQuery<OpsAuditEntry[]>("ops/data:auditBySubject", { subjectType, subjectId, limit });
  }
  return repo.auditBySubject(subjectType, subjectId, limit);
}

export async function getFilesBySubject(subjectType: string, subjectId: Id): Promise<OpsFile[]> {
  if (usingConvex()) {
    try {
      return await convexQuery<OpsFile[]>("ops/data:filesBySubject", { subjectType, subjectId });
    } catch (err) {
      // A backend not yet redeployed shows the task without its files, not a broken page.
      if (missingFn(err)) return [];
      throw err;
    }
  }
  return repo.filesBySubject(subjectType, subjectId);
}
