"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import Icon from "@/app/Icon";
import { playNotificationChime, primeNotificationAudio } from "@/app/ui/notificationSound";
import {
  extractNewUnread,
  liveAlertActionLabel,
  mergeLiveAlerts,
  shouldAutoRefreshFor,
  shouldPlaySoundFor,
  type LiveAlert,
} from "@/lib/liveNotifications";

const DISMISS_MS = 12_000;

/**
 * Global live notification listener (31 Dec 2026).
 *
 * Subscribes to `/api/notifications/stream` (SSE) so when an Ops person submits a
 * Daily Plan or an Ops Lead approves/requests revision on one, the recipient gets:
 *  1. An instant floating notification card with a direct link,
 *  2. An audible notification chime,
 *  3. An immediate bell badge update, and
 *  4. An automatic `router.refresh()` on `/` or `/notifications` so the page updates
 *     without a manual reload.
 */
export default function LiveNotifications() {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  const [alerts, setAlerts] = useState<LiveAlert[]>([]);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const startedAtRef = useRef<number>(Date.now());
  const timersRef = useRef<Map<string, number>>(new Map());
  const refreshTimerRef = useRef<number | null>(null);

  const dismiss = useCallback((id: string) => {
    const t = timersRef.current.get(id);
    if (t) {
      window.clearTimeout(t);
      timersRef.current.delete(id);
    }
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const scheduleRefresh = useCallback(() => {
    if (refreshTimerRef.current) return;
    refreshTimerRef.current = window.setTimeout(() => {
      refreshTimerRef.current = null;
      router.refresh();
    }, 150);
  }, [router]);

  const handleIncoming = useCallback(
    (incomingList: LiveAlert[]) => {
      const fresh = incomingList.filter((item) => !seenIdsRef.current.has(item.id));
      if (fresh.length === 0) return;

      let chime = false;
      let refresh = false;
      for (const item of fresh) {
        seenIdsRef.current.add(item.id);
        if (shouldPlaySoundFor(item)) chime = true;
        if (shouldAutoRefreshFor(item.type, pathnameRef.current)) refresh = true;

        const existingTimer = timersRef.current.get(item.id);
        if (existingTimer) window.clearTimeout(existingTimer);
        const timer = window.setTimeout(() => dismiss(item.id), DISMISS_MS);
        timersRef.current.set(item.id, timer);
      }

      setAlerts((prev) => mergeLiveAlerts(prev, fresh, 4));
      window.dispatchEvent(new Event("ops:bell-bump"));
      if (chime) playNotificationChime();
      if (refresh) scheduleRefresh();
    },
    [dismiss, scheduleRefresh],
  );

  useEffect(() => {
    const unprime = primeNotificationAudio();
    let stopped = false;
    let source: EventSource | null = null;
    let reconnectTimer: number | null = null;

    const catchUp = async () => {
      try {
        const res = await fetch("/api/bell", { cache: "no-store" });
        if (!res.ok || stopped) return;
        const data = (await res.json()) as { ok?: boolean; latestUnread?: LiveAlert[] };
        if (!data.ok || !Array.isArray(data.latestUnread) || stopped) return;
        const fresh = extractNewUnread(
          data.latestUnread.map((a) => ({ ...a, readAt: null })),
          seenIdsRef.current,
          startedAtRef.current - 5_000,
        );
        if (fresh.length > 0) handleIncoming(fresh);
      } catch {
        // Ignore transient network errors; SSE reconnect will retry.
      }
    };

    const connect = () => {
      if (stopped || typeof EventSource === "undefined") return;
      source?.close();
      const es = new EventSource("/api/notifications/stream");
      source = es;

      es.addEventListener("notification", (evt) => {
        try {
          const parsed = JSON.parse((evt as MessageEvent).data) as LiveAlert;
          if (parsed && parsed.id) handleIncoming([parsed]);
        } catch {
          // Malformed event payload — ignore safely.
        }
      });

      es.onerror = () => {
        es.close();
        if (stopped) return;
        if (reconnectTimer) window.clearTimeout(reconnectTimer);
        reconnectTimer = window.setTimeout(() => {
          reconnectTimer = null;
          void catchUp();
          connect();
        }, 4_000);
      };
    };

    connect();

    const onShow = () => {
      if (document.visibilityState === "visible") {
        void catchUp();
        if (!source || source.readyState === EventSource.CLOSED) connect();
      }
    };
    document.addEventListener("visibilitychange", onShow);

    return () => {
      stopped = true;
      unprime();
      source?.close();
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
      for (const timer of timersRef.current.values()) window.clearTimeout(timer);
      timersRef.current.clear();
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [handleIncoming]);

  if (alerts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-6 top-[96px] z-50 flex w-full max-w-[380px] flex-col gap-2.5 max-sm:inset-x-4 max-sm:top-4 max-sm:max-w-none"
    >
      {alerts.map((alert) => {
        const isApproved = alert.type === "dayPlan.approved";
        const isRevision = alert.type === "dayPlan.revision_required";
        const iconTone = isApproved
          ? "bg-bg-brand text-brand"
          : isRevision
            ? "bg-warn-soft text-warn"
            : "bg-info-soft text-info";
        const iconName = isApproved ? "check" : isRevision ? "alert" : "bell";

        return (
          <div
            key={alert.id}
            role="status"
            className="pointer-events-auto flex items-start gap-3 rounded-[18px] border border-card-line bg-surface p-4 shadow-float"
          >
            <span className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-[11px] ${iconTone}`}>
              <Icon name={iconName} size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="t-body-m text-ink">{alert.title}</p>
              {alert.body && <p className="t-small mt-0.5 line-clamp-2 text-ink-2">{alert.body}</p>}
              {alert.link && (
                <Link
                  href={alert.link}
                  onClick={() => dismiss(alert.id)}
                  className="t-small mt-2 inline-flex items-center gap-1 font-medium text-brand hover:underline"
                >
                  {liveAlertActionLabel(alert.type)} ›
                </Link>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(alert.id)}
              aria-label="Dismiss notification"
              className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-3 hover:bg-sunk hover:text-ink"
            >
              <Icon name="x" size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
