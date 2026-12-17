"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import Icon from "@/app/Icon";

/**
 * The "..." of an interview row: a small popup under the button. It is `fixed` so the table's scroll box cannot
 * clip it, and there is no backdrop, so the page behind stays sharp and clickable (17 Dec, owner).
 */
export default function RowMenuPopup({ label, items }: { label: string; items: [string, string][] }) {
  const button = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState<{ top: number; right: number; max: number } | null>(null);

  useEffect(() => {
    if (!at) return;
    const shut = () => setAt(null);
    // Scrolling the popup itself must not close it.
    const away = (e: Event) => !(e.target instanceof Element && e.target.closest("[data-row-menu]")) && shut();
    const press = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!button.current?.contains(t) && !(t as Element).closest?.("[data-row-menu]")) shut();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && shut();
    document.addEventListener("pointerdown", press);
    document.addEventListener("keydown", key);
    // A fixed popup would drift from its row when the page moves.
    window.addEventListener("scroll", away, true);
    window.addEventListener("resize", shut);
    return () => {
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", away, true);
      window.removeEventListener("resize", shut);
    };
  }, [at]);

  const toggle = () => {
    const r = button.current?.getBoundingClientRect();
    if (at || !r) return setAt(null);
    // The popup scrolls inside the space the screen leaves; near the bottom it opens upward instead.
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const up = below < 180 && above > below;
    const max = Math.max(120, up ? above : below);
    setAt({ top: up ? Math.max(8, r.top - 4 - Math.min(max, items.length * 40 + 12)) : r.bottom + 4, right: window.innerWidth - r.right, max });
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={!!at}
        onClick={toggle}
        className="flex size-8 cursor-pointer items-center justify-center rounded-full hover:bg-sunk"
      >
        <Icon name="more" size={16} />
      </button>
      {at && (
        <div data-row-menu style={{ top: at.top, right: at.right, maxHeight: at.max }} className="fixed z-50 flex overflow-y-auto overscroll-contain w-[210px] flex-col rounded-[14px] border border-rule bg-surface p-1.5 shadow-card">
          {items.map(([text, href]) => (
            <Link key={text} scroll={false} href={href} onClick={() => setAt(null)} className="t-body rounded-[10px] px-3 py-2 hover:bg-sunk">
              {text}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
