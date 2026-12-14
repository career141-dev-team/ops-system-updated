import { desk } from "@/data/desk";
import { listNotificationsFor } from "@/data/domains/notifications";
import { bellOf } from "@/lib/bell";
import { currentMember } from "@/lib/session";

/**
 * The bell's number, asked for every half minute by the sidebar (7 Nov; P1C persistent unread).
 */
export async function GET(): Promise<Response> {
  const member = await currentMember();
  if (!member) return Response.json({ ok: false }, { status: 401 });
  const [db, alerts] = await Promise.all([desk(), listNotificationsFor(member.id, 50)]);
  const unread = alerts.filter((a) => !a.readAt).length;
  const base = bellOf(db, member.id, Date.now());
  return Response.json(
    { ok: true, ...base, unread, waiting: base.waiting + unread },
    { headers: { "cache-control": "no-store" } },
  );
}
