/**
 * Pure rules for live plan/task notifications, chimes, and auto-refresh (31 Dec 2026).
 */
import assert from "node:assert/strict";
import test from "node:test";

import {
  extractNewUnread,
  isPlanNotification,
  liveAlertActionLabel,
  mergeLiveAlerts,
  shouldAutoRefreshFor,
  shouldPlaySoundFor,
  type LiveAlert,
} from "@/lib/liveNotifications";

test("daily plan notifications are recognised and trigger chimes for submissions, approvals, and revisions", () => {
  assert.equal(isPlanNotification("dayPlan.submitted"), true);
  assert.equal(isPlanNotification("dayPlan.approved"), true);
  assert.equal(isPlanNotification("dayPlan.revision_required"), true);
  assert.equal(isPlanNotification("task.assigned"), false);

  assert.equal(shouldPlaySoundFor({ type: "dayPlan.submitted", priority: "high" }), true);
  assert.equal(shouldPlaySoundFor({ type: "dayPlan.approved", priority: "normal" }), true);
  assert.equal(shouldPlaySoundFor({ type: "dayPlan.revision_required", priority: "high" }), true);
  assert.equal(shouldPlaySoundFor({ type: "task.assigned", priority: "high" }), true);
  assert.equal(shouldPlaySoundFor({ type: "info.note", priority: "normal" }), false);
});

test("auto-refresh triggers on My Work and Notifications for plan events without reloading unrelated pages", () => {
  assert.equal(shouldAutoRefreshFor("dayPlan.submitted", "/"), true);
  assert.equal(shouldAutoRefreshFor("dayPlan.submitted", "/?view=plans"), true);
  assert.equal(shouldAutoRefreshFor("dayPlan.approved", "/"), true);
  assert.equal(shouldAutoRefreshFor("dayPlan.approved", "/notifications"), true);
  assert.equal(shouldAutoRefreshFor("dayPlan.submitted", "/clients"), false);
  assert.equal(shouldAutoRefreshFor("task.assigned", "/tasks/t_1"), true);
});

test("action labels match plan review and plan viewing", () => {
  assert.equal(liveAlertActionLabel("dayPlan.submitted"), "Review plan");
  assert.equal(liveAlertActionLabel("dayPlan.approved"), "View plan");
  assert.equal(liveAlertActionLabel("dayPlan.revision_required"), "View plan");
  assert.equal(liveAlertActionLabel("task.assigned"), "Open");
});

test("extractNewUnread ignores already-seen, read, and pre-load notifications", () => {
  const since = 10_000;
  const seen = new Set(["n_seen"]);
  const rows = [
    { id: "n_old", type: "dayPlan.submitted", title: "Old", body: "", link: "/", priority: "high" as const, createdAt: 5_000, readAt: null },
    { id: "n_read", type: "dayPlan.submitted", title: "Read", body: "", link: "/", priority: "high" as const, createdAt: 12_000, readAt: 12_500 },
    { id: "n_seen", type: "dayPlan.submitted", title: "Seen", body: "", link: "/", priority: "high" as const, createdAt: 12_000, readAt: null },
    { id: "n_new", type: "dayPlan.approved", title: "Approved", body: "Ready", link: "/?view=plan", priority: "normal" as const, createdAt: 13_000, readAt: null },
  ];
  const fresh = extractNewUnread(rows, seen, since);
  assert.deepEqual(fresh.map((a) => a.id), ["n_new"]);
});

test("mergeLiveAlerts deduplicates, sorts newest first, and caps stack length", () => {
  const mk = (id: string, createdAt: number): LiveAlert => ({
    id,
    type: "dayPlan.submitted",
    title: id,
    body: "",
    link: "/",
    priority: "high",
    createdAt,
  });
  const merged = mergeLiveAlerts([mk("a", 100), mk("b", 200)], [mk("b", 200), mk("c", 300), mk("d", 400)], 3);
  assert.deepEqual(merged.map((m) => m.id), ["d", "c", "b"]);
});
