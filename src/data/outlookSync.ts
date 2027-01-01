import { CLOCK_ACTOR, cancelClocksFor, desk, patchInterview, switchedOn } from "@/data/desk";
import { checkTeamsEvent, teamsFake } from "@/lib/graphCalendar";
import { interviewsToCheckInOutlook, shouldCancelFromOutlookCheck } from "@/lib/outlookSync";

/**
 * Checks Outlook calendar events for booked interviews and marks any deleted/cancelled
 * Outlook meetings as "cancelled" in Ops (1 Jan 2027).
 */
export async function syncOutlookInterviews(
  options: { positionId?: string | null; actorId?: string | null; now?: number } = {},
): Promise<{ checked: number; cancelled: number }> {
  const db = await desk();
  const enabled = switchedOn(db, "switch.teamsEnabled");
  if (!enabled || teamsFake()) return { checked: 0, cancelled: 0 };

  const now = options.now ?? Date.now();
  const targets = interviewsToCheckInOutlook(db.interviews, now, options.positionId);
  let cancelled = 0;

  for (const iv of targets) {
    const check = await checkTeamsEvent(iv.calendarOrganiser!, iv.calendarEventId!, enabled);
    const verdict = shouldCancelFromOutlookCheck(check);
    if (!verdict.cancel) continue;
    await patchInterview(
      iv.id,
      {
        state: "cancelled",
        reason: verdict.reason,
        calendarEventId: null,
      },
      options.actorId ?? null,
      "interview.cancelled",
      verdict.reason,
    );
    await cancelClocksFor(db, "interview", iv.id, options.actorId ?? CLOCK_ACTOR, verdict.reason);
    cancelled++;
  }

  return { checked: targets.length, cancelled };
}
