/**
 * Internal Hiring — Offers & Hires subtab (Offer & Joining Tracking).
 * Pure: reads `HiringView`, writes nothing.
 */
import { COLOMBO_OFFSET_MS } from "@/lib/calendar";
import type { Applicant, ApplicantStage, HiringView } from "@/lib/hiring";

export type OfferBucket = "offers" | "hires" | "declined";

export type OfferStatus =
  | "shortlisted"
  | "offer_sent"
  | "negotiation"
  | "accepted"
  | "hired"
  | "declined";

export const OFFER_STATUS_LABEL: Record<OfferStatus, string> = {
  shortlisted: "Shortlisted",
  offer_sent: "Offer Sent",
  negotiation: "Negotiation",
  accepted: "Accepted",
  hired: "Hired",
  declined: "Declined",
};

export interface HiringOfferRow {
  id: string;
  vacancyId: string;
  vacancyTitle: string;
  name: string;
  phone: string | null;
  email: string | null;
  offerDate: number | null;
  packageText: string | null;
  rawSalary: string | null;
  status: OfferStatus;
  expectedJoin: string | null;
  bucket: OfferBucket;
  stage: ApplicantStage;
  detail: string;
  since: number;
}

export function resolveOfferBucket(raw: string | undefined): OfferBucket {
  if (raw === "hires" || raw === "declined") return raw;
  return "offers";
}

/**
 * Derives whether an applicant belongs in Offers & Hires and which bucket/status they have.
 * Withdrawals that happened during the interview stage stay in the Interviews tab, not Declined offers.
 */
export function deriveOfferStatus(a: Applicant): { status: OfferStatus; bucket: OfferBucket } | null {
  const detail = (a.detail ?? "").toLowerCase();
  if (a.stage === "hired") {
    return { status: "hired", bucket: "hires" };
  }
  if (a.stage === "declined") {
    if (a.rejectedAtStage === "interview" || a.interviewStatus === "withdrawn") return null;
    return { status: "declined", bucket: "declined" };
  }
  if (a.stage === "offered") {
    if (detail.includes("negotiat") || detail.includes("on hold")) {
      return { status: "negotiation", bucket: "offers" };
    }
    if (detail.includes("accept")) {
      return { status: "accepted", bucket: "offers" };
    }
    return { status: "offer_sent", bucket: "offers" };
  }
  if (a.stage === "shortlisted" || a.stage === "decision") {
    if (detail.includes("negotiat") || detail.includes("on hold")) {
      return { status: "negotiation", bucket: "offers" };
    }
    return { status: "shortlisted", bucket: "offers" };
  }
  return null;
}

export function hiringOfferRows(view: HiringView): HiringOfferRow[] {
  const rows: HiringOfferRow[] = [];
  for (const v of view.vacancies) {
    for (const a of v.applicants) {
      const derived = deriveOfferStatus(a);
      if (!derived) continue;
      const rawSalary = a.draft?.salary ?? a.expectedSalary ?? a.packageSaid ?? null;
      rows.push({
        id: a.id,
        vacancyId: v.id,
        vacancyTitle: v.title,
        name: a.name,
        phone: a.phone ?? null,
        email: a.email ?? null,
        offerDate: a.since ?? null,
        packageText: formatPackageLkr(rawSalary),
        rawSalary,
        status: derived.status,
        expectedJoin: a.draft?.startDate ?? null,
        bucket: derived.bucket,
        stage: a.stage,
        detail: a.detail,
        since: a.since,
      });
    }
  }
  return rows.sort((a, b) => (a.since ?? 0) - (b.since ?? 0));
}

export function countOfferBuckets(rows: HiringOfferRow[]): { offers: number; hires: number; declined: number } {
  return {
    offers: rows.filter((r) => r.bucket === "offers").length,
    hires: rows.filter((r) => r.bucket === "hires").length,
    declined: rows.filter((r) => r.bucket === "declined").length,
  };
}

export function filterHiringOffers(rows: HiringOfferRow[], bucket: OfferBucket): HiringOfferRow[] {
  return rows.filter((r) => r.bucket === bucket);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Formats a timestamp in Colombo time as `20 Dec 2026`, or `—` when absent. */
export function formatOfferDate(at: number | null | undefined): string {
  if (!at) return "—";
  const d = new Date(at + COLOMBO_OFFSET_MS);
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = MONTHS[d.getUTCMonth()];
  const year = d.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

/** Formats a salary/package string cleanly under the `Package (LKR)` column. */
export function formatPackageLkr(raw: string | null | undefined): string {
  const clean = (raw ?? "").trim();
  if (!clean) return "—";
  const stripped = clean
    .replace(/^LKR\s*/i, "")
    .replace(/\s*(a|per|\/)\s*month$/i, "")
    .trim();
  return stripped || "—";
}
