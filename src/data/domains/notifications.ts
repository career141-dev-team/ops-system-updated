import "server-only";

import { convexMutation, convexQuery, usingConvex } from "@/data/convexClient";
import { publishNotification } from "@/data/liveBus";
import { repo } from "@/data/store";
import type { Id, NotificationPriority, OpsNotification } from "@/data/types";

function missingFn(err: unknown): boolean {
  return err instanceof Error && /Could not find (public )?function/i.test(err.message);
}

export async function listNotificationsFor(recipientId: Id, limit = 50): Promise<OpsNotification[]> {
  if (usingConvex()) {
    try {
      return await convexQuery<OpsNotification[]>("ops/data:notificationsForRecipient", { recipientId, limit });
    } catch (err) {
      if (missingFn(err)) return repo.notificationsForRecipient(recipientId, limit);
      throw err;
    }
  }
  return repo.notificationsForRecipient(recipientId, limit);
}

export async function notifyMember(input: {
  recipientId: Id;
  type: string;
  title: string;
  body: string;
  subjectType?: string | null;
  subjectId?: Id | null;
  link?: string | null;
  priority?: NotificationPriority;
}): Promise<OpsNotification> {
  const doc = {
    recipientId: input.recipientId,
    type: input.type,
    title: input.title,
    body: input.body,
    subjectType: input.subjectType ?? null,
    subjectId: input.subjectId ?? null,
    link: input.link ?? null,
    priority: input.priority ?? ("normal" as NotificationPriority),
  };
  const saved = usingConvex()
    ? await convexMutation<OpsNotification>("ops/data:addNotification", {
        notification: { ...doc, createdAt: Date.now(), readAt: null, dismissedAt: null },
      })
    : repo.addNotification(doc);
  publishNotification(saved);
  return saved;
}

export async function markNotificationRead(notificationId: Id, recipientId: Id): Promise<boolean> {
  if (usingConvex()) {
    const res = await convexMutation<{ ok: boolean }>("ops/data:markNotificationRead", { notificationId, recipientId });
    return res.ok;
  }
  return repo.markNotificationRead(notificationId, recipientId);
}

export async function markAllNotificationsRead(recipientId: Id): Promise<number> {
  if (usingConvex()) {
    const res = await convexMutation<{ count: number }>("ops/data:markAllNotificationsRead", { recipientId });
    return res.count;
  }
  return repo.markAllNotificationsRead(recipientId);
}
