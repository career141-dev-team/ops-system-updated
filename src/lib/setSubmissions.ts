/**
 * The rows of Sets & CV Submissions (Pic 04, 15 Dec; updated 16 Dec Ops meeting):
 * every CV in every set that was not pulled back, with where it stands, and the filters over them.
 *
 * 16 Dec Ops rule:
 * - Internal shortlist = Director / Shamra approved set (default for every candidate in a set).
 * - External shortlist = Client picked them for interview (marked manually by Ops: shortlistStage === "external"
 *   or decision === "shortlisted"), NOT merely because the set was sent.
 */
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
  setId: string;
  applicationTaId: string;
  name: string;
  setNumber: number;
  external: boolean;
  fileId: string | null;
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

export function submissionRows(sets: SetLike[]): SubmissionRow[] {
  return sets
    .filter((s) => s.state !== "withdrawn")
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
