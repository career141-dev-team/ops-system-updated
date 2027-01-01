/**
 * Pure candidate contact & LinkedIn profile rules (1 Jan 2027).
 *
 * Ops needs to view and manually update candidate contact details (email, phone, LinkedIn URL)
 * and submission details (company, designation, pay, notice, notes) when TAs omit them,
 * while automatically reading LinkedIn links from the TA System whenever TA exposes them.
 */
import type { OpsCandidateOverride, OpsClientSet } from "@/data/types";
import { noticeInWords } from "@/lib/positionCandidates";
import type { TaShortlistPerson } from "@/lib/ta";

type SetCand = OpsClientSet["candidates"][number];

const LINKEDIN_IN_TEXT = /(?:https?:\/\/)?(?:[\w-]+\.)?linkedin\.com\/(?:in|pub)\/[^\s<>"')]+/i;

/**
 * Normalizes a pasted LinkedIn URL (or profile link) to a clean https:// URL.
 * Returns "" when blank.
 */
export function normalizeLinkedInUrl(raw: string | null | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) return trimmed;
  // Bare domain such as "linkedin.com/in/jane" or "www.linkedin.com/in/jane"
  if (/^(?:[\w-]+\.)?linkedin\.com\//i.test(trimmed)) return "https://" + trimmed;
  return trimmed;
}

/**
 * Validates an optional LinkedIn / profile URL.
 * Rejects non-http(s) schemes (e.g. javascript:) and malformed URLs.
 */
export function problemWithLinkedInUrl(raw: string | null | undefined): string | null {
  const normalized = normalizeLinkedInUrl(raw);
  if (!normalized) return null;
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return "Enter a valid LinkedIn URL (for example https://www.linkedin.com/in/name).";
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return "LinkedIn link must start with https:// or http://.";
  }
  if (!parsed.hostname || !parsed.hostname.includes(".")) {
    return "Enter a valid LinkedIn URL (for example https://www.linkedin.com/in/name).";
  }
  return null;
}

/** Reads the LinkedIn URL from a TA System shortlist payload when available. */
export function linkedinFromTa(p: Pick<TaShortlistPerson, "candidateLinkedin" | "linkedinUrl" | "linkedin"> | null | undefined): string {
  if (!p) return "";
  const raw = p.candidateLinkedin ?? p.linkedinUrl ?? p.linkedin ?? "";
  const normalized = normalizeLinkedInUrl(raw);
  return problemWithLinkedInUrl(normalized) === null ? normalized : "";
}

/** Detects a LinkedIn profile URL pasted inside candidate notes when no explicit field is set. */
export function extractLinkedInFromText(notes: string | null | undefined): string {
  if (!notes) return "";
  const m = LINKEDIN_IN_TEXT.exec(notes);
  if (!m) return "";
  const cleaned = m[0].replace(/[.,;:!?]+$/, "");
  const normalized = normalizeLinkedInUrl(cleaned);
  return problemWithLinkedInUrl(normalized) === null ? normalized : "";
}

export interface MergedCandidateDetails {
  email: string;
  phone: string;
  linkedinUrl: string;
  /** True when the LinkedIn URL came from TA's shortlist API rather than Ops manual entry or notes. */
  linkedinFromTaSystem: boolean;
  age: string;
  notice: string;
  currentCompany: string;
  currentDesignation: string;
  currentRemuneration: string;
  expectedRemuneration: string;
  nationality: string;
  notes: string;
}

const clean = (v: string | null | undefined) => (v ?? "").trim();
const first = (...vals: (string | null | undefined)[]) => vals.map(clean).find(Boolean) ?? "";

/**
 * Merges candidate details across Ops set row, Ops position overrides, manual candidate record,
 * and TA System shortlist defaults. Ops-entered values take precedence over TA defaults.
 */
export function mergeCandidateDetails(input: {
  inSet?: Partial<SetCand> | null;
  override?: Partial<OpsCandidateOverride> | null;
  manual?: { email?: string; phone?: string; note?: string } | null;
  ta?: TaShortlistPerson | null;
}): MergedCandidateDetails {
  const { inSet, override, manual, ta } = input;
  const taNotice =
    ta && ta.noticePeriodDays !== null && ta.noticePeriodDays !== undefined
      ? noticeInWords(ta.noticePeriodDays)
      : clean(ta?.noticePeriodText);
  const taCurrentRem = ta && ta.currentSalary !== null && ta.currentSalary !== undefined ? ta.currentSalary.toLocaleString("en-US") : "";
  const taExpectedRem = ta && ta.expectedSalary !== null && ta.expectedSalary !== undefined ? ta.expectedSalary.toLocaleString("en-US") : "";
  const taLinkedin = linkedinFromTa(ta);

  const notes = first(inSet?.notes, override?.notes, manual?.note);
  const explicitOpsLinkedin = normalizeLinkedInUrl(first(inSet?.linkedinUrl, override?.linkedinUrl));
  const safeOpsLinkedin = problemWithLinkedInUrl(explicitOpsLinkedin) === null ? explicitOpsLinkedin : "";
  const linkedinUrl = safeOpsLinkedin || taLinkedin || extractLinkedInFromText(notes);

  return {
    email: first(inSet?.email, override?.email, manual?.email, ta?.candidateEmail),
    phone: first(inSet?.phone, override?.phone, manual?.phone, ta?.candidatePhone),
    linkedinUrl,
    linkedinFromTaSystem: !safeOpsLinkedin && Boolean(taLinkedin),
    age: first(inSet?.age, override?.age),
    notice: first(inSet?.notice, override?.notice, taNotice),
    currentCompany: first(inSet?.currentCompany, override?.currentCompany),
    currentDesignation: first(inSet?.currentDesignation, override?.currentDesignation, ta?.candidateTitle),
    currentRemuneration: first(inSet?.currentRemuneration, override?.currentRemuneration, taCurrentRem),
    expectedRemuneration: first(inSet?.expectedRemuneration, override?.expectedRemuneration, taExpectedRem),
    nationality: first(inSet?.nationality, override?.nationality),
    notes,
  };
}

/** Whether any meaningful detail is present on the merged candidate profile. */
export function hasAnyCandidateDetails(d: MergedCandidateDetails): boolean {
  return Boolean(
    d.email ||
      d.phone ||
      d.linkedinUrl ||
      d.age ||
      d.notice ||
      d.currentCompany ||
      d.currentDesignation ||
      d.currentRemuneration ||
      d.expectedRemuneration ||
      d.nationality ||
      d.notes,
  );
}

/** Pure upsert of a position-level candidate override (for ungrouped TA shortlist candidates). */
export function upsertCandidateOverride(
  existing: readonly OpsCandidateOverride[] | undefined,
  next: OpsCandidateOverride,
): OpsCandidateOverride[] {
  const list = [...(existing ?? [])];
  const idx = list.findIndex((o) => o.applicationTaId === next.applicationTaId);
  if (idx >= 0) {
    list[idx] = next;
    return list;
  }
  return [...list, next];
}
