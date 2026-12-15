/**
 * The rows of Sets & CV Submissions (Pic 04, 15 Dec): every CV in every set that was not pulled back, with where it
 * stands, and the filters over them. Pure, so the table and its numbers cannot drift.
 */
type SetLike = {
  id: string;
  setNumber: number;
  state: string;
  sentAt: number | null;
  candidates: { applicationTaId: string; name: string; fileId: string | null; decision?: string | null; decisionReason?: string | null }[];
};

export type SubmissionStatus = "Shortlisted" | "Rejected" | "Shared";

export type SubmissionRow = {
  key: string;
  applicationTaId: string;
  name: string;
  setNumber: number;
  external: boolean;
  fileId: string | null;
  status: SubmissionStatus;
  remarks: string;
  at: number | null;
};

export function submissionRows(sets: SetLike[]): SubmissionRow[] {
  return sets
    .filter((s) => s.state !== "withdrawn")
    .flatMap((s) =>
      s.candidates.map((x) => ({
        key: s.id + x.applicationTaId,
        applicationTaId: x.applicationTaId,
        name: x.name,
        setNumber: s.setNumber,
        external: s.state === "sent",
        fileId: x.fileId,
        status: (x.decision === "shortlisted" ? "Shortlisted" : x.decision === "rejected" ? "Rejected" : "Shared") as SubmissionStatus,
        remarks: x.decisionReason ?? "",
        at: s.sentAt,
      })),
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
