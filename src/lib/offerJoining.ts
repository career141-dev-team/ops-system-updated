/**
 * The Ops lead's own checklists on Offer and Joining (21 Dec, review items D17 to D21). Kept on the placement as
 * one optional `offerJoining` record, beside (never instead of) the fields invoicing reads: phone, nationality,
 * signed letter, invoice address, package and joining day. Pure: no store, so every case is testable.
 */
import type { OfferJoining } from "@/data/types";

export type { OfferJoining };

/** Her words, exactly (D18 and D19). */
export const CANDIDATE_CHECKS: [string, string][] = [
  ["personal", "Personal & NIC details"],
  ["contact", "Contact & emergency details"],
  ["bank", "Bank details"],
  ["documents", "Required documents (CV, refs, etc.)"],
];
export const CLIENT_CHECKS: [string, string][] = [
  ["designation", "Designation confirmation"],
  ["salary", "Salary & benefits confirmation"],
  ["reporting", "Reporting manager / joining instructions"],
];
const KEYS = new Set([...CANDIDATE_CHECKS, ...CLIENT_CHECKS].map(([k]) => k));

/** Ticks a checklist item, or unticks it if it was ticked. An unknown key changes nothing. */
export function toggleTick(ticks: string[] | undefined, key: string): string[] {
  const now = ticks ?? [];
  if (!KEYS.has(key)) return now;
  return now.includes(key) ? now.filter((k) => k !== key) : [...now, key];
}

export const FOLLOW_UP_OUTCOMES = ["Confirmed joining", "Needs more time", "Could not reach", "Joining day may move", "May not join"];

export function readFollowUp(input: { outcome: string; notes: string }): { followUp: { outcome: string; notes: string } } | { problem: string } {
  const outcome = input.outcome.trim();
  if (!FOLLOW_UP_OUTCOMES.includes(outcome)) return { problem: "Pick the follow-up outcome." };
  const notes = input.notes.trim();
  if (notes.length > 1000) return { problem: "Keep the notes under 1,000 characters." };
  return { followUp: { outcome, notes } };
}

/** "2026-12-12" -> that day at noon in Colombo, so the date reads the same everywhere. */
export function readAcceptanceDate(raw: string, now = Date.now()): { at: number } | { problem: string } {
  const s = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return { problem: "Pick the acceptance date from the calendar." };
  const at = Date.parse(`${s}T06:30:00.000Z`);
  if (!Number.isFinite(at)) return { problem: "Pick the acceptance date from the calendar." };
  if (at > now + 86_400_000) return { problem: "The acceptance date cannot be in the future." };
  return { at };
}

/** What the "2 weeks before joining" and "1 day before joining" rows say, from the real joining clocks. */
export function reminderWords(timers: { kind: string; subjectId: string; state: string }[], placementId: string, kind: string): string {
  const mine = timers.filter((t) => t.subjectId === placementId && t.kind === kind);
  if (mine.some((t) => t.state === "running" || t.state === "warned")) return "Reminder Scheduled";
  if (mine.some((t) => t.state === "fired" || t.state === "done")) return "Reminder sent";
  return "Not scheduled";
}
