import Link from "next/link";
import type { ReactNode } from "react";

import Icon from "@/app/Icon";
import PanelOpen from "@/app/ui/PanelOpen";

/**
 * A state panel: the 680px drawer on the right (v6 frames R1 and its kin, 19 Nov).
 *
 * A page renders one when `?panel=` names it, and passes `closeHref(path, params)` from
 * `src/lib/panel.ts`. It is a native <dialog>: with no script it is drawn open in place, and the
 * X is a plain link back to the page; with script, `PanelOpen` makes it modal, so focus is held
 * inside, Escape closes it and the page behind is dimmed. Once something is typed, closing asks first.
 *
 * Forms inside post to the same server actions as ever. A form with something typed in it uses
 * `PanelBack` (and the panel a `PanelMsg`), so a refused save keeps it open; a button-only form
 * posts a hidden `back` holding the page's address. Use `PanelSection` for the blocks the frames separate with a hairline.
 */
const KICKER_PILL: Record<"info" | "warn" | "brand" | "danger", { wrap: string; dot: string }> = {
  info: { wrap: "bg-info-soft text-info", dot: "bg-info" },
  warn: { wrap: "bg-warn-soft text-warn", dot: "bg-warn" },
  brand: { wrap: "bg-bg-brand text-brand", dot: "bg-brand" },
  danger: { wrap: "bg-danger-soft text-danger", dot: "bg-danger" },
};

export default function Panel({
  title,
  sub,
  tag,
  tagTone = "info",
  tagPlacement = "below-title",
  kicker,
  kickerTone,
  closeHref,
  boxed = false,
  step = false,
  centred = false,
  openTop = false,
  children,
}: {
  title: string;
  /** The line under the title: "Serendib Foods > Sales Executive > Round 1". */
  sub?: string;
  /** A compact context or status tag directly below the heading. */
  tag?: string;
  tagTone?: "info" | "warn" | "brand" | "danger";
  tagPlacement?: "above-title" | "below-title";
  /** The small capital caption over the title. */
  kicker?: string;
  /** Renders the kicker as a tinted dot-pill and aligns Close beside it (29 Dec Ops drawers). */
  kickerTone?: "info" | "warn" | "brand" | "danger";
  closeHref: string;
  /** Each section in its own bordered box and the page behind blurred (Positions panels, 25 Nov). */
  boxed?: boolean;
  /** Blurred behind, the close button in the top right corner: the step forms of the boards, Chase the client HR (30 Nov, 1 Dec) and the Add panels (2 Dec). */
  step?: boolean;
  /** Drawn as a centred popup instead of a drawer on the right (the chase form, 30 Nov). */
  centred?: boolean;
  /** A long panel that opens at its top, with Close focused, instead of scrolling to its first field (3 Dec). */
  openTop?: boolean;
  children: ReactNode;
}) {
  const close = (extra: string) => (
    <Link href={closeHref} scroll={false} replace aria-label="Close" className={"flex size-9 shrink-0 items-center justify-center rounded-full border border-rule bg-surface text-ink hover:bg-sunk " + extra}>
      <Icon name="x" size={16} />
    </Link>
  );
  const tagPill = tag && (
    <span className={"inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium " + KICKER_PILL[tagTone].wrap}>
      <span aria-hidden="true" className={"size-1.5 rounded-full " + KICKER_PILL[tagTone].dot} />
      {tag}
    </span>
  );
  const body = (
    <>
      {/* Sticky, so it stays in the corner while the form scrolls. */}
      {step && !(kicker && kickerTone) && <div className="sticky -top-3 z-10 -mr-3 -mt-3 flex h-0 justify-end">{close("")}</div>}
      <div className={"flex flex-col gap-1.5" + (step && !(kicker && kickerTone) ? " pr-12" : "")}>
        {kicker && kickerTone ? (
          <div className="flex items-center justify-between gap-3">
            <span className={"inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium " + KICKER_PILL[kickerTone].wrap}>
              <span aria-hidden="true" className={"size-1.5 rounded-full " + KICKER_PILL[kickerTone].dot} />
              {kicker}
            </span>
            {close("")}
          </div>
        ) : (
          kicker && <p className="t-micro text-ink-faint">{kicker}</p>
        )}
        {tagPlacement === "above-title" && tagPill}
        <div className="flex items-start gap-4 pt-1">
          <h2 id="panel-title" className={(kicker && kickerTone ? "text-[22px] font-medium leading-7 tracking-[-0.015em] text-ink" : "t-display") + " min-w-0 flex-1 [overflow-wrap:anywhere] max-md:!text-[22px] max-md:!leading-7"}>
            {title}
          </h2>
          {!step && !(kicker && kickerTone) && close("mt-8 max-md:mt-0")}
        </div>
        {tagPlacement !== "above-title" && tagPill}
        {sub && <p className="t-small pt-0.5 text-ink-faint">{sub}</p>}
      </div>
      <div className="mt-[20px] flex flex-col">{children}</div>
    </>
  );
  return (
    <dialog open aria-labelledby="panel-title" data-open-top={centred || openTop || undefined} className={centred ? "send-modal popup-box" : "panel" + (boxed ? " panel-boxed" : "") + (step ? " panel-blur" : "")}>
      <PanelOpen closeHref={closeHref} />
      {centred ? <div className="max-h-[calc(100dvh-48px)] overflow-y-auto p-7">{body}</div> : body}
    </dialog>
  );
}

/** One block of a panel: a hairline above it, a small capital heading, then its content. */
export function PanelSection({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-rule py-[22px] first:border-t-0 first:pt-0">
      {title && <h3 className="t-micro text-ink-faint">{title}</h3>}
      {children}
    </section>
  );
}
