import { desk } from "@/data/desk";
import { listNotificationsFor } from "@/data/domains/notifications";
import { bellOf } from "@/lib/bell";
import { toLiveAlert } from "@/lib/liveNotifications";
import { currentMember } from "@/lib/session";

/**
 * The bell's number and latest unread alerts, asked by the sidebar and on tab wake-up (7 Nov; 31 Dec live catch-up).
 */
export async function GET(): Promise<Response> {
  const member = await currentMember();
  if (!member) return Response.json({ ok: false }, { status: 401 });
  const [db, alerts] = await Promise.all([desk(), listNotificationsFor(member.id, 50)]);
  const unreadAlerts = alerts.filter((a) => !a.readAt);
  const unread = unreadAlerts.length;
  const base = bellOf(db, member.id, Date.now());
  return Response.json(
    {
      ok: true,
      ...base,
      unread,
      waiting: base.waiting + unread,
      latestUnread: unreadAlerts.slice(0, 5).map(toLiveAlert),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
