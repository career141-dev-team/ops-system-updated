/** Edit, on a position's page (1 Dec): what may change and why a change is refused. */

import { currencyCode, parseMonthlySalary, requirementLocked, type RequirementFields } from "./requirements";
import { isPriority } from "./priority";

/** The requirement's fields the popup holds. A complete requirement locks them (17 Nov, kept 1 Dec). */
export const EDIT_BRIEF_KEYS = ["title", "locations", "salary", "headcount"] as const;

export interface PositionEdit {
  /** Null when the requirement is locked: those fields are not changed. */
  fields: RequirementFields | null;
  salaryMonthly: number;
  salaryCurrency: string;
  priority: string;
}

export function readPositionEdit(
  input: Record<(typeof EDIT_BRIEF_KEYS)[number] | "salaryMonthly" | "currency" | "priority", string>,
  existing: RequirementFields | null,
): { edit: PositionEdit } | { problem: string } {
  const locked = !!existing && requirementLocked(existing);
  let fields: RequirementFields | null = null;
  if (!locked) {
    fields = { ...(existing ?? {}) };
    for (const key of EDIT_BRIEF_KEYS) fields[key] = input[key].trim();
    if (!fields.title) return { problem: "Write the position's name." };
    if (fields.headcount && !/^[1-9]\d*$/.test(fields.headcount)) return { problem: "How many is a whole number, like 2." };
  }
  const read = parseMonthlySalary(input.salaryMonthly);
  if (!read.ok) return { problem: read.problem + " Leave it empty to remove it." };
  const currency = currencyCode(input.currency);
  if (read.value !== undefined && !currency) return { problem: "Say which currency, like LKR or USD." };
  const priority = input.priority.trim();
  if (priority && !isPriority(priority)) return { problem: "Priority is P1 to P5." };
  // 0 and "" mean none: a patch cannot remove a field.
  return { edit: { fields, salaryMonthly: read.value ?? 0, salaryCurrency: read.value === undefined ? "" : currency, priority } };
}

/**
 * The TA pipeline ID typed on the edit screen (17 Dec). Empty clears the link (back to manual upload).
 * `heldBy` is the title of another position that already holds the ID: one opening, one position.
 */
export function readOpeningId(raw: string, heldBy: string | null): { openingTaId: string | null } | { problem: string } {
  const id = raw.trim();
  if (!id) return { openingTaId: null };
  if (/\s/.test(id) || id.length < 8) return { problem: "That does not look like a TA pipeline ID. Copy it from the 3 dots next to Pipeline in the TA System." };
  if (heldBy) return { problem: "That TA opening is already linked to " + heldBy + "." };
  return { openingTaId: id };
}
