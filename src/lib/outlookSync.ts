/**
 * Pure Outlook Calendar deletion sync rules (1 Jan 2027).
 *
 * Identifies booked/reconfirmed interviews linked to an Outlook calendar event
 * and decides when an Outlook deletion/cancellation should cancel the interview in Ops.
 */
import type { OutlookEventCheck } from "./graphCalendar";

export interface SyncableInterview {
  id: string;
  state: string;
  at: number | null;
  positionId?: string | null;
  calendarEventId?: string | null;
  calendarOrganiser?: string | null;
}

const DAY_MS = 86_400_000;

/** Active booked/reconfirmed interviews linked to an Outlook calendar event within the sync window. */
export function interviewsToCheckInOutlook<T extends SyncableInterview>(
  interviews: readonly T[],
  now = Date.now(),
  positionId?: string | null,
): T[] {
  return interviews.filter((iv) => {
    if (positionId && iv.positionId !== positionId) return false;
    if (iv.state !== "booked" && iv.state !== "reconfirmed") return false;
    if (!iv.calendarEventId || !iv.calendarOrganiser) return false;
    if (iv.at !== null && (iv.at < now - DAY_MS || iv.at > now + 60 * DAY_MS)) return false;
    return true;
  });
}

/** Only cancel in Ops when Microsoft Graph explicitly confirms 404/410 or isCancelled === true. */
export function shouldCancelFromOutlookCheck(check: OutlookEventCheck): { cancel: true; reason: string } | { cancel: false } {
  if (check.status === "deleted") return { cancel: true, reason: check.reason };
  return { cancel: false };
}
