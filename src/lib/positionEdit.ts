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
