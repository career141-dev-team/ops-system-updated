import type { HiringFollowUpItem } from "@/lib/hiringInterviews";
import type { Applicant, HiringView } from "@/lib/hiring";

const CLOSED_STAGES = new Set(["hired", "rejected", "declined", "non_responsive", "not_interested"]);

export interface HiringSourcingRow {
  id: string;
  name: string;
  skillArea: string | null;
  potentialFor: string;
  reachOutOn: number | null;
  reminder: "active" | "overdue" | "none";
  owner: string | null;
  notes: string | null;
  potential: boolean;
}

export type HiringSourcingFilters = {
  q?: string;
  status?: string;
  reachOut?: string;
};

export function hiringSourcingRows(
  view: HiringView,
  members: { id: string; name: string }[],
  followUps: HiringFollowUpItem[],
): HiringSourcingRow[] {
  const memberNames = new Map(members.map((member) => [member.id, member.name]));
  const reminderByApplicant = new Map(followUps.map((item) => [item.id, item.overdue ? "overdue" as const : "active" as const]));

  return view.vacancies.flatMap((vacancy) =>
    vacancy.applicants.map((applicant: Applicant) => ({
      id: applicant.id,
      name: applicant.name,
      skillArea: applicant.targetPosition?.trim() || null,
      potentialFor: vacancy.title,
      reachOutOn: null,
      reminder: reminderByApplicant.get(applicant.id) ?? "none",
      owner: applicant.callerId ? memberNames.get(applicant.callerId) ?? null : null,
      notes: applicant.notes?.trim() || applicant.detail?.trim() || null,
      potential: !CLOSED_STAGES.has(applicant.stage),
    })),
  );
}

export function filterHiringSourcingRows(
  rows: HiringSourcingRow[],
  filters: HiringSourcingFilters,
): HiringSourcingRow[] {
  const query = (filters.q ?? "").trim().toLowerCase();
  const status = filters.status === "all" ? "all" : "potential";
  const reachOut = ["active", "overdue", "none"].includes(filters.reachOut ?? "")
    ? filters.reachOut
    : "all";

  return rows.filter((row) => {
    if (status === "potential" && !row.potential) return false;
    if (reachOut !== "all" && row.reminder !== reachOut) return false;
    if (!query) return true;
    return [row.name, row.skillArea, row.potentialFor, row.owner, row.notes]
      .some((value) => value?.toLowerCase().includes(query));
  });
}
