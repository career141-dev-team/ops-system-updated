/** Who is on a position: any number of backup Ops people, and the Primary TA with the other TAs (1 Dec). */

import { problemWithNewBackup } from "./clientPositionTable";
import { withPeople } from "./openingTeam";

/** The backups. A position saved before there could be several keeps its one in `backupOwnerId`. */
export function backupsOf(p: { backupOwnerId?: string; backupOwnerIds?: string[] }): string[] {
  return p.backupOwnerIds ?? (p.backupOwnerId ? [p.backupOwnerId] : []);
}

/** Both fields together, so `backupOwnerId` stays the first of the list. "" because a patch cannot remove a field. */
export function backupPatch(ids: string[]): { backupOwnerIds: string[]; backupOwnerId: string } {
  return { backupOwnerIds: ids, backupOwnerId: ids[0] ?? "" };
}

export function changeBackups(
  list: string[],
  op: "add" | "remove",
  id: string,
  mainId: string,
  members: { id: string; active: boolean; role: string }[],
): { list: string[] } | { problem: string } {
  if (op === "remove") return list.includes(id) ? { list: list.filter((x) => x !== id) } : { problem: "They are not a backup on this position." };
  const problem = problemWithNewBackup(id, mainId, members);
  if (problem) return { problem };
  return list.includes(id) ? { problem: "They are already a backup on this position." } : { list: [...list, id] };
}

/** Adding TAs: with no Primary TA yet the first one picked becomes it, and the rest join the opening. */
export function teamAfterAdding(primary: string | null, team: string[], picked: string[]): { primary: string | null; team: string[] } {
  const lead = primary ?? picked.find((x) => x.trim()) ?? null;
  return { primary: lead, team: withPeople(team.filter((x) => x !== lead), picked, lead) };
}

/** The team once somebody else leads: the new Primary TA leaves it, and the old one stays on the opening. */
export function teamWithNewPrimary(team: string[], newPrimary: string, oldPrimary: string | null): string[] {
  const rest = team.filter((x) => x !== newPrimary);
  return oldPrimary && oldPrimary !== newPrimary && !rest.includes(oldPrimary) ? [...rest, oldPrimary] : rest;
}
