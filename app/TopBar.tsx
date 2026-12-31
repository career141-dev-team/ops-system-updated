"use client";

import gsap from "gsap";
import Image from "next/image";
import Link from "next/link";
import { brandAsset } from "@/lib/brandAssets";
import { prefersReducedMotion } from "@/lib/motion";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import Bell from "@/app/Bell";
import FindOrDo from "@/app/FindOrDo";
import ProfileMenu from "@/app/ProfileMenu";
import QuickAdd from "@/app/QuickAdd";
import type { Bell as BellCount } from "@/lib/bell";
import { NAV, isHere } from "@/lib/nav";
import { barShown } from "@/lib/topBar";

/**
 * The top bar (19 Nov, the v6 design, Figma frame 128:2).
 *
 * A white pill 72px high: the logo, the eight workspaces, "Search or ask AURA" (it submits to
 * /find, and / jumps to it), the round black + for Add (G3), the bell (G4) and the profile.
 * All eight tabs always show (owner, 24 Nov); the pages themselves still refuse a person who may not open them.
 *
 * It hides once the page is scrolled and comes back for the pointer at the top edge (the owner,
 * 13 Nov); `src/lib/topBar.ts` decides, and its test says who must never lose it. It sits in its
 * own space at the top of the page, so at the top nothing is under it; scrolled, it slides over
 * the page when called back.
 *
 * The desk only. A phone keeps its own bar and bottom bar (PhoneNav).
 */
export default function TopBar({
  may,
  who,
  bell,
  chatOpen,
  dark,
  clerkEnabled = false,
}: {
  may: Record<string, boolean>;
  who: { name: string; role: string };
  bell: BellCount;
  chatOpen: boolean;
  dark: boolean;
  clerkEnabled?: boolean;
}) {
  const path = usePathname() ?? "/";
  const bar = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(true);

  useEffect(() => {
    const state = { scrollY: window.scrollY, pointerY: null as number | null, overBar: false, focusWithin: false };
    const touch = window.matchMedia("(hover: none)").matches;
    const decide = () => setShown(barShown({ ...state, touch }));
    const onScroll = () => {
      state.scrollY = window.scrollY;
      decide();
    };
    const onMove = (e: PointerEvent) => {
      state.pointerY = e.clientY;
      state.overBar = Boolean(bar.current?.contains(e.target as Node));
      decide();
    };
    const onLeave = () => {
      state.pointerY = null;
      state.overBar = false;
      decide();
    };
    const onFocus = () => {
      state.focusWithin = Boolean(bar.current?.contains(document.activeElement));
      decide();
    };
    // Focus has not moved yet when focusout fires, so look a tick later.
    const onBlur = () => setTimeout(onFocus, 0);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onBlur);
    decide();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onBlur);
    };
  }, []);

  const [workspaces] = NAV;
  // One soft fill that glides to the link under the pointer, as the new UI does.
  const glow = useRef<HTMLSpanElement>(null);
  const glide = (el: HTMLElement) => gsap.to(glow.current, { x: el.offsetLeft, width: el.offsetWidth, opacity: 1, duration: prefersReducedMotion() ? 0 : 0.18, ease: "power3.out", overwrite: true });

  return (
    // The space the bar takes at the top of the page (its air, then the bar: --topbar), so nothing starts under it.
    <div className="hidden h-(--topbar) md:block">
      <div
        ref={bar}
        className={
          "fixed inset-x-0 top-0 z-30 bg-paper px-[40px] pt-[22px] transition-transform duration-200 ease-out motion-reduce:transition-none " +
          (shown ? "translate-y-0" : "-translate-y-[120%]")
        }
      >
        {/* The strip above the bar shows the page's white dotted canvas, so scrolling content does not show through it. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: "radial-gradient(circle, var(--color-dot) 1px, transparent 1.2px)",
            backgroundSize: "22px 22px",
          }}
        />
        {/* Drawn at 1920px. Below 1536px (a laptop) the search narrows and the name goes, so the
            workspaces fit beside it. The tabs never scroll (owner, 24 Nov). */}
        <header data-welcome="bar" className="relative flex h-[68px] items-center gap-[12px] rounded-full border border-rule bg-surface pl-[24px] pr-[20px] shadow-card">
          <Link href="/" aria-label="My work" className="relative -top-0.5 shrink-0">
            <Image unoptimized src={brandAsset("career141-lockup.png")} alt="career141 · 20 years" width={151} height={48} priority className="h-auto w-[148px] max-lg:w-[110px]" />
          </Link>
          <nav aria-label="Workspaces" className="relative ml-[14px] flex h-full min-w-0 items-stretch overflow-x-auto [scrollbar-width:none] border-l border-rule" onMouseLeave={() => gsap.to(glow.current, { opacity: 0, duration: 0.18 })}>
            <span ref={glow} aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 bg-sunk opacity-0" />
            {workspaces.pages.filter((page) => !page.needs || may[page.needs]).map((page) => {
                const here = isHere(path, page.href);
                return (
                  <Link
                    key={page.href}
                    href={page.href}
                    title={page.about}
                    onMouseEnter={(e) => glide(e.currentTarget)}
                    aria-current={here ? "page" : undefined}
                    className={"relative flex shrink-0 items-center whitespace-nowrap border-r border-rule px-[20px] text-[13.5px] transition-colors max-[1519px]:px-3 max-[1150px]:px-2 max-[1150px]:text-[13px] " + (here ? "bg-sunk font-medium text-ink shadow-[inset_0_-2.5px_0_var(--color-brand)]" : "font-normal text-ink-2 hover:text-ink")}
                  >
                    {page.what}
                  </Link>
                );
              })}
          </nav>

          <div className="min-w-3 flex-1" />

          <FindOrDo />

          {may["task.do"] && <QuickAdd />}
          <Bell initial={bell} round />

          {/* The profile: who you are, and what is behind it. */}
          <ProfileMenu may={may} who={who} dark={dark} chatOpen={chatOpen} clerkEnabled={clerkEnabled} />
        </header>
      </div>
    </div>
  );
}
