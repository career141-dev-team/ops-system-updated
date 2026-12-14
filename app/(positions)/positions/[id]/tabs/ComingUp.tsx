import Link from "next/link";

import { comingUp, howFar, type ComingItem } from "@/lib/comingUp";
import { slotWords } from "@/lib/roleInterviews";

import type { RoleCtx } from "./ctx";

const SHOWN = 6;

function Row({ item, now }: { item: ComingItem; now: number }) {
  const body = (
    <>
      <span aria-hidden="true" className={"w-[3px] shrink-0 self-stretch rounded-sm " + (item.late ? "bg-warn" : item.at === null ? "bg-rule" : "bg-info")} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={"t-micro " + (item.late ? "text-warn" : "text-ink-3")}>
          {item.kind.toUpperCase()}
          {item.late ? " · PENDING" : ""}
        </span>
        <span className="t-body-m break-words">{item.title}</span>
        <span className="t-small text-ink-2">{item.at === null ? "No time set yet" : `${slotWords(item.at)} · ${howFar(item.at, now)}`}</span>
        {item.detail && <span className="t-small break-words text-ink-3">{item.detail}</span>}
      </span>
    </>
  );
  const box = "flex gap-3 rounded-[12px] px-3 py-2.5 " + (item.late ? "bg-warn-soft" : "bg-sunk");
  return item.href ? (
    <Link scroll={false} href={item.href} className={box + " hover:opacity-90"}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

/** What is coming and what is late on this position. Nothing at all when there is nothing. */
export default function ComingUp({ c }: { c: RoleCtx }) {
  const items = comingUp(c.db, c.position, c.now, (id) => (c.taSide.ok ? c.taSide.data : []).find((p) => p.id === id)?.fullName ?? null);
  if (items.length === 0) return null;
  const late = items.filter((i) => i.late).length;
  const rows = (list: ComingItem[]) => list.map((i) => <Row key={i.key} item={i} now={c.now} />);
  return (
    <section className="flex flex-col gap-3 rounded-[28px] bg-surface px-6 py-[22px] shadow-card">
      <p className="t-micro flex justify-between gap-2 text-ink-3">
        <span>COMING UP</span>
        {late > 0 && <span className="text-warn">{late} PENDING</span>}
      </p>
      {rows(items.slice(0, SHOWN))}
      {items.length > SHOWN && (
        <details className="group">
          <summary className="t-small cursor-pointer text-brand hover:underline">{items.length - SHOWN} more</summary>
          <div className="flex flex-col gap-3 pt-3">{rows(items.slice(SHOWN))}</div>
        </details>
      )}
    </section>
  );
}
