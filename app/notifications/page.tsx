import DirectoryTitle from "@/app/ui/DirectoryTitle";
import Link from "next/link";
import { redirect } from "next/navigation";

import { markAllNotificationsReadAction, markNotificationReadAction } from "@/app/actions/notifications";
import { desk, runClocks } from "@/data/desk";
import { listNotificationsFor } from "@/data/domains/notifications";
import { clientNews } from "@/lib/clientNews";
import { day } from "@/lib/listing";
import { hrefForSubject } from "@/lib/notificationLink";
import { currentMember } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The dot's colour says what kind of thing it is (frame G4). */
const DOT = { danger: "bg-danger", warn: "bg-warn", info: "bg-info", brand: "bg-brand", quiet: "bg-ink-3" } as const;

export default async function NotificationsPage() {
  const me = await currentMember();
  if (!me) redirect("/sign-in");

  await runClocks();
  const [db, alerts] = await Promise.all([desk(), listNotificationsFor(me.id, 60)]);
  const now = Date.now();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayMs = todayStart.getTime();
  const href = (type: string, id: string) => hrefForSubject(db, type, id);
  const unread = alerts.filter((a) => !a.readAt).length;

  const items = clientNews(db).map((n) => ({
    id: n.id,
    title: n.text,
    href: href(n.subjectType, n.subjectId),
    at: n.at,
    dot: DOT[n.tone],
  }));

  const when = (at: number) =>
    (at >= todayMs ? "Today " : day(at) + " ") + new Date(at + 5.5 * 3_600_000).toISOString().slice(11, 16);

  return (
    <div className="flex flex-col gap-[24px]">
      <DirectoryTitle active="notifications" count={unread} />
      <div className="flex flex-col gap-[18px] rounded-[28px] bg-surface p-7 shadow-card">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 className="t-h2">Notifications</h2>
            <p className="t-small text-ink-3">
              {unread > 0 ? `${unread} unread · ` : ""}Tasks, daily plans, approvals and blockers
            </p>
          </div>
          {unread > 0 && (
            <form action={markAllNotificationsReadAction}>
              <button
                type="submit"
                className="cursor-pointer rounded-full border border-rule bg-surface px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-sunk"
              >
                Mark all read
              </button>
            </form>
          )}
        </div>
        <div className="h-px bg-rule" />
        {alerts.length === 0 ? (
          <p className="t-body text-ink-3">No task or plan notifications yet.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {alerts.map((n) => {
              const dot = n.priority === "urgent" ? "bg-danger" : n.priority === "high" ? "bg-warn" : "bg-info";
              return (
                <div
                  key={n.id}
                  className={
                    "-mx-2 flex items-start gap-3 rounded-[12px] px-2.5 py-2 " +
                    (n.readAt ? "opacity-75" : "bg-sunk/60")
                  }
                >
                  <span className="flex pt-[8px]">
                    <span aria-hidden className={"size-2 rounded-[4px] " + dot} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link href={n.link ?? "/"} className="t-body-m text-ink hover:underline">
                      {n.title}
                    </Link>
                    <p className="t-small text-ink-2">{n.body}</p>
                    <p className="t-small text-ink-3">{when(n.createdAt)}</p>
                  </div>
                  {!n.readAt && (
                    <form action={markNotificationReadAction}>
                      <input type="hidden" name="notificationId" value={n.id} />
                      <button type="submit" className="cursor-pointer text-[11px] font-medium text-ink-3 hover:text-ink">
                        Mark read
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-[18px] rounded-[28px] bg-surface p-7 shadow-card">
        <div className="flex flex-col gap-0.5">
          <h2 className="t-h3">Client activity</h2>
          <p className="t-small text-ink-3">What changed on clients recently</p>
        </div>
        <div className="h-px bg-rule" />
        {items.length === 0 ? (
          <p className="t-body text-ink-3">Nothing has changed on your clients yet.</p>
        ) : (
          items.map((item) => (
            <Link key={item.id} href={item.href} className="-mx-2 flex items-start gap-3 rounded-[12px] px-2 py-1 hover:bg-sunk">
              <span className="flex pt-[14px]"><span aria-hidden className={"size-2 rounded-[4px] " + item.dot} /></span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="t-body text-ink">{item.title}</span>
                <span className="t-small text-ink-3">{when(item.at)}</span>
              </span>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
