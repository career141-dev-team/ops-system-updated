/**
 * Who is in a CV set, and what Ops may add to one (30 Nov, owner). Pure: no database, nothing sent.
 *
 * Since 30 Nov Ops can make a set and put people in it, including somebody the TA System does not hold.
 * TA is never told about an id or a round it did not make, and its own rounds are never lost to one of ours.
 */
import type { OpsClientSet, OpsDatabase, OpsPosition } from "@/data/types";
import { isExpat } from "@/lib/money";
import { onPosition } from "@/lib/positionCounts";

/** The round id of a set Ops made. */
export const OPS_ROUND = "ops:";
export const isOpsSet = (set: { taRoundId: string }) => set.taRoundId.startsWith(OPS_ROUND);
export const isOpsPerson = (applicationTaId: string) => applicationTaId.startsWith("manual:");

/** A set that has not gone to the client can still change; one that went is the record of what they got. */
export const canChangeSet = (state: string) => state !== "sent" && state !== "withdrawn";

/** The round id a write to TA may carry: none for a set Ops made, since TA never made that round. */
export const roundForTa = (set: { taRoundId: string }) => (isOpsSet(set) ? null : set.taRoundId);

/** The opening key of a position Ops holds sets for before TA confirms it (16 Dec, owner). Never sent to TA. */
export const OPS_OPENING = "ops:position:";
/**
 * The key a position's sets carry: TA's opening id once TA has confirmed it, else one Ops makes from the position,
 * so a set can be made and filled by hand on any position. TA's id replaces it when TA confirms (takeOpeningCreated).
 */
export const openingKey = (position: { id: string; openingTaId: string | null }) => position.openingTaId ?? OPS_OPENING + position.id;

/** A write to TA about a person or a round that only Ops knows: TA could only refuse it. */
export function unknownToTa(path: string, body: Record<string, unknown>): boolean {
  const person = String(body.applicationId ?? "");
  return isOpsPerson(person) || path.includes("/manual:") || path.includes("/client-sets/" + OPS_ROUND);
}

/**
 * Where a round from TA goes. Usually a set is known by its number. Once Ops has made a set on the opening
 * the numbers can differ, so a round is then known by TA's own id, fills an unsent Ops set of its number,
 * or takes the next free number.
 */
export function placeTaRound<S extends { taRoundId: string; setNumber: number; state: string }>(
  sets: S[],
  roundId: string,
  setNumber: number,
): { kind: "known"; set: S } | { kind: "fill"; set: S } | { kind: "new"; setNumber: number } {
  const byId = sets.find((s) => s.taRoundId === roundId);
  if (byId) return { kind: "known", set: byId };
  const same = sets.find((s) => s.setNumber === setNumber);
  if (!same) return { kind: "new", setNumber };
  if (!sets.some(isOpsSet)) return { kind: "known", set: same };
  if (isOpsSet(same) && canChangeSet(same.state)) return { kind: "fill", set: same };
  return { kind: "new", setNumber: Math.max(...sets.map((s) => s.setNumber)) + 1 };
}

/** "Sri Lankan", "Foreign · Indian" or "Not recorded". Never guessed: only what a person typed or confirmed. */
export function nationalityWords(nationality: string | null | undefined): string {
  const said = (nationality ?? "").trim();
  if (!said) return "Not recorded";
  return isExpat(said) ? "Foreign · " + said : "Sri Lankan";
}

/** The nationality confirmed on their placement wins over what was typed on a set. */
export function candidateNationality(
  db: Pick<OpsDatabase, "placements" | "clientSets">,
  position: Pick<OpsPosition, "id" | "openingTaId">,
  applicationTaId: string,
): { nationality: string; confirmed: boolean } {
  const placed = db.placements.find((p) => onPosition(position, p) && p.applicationTaId === applicationTaId && p.state !== "cancelled" && p.nationality);
  if (placed?.nationality) return { nationality: placed.nationality, confirmed: true };
  const typed = db.clientSets
    .filter((s: OpsClientSet) => s.openingTaId === openingKey(position))
    .flatMap((s) => s.candidates)
    .find((c) => c.applicationTaId === applicationTaId && c.nationality)?.nationality;
  return { nationality: typed ?? "", confirmed: false };
}

/**
 * Many CVs at once (30 Nov, owner; expanded 16 Dec for 50+ CV manual sets).
 * Supports up to 100 CVs per set, uploaded in safe client-side batches so large sets
 * never hit the 26 MB single-request limit.
 */
export const MAX_SET_CVS = 100;
export const DEFAULT_BATCH_FILES = 8;
export const DEFAULT_BATCH_BYTES = 15 * 1024 * 1024;
export const SET_UPLOAD_LIMITS = `Up to ${MAX_SET_CVS} PDF or Word files at once (uploaded automatically in safe batches).`;

/**
 * Split a large CV file list (e.g. 50–100 CVs) into sequential upload batches that each stay
 * under `maxFilesPerBatch` and `maxBytesPerBatch`, never dropping any file.
 */
export function batchFilesForUpload<T extends { size: number }>(
  files: T[],
  opts: { maxFilesPerBatch?: number; maxBytesPerBatch?: number } = {},
): T[][] {
  const maxFiles = Math.max(1, opts.maxFilesPerBatch ?? DEFAULT_BATCH_FILES);
  const maxBytes = Math.max(1, opts.maxBytesPerBatch ?? DEFAULT_BATCH_BYTES);
  const batches: T[][] = [];
  let current: T[] = [];
  let currentBytes = 0;

  for (const f of files) {
    const sz = Math.max(0, f.size || 0);
    if (current.length > 0 && (current.length >= maxFiles || currentBytes + sz > maxBytes)) {
      batches.push(current);
      current = [];
      currentBytes = 0;
    }
    current.push(f);
    currentBytes += sz;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

/** "nimal_perera-CV (2).pdf" is "Nimal Perera". A name that is only "CV" stays as the file is called. */
export function nameFromCvFile(fileName: string): string {
  const base = fileName.replace(/\.[A-Za-z0-9]+$/, "");
  const words = base
    .replace(/\(\d+\)/g, " ")
    .replace(/[_\-.+]+/g, " ")
    .replace(/\b(cv|resume|résumé|curriculum vitae|updated?|latest|final)\b/gi, " ")
    .replace(/\b\d+\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (words.length < 2) return base.trim() || fileName;
  return words === words.toLowerCase() || words === words.toUpperCase() ? words.toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase()) : words;
}

/**
 * Which uploaded files become people. A file already here, or a name already on the position, is listed
 * with its reason and never added twice; nothing is dropped without saying so.
 */
export function planCvUpload<F extends { name: string; hash: string; problem: string | null }>(
  files: F[],
  have: { names: string[]; hashes: string[] },
): { add: (F & { person: string })[]; skipped: { name: string; why: string }[] } {
  const names = new Set(have.names.map((n) => n.toLowerCase()));
  const hashes = new Set(have.hashes);
  const add: (F & { person: string })[] = [];
  const skipped: { name: string; why: string }[] = [];
  for (const file of files) {
    const person = nameFromCvFile(file.name);
    const why = file.problem ?? (hashes.has(file.hash) ? "this file is already on the position" : names.has(person.toLowerCase()) ? person + " is already on the position" : null);
    if (why) {
      skipped.push({ name: file.name, why });
      continue;
    }
    hashes.add(file.hash);
    names.add(person.toLowerCase());
    add.push({ ...file, person });
  }
  return { add, skipped };
}
