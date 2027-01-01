/**
 * Pulling a connected position's people out of the TA System (17 Dec, owner).
 *
 * When a position is connected to its TA opening, people may already be shortlisted there and
 * rounds (sets) may already exist. This decides, from what Ops holds and what TA says, what is
 * missing on our side. Pure: no database, no network, so every case is testable. `desk.ts` does
 * the reading and the writing.
 */
import { linkedinFromTa } from "@/lib/candidateDetails";
import { placeTaRound } from "@/lib/setMembers";
import type { TaClientSet, TaShortlistPerson } from "@/lib/ta";

export interface PullCandidate {
  applicationTaId: string;
  name: string;
  fileId: string | null;
  problem: string | null;
  email?: string;
  phone?: string;
  linkedinUrl?: string;
  experience?: string;
  notice?: string;
  currentDesignation?: string;
  currentRemuneration?: string;
  expectedRemuneration?: string;
}

export interface PullSet {
  id: string;
  taRoundId: string;
  setNumber: number;
  state: string;
  candidates: PullCandidate[];
}

export const NO_TA_CV = "TA has no CV for this person yet.";

const money = (n: number | null) => (n === null || n === undefined ? "" : n.toLocaleString("en-US"));

/** What TA's shortlist says about a person, in the fields a set row keeps. Empty when TA has nothing. */
export function detailsFromShortlist(p: TaShortlistPerson): Omit<PullCandidate, "applicationTaId" | "name" | "fileId" | "problem"> {
  const notice = p.noticePeriodDays !== null && p.noticePeriodDays !== undefined ? p.noticePeriodDays + " days" : (p.noticePeriodText ?? "");
  return {
    email: p.candidateEmail ?? "",
    phone: p.candidatePhone ?? "",
    linkedinUrl: linkedinFromTa(p),
    experience: p.candidateExperience !== null && p.candidateExperience !== undefined ? p.candidateExperience + " yrs" : "",
    notice,
    currentDesignation: p.candidateTitle ?? "",
    currentRemuneration: money(p.currentSalary),
    expectedRemuneration: money(p.expectedSalary),
  };
}

/** A person as a set row, straight from TA's shortlist. */
export function candidateFromShortlist(p: TaShortlistPerson): PullCandidate {
  return {
    applicationTaId: p.id,
    name: p.candidateName.trim() || "Name not on record",
    fileId: null,
    problem: p.hasCv ? null : NO_TA_CV,
    ...detailsFromShortlist(p),
  };
}

/**
 * Fills the blanks of a row from TA's details and never overwrites what a person typed.
 * Returns the same object when nothing changed, so the caller can skip the write.
 */
export function fillBlanks<C extends PullCandidate>(row: C, from: Omit<PullCandidate, "applicationTaId" | "name" | "fileId" | "problem">): C {
  const next = { ...row } as unknown as Record<string, unknown>;
  let changed = false;
  for (const [key, value] of Object.entries(from)) {
    if (value && !(row as unknown as Record<string, unknown>)[key]) {
      next[key] = value;
      changed = true;
    }
  }
  return changed ? (next as unknown as C) : row;
}

export interface PullPlan {
  /** TA rounds with no set here yet. */
  newRounds: TaClientSet[];
  /** Sets we hold that TA's round of the same number says have more people. */
  additions: { setId: string; people: PullCandidate[] }[];
  /** Shortlisted in TA, in no round and in no set here: they need a set of their own. */
  loose: TaShortlistPerson[];
}

export function planPull(input: { sets: PullSet[]; rounds: TaClientSet[]; shortlist: TaShortlistPerson[] }): PullPlan {
  const { sets, rounds, shortlist } = input;
  const newRounds: TaClientSet[] = [];
  const additions: PullPlan["additions"] = [];
  const inRound = new Set<string>();

  for (const round of [...rounds].sort((a, b) => a.setNumber - b.setNumber)) {
    for (const a of round.applications ?? []) inRound.add(a.id);
    const place = placeTaRound(sets, round.id, round.setNumber);
    if (place.kind !== "known") {
      // "fill" is an Ops-made set TA's round of the same number lands in; takeClientSetReadyWith merges it.
      newRounds.push(round);
      continue;
    }
    const have = new Set(place.set.candidates.map((c) => c.applicationTaId));
    const people = (round.applications ?? [])
      .filter((a) => !have.has(a.id))
      .map<PullCandidate>((a) => ({ applicationTaId: a.id, name: a.name, fileId: null, problem: a.preparedCv ? null : "TA has no prepared CV for this one yet." }));
    if (people.length) additions.push({ setId: place.set.id, people });
  }

  const held = new Set(sets.flatMap((s) => s.candidates.map((c) => c.applicationTaId)));
  const loose = shortlist.filter((p) => !held.has(p.id) && !inRound.has(p.id));
  return { newRounds, additions, loose };
}

/** A round TA has already sent to the client: it is history here, so no task, clock or chase starts for it. */
export const roundAlreadySent = (round: Pick<TaClientSet, "sentAt">): boolean => round.sentAt !== null && round.sentAt !== undefined;
