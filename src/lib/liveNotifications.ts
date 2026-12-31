/**
 * Pure rules for real-time in-app notifications, chimes, and instant page refresh (31 Dec 2026).
 *
 * Kept pure (no browser globals, no DB) so every branch is unit-tested under `node tests/run.mjs`.
 */

import type { NotificationPriority, OpsNotification } from "@/data/types";

export interface LiveAlert {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  priority: NotificationPriority;
  createdAt: number;
}

const PLAN_NOTIFICATION_TYPES = new Set([
  "dayPlan.submitted",
  "dayPlan.approved",
  "dayPlan.revision_required",
  "dayPlan.lead_added_task",
  "dayPlan.lead_edited",
  "dayPlan.eod",
  "dayPlan.eod_submitted",
]);

/** True when the notification is part of the Daily Plan submission/approval workflow. */
export function isPlanNotification(type: string): boolean {
  return PLAN_NOTIFICATION_TYPES.has(type);
}

/**
 * True when an incoming live notification should play an audible chime.
 * All daily plan notifications (submissions, approvals, revisions) and high-priority alerts chime.
 */
export function shouldPlaySoundFor(notification: Pick<LiveAlert, "type" | "priority">): boolean {
  return isPlanNotification(notification.type) || notification.priority === "high";
}

/**
 * True when the current screen should silently refresh its Server Component data
 * (`router.refresh()`) so the Lead or Ops person sees the updated plan/approval immediately
 * without reloading the page manually.
 */
export function shouldAutoRefreshFor(type: string, pathname: string): boolean {
  const clean = pathname.split("?")[0] || "/";
  if (isPlanNotification(type)) {
    return clean === "/" || clean === "/notifications";
  }
  if (type.startsWith("task.")) {
    return clean === "/" || clean === "/notifications" || clean.startsWith("/tasks/");
  }
  return clean === "/notifications";
}

/** Short action button label shown on the floating live notification card. */
export function liveAlertActionLabel(type: string): string {
  switch (type) {
    case "dayPlan.submitted":
      return "Review plan";
    case "dayPlan.approved":
    case "dayPlan.revision_required":
    case "dayPlan.lead_added_task":
    case "dayPlan.lead_edited":
      return "View plan";
    default:
      return "Open";
  }
}

/** Converts a stored OpsNotification into the compact payload sent over SSE / bell catch-up. */
export function toLiveAlert(n: Pick<OpsNotification, "id" | "type" | "title" | "body" | "link" | "priority" | "createdAt">): LiveAlert {
  return {
    id: n.id,
    type: n.type,
    title: n.title,
    body: n.body,
    link: n.link ?? null,
    priority: n.priority,
    createdAt: n.createdAt,
  };
}

/**
 * Picks only unread notifications that have not been seen yet and arrived after `sinceMs`.
 * Prevents old unread notifications from chiming or popping up on initial page load.
 */
export function extractNewUnread(
  alerts: Pick<OpsNotification, "id" | "type" | "title" | "body" | "link" | "priority" | "createdAt" | "readAt">[],
  seenIds: ReadonlySet<string>,
  sinceMs: number,
): LiveAlert[] {
  return alerts
    .filter((a) => !a.readAt && !seenIds.has(a.id) && a.createdAt >= sinceMs)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(toLiveAlert);
}

/** Deduplicates by id, keeps newest first, and caps the visible toast stack. */
export function mergeLiveAlerts(existing: LiveAlert[], incoming: LiveAlert[], max = 4): LiveAlert[] {
  const byId = new Map<string, LiveAlert>();
  for (const item of [...incoming, ...existing]) {
    if (!byId.has(item.id)) byId.set(item.id, item);
  }
  return [...byId.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, max);
}
