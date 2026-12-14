import "server-only";

import { convexMutation, convexQuery, usingConvex } from "@/data/convexClient";
import { repo } from "@/data/store";
import type { Id, OpsWhatsAppImport } from "@/data/types";

function missingFn(err: unknown): boolean {
  return err instanceof Error && /Could not find (public )?function/i.test(err.message);
}

export async function getWhatsAppImport(importId: Id): Promise<OpsWhatsAppImport | null> {
  if (usingConvex()) {
    try {
      return await convexQuery<OpsWhatsAppImport | null>("ops/data:whatsappImportById", { importId });
    } catch (err) {
      if (missingFn(err)) return repo.whatsappImportById(importId);
      throw err;
    }
  }
  return repo.whatsappImportById(importId);
}

export async function listWhatsAppImports(uploaderId: Id | null, limit = 30): Promise<OpsWhatsAppImport[]> {
  if (usingConvex()) {
    try {
      return await convexQuery<OpsWhatsAppImport[]>("ops/data:whatsappImportsByUploader", { uploaderId, limit });
    } catch (err) {
      if (missingFn(err)) return repo.whatsappImportsByUploader(uploaderId, limit);
      throw err;
    }
  }
  return repo.whatsappImportsByUploader(uploaderId, limit);
}

export async function findWhatsAppImportByHash(fileHash: string): Promise<OpsWhatsAppImport | null> {
  if (usingConvex()) {
    try {
      return await convexQuery<OpsWhatsAppImport | null>("ops/data:whatsappImportByHash", { fileHash });
    } catch (err) {
      if (missingFn(err)) return repo.whatsappImportByHash(fileHash);
      throw err;
    }
  }
  return repo.whatsappImportByHash(fileHash);
}

export async function createWhatsAppImport(
  input: Omit<OpsWhatsAppImport, "id" | "createdAt" | "updatedAt">,
  by: Id,
): Promise<OpsWhatsAppImport> {
  if (usingConvex()) {
    return convexMutation<OpsWhatsAppImport>("ops/data:createWhatsappImport", { item: input, by });
  }
  return repo.createWhatsappImport(input, by);
}

export async function patchWhatsAppImport(
  importId: Id,
  patch: Partial<OpsWhatsAppImport>,
  by: Id,
  action: string,
): Promise<OpsWhatsAppImport | null> {
  if (usingConvex()) {
    return convexMutation<OpsWhatsAppImport | null>("ops/data:patchWhatsappImport", { importId, patch, by, action });
  }
  return repo.patchWhatsappImport(importId, patch, by, action);
}
