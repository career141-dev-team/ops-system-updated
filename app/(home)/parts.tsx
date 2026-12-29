import Link from "next/link";
import type { ReactNode } from "react";

import Icon from "@/app/Icon";
import CountUp from "@/app/ui/CountUp";
import { Card } from "@/app/ui/figma";
import { ACTIVITY } from "@/lib/activityKinds";
import type { Tone, WorkButton, WorkRow } from "@/lib/myWorkView";

/** The numbers strip under the tabs (W1 128:47): equal columns split by hairlines. */
/** A number with an `href` opens the place that lists what it counts (owner, 18 Dec: every number is clickable). */
export function StatStrip({ stats, pad = false }: { stats: { label: string; value: ReactNode; caption: string; tone?: "danger" | "warn" | "info" | "violet" | "ink" | "ok"; href?: string }[]; pad?: boolean }) {
  const tone = { danger: "text-danger", warn: "text-warn", info: "text-info", violet: "text-violet", ink: "text-ink", ok: "text-success" };
  const tile = "-mx-3 -my-2 flex min-w-0 flex-1 flex-col gap-1 rounded-[16px] px-3 py-2 transition-colors hover:bg-sunk";
  const renderVal = (v: ReactNode) =>
    typeof v === "number" ? (pad ? String(v).padStart(2, "0") : <CountUp value={v} />) : v;
  const body = (s: (typeof stats)[number]) => (
    <>
      <p className="order-2 text-[14px] font-medium">{s.label}</p>
      <p className={"t-num tabular-nums " + tone[s.tone ?? "ink"]}>{renderVal(s.value)}</p>
      <p className="order-3 text-[12px] text-ink-3">{s.caption}</p>
    </>
  );
  return (
    <section className="flex items-center rounded-[20px] border border-card-line bg-surface px-[24px] py-[18px] shadow-card-plain max-md:flex-col max-md:items-stretch max-md:gap-5">
      {stats.map((s, i) => (
        <div key={s.label} className="flex min-w-0 flex-1 items-center gap-7">
          {i > 0 && <span aria-hidden="true" className="h-16 w-px shrink-0 bg-rule max-md:hidden" />}
          {s.href?.startsWith("#") ? (
            // Same page: a plain anchor, so the browser scrolls and the place lights up (:target in globals.css).
            <a href={s.href} className={tile}>
              {body(s)}
            </a>
          ) : s.href ? (
            <Link href={s.href} scroll={s.href.includes("#")} className={tile}>
              {body(s)}
            </Link>
          ) : (
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="order-2 text-[14px] font-medium">{s.label}</p>
              <p className={"t-num tabular-nums " + tone[s.tone ?? "ink"]}>{renderVal(s.value)}</p>
              <p className="order-3 text-[12px] text-ink-3">{s.caption}</p>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

/** Soft emerald "Where it stands" static summary card (Figma LEAD 06 / OPS 05). */
export function StandsCard({ line, sub, action, ai }: { line: string; sub: string; action?: WorkButton | null; ai?: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-[20px] bg-bg-brand p-5 text-ink">
      <div className="flex items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-surface text-success shadow-xs">
          <Icon name="sparkle" size={15} />
        </span>
        <p className="t-micro text-success">Where it stands · Static summary</p>
      </div>
      <p className="text-[16px] font-medium leading-[22px] text-ink">{line}</p>
      <p className="t-small text-ink-2">{sub}</p>
      {action && (
        <div>
          <Link href={action.href} scroll={false} className="inline-flex rounded-full bg-brand px-4 py-2 text-[12px] font-medium leading-4 text-white transition-colors hover:bg-brand-strong">
            {action.label}
          </Link>
        </div>
      )}
      {ai && <div className="border-t border-success/15 pt-3">{ai}</div>}
    </section>
  );
}

/** A clean borderless white rail card with a small capital title. */
export function RailCard({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="flex flex-col gap-3 rounded-[22px] bg-surface px-6 py-5 shadow-[0_2px_10px_rgb(15_23_42/0.05)]">
      <p className="t-micro text-ink-3">{title}</p>
      {children}
    </section>
  );
}

const TONE_TEXT: Record<Tone, string> = { danger: "text-danger", warn: "text-warn", info: "text-info", ink: "text-ink-3" };
const TONE_DOT: Record<Tone, string> = { danger: "bg-danger", warn: "bg-warn", info: "bg-info", ink: "bg-ink-3" };
export { TONE_DOT, TONE_TEXT };

/** One grey row of a list (Do first, To call): a tag, two lines, one button. */
export function AttentionRow({ row, children }: { row: WorkRow; children?: ReactNode }) {
  const b = row.button;
  return (
    <div className="flex items-center gap-[18px] rounded-[18px] bg-sunk px-5 py-4 max-md:flex-wrap">
      <p className="flex w-[150px] shrink-0 flex-col items-start gap-1">
        <span className={"t-label rounded-full px-2.5 py-1 " + ACTIVITY[row.activity].chip}>{ACTIVITY[row.activity].label}</span>
        <span className={"t-label " + TONE_TEXT[row.tone]}>{row.tag}</span>
      </p>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="t-body-m truncate">{row.title}</p>
        <p className="t-small truncate text-ink-2">{row.line}</p>
      </div>
      {children}
      {b && (
        <Link
          href={b.href}
          scroll={false}
          className={
            "shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12px] font-medium leading-4 transition-colors " +
            (b.primary ? "bg-brand text-white hover:bg-brand-strong" : "bg-surface text-ink shadow-xs hover:bg-shell")
          }
        >
          {b.label}
        </Link>
      )}
    </div>
  );
}

/** A timeline slot of "Today by time" (W1 128:155). */
export function Slot({ time, title, sub }: { time: string; title: string; sub: string }) {
  return (
    <div className="flex gap-3 rounded-[12px] bg-info-soft px-3 py-2.5">
      <span aria-hidden="true" className="w-[3px] shrink-0 self-stretch rounded-[2px] bg-info" />
      <p className="t-small w-[72px] shrink-0 font-mono text-info">{time}</p>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="t-body-m">{title}</p>
        {sub && <p className="t-small text-ink-3">{sub}</p>}
      </div>
    </div>
  );
}

export { Card };

export function ByLeadBadge() {
  return <span className="t-label w-fit shrink-0 rounded-full bg-info/15 px-2.5 py-1 text-info">Added by Ops Lead</span>;
}
