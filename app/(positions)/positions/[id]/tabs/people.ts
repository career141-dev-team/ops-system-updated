import type { CandidateLevel } from "@/lib/positionCandidates";

import type { RoleCtx } from "./ctx";

export interface PositionPerson {
  applicationTaId: string;
  name: string;
  level: CandidateLevel;
  line: string;
  /** Held in Ops only for a placement or somebody added by hand; otherwise the TA System has it. */
  phone: string;
  manual: boolean;
}

/** Everybody on this position, including a placed person who never went through a CV set. */
export function positionPeople(c: RoleCtx): PositionPerson[] {
  const people: PositionPerson[] = c.allCandidates.map((x) => {
    const placement = c.itsPlacements.find((p) => p.applicationTaId === x.applicationTaId);
    const manual = c.position.manualCandidates?.find((m) => "manual:" + m.id === x.applicationTaId);
    return { applicationTaId: x.applicationTaId, name: x.name, level: x.level, line: x.statusLabel, phone: placement?.candidatePhone || manual?.phone || "", manual: !!x.manual };
  });
  for (const p of c.itsPlacements) {
    if (people.some((x) => x.applicationTaId === p.applicationTaId)) continue;
    people.push({ applicationTaId: p.applicationTaId, name: p.candidateName, level: p.joinedAt ? "guarantee" : "joining", line: p.joinedAt ? "Joined" : "Placed", phone: p.candidatePhone ?? "", manual: false });
  }
  return people;
}
