import "server-only";

import { EventEmitter } from "node:events";

import type { OpsNotification } from "@/data/types";

/**
 * In-process live notification bus (31 Dec 2026).
 *
 * Keeps a single EventEmitter on `globalThis` so Next.js dev HMR and server routes
 * share one bus without leaking listeners. Whenever `notifyMember()` writes a
 * notification (plan submitted, plan approved, revision requested, task assigned),
 * connected SSE clients for that `recipientId` receive it in milliseconds.
 */
const globalForBus = globalThis as unknown as { __opsNotificationBus?: EventEmitter };

function bus(): EventEmitter {
  if (!globalForBus.__opsNotificationBus) {
    const ee = new EventEmitter();
    ee.setMaxListeners(200);
    globalForBus.__opsNotificationBus = ee;
  }
  return globalForBus.__opsNotificationBus;
}

const channelOf = (recipientId: string) => `notify:${recipientId}`;

export function publishNotification(notification: OpsNotification): void {
  bus().emit(channelOf(notification.recipientId), notification);
}

export function subscribeNotifications(
  recipientId: string,
  handler: (notification: OpsNotification) => void,
): () => void {
  const ee = bus();
  const channel = channelOf(recipientId);
  ee.on(channel, handler);
  return () => {
    ee.off(channel, handler);
  };
}
