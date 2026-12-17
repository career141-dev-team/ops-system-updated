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
import { noticeInWords, taCvHref } from "@/lib/positionCandidates";
import type { TaShortlistPerson } from "@/lib/ta";

type SetLike = {
  id: string;
  setNumber: number;
  state: string;
  sentAt: number | null;
  sentByTa?: string | null;
  candidates: {
    applicationTaId: string;
    name: string;
    fileId: string | null;
    decision?: string | null;
    decisionReason?: string | null;
    shortlistStage?: "internal" | "external";
    age?: string;
    notice?: string;
    notes?: string;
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
  at: number | null;
  taName: string;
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

export function submissionRows(sets: SetLike[], directorShortlist: TaShortlistPerson[] = [], positionId = ""): SubmissionRow[] {
  const live = sets.filter((s) => s.state !== "withdrawn");
  const inASet = new Set(live.flatMap((s) => s.candidates.map((x) => x.applicationTaId)));
  // Somebody already in a set keeps that row; only the rest of TA's shortlist is added.
  const fromTa: SubmissionRow[] = directorShortlist
    .filter((p) => !inASet.has(p.id))
    .map((p) => ({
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
      taName: "",
      age: "",
      notice: p.noticePeriodDays !== null ? noticeInWords(p.noticePeriodDays) : (p.noticePeriodText ?? ""),
      notes: "",
      currentCompany: "",
      currentDesignation: p.candidateTitle ?? "",
      currentRemuneration: p.currentSalary !== null ? String(p.currentSalary) : "",
      expectedRemuneration: p.expectedSalary !== null ? String(p.expectedSalary) : "",
      callStatus: "pending" as const,
    }));
  return [...inSets(live), ...fromTa];
}

function inSets(sets: SetLike[]): SubmissionRow[] {
  return sets
    .flatMap((s) =>
      s.candidates.map((x) => {
        const external = isCandidateExternallyShortlisted(x);
        return {
          key: s.id + x.applicationTaId,
          setId: s.id,
          applicationTaId: x.applicationTaId,
          name: x.name,
          setNumber: s.setNumber,
          external,
          fileId: x.fileId,
          status: (external ? "Shortlisted" : x.decision === "rejected" ? "Rejected" : "Shared") as SubmissionStatus,
          remarks: x.decisionReason ?? "",
          at: s.sentAt,
          taName: x.taName ?? s.sentByTa ?? "",
          age: x.age ?? "",
          notice: x.notice ?? "",
          notes: x.notes ?? "",
          currentCompany: x.currentCompany ?? "",
          currentDesignation: x.currentDesignation ?? "",
          currentRemuneration: x.currentRemuneration ?? "",
          expectedRemuneration: x.expectedRemuneration ?? "",
          callStatus: x.callStatus ?? "pending",
        };
      }),
    );
}

export function filterSubmissions(rows: SubmissionRow[], f: { q?: string; kind?: string; status?: string; fs?: string }): SubmissionRow[] {
  const q = (f.q ?? "").trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!q || r.name.toLowerCase().includes(q)) &&
      (f.kind !== "internal" && f.kind !== "external" ? true : (f.kind === "external") === r.external) &&
      (!f.status || r.status === f.status) &&
      (!f.fs || String(r.setNumber) === f.fs),
  );
}
