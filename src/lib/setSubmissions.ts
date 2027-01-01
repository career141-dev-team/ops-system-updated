/**
 * The rows of Sets & CV Submissions (Pic 04, 15 Dec; updated 16 Dec Ops meeting):
 * every CV in every set that was not pulled back, with where it stands, and the filters over them.
 *
 * 16 Dec Ops rule:
 * - Internal shortlist = Director / Shamra approved set (default for every candidate in a set).
 * - External shortlist = Client picked them for interview (marked manually by Ops: shortlistStage === "external"
 *   or decision === "shortlisted"), NOT merely because the set was sent.
 *
 * 17 Dec: a person TA's Director shortlisted who is not in a set yet is an Internal row too (the Director's approval is
 * what makes someone internal), so the card shows who TA has shared before a set is made. They carry no set.
 */
import type { OpsCandidateOverride } from "@/data/types";
import { mergeCandidateDetails } from "@/lib/candidateDetails";
import { noticeInWords, taCvHref } from "@/lib/positionCandidates";
import type { TaShortlistPerson } from "@/lib/ta";

type SetLike = {
  id: string;
  setNumber: number;
  state: string;
  sentAt: number | null;
  sentByTa?: string | null;
  /** When TA's approved set mail reached us, and when the set was made: the day the CVs were shared (21 Dec, D2). */
  approvedAtMail?: number | null;
  createdAt?: number;
  candidates: {
    applicationTaId: string;
    name: string;
    fileId: string | null;
    decision?: string | null;
    decisionReason?: string | null;
    /** Ops' own remark on the row (21 Dec, D4). Falls back to the client's reason when not typed. */
    remarks?: string;
    shortlistStage?: "internal" | "external";
    age?: string;
    notice?: string;
    notes?: string;
    email?: string;
    phone?: string;
    linkedinUrl?: string;
    currentCompany?: string;
    currentDesignation?: string;
    currentRemuneration?: string;
    expectedRemuneration?: string;
    taName?: string;
    callStatus?: "pending" | "confirmed" | "no_answer" | "declined";
  }[];
};

export type SubmissionStatus = "Shortlisted" | "Rejected" | "Shared";

export type SubmissionRow = {
  key: string;
  /** Null for a person TA's Director shortlisted who is not in a set yet. */
  setId: string | null;
  applicationTaId: string;
  name: string;
  setNumber: number | null;
  external: boolean;
  fileId: string | null;
  /** Where a CV that TA holds opens (through our server, which asks TA), for a person not in a set yet. */
  cvHref?: string | null;
  /** On TA's Director shortlist and in no set yet. */
  fromTa?: boolean;
  status: SubmissionStatus;
  remarks: string;
  /** When the client was sent it; null until a set goes. */
  at: number | null;
  /** When TA shared the CV with us: on every row, sent or not (21 Dec, D2). */
  sharedAt: number | null;
  taName: string;
  email: string;
  phone: string;
  linkedinUrl: string;
  age: string;
  notice: string;
  notes: string;
  currentCompany: string;
  currentDesignation: string;
  currentRemuneration: string;
  expectedRemuneration: string;
  callStatus: "pending" | "confirmed" | "no_answer" | "declined";
};

export function isCandidateExternallyShortlisted(c: {
  shortlistStage?: "internal" | "external";
  decision?: string | null;
}): boolean {
  // A later "no" from the client outranks the earlier pick.
  return c.decision !== "rejected" && (c.shortlistStage === "external" || c.decision === "shortlisted");
}

export function submissionRows(
  sets: SetLike[],
  directorShortlist: TaShortlistPerson[] = [],
  positionId = "",
  overrides: readonly OpsCandidateOverride[] = [],
): SubmissionRow[] {
  const live = sets.filter((s) => s.state !== "withdrawn");
  const inASet = new Set(live.flatMap((s) => s.candidates.map((x) => x.applicationTaId)));
  const overrideById = new Map(overrides.map((o) => [o.applicationTaId, o]));
  const taById = new Map(directorShortlist.map((p) => [p.id, p]));
  // Somebody already in a set keeps that row; only the rest of TA's shortlist is added.
  const fromTa: SubmissionRow[] = directorShortlist
    .filter((p) => !inASet.has(p.id))
    .map((p) => {
      const ov = overrideById.get(p.id);
      const merged = mergeCandidateDetails({ override: ov, ta: p });
      return {
        key: "ta:" + p.id,
        setId: null,
        applicationTaId: p.id,
        name: p.candidateName.trim() || "Name not on record",
        setNumber: null,
        external: false,
        fileId: null,
        cvHref: p.hasCv ? taCvHref(positionId, p.id) : null,
        fromTa: true,
        status: "Shared" as SubmissionStatus,
        remarks: "Director shortlisted in the TA System",
        at: p.shortlistedAt,
        sharedAt: p.shortlistedAt,
        taName: "",
        email: merged.email,
        phone: merged.phone,
        linkedinUrl: merged.linkedinUrl,
        age: merged.age,
        notice: merged.notice || (p.noticePeriodDays !== null ? noticeInWords(p.noticePeriodDays) : (p.noticePeriodText ?? "")),
        notes: merged.notes,
        currentCompany: merged.currentCompany,
        currentDesignation: merged.currentDesignation,
        currentRemuneration: ov?.currentRemuneration || (p.currentSalary !== null ? String(p.currentSalary) : ""),
        expectedRemuneration: ov?.expectedRemuneration || (p.expectedSalary !== null ? String(p.expectedSalary) : ""),
        callStatus: "pending" as const,
      };
    });
  return [...inSets(live, overrideById, taById), ...fromTa];
}

function inSets(
  sets: SetLike[],
  overrideById: Map<string, OpsCandidateOverride>,
  taById: Map<string, TaShortlistPerson>,
): SubmissionRow[] {
  return sets
    .flatMap((s) =>
      s.candidates.map((x) => {
        const external = isCandidateExternallyShortlisted(x);
        const merged = mergeCandidateDetails({ inSet: x, override: overrideById.get(x.applicationTaId), ta: taById.get(x.applicationTaId) });
        return {
          key: s.id + x.applicationTaId,
          setId: s.id,
          applicationTaId: x.applicationTaId,
          name: x.name,
          setNumber: s.setNumber,
          external,
          fileId: x.fileId,
          status: (external ? "Shortlisted" : x.decision === "rejected" ? "Rejected" : "Shared") as SubmissionStatus,
          remarks: x.remarks?.trim() || x.decisionReason || "",
          at: s.sentAt,
          sharedAt: s.approvedAtMail ?? s.createdAt ?? s.sentAt,
          taName: x.taName ?? s.sentByTa ?? "",
          email: merged.email,
          phone: merged.phone,
          linkedinUrl: merged.linkedinUrl,
          age: merged.age,
          notice: merged.notice,
          notes: merged.notes,
          currentCompany: merged.currentCompany,
          currentDesignation: merged.currentDesignation,
          currentRemuneration: merged.currentRemuneration,
          expectedRemuneration: merged.expectedRemuneration,
          callStatus: x.callStatus ?? "pending",
        };
      }),
    );
}

/** The filters of Pic 04 (21 Dec, D5): candidate name · TA · Set · CV status · Shortlist type. */
export function filterSubmissions(rows: SubmissionRow[], f: { q?: string; ta?: string; kind?: string; status?: string; fs?: string }): SubmissionRow[] {
  const q = (f.q ?? "").trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!q || r.name.toLowerCase().includes(q)) &&
      (!f.ta || r.taName === f.ta) &&
      (f.kind !== "internal" && f.kind !== "external" ? true : (f.kind === "external") === r.external) &&
      (!f.status || r.status === f.status) &&
      (!f.fs || String(r.setNumber) === f.fs),
  );
}

/** Whether a submission row has any contact, profile, or note details to show in the pop-up. */
export function hasSubmissionDetails(r: SubmissionRow): boolean {
  return Boolean(
    r.email ||
      r.phone ||
      r.linkedinUrl ||
      r.notice ||
      r.currentCompany ||
      r.currentDesignation ||
      r.currentRemuneration ||
      r.expectedRemuneration ||
      r.notes,
  );
}

/** A CV's size as the table shows it, "1.2 MB" or "340 KB" (21 Dec, D1). */
export function fileSizeWords(bytes: number | null | undefined): string {
  if (!bytes || bytes < 0) return "";
  if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

/** The day a CV was shared, the way Pic 04 writes it: "10 Dec 2026", Colombo time. */
export function sharedDay(at: number): string {
  return new Date(at + 5.5 * 3_600_000).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}
